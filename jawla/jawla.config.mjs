// يضيف «بوابة جولة» إلى God's Eye View دون تعديل ملفاته:
//  /jawla/         نسخة «جولة» نفسها (لتعمل مقودًا من الجوال على الخادم ذاته)
//  /jawla-portal/  ملفات البوابة (الهبوط، الرحلات المصوّرة، الشاشة الكبيرة)
//  /jawla-link/    وصلة حيّة بين الجوال والشاشة: الشاشة تستمع، والجوال يرسل
import fs from 'node:fs';
import path from 'node:path';
import base from './vite.config.js';

const DIR = path.join(import.meta.dirname, '.jawla');
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json', woff2: 'font/woff2', png: 'image/png' };
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;
const LAYERS = ['flights', 'satellites', 'earthquakes', 'weather-satellite', 'weather-lightning', 'telegeography-submarine-cables'];
const rooms = new Map();
const MAX_ROOMS = 200;

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
/** لا يمر إلى الشاشة إلا ما نعرفه: أرقام في مداها، واسم قصير، وطبقة من القائمة. */
export function clean(m) {
  if (!m || typeof m !== 'object') return null;
  const o = {};
  const lat = num(m.lat, -90, 90), lon = num(m.lon, -180, 180), alt = num(m.alt, 300, 4e7), pitch = num(m.pitch, -90, -10), id = num(m.id, 0, 1e15);
  if (lat !== null && lon !== null && alt !== null) Object.assign(o, { lat, lon, alt });
  if (pitch !== null) o.pitch = pitch;
  if (id !== null) o.id = id;
  if (typeof m.name === 'string') o.name = m.name.slice(0, 80);
  if (LAYERS.includes(m.layer)) { o.layer = m.layer; o.on = m.on === true; }
  if (m.hello === true || m.bye === true) o[m.hello ? 'hello' : 'bye'] = true;
  return Object.keys(o).length ? o : null;
}

function link(req, res, code) {
  if (!CODE.test(code)) { res.statusCode = 404; return res.end(); }
  if (req.method === 'GET') {
    let room = rooms.get(code);
    if (!room) {
      if (rooms.size >= MAX_ROOMS) { res.statusCode = 503; return res.end(); }
      rooms.set(code, (room = { screens: new Set(), last: 0, n: 0 }));
    }
    if (room.screens.size >= 4) { res.statusCode = 429; return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    room.screens.add(res);
    const beat = setInterval(() => res.write(': \n\n'), 20000);
    return void res.on('close', () => { clearInterval(beat); room.screens.delete(res); if (!room.screens.size && rooms.get(code) === room) rooms.delete(code); });
  }
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  const room = rooms.get(code);
  if (!room) { res.statusCode = 410; return res.end(); }
  const now = Date.now();
  if (now - room.last > 1000) { room.last = now; room.n = 0; }
  if (++room.n > 40) { res.statusCode = 429; return res.end(); }
  let body = '', big = false;
  req.on('data', (c) => { body += c; if (body.length > 600 && !big) { big = true; res.statusCode = 413; res.end(); req.destroy(); } });
  req.on('end', () => {
    if (big) return;
    let m = null;
    try { m = clean(JSON.parse(body)); } catch { /* رسالة غير صالحة */ }
    if (!m) { res.statusCode = 400; return res.end(); }
    for (const s of room.screens) s.write(`data: ${JSON.stringify(m)}\n\n`);
    res.statusCode = 204; res.end();
  });
}

function middleware(req, res, next) {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return next(); }
  if (p.startsWith('/jawla-link/')) return link(req, res, p.slice(12));
  if (p === '/tv' || p === '/tv/') { res.writeHead(302, { Location: '/?lang=ar&welcome=0&embed=1&jw=screen#lat=24&lon=45&alt=16000000&heading=0&pitch=-90&v=2&l=' }); return res.end(); }
  if (p === '/jawla') { res.writeHead(302, { Location: '/jawla/' }); return res.end(); }
  const m = /^\/(jawla|jawla-portal)\/(.*)$/.exec(p);
  if (!m) return next();
  const root = path.join(DIR, m[1] === 'jawla' ? 'web' : 'portal');
  const file = path.join(root, m[2] || 'index.html');
  if (!file.startsWith(root + path.sep) || /(^|\/)\./.test(m[2])) { res.statusCode = 404; return res.end(); }
  fs.stat(file, (e, s) => {
    if (e || !s.isFile()) { res.statusCode = 404; return res.end(); }
    const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`;
    res.setHeader('ETag', tag); res.setHeader('Cache-Control', 'no-cache');
    if (req.headers['if-none-match'] === tag) { res.statusCode = 304; return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(file).slice(1)] || 'application/octet-stream');
    res.setHeader('Content-Length', s.size);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const plugin = {
  name: 'jawla-portal',
  configureServer: (s) => void s.middlewares.use(middleware),
  configurePreviewServer: (s) => void s.middlewares.use(middleware),
  transformIndexHtml: { order: 'post', handler: () => [{ tag: 'script', attrs: { type: 'module', src: '/jawla-portal/portal.js' }, injectTo: 'body' }] },
};

export default async (env) => {
  const c = await (typeof base === 'function' ? base(env) : base);
  return { ...c, plugins: [plugin, ...(c.plugins || [])] };
};
