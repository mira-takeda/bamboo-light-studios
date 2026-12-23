// Pruebas en navegador real. Uso: npm run build && npm run preview  (en otra terminal)  npm test
import { chromium } from 'playwright-core';
const URL_ = process.env.URL_ || 'http://127.0.0.1:4180/';
const results = [];
const check = (name, ok, note = '') => { results.push(ok); console.log(`${ok ? 'OK   ' : 'FALLA'} ${name}${note ? '  · ' + note : ''}`); };
const gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const open = (args) => chromium.launch({ channel: 'chrome', headless: true, args: [...args, '--autoplay-policy=user-gesture-required'] });
const page = async (b, o = {}, q = '') => {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...o });
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text().slice(0, 300)));
  p.on('response', (r) => r.status() >= 400 && p.errors.push(r.status() + ' ' + r.url()));
  if (o.init) await p.addInitScript(o.init);
  await p.goto(URL_ + q); return p;
};
const data = (p) => p.evaluate(() => ({ ...document.getElementById('painting').dataset }));
const ready = (p) => p.waitForSelector('#painting.ready', { state: 'attached', timeout: 45000 });

async function plain() { // everything that does not need the 3D scene
  const b = await open(['--disable-3d-apis']);
  const sizes = [[390, 844], [360, 640], [768, 1024], [1024, 768], [1440, 900], [1920, 1080], [844, 390]];
  await Promise.all(sizes.map(async ([width, height]) => {
    const p = await page(b, { viewport: { width, height } });
    await p.waitForSelector('[data-fallback]'); await p.evaluate(() => document.fonts.ready);
    const m = await p.evaluate(() => {
      const R = (s) => document.querySelector(s).getBoundingClientRect();
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const nameRange = document.createRange(); nameRange.selectNodeContents(document.querySelector('.name')); const n = nameRange.getBoundingClientRect();
      return { over: document.documentElement.scrollWidth - innerWidth, clash: hit(R('.explore'), R('.foot')) || hit(R('.nav'), R('.kanji')) || hit(R('.nav'), n) || (innerWidth > innerHeight && n.right > innerWidth * 0.56), right: n.right / innerWidth, fonts: [...document.fonts].filter((f) => f.status === 'loaded').length };
    });
    check(`${width}×${height}: sin desborde ni choques de texto`, m.over <= 0 && !m.clash && m.right < 1, `título hasta ${(m.right * 100).toFixed(0)} %, ${m.fonts} fuentes`);
    if (p.errors.length) check(`${width}×${height}: consola limpia`, false, p.errors.join(' | '));
    await p.context().close();
  }));
  const p = await page(b);
  await p.waitForSelector('[data-fallback]');
  check('Sin WebGL: ilustración y contenido completos', await p.evaluate(() => getComputedStyle(document.querySelector('.painting')).backgroundImage.includes('hero-') && document.querySelectorAll('article').length === 5));
  check('Sin WebGL: no se ofrece el control de gráficos', !(await p.locator('.graphics').isVisible()));
  await p.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => {}); } });
  check('Láminas cargadas y con descripción', await p.evaluate(() => document.images.length === 5 && [...document.images].every((i) => i.naturalWidth > 900 && i.alt.length > 40)));
  // keyboard
  const stops = [];
  for (let i = 0; i < 9; i++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return [e.textContent.trim().split('\n')[0].slice(0, 18), s.outlineStyle !== 'none']; })); }
  check('Teclado: orden lógico y foco visible', stops[0][0].startsWith('Skip') && stops[1][0] === 'Research' && stops.every((s) => s[1]), stops.map((s) => s[0]).join(' > '));
  await p.locator('.nav a', { hasText: 'Projects' }).focus(); await p.keyboard.press('Enter');
  check('Teclado: Enter en Projects lleva a la sección', await p.waitForFunction(() => location.hash === '#projects' && Math.abs(document.getElementById('projects').getBoundingClientRect().top) < 4, null, { timeout: 6000 }).then(() => true, () => false));
  // links
  const links = await p.evaluate(() => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')));
  const inner = links.filter((l) => l.startsWith('#'));
  check('Enlaces internos con destino', await p.evaluate((l) => l.every((h) => document.querySelector(h)), inner), `${inner.length}`);
  check('Correo de contacto', links.includes('mailto:satoru@bamboolightstudios.com'));
  const outer = [...new Set(links.filter((l) => l.startsWith('http')))];
  const codes = await Promise.all(outer.map((u) => fetch(u, { signal: AbortSignal.timeout(20000) }).then((r) => r.status, () => 0)));
  check('Enlaces externos responden', codes.every((c) => c === 200), outer.map((u, i) => codes[i] + ' ' + u.replace('https://', '')).join(', '));
  check('Licencias accesibles', (await p.request.get(URL_ + 'licenses/')).ok() && (await p.request.get(URL_ + 'licenses/three-MIT.txt')).ok());
  // accessible names and headings
  check('Un h1 y encabezados sin saltos', await p.evaluate(() => { const h = [...document.querySelectorAll('h1,h2,h3')].map((e) => +e.tagName[1]); return h.filter((x) => x === 1).length === 1 && h.every((x, i) => !i || x - h[i - 1] <= 1); }));
  await p.context().close();
  const n = await page(b, { javaScriptEnabled: false });
  check('Sin JavaScript: texto y enlaces presentes', (await n.locator('article').count()) === 5 && await n.locator('.explore').isVisible());
  // sound: nothing before the click, signal after it, silence when switched off
  const tap = () => {
    window.__ctx = 0; const A = window.AudioContext;
    window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ctx++; window.__an = this.createAnalyser(); window.__an.fftSize = 32768; } };
    const c = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (d, ...r) { if (d instanceof AudioDestinationNode) c.call(this, window.__an); return c.call(this, d, ...r); };
    window.__level = () => { const f = new Float32Array(32768); window.__an.getFloatTimeDomainData(f); let s = 0, k = 0; for (const v of f) { s += v * v; k = Math.max(k, Math.abs(v)); } return [Math.sqrt(s / f.length), k]; };
  };
  const s = await page(b, { init: tap });
  const before = await s.evaluate(() => window.__ctx);
  await s.locator('#sound').click(); await s.waitForTimeout(4500);
  const on = await s.evaluate(() => [...window.__level(), document.querySelector('#sound span').textContent]);
  await s.locator('#sound').click(); await s.waitForTimeout(1800);
  const off = await s.evaluate(() => [window.__an.context.state, document.querySelector('#sound span').textContent]);
  check('Sonido: solo tras pulsar, sin saturar, y se apaga', before === 0 && on[0] > 0.004 && on[1] < 0.95 && on[2] === 'Sound On' && off[0] === 'suspended' && off[1] === 'Sound Off', `nivel ${on[0].toFixed(3)}, pico ${on[1].toFixed(2)}`);
  await b.close();
}

