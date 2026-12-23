// node tests/shot.mjs <out.png> [quality] [width] [height] [wait ms] [selector]
import { chromium } from 'playwright-core';
const [out, q = 'low', w = 1440, h = 900, wait = 4500, sel = ''] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(q === 'none' ? ['--disable-3d-apis'] : [])] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DPR || 1), reducedMotion: q === 'still' ? 'reduce' : 'no-preference' });
p.on('console', (m) => console.log(m.type(), m.text().slice(0, 900)));
p.on('pageerror', (e) => console.log('ERROR', e.message));
const t = Date.now();
await p.goto(`http://127.0.0.1:4180/?graphics=${['still', 'none'].includes(q) ? 'auto' : q}`);
await p.waitForSelector('#painting.ready, [data-fallback]', { timeout: 90000, state: 'attached' }).catch((e) => console.log(e.message));
console.log('listo en', Date.now() - t, 'ms');
await p.waitForTimeout(+wait);
if (sel) { await p.locator(sel).scrollIntoViewIfNeeded(); await p.waitForTimeout(500); }
console.log(JSON.stringify(await p.evaluate(() => ({ ...document.getElementById('painting').dataset, fallback: document.querySelector('.painting').dataset.fallback }))));
await p.screenshot({ path: out, timeout: 60000, ...(process.env.CLIP ? { clip: JSON.parse(process.env.CLIP) } : {}), fullPage: !!process.env.FULL });
await b.close();
