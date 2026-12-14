// Servidor LOCAL de pruebas (sin dependencias): `node netlify/dev-server.js`
// Imita la Edge Function: login con clave simple y "publicar" escribe en disco
// (productos.js y assets/) en vez de ir a GitHub. Solo para validar en tu Mac.
// shortcut: sesión en memoria y clave fija por defecto, nunca desplegar esto.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 8888;
const EMAIL = (process.env.ADMIN_EMAIL || 'admin@logiparts.local').toLowerCase();
const CLAVE = process.env.ADMIN_PASSWORD || 'logiparts-local';
const RUTA_OK = /^(productos\.js|assets\/[A-Za-z0-9._-]{1,80}\.(jpe?g|png|webp))$/;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain' };

const sesiones = new Set();
const blobs = new Map(); // sha -> Buffer (fotos subidas, aún sin "commit")

const json = (res, code, obj, headers = {}) => {
  res.writeHead(code, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(obj));
};
const cuerpo = (req) => new Promise((ok) => {
  let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => { try { ok(JSON.parse(s)); } catch { ok({}); } });
});
const sesionOk = (req) => /(?:^|;\s*)lp_local=([^;]+)/.test(req.headers.cookie || '') && sesiones.has(RegExp.$1);

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = decodeURIComponent(u.pathname);

  if (p === '/api/login' && req.method === 'POST') {
    const b = await cuerpo(req);
    if (String(b.email || '').trim().toLowerCase() !== EMAIL || b.password !== CLAVE)
      return json(res, 401, { ok: false, error: 'Correo o contraseña incorrectos.' });
    const t = crypto.randomBytes(24).toString('hex'); sesiones.add(t);
    return json(res, 200, { ok: true }, { 'set-cookie': `lp_local=${t}; Path=/; HttpOnly; SameSite=Strict` });
  }
  if (p === '/api/logout') {
    sesiones.clear();
    return json(res, 200, { ok: true }, { 'set-cookie': 'lp_local=; Path=/; Max-Age=0' });
  }

  const protegido = p === '/admin' || p === '/admin.html' || p === '/api/blob' || p === '/api/publicar';
  if (protegido && !sesionOk(req)) {
    if (p.startsWith('/api/')) return json(res, 401, { ok: false, expirada: true, error: 'Tu sesión venció.' });
    res.writeHead(302, { location: '/login.html?volver=/admin.html' }); return res.end();
  }

  if (p === '/api/blob') {
    const b = await cuerpo(req);
    const buf = Buffer.from(String(b.contenido || ''), 'base64');
    if (!buf.length) return json(res, 400, { ok: false, error: 'Archivo vacío.' });
    const sha = crypto.createHash('sha1').update(buf).digest('hex'); blobs.set(sha, buf);
    return json(res, 200, { ok: true, sha });
  }
  if (p === '/api/publicar') {
    const b = await cuerpo(req);
    if (!b.productos) return json(res, 400, { ok: false, error: 'Falta el catálogo.' });
    const archivos = Array.isArray(b.archivos) ? b.archivos : [];
    for (const a of archivos)
      if (!RUTA_OK.test(String(a.ruta)) || !blobs.has(a.sha)) return json(res, 400, { ok: false, error: 'Archivo no permitido: ' + a.ruta });
    for (const a of archivos) fs.writeFileSync(path.join(ROOT, a.ruta), blobs.get(a.sha));
    fs.writeFileSync(path.join(ROOT, 'productos.js'), b.productos);
    return json(res, 200, { ok: true, commit: 'local', fotos: archivos.length });
  }

  if (p === '/admin') p = '/admin.html';
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) || p.startsWith('/netlify/') || p.startsWith('/.git') ||
      !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end('No encontrado'); }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log(`LogiParts local: http://localhost:${PORT}  |  panel: /admin.html  (${EMAIL} / ${CLAVE})`));
