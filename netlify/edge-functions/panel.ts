/* LogiParts — servidor del panel interno.
 *
 * Corre EN EL SERVIDOR de Netlify, antes de entregar /admin.html. Hace dos cosas:
 *
 *   1. Guardia de acceso: sin sesión válida, el navegador nunca recibe el panel.
 *   2. Publicación: escribe los cambios directamente en el repositorio de
 *      GitHub. Netlify detecta el commit y actualiza la web sola.
 *
 * Va todo en un archivo a propósito: así no depende de cómo Netlify descubra
 * módulos compartidos dentro de netlify/edge-functions/.
 *
 * Variables de entorno necesarias (Netlify → Environment variables):
 *   ADMIN_EMAIL     correo que puede entrar
 *   ADMIN_PASSWORD  contraseña de ese correo
 *   SESSION_SECRET  texto largo y aleatorio para firmar la sesión
 *   GITHUB_TOKEN    token de GitHub con permiso de escritura en el repositorio
 *   GITHUB_REPO     opcional, por defecto "retova10/logiparts"
 *   GITHUB_BRANCH   opcional, por defecto "main"
 */

import type { Config, Context } from "@netlify/edge-functions";

const COOKIE = "logiparts_sesion";
const DURACION_MS = 12 * 60 * 60 * 1000; // 12 horas

const REPO_DEFECTO = "retova10/logiparts";
const RAMA_DEFECTO = "main";

/* Solo se permite escribir estos archivos. Aunque alguien con sesión
   manipulara la petición, no puede tocar el código del sitio ni esta función. */
const RUTA_PERMITIDA = /^(productos\.js|assets\/[A-Za-z0-9._-]{1,80}\.(jpe?g|png|webp))$/;

const MAX_ARCHIVOS = 40;
const MAX_BASE64 = 4_000_000; // ~3 MB por foto

/* ============ utilidades de sesión ============ */

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function desdeB64url(s: string): Uint8Array {
  let t = s.replace(/-/g, "+").replace(/_/g, "/");
  while (t.length % 4) t += "=";
  return Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
}

async function firmar(secreto: string, dato: string): Promise<string> {
  const clave = await crypto.subtle.importKey(
    "raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", clave, enc.encode(dato));
  return b64url(new Uint8Array(sig));
}

/* Compara sin filtrar información por el tiempo de ejecución.
   Se comparan los hashes, así la longitud tampoco se delata. */
async function iguales(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let dif = 0;
  for (let i = 0; i < x.length; i++) dif |= x[i] ^ y[i];
  return dif === 0;
}

async function crearSesion(secreto: string, correo: string): Promise<string> {
  const datos = b64url(enc.encode(JSON.stringify({
    c: correo,
    exp: Date.now() + DURACION_MS,
  })));
  return datos + "." + await firmar(secreto, datos);
}

async function sesionValida(secreto: string, token: string | null): Promise<boolean> {
  if (!token) return false;
  const corte = token.lastIndexOf(".");
  if (corte < 1) return false;
  const datos = token.slice(0, corte);
  const firma = token.slice(corte + 1);

  if (!await iguales(firma, await firmar(secreto, datos))) return false;

  try {
    const d = JSON.parse(new TextDecoder().decode(desdeB64url(datos)));
    return typeof d.exp === "number" && d.exp > Date.now();
  } catch {
    return false;
  }
}

function leerCookie(request: Request, nombre: string): string | null {
  const crudo = request.headers.get("cookie") || "";
  for (const parte of crudo.split(";")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    if (parte.slice(0, i).trim() === nombre) return parte.slice(i + 1).trim();
  }
  return null;
}

function json(cuerpo: unknown, estado = 200, cookie?: string): Response {
  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  };
  if (cookie) headers["set-cookie"] = cookie;
  return new Response(JSON.stringify(cuerpo), { status: estado, headers });
}

function cookieSesion(valor: string, segundos: number): string {
  return `${COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;
}

/* ============ GitHub ============ */

interface Gh { token: string; repo: string; rama: string; }

async function github(
  gh: Gh, ruta: string, init?: { metodo?: string; cuerpo?: unknown },
): Promise<{ ok: boolean; estado: number; datos: any }> {
  const res = await fetch(`https://api.github.com/repos/${gh.repo}${ruta}`, {
    method: init?.metodo ?? "GET",
    headers: {
      "authorization": `Bearer ${gh.token}`,
      "accept": "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "logiparts-panel",
      ...(init?.cuerpo ? { "content-type": "application/json" } : {}),
    },
    body: init?.cuerpo ? JSON.stringify(init.cuerpo) : undefined,
  });

  let datos: any = null;
  try { datos = await res.json(); } catch { /* respuesta sin cuerpo */ }
  return { ok: res.ok, estado: res.status, datos };
}