async function moving() { // between sections; needs no 3D
  const b = await open(['--disable-3d-apis']);
  const p = await page(b); await p.waitForSelector('.flight', { state: 'attached' });
  await p.waitForTimeout(500); const total = await p.evaluate(() => document.documentElement.scrollHeight), hidden = () => p.evaluate(() => [...document.querySelectorAll('h3, article img')].filter((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight * 0.8 && (e.classList.contains('wait')); }).map((e) => e.textContent || e.src));
  let bad = []; const seen = new Set();
  for (let y = 0; y < total; y += 300) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(150); let h = await hidden(); if (h.length) { await p.waitForTimeout(700); h = await hidden(); } bad.push(...h.map((x) => y + ' ' + x.split('/').pop())); if (await p.locator('canvas.plate').count()) seen.add(y); }
  check('Al bajar, todo título y lámina a la vista aparece', bad.length === 0, bad.join(', '));
  check('Las láminas se pintan al llegar', seen.size > 5);
  await p.waitForTimeout(3600);
  const left = await p.evaluate(() => [...document.querySelectorAll('.wait, .under, canvas.plate')].map((e) => e.tagName + '.' + e.className + ' ' + (e.src || e.textContent).slice(-24)));
  check('Al terminar quedan las imágenes completas', left.length === 0, left.join(', '));
  const grown = await p.evaluate(() => document.documentElement.scrollHeight) - total;
  check('El vuelo no alarga la página ni estorba clics', grown === 0 && await p.evaluate(() => getComputedStyle(document.querySelector('.flight')).pointerEvents === 'none'), `${grown} px`);
  await p.selectOption('#graphics', 'off').catch(() => {});
  check('Consola limpia con movimiento', p.errors.length === 0, p.errors.join(' | ')); await p.context().close();
  const j = await page(b); await j.waitForSelector('.flight', { state: 'attached' }); await j.locator('.nav a', { hasText: 'Studio' }).click(); await j.waitForTimeout(900);
  const q = await page(b); await q.waitForSelector('.flight', { state: 'attached' }); const at = (s) => q.evaluate((x) => { const r = document.querySelector(x).getBoundingClientRect(); scrollBy(0, r.top - 40); }, s);
  const sizes = {}; for (const id of ['tiny-learner', 'aula-semilla']) { await at(`#${id} img`); await q.waitForTimeout(250); await at(`#${id} img`); const f = []; for (let i = 0; i < 4; i++) { await q.waitForTimeout(i === 3 ? 2500 : 550); f.push(Math.round((await q.screenshot({ clip: { x: 200, y: 80, width: 480, height: 340 } })).length / 1024)); } sizes[id] = f; }
  check('En pantalla se ve cómo se pinta', Object.values(sizes).every((f) => f[1] > 12 && f[3] >= f[0]), JSON.stringify(sizes) + ' KB por captura'); await q.context().close();
  check('Salto directo a Studio: el título se ve', await j.evaluate(() => !document.querySelector('#studio h3').classList.contains('wait'))); await j.context().close();
  // the courier must stay on screen all the way down a phone
  const c = await page(b, { viewport: { width: 390, height: 844 } }); await c.waitForSelector('.flight', { state: 'attached' }); await c.waitForTimeout(500);
  const out = await c.evaluate(async () => { const o = [], g = CanvasRenderingContext2D.prototype, d = g.drawImage; let last = null; g.drawImage = function (i, ...a) { if (this.canvas.className === 'flight') { const m = this.getTransform(), k = this.canvas.width / innerWidth, top = this.canvas.getBoundingClientRect().top; last = [m.e / k, m.f / k + top, a[2] * 0.42]; } return d.call(this, i, ...a); };
    const end = document.documentElement.scrollHeight - innerHeight; for (let y = 700; y <= end; y += 260) { scrollTo(0, y); await new Promise((f) => setTimeout(f, 420)); if (last && (last[0] - last[2] < -3 || last[0] + last[2] > innerWidth + 3 || last[1] < 0 || last[1] > innerHeight)) o.push([y, ...last.map(Math.round)].join('/')); } return o; });
  const cut = await c.evaluate(async () => { const bad = [], end = document.documentElement.scrollHeight - innerHeight; for (let y = 1100; y < end - 300; y += 330) { scrollTo(0, y); await new Promise((f) => setTimeout(f, 600)); const f = document.querySelector('.flight'), k = f.width / innerWidth, d = f.getContext('2d').getImageData(0, Math.round((2 - f.getBoundingClientRect().top) * k), f.width, 6).data; let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 120 && d[i] > 180 && d[i + 1] < 130) red++; if (!red) bad.push(y); } return bad; });
  check('La línea llega sin cortes desde arriba', cut.length === 0, cut.join(', '));
  check('Móvil: la nave nunca sale de la pantalla', out.length === 0, out.join(' ')); await c.context().close();
  const r = await page(b, { reducedMotion: 'reduce' }); await r.waitForTimeout(700);
  check('Movimiento reducido: sin vuelo y todo visible', await r.evaluate(() => !document.querySelector('.flight, .wait'))); await r.context().close();
  const o = await page(b, {}, '?graphics=off'); await o.waitForTimeout(700);
  check('Still: sin vuelo y todo visible', await o.evaluate(() => !document.querySelector('.flight, .wait')));
  await b.close();
}

