// بوابة «جولة» داخل «راقب الأرض»
import { TOURS } from './tours.js';
const Q = new URLSearchParams(location.search), MODE = Q.get('jw') || '';
const JAWLA = 'https://aszs111.github.io/jawla-web/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/jawla-portal/portal.css' });
document.head.append(css);
const root = Object.assign(document.createElement('div'), { id: 'jw', lang: 'ar' });
document.body.append(root);
// النصوص القادمة من الرابط أو الجوال تُكتب نصًا دائمًا، لا وسومًا
const el = (tag, cls, text, on) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (on) e.onclick = on; return e; };
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const okPlace = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

let api = null;
async function ready() {
  for (let i = 0; i < 600 && !window.__godsEyeView; i++) await wait(150);
  api = window.__godsEyeView;
  if (!api) throw new Error('no viewer');
  for (let i = 0; i < 80; i++) { const l = document.getElementById('loading-screen'); if (!l || getComputedStyle(l).opacity === '0' || getComputedStyle(l).display === 'none') break; await wait(150); }
  return api;
}
const cam = () => api.viewer.camera;
const point = (lat, lon, h) => api.viewer.scene.globe.ellipsoid.cartographicToCartesian({ longitude: rad(lon), latitude: rad(lat), height: h });
/** موضع الكاميرا جنوب الهدف بحيث يقع الهدف في وسط المشهد عند هذا الميل. */
function view(p) {
  const pitch = p.pitch ?? -90, back = pitch > -88 ? p.alt / Math.tan(rad(-pitch)) / 111320 : 0;
  const lat = Math.max(-89.5, p.lat - Math.min(back, 25));
  return { destination: point(lat, p.lon, p.alt), orientation: { heading: 0, pitch: rad(pitch), roll: 0 } };
}
const fly = (p, sec) => new Promise((done) => {
  if (still) { cam().setView(view(p)); api.requestRender('jawla'); return done(true); }
  cam().flyTo({ ...view(p), duration: sec, complete: () => done(true), cancel: () => done(false) });
});
const layer = (id, on) => { try { return Promise.resolve(api.dataManager.setEnabled(id, on, { origin: 'jawla' })).catch(() => false); } catch { return Promise.resolve(false); } };
function center() {
  const c = api.viewer.canvas || api.viewer.scene.canvas, s = api.viewer.scene;
  const hit = cam().pickEllipsoid({ x: c.clientWidth / 2, y: c.clientHeight / 2 }, s.globe.ellipsoid);
  const g = hit ? s.globe.ellipsoid.cartesianToCartographic(hit) : cam().positionCartographic;
  return { lat: deg(g.latitude), lon: deg(g.longitude) };
}
const back = () => { const p = center(); location.href = `${JAWLA}#at=${p.lat.toFixed(4)},${p.lon.toFixed(4)}`; };
const tools = () => { location.href = '/?lang=ar&welcome=0' + location.hash; };
function veil(title, sub) { const v = el('div', 'veil'); v.append(el('h1', '', title), el('p', '', sub)); root.append(v); return () => { v.classList.add('off'); setTimeout(() => v.remove(), 1200); }; }
function caption(title, text, buttons) {
  root.querySelector('.cap')?.remove();
  const c = el('div', 'cap'), bar = el('div', 'bar'), i = el('i'), row = el('div', 'row');
  bar.append(i); row.append(...buttons); c.append(bar, el('h2', '', title), el('p', '', text), row); root.append(c); bar.hidden = true;
  return { c, bar, i };
}

/* الهبوط: يكمل السقوط الذي بدأ في كرة «جولة» */
async function dive() {
  const p = { lat: Number(Q.get('lat') ?? NaN), lon: Number(Q.get('lon') ?? NaN), alt: Math.min(2e7, Math.max(800, Number(Q.get('alt')) || 6000)) };
  if (!okPlace(p)) return chip();
  p.pitch = p.alt > 3e6 ? -90 : p.alt > 2e5 ? -60 : -40;
  const name = (Q.get('n') || 'هذا المكان').slice(0, 80), open = veil(name, 'ننزل إليه الآن…');
  await ready(); cam().setView(view({ ...p, alt: 1.6e7, pitch: -90 })); api.requestRender('jawla'); await wait(900); open();
  await fly(p, 7);
  const ui = caption(name, 'حرّك الأرض بإصبعك، أو أكمل من هنا.', [el('button', 'b', 'عُد إلى جولة من هنا', back), el('button', 'b q', 'كل أدوات راقب الأرض', tools), el('button', 'b q', 'أخفِ', () => { ui.c.remove(); chip(); })]);
}

