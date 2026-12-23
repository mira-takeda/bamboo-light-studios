// Fluidez al bajar por toda la página.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:4180/'); await p.waitForSelector('#painting.ready', { state: 'attached' }); await p.waitForTimeout(5000);
console.log(await p.evaluate(() => new Promise((done) => { const t = []; let l = performance.now(), y = 0; const f = (n) => { t.push(n - l); l = n; scrollTo(0, y += 26); if (y < document.body.scrollHeight - innerHeight) requestAnimationFrame(f); else { t.sort((a, b) => a - b); done({ cuadros: t.length, mediana: t[t.length >> 1].toFixed(1), p95: t[Math.floor(t.length * .95)].toFixed(1), peor: t[t.length - 1].toFixed(1) }); } }; requestAnimationFrame(f); })));
await b.close();