async function scene() { // needs the GPU: one page at a time so timings mean something
  const b = await open(gpu);
  let t = Date.now(); let p = await page(b); await ready(p); const boot = Date.now() - t;
  const f0 = +(await data(p)).frames, t0 = Date.now(); await p.waitForTimeout(14000);
  const d = await data(p), fps = (d.frames - f0) / ((Date.now() - t0) / 1000);
  check('Auto a 1440×900 en este equipo', fps > 24, `${fps.toFixed(0)} fps, nivel ${d.tier}, ${d.pixels}, listo en ${boot} ms`);
  check('Sin errores en consola con la escena', p.errors.length === 0, p.errors.join(' | '));
  await p.evaluate(() => scrollTo(0, 2400)); await p.waitForTimeout(700);
  const a1 = await data(p); await p.waitForTimeout(700); const a2 = await data(p);
  check('Fuera de pantalla deja de dibujar', a1.running === 'false' && a1.frames === a2.frames);
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(900);
  check('Al volver arriba se reanuda', (await data(p)).running === 'true');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(300); const h1 = await data(p); await p.waitForTimeout(700); const h2 = await data(p);
  check('Pestaña oculta: render en pausa', h1.running === 'false' && h1.frames === h2.frames);
  await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await p.selectOption('#graphics', 'off'); await p.waitForTimeout(400);
  check('Opción Still congela la escena', (await data(p)).running === 'false');
  await p.selectOption('#graphics', 'low'); await p.waitForTimeout(900);
  check('Cambio manual de nivel', (await data(p)).tier === 'low' && (await data(p)).running === 'true');
  await p.evaluate(() => { const c = document.getElementById('painting'), e = c.getContext('webgl2').getExtension('WEBGL_lose_context'); e.loseContext(); setTimeout(() => e.restoreContext(), 400); });
  await p.waitForTimeout(3500);
  check('Se recupera si el navegador pierde la GPU', (await data(p)).running === 'true' && await p.locator('#painting.ready').count() === 1);
  await p.context().close();
  p = await page(b, { reducedMotion: 'reduce' }); await ready(p); await p.waitForTimeout(400);
  const r1 = await data(p); await p.waitForTimeout(900); const r2 = await data(p);
  check('Movimiento reducido: imagen fija', r1.frames === r2.frames && r1.running === 'false', `${r1.frames} cuadros dibujados`);
  await p.context().close();
  p = await page(b, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); await ready(p);
  const g0 = +(await data(p)).frames; await p.waitForTimeout(5000); const m = await data(p);
  const [mw, mh] = m.pixels.split('x').map(Number);
  check('Móvil 390×844 @3x: resolución limitada', mw * mh <= 1.6e6, `${m.pixels}, nivel ${m.tier}, ${((m.frames - g0) / 5).toFixed(0)} fps`);
  await b.close();
}
const only = process.argv[2];
const parts = { plain, moving, scene };
await Promise.all(Object.keys(parts).filter((k) => !only || k === only).map((k) => parts[k]()));
console.log(`\n${results.filter(Boolean).length} de ${results.length} pruebas pasan`);
process.exit(results.every(Boolean) ? 0 : 1);
