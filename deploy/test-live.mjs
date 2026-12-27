// فحص حيّ بعد النشر: الهبوط، والشاشة الكبيرة، والمقود من جوال
import { chromium } from 'playwright-core';
const B = `http://${process.env.HOST}:4173`;
const b = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const cam = (g) => g.evaluate(() => { const c = __godsEyeView.viewer.camera.positionCartographic, d = 180 / Math.PI; return [c.latitude * d, c.longitude * d, c.height].map((x) => +x.toFixed(2)); });
const page = async (w, h) => { const g = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); g.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 160))); return g; };
const shot = (g, n) => g.screenshot({ path: `shots/${n}.jpg`, type: 'jpeg', quality: 70, timeout: 90000 }).catch((e) => console.log('shot', n, String(e).slice(0, 80)));
const step = async (n, f) => { try { console.log(n, JSON.stringify(await f())); } catch (e) { console.log(n, 'FAIL', String(e).slice(0, 200)); } };
let tv, ph;
await step('الشاشة', async () => { tv = await page(1100, 640); await tv.goto(B + '/tv', { waitUntil: 'domcontentloaded' }); await tv.waitForSelector('#jw .pair', { timeout: 120000 }); await tv.waitForTimeout(8000); await shot(tv, 'tv'); return tv.innerText('#jw .pair a').then((u) => u.replace(/rc-.*/, 'rc-…')); });
await step('المقود', async () => { ph = await page(390, 800); await ph.goto(await tv.innerText('#jw .pair a')); await ph.waitForTimeout(2500); await ph.fill('#q', 'إسطنبول'); await ph.waitForTimeout(3500); await ph.click('#hits button >> nth=0'); await tv.waitForTimeout(15000); await shot(tv, 'remote'); await shot(ph, 'phone'); return cam(tv); });
await tv?.context().close();
await step('الهبوط', async () => { await ph.goto(B + '/?lang=ar&welcome=0&embed=1&jw=dive&n=%D9%82%D8%B1%D8%B7%D8%A8%D8%A9&lat=37.8786&lon=-4.7797&alt=5000#lat=37.8786&lon=-4.7797&alt=16000000&heading=0&pitch=-90&v=2&l=', { waitUntil: 'domcontentloaded' }); await ph.waitForSelector('#jw .cap h2', { timeout: 120000 }); await ph.waitForTimeout(12000); await shot(ph, 'dive'); return cam(ph); });
await step('الرحلة', async () => { await ph.goto(B + '/?lang=ar&welcome=0&embed=1&jw=tour&t=pulse#lat=51.47&lon=-0.45&alt=16000000&heading=0&pitch=-90&v=2&l=f', { waitUntil: 'domcontentloaded' }); await ph.waitForSelector('#jw .cap h2', { timeout: 120000 }); await ph.waitForTimeout(14000); await shot(ph, 'tour'); return [await cam(ph), await ph.innerText('#jw .cap h2')]; });
await b.close();