/* الرحلة المصوّرة: الكاميرا تطير وحدها */
function stopsOf() {
  const t = Q.get('t');
  if (t === 'mine') {
    try { return { name: 'رحلة أماكني', stops: JSON.parse(Q.get('p')).slice(0, 15).map(([n, lat, lon]) => ({ name: String(n).slice(0, 80), lat: Number(lat), lon: Number(lon), alt: 9000, pitch: -40, text: 'من الأماكن التي حفظتها في دفترك.' })).filter(okPlace) }; } catch { return null; }
  }
  const x = Object.hasOwn(TOURS, t) ? TOURS[t] : null;
  return x && { name: x.name, stops: x.stops.map(([name, lat, lon, alt, pitch, text, layer]) => ({ name, lat, lon, alt, pitch, text, layer })) };
}
async function tour() {
  const T = stopsOf();
  if (!T || !T.stops.length) return chip();
  const open = veil(T.name, `${T.stops.length} محطات. اجلس واستمتع.`);
  await ready(); const first = T.stops[0];
  cam().setView(view({ ...first, alt: 1.6e7, pitch: -90 })); api.requestRender('jawla'); await wait(1400); open();
  let i = 0, run = 0, paused = false, on = null, left = 0;
  const HOLD = 11000;
  const end = async () => { run++; if (on) layer(on, false); const l = T.stops.at(-1); caption('انتهت الرحلة', 'الأرض لك الآن. إلى أين بعدها؟', [el('button', 'b', 'عُد إلى جولة من هنا', back), el('button', 'b q', 'أعد الرحلة', () => play(0)), el('button', 'b q', 'كل أدوات راقب الأرض', tools)]); await fly({ ...l, alt: 1.4e7, pitch: -90 }, 6); };
  async function play(n) {
    if (n >= T.stops.length) return end();
    const me = ++run, s = T.stops[(i = Math.max(0, n))]; paused = false;
    if (on && on !== s.layer) layer(on, false);
    on = s.layer || null; if (on) layer(on, true);
    const hold = el('button', 'b q', 'توقّف', () => { paused = !paused; hold.textContent = paused ? 'أكمل' : 'توقّف'; });
    const ui = caption(s.name, s.text, [el('button', 'b', n + 1 < T.stops.length ? 'التالي' : 'النهاية', () => play(i + 1)), ...(n ? [el('button', 'b q', 'السابق', () => play(i - 1))] : []), hold, el('button', 'b q', 'جُل هنا', back)]);
    await fly(s, n ? 8 : 6);
    if (me !== run) return;
    ui.bar.hidden = false; left = HOLD;
    for (let t = performance.now(); left > 0; ) { await wait(100); if (me !== run) return; const now = performance.now(); if (!paused && !document.hidden) left -= now - t; t = now; ui.i.style.width = `${100 - (left / HOLD) * 100}%`; }
    play(i + 1);
  }
  // من يلمس الأرض يريد أن يستكشف: تتوقف الرحلة حتى يطلب إكمالها
  api.viewer.scene.canvas.addEventListener('pointerdown', () => { if (!paused) root.querySelectorAll('.cap .q').forEach((b) => b.textContent === 'توقّف' && b.click()); });
  play(0);
}

/* الشاشة الكبيرة: تعرض رمزًا، ومن يصوّره يصبح جواله مقودًا */
async function screen() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => abc[b % 32]).join('');
  const url = `${location.origin}/jawla/#rc-${code}`, open = veil('الأرض بين يديك', 'نجهّز الشاشة…');
  await ready(); await wait(600); open();
  const { default: qrcode } = await import('./qrcode.mjs').then((m) => ({ default: m.default || m.qrcode }));
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  const card = el('div', 'pair'), pic = el('div'); pic.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  const a = el('a', '', url); a.href = url;
  card.append(el('h2', '', 'صوّر الرمز بجوالك'), el('p', '', 'فتحرّك هذه الأرض بإصبعك'), pic, a); root.append(card);
  let goal = null, now = null, joined = false, name = null;
  const es = new EventSource('/jawla-link/' + code);
  es.onmessage = async (e) => {
    const m = JSON.parse(e.data);
    if (m.bye) { joined = false; card.hidden = false; name?.remove(); name = null; return; }
    if (!joined) { joined = true; card.hidden = true; }
    if (m.layer) layer(m.layer, m.on);
    if (m.name !== undefined) { name?.remove(); name = m.name ? el('div', 'cap') : null; if (name) { name.append(el('h2', '', m.name)); root.append(name); } }
    if (m.lat !== undefined) goal = { lat: m.lat, lon: m.lon, alt: m.alt, pitch: m.pitch ?? -90 };
  };
  // الشاشة تلحق بالجوال بنعومة بدل أن تقفز مع كل رسالة
  let t0 = performance.now();
  const tick = (t) => {
    requestAnimationFrame(tick);
    const dt = Math.min(100, t - t0); t0 = t;
    if (!goal) return;
    if (!now) { const c = cam().positionCartographic; now = { lat: deg(c.latitude), lon: deg(c.longitude), alt: c.height, pitch: -90 }; }
    const k = still ? 1 : 1 - Math.exp(-dt / 170), dl = ((goal.lon - now.lon) % 360 + 540) % 360 - 180;
    if (Math.abs(dl) + Math.abs(goal.lat - now.lat) < now.alt * 1e-10 && Math.abs(goal.alt / now.alt - 1) < 1e-4 && Math.abs(goal.pitch - now.pitch) < 0.01) return;
    now = { lat: now.lat + (goal.lat - now.lat) * k, lon: now.lon + dl * k, alt: now.alt * (goal.alt / now.alt) ** k, pitch: now.pitch + (goal.pitch - now.pitch) * k };
    cam().setView(view(now)); api.requestRender('jawla');
  };
  requestAnimationFrame(tick);
}

/* الزيارة العادية: زر صغير يعود بك إلى «جولة» عند المكان الذي تنظر إليه */
async function chip() { await ready(); root.append(el('button', 'b chip', 'جُل هنا', back)); }

const start = { dive, tour, screen }[MODE] || chip;
start().catch((e) => { console.warn('[jawla]', e); root.querySelector('.veil')?.remove(); });
