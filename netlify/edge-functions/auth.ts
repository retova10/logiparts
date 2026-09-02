/* LogiParts — control de acceso al panel interno.
 *
 * Esta función se ejecuta EN EL SERVIDOR de Netlify antes de entregar
 * /admin.html. Por eso sí protege de verdad: el navegador nunca recibe la
 * página si no hay una sesión válida, y la contraseña nunca viaja al cliente.
 *
 * Necesita tres variables de entorno configuradas en Netlify:
 *   ADMIN_EMAIL     — correo que puede entrar
 *   ADMIN_PASSWORD  — contraseña de ese correo
 *   SESSION_SECRET  — texto largo y aleatorio para firmar la sesión
 */

import type { Config, Context } from "@netlify/edge-functions";

const COOKIE = "logiparts_sesion";
const DURACION_MS = 12 * 60 * 60 * 1000; // 12 horas

/* ---------- utilidades ---------- */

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

/* ---------- función principal ---------- */

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  const correoOk = Netlify.env.get("ADMIN_EMAIL");
  const claveOk = Netlify.env.get("ADMIN_PASSWORD");
  const secreto = Netlify.env.get("SESSION_SECRET");

  // Sin configuración, se cierra el paso. Nunca se deja abierto por descuido.
  if (!correoOk || !claveOk || !secreto) {
    if (url.pathname.startsWith("/api/")) {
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

  /* --- iniciar sesión --- */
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

  /* --- cerrar sesión --- */
  if (url.pathname === "/api/logout") {
    return json({ ok: true }, 200, cookieSesion("", 0));
  }

  /* --- guardia del panel --- */
  if (await sesionValida(secreto, leerCookie(request, COOKIE))) {
    return; // sesión válida: se entrega la página normalmente
  }

  const destino = new URL("/login.html", url.origin);
  destino.searchParams.set("volver", url.pathname);
  return new Response(null, {
    status: 302,
    headers: { location: destino.toString(), "cache-control": "no-store" },
  });
};

export const config: Config = {
  path: ["/admin", "/admin.html", "/api/login", "/api/logout"],
};