/* Traduce los errores de GitHub a algo que Jonathan pueda entender. */
function errorGithub(estado: number, datos: any): string {
  if (estado === 401) return "El token de GitHub no es válido o venció. Genera uno nuevo y actualiza GITHUB_TOKEN en Netlify.";
  if (estado === 403) return "El token de GitHub no tiene permiso para escribir en el repositorio.";
  if (estado === 404) return "No se encontró el repositorio o la rama. Revisa GITHUB_REPO y GITHUB_BRANCH en Netlify.";
  if (estado === 409 || estado === 422) return "El repositorio cambió mientras publicabas. Recarga la página e inténtalo otra vez.";
  const msg = datos && typeof datos.message === "string" ? datos.message : "";
  return "GitHub respondió con un error" + (msg ? ": " + msg : ` (${estado}).`);
}

/* ============ función principal ============ */

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  const esApi = url.pathname.startsWith("/api/");

  const correoOk = Netlify.env.get("ADMIN_EMAIL");
  const claveOk = Netlify.env.get("ADMIN_PASSWORD");
  const secreto = Netlify.env.get("SESSION_SECRET");

  // Sin configuración, se cierra el paso. Nunca se deja abierto por descuido.
  if (!correoOk || !claveOk || !secreto) {
    if (esApi) {
      return json({
        ok: false,
        error: "El sitio todavía no tiene configuradas las credenciales del panel.",
      }, 503);
    }
    return new Response(
      `<!doctype html><meta charset="utf-8">
       <title>Panel no configurado</title>
       <div style="font:16px/1.6 system-ui;max-width:560px;margin:16vh auto;padding:0 24px;color:#12384e">
         <h1 style="font-size:20px">Falta configurar el panel</h1>
         <p>En Netlify, entra a <b>Site configuration → Environment variables</b> y crea
            <code>ADMIN_EMAIL</code>, <code>ADMIN_PASSWORD</code> y <code>SESSION_SECRET</code>.
            Después vuelve a desplegar el sitio.</p>
       </div>`,
      { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
    );
  }

  /* ---- iniciar sesión ---- */
  if (url.pathname === "/api/login") {
    if (request.method !== "POST") return json({ ok: false, error: "Método no permitido." }, 405);

    let cuerpo: { email?: string; password?: string };
    try {
      cuerpo = await request.json();
    } catch {
      return json({ ok: false, error: "Solicitud inválida." }, 400);
    }

    const correo = String(cuerpo.email ?? "").trim().toLowerCase();
    const clave = String(cuerpo.password ?? "");

    const [correoCoincide, claveCoincide] = await Promise.all([
      iguales(correo, correoOk.trim().toLowerCase()),
      iguales(clave, claveOk),
    ]);

    // Retraso fijo: hace inviable probar contraseñas a gran velocidad.
    await new Promise((r) => setTimeout(r, 450));

    if (!correoCoincide || !claveCoincide) {
      return json({ ok: false, error: "Correo o contraseña incorrectos." }, 401);
    }

    return json(
      { ok: true },
      200,
      cookieSesion(await crearSesion(secreto, correo), DURACION_MS / 1000),
    );
  }

  /* ---- cerrar sesión ---- */
  if (url.pathname === "/api/logout") {
    return json({ ok: true }, 200, cookieSesion("", 0));
  }

  /* ---- a partir de aquí hace falta sesión ---- */
  const hayaSesion = await sesionValida(secreto, leerCookie(request, COOKIE));

  if (!hayaSesion) {
    if (esApi) {
      return json({
        ok: false,
        expirada: true,
        error: "Tu sesión venció. Vuelve a entrar para publicar.",
      }, 401);
    }
    const destino = new URL("/login.html", url.origin);
    destino.searchParams.set("volver", url.pathname);
    return new Response(null, {
      status: 302,
      headers: { location: destino.toString(), "cache-control": "no-store" },
    });
  }

  /* ---- publicación: se necesita el token de GitHub ---- */
  if (url.pathname === "/api/blob" || url.pathname === "/api/publicar") {
    if (request.method !== "POST") return json({ ok: false, error: "Método no permitido." }, 405);

    const token = Netlify.env.get("GITHUB_TOKEN");
    if (!token) {
      return json({
        ok: false,
        error: "Falta GITHUB_TOKEN en Netlify. Sin él, el panel no puede publicar; " +
               "usa el botón 'Descargar archivos' mientras tanto.",
      }, 503);
    }

    const gh: Gh = {
      token,
      repo: Netlify.env.get("GITHUB_REPO") || REPO_DEFECTO,
      rama: Netlify.env.get("GITHUB_BRANCH") || RAMA_DEFECTO,
    };

    let cuerpo: any;
    try {
      cuerpo = await request.json();
    } catch {
      return json({ ok: false, error: "Solicitud inválida." }, 400);
    }

    /* --- fase 1: subir una foto y quedarse con su identificador --- */
    if (url.pathname === "/api/blob") {
      const contenido = String(cuerpo.contenido ?? "");
      if (!contenido) return json({ ok: false, error: "Archivo vacío." }, 400);
      if (contenido.length > MAX_BASE64) {
        return json({ ok: false, error: "La foto pesa demasiado (máximo 3 MB)." }, 413);
      }
      if (!/^[A-Za-z0-9+/=\s]+$/.test(contenido)) {
        return json({ ok: false, error: "El contenido del archivo no es válido." }, 400);
      }

      const r = await github(gh, "/git/blobs", {
        metodo: "POST",
        cuerpo: { content: contenido, encoding: "base64" },
      });
      if (!r.ok) return json({ ok: false, error: errorGithub(r.estado, r.datos) }, 502);
      return json({ ok: true, sha: r.datos.sha });
    }

    /* --- fase 2: un solo commit con todo --- */
    const archivos: { ruta: string; sha: string }[] = Array.isArray(cuerpo.archivos)
      ? cuerpo.archivos
      : [];
    const productos = typeof cuerpo.productos === "string" ? cuerpo.productos : "";

    if (!productos) return json({ ok: false, error: "Falta el catálogo." }, 400);
    if (archivos.length > MAX_ARCHIVOS) {
      return json({
        ok: false,
        error: `Demasiadas fotos de una vez (máximo ${MAX_ARCHIVOS}). Publica en dos tandas.`,
      }, 400);
    }
    for (const a of archivos) {
      if (!RUTA_PERMITIDA.test(String(a?.ruta ?? ""))) {
        return json({ ok: false, error: `Ruta de archivo no permitida: ${a?.ruta}` }, 400);
      }
      if (!/^[0-9a-f]{40}$/.test(String(a?.sha ?? ""))) {
        return json({ ok: false, error: "Identificador de archivo inválido." }, 400);
      }
    }

    // 1. ¿En qué punto está la rama?
    const ref = await github(gh, `/git/ref/heads/${gh.rama}`);
    if (!ref.ok) return json({ ok: false, error: errorGithub(ref.estado, ref.datos) }, 502);
    const shaBase = ref.datos.object.sha;

    // 2. Árbol de ese commit
    const commitBase = await github(gh, `/git/commits/${shaBase}`);
    if (!commitBase.ok) return json({ ok: false, error: errorGithub(commitBase.estado, commitBase.datos) }, 502);

    // 3. El catálogo va como texto; las fotos ya están subidas.
    const arbol: any[] = [
      { path: "productos.js", mode: "100644", type: "blob", content: productos },
      ...archivos.map((a) => ({ path: a.ruta, mode: "100644", type: "blob", sha: a.sha })),
    ];

    const nuevoArbol = await github(gh, "/git/trees", {
      metodo: "POST",
      cuerpo: { base_tree: commitBase.datos.tree.sha, tree: arbol },
    });
    if (!nuevoArbol.ok) return json({ ok: false, error: errorGithub(nuevoArbol.estado, nuevoArbol.datos) }, 502);

    // 4. El commit
    const mensaje = String(cuerpo.mensaje ?? "").trim().slice(0, 140) ||
      "Actualizar catálogo desde el panel";
    const commit = await github(gh, "/git/commits", {
      metodo: "POST",
      cuerpo: {
        message: mensaje + "\n\nPublicado desde el panel de LogiParts.",
        tree: nuevoArbol.datos.sha,
        parents: [shaBase],
      },
    });
    if (!commit.ok) return json({ ok: false, error: errorGithub(commit.estado, commit.datos) }, 502);

    // 5. Mover la rama. Sin force: si alguien más publicó, falla en vez de pisar.
    const mover = await github(gh, `/git/refs/heads/${gh.rama}`, {
      metodo: "PATCH",
      cuerpo: { sha: commit.datos.sha, force: false },
    });
    if (!mover.ok) return json({ ok: false, error: errorGithub(mover.estado, mover.datos) }, 502);

    return json({
      ok: true,
      commit: String(commit.datos.sha).slice(0, 7),
      url: commit.datos.html_url,
      fotos: archivos.length,
    });
  }

  /* ---- sesión válida y no es API: se entrega el panel ---- */
  return;
};

export const config: Config = {
  path: ["/admin", "/admin.html", "/api/login", "/api/logout", "/api/blob", "/api/publicar"],
};
