// Pinta las láminas de los proyectos y la imagen fija de portada con el mismo motor de la página.
// Uso: npm run plates [nombre…]   Resultado: public/art/*.webp
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const only = process.argv.slice(2), SAMPLES = +(process.env.SAMPLES || 24);
const v = await createServer({ server: { port: 4190, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' }); await v.listen();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERROR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 600)));
await p.goto('http://127.0.0.1:4190/tools/plates.html'); await p.waitForFunction(() => window.ok, null, { timeout: 60000 });
mkdirSync('public/art', { recursive: true });
const jobs = { ...(await p.evaluate(() => window.PLATES)), 'hero-wide': [1920, 1080], 'hero-tall': [860, 1860] };
const list = Object.entries(jobs).flatMap(([n, [w, h]]) => (n.startsWith('hero') || n === 'courier' ? [[n, w, h, false]] : [[n, w, h, false], [n, w, h, true]]));
for (const [n, w, h, ink] of list) { // ink = the same drawing before any paint, for the arrival animation
  if (only.length && !only.includes(n)) continue;
  const t = Date.now(), d = await p.evaluate((a) => window.paint(...a), [n, w, h, SAMPLES, ink]), f = Buffer.from(d.split(',')[1], 'base64');
  writeFileSync(n === 'courier' ? 'src/courier.webp' : `public/art/${n}${ink ? '-ink' : ''}.webp`, f); console.log(n, ink ? 'tinta' : `${w}x${h}`, Math.round(f.length / 1024) + ' KB', Date.now() - t + ' ms');
}
await b.close(); await v.close(); process.exit(0);
