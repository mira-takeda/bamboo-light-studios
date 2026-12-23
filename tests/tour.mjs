// Recorrido por la página en capturas. node tests/tour.mjs <carpeta> [ancho] [alto]
import { chromium } from 'playwright-core';
const [dir, w = 1440, h = 900] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('pageerror', (e) => console.log('ERROR', e.message));
await p.goto('http://127.0.0.1:4180/?graphics=off'); await p.waitForSelector('[data-fallback]'); await p.waitForTimeout(500);
await p.screenshot({ path: `${dir}/t-${w}-top.png` });
for (const id of ['tiny-learner', 'continuum', 'minimal-intelligence', 'labyraze', 'aula-semilla']) {
  await p.evaluate((i) => { const e = document.getElementById(i), r = e.getBoundingClientRect(); scrollBy(0, r.top - Math.max(0, (innerHeight - r.height) / 2)); }, id);
  await p.waitForFunction((i) => { const m = document.querySelector(`#${i} img`); return m.complete && m.naturalWidth; }, id); await p.waitForTimeout(350);
  await p.screenshot({ path: `${dir}/t-${w}-${id}.png` });
}
await b.close();
