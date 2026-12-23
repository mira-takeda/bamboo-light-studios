// Capturas del vuelo entre secciones con scroll de rueda. node tests/flight.mjs <carpeta> [ancho] [alto] [y…]
import { chromium } from 'playwright-core';
const [dir, w = 1440, h = 900, ...ys] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('pageerror', (e) => console.log('ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await p.goto('http://127.0.0.1:4180/'); await p.waitForSelector('#painting.ready', { state: 'attached' }); await p.waitForTimeout(4600);
console.log('alto', await p.evaluate(() => document.documentElement.scrollHeight));
let i = 0; for (const y of ys) { const now = await p.evaluate(() => scrollY); for (let s = 1; s <= 8; s++) { await p.evaluate((v) => scrollTo(0, v), now + (y - now) * s / 8); await p.waitForTimeout(45); } await p.waitForTimeout(+(process.env.WAIT || (i % 2 ? 500 : 1100))); await p.screenshot({ path: `${dir}/f-${w}-${i++}.png` }); }
await b.close();
