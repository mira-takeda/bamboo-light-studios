/* What happens between one section and the next. A small courier crosses the page trailing one
   unbroken red line, and each drawing is inked and then painted as you arrive.
   It only follows the scroll, never moves it, and nothing here is needed to read the page. */
import courierURL from './courier.webp';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const top = (e) => e.getBoundingClientRect().top + scrollY, bottom = (e) => e.getBoundingClientRect().bottom + scrollY;
const $ = (s) => document.querySelector(s);

/* ---------- the flight ---------- */
class Flight {
  constructor() {
    this.c = document.createElement('canvas'); this.c.className = 'flight'; this.c.setAttribute('aria-hidden', 'true'); this.g = this.c.getContext('2d');
    this.ship = new Image(); this.ship.src = courierURL; this.ship.onload = () => this.wake();
    this.at = -1; this.angle = null; this.dir = 1; this.raf = 0; this.on = false;
    this.wake = this.wake.bind(this); this.frame = this.frame.bind(this);
    this.sizes = new ResizeObserver(() => { clearTimeout(this.wait); this.wait = setTimeout(() => { if (this.on) { this.plan(); this.wake(); } }, 120); });
  }
  start() { if (this.on) return; this.on = true; document.body.prepend(this.c); document.documentElement.classList.add('flying'); this.plan(); this.sizes.observe(document.body); addEventListener('scroll', this.wake, { passive: true }); this.wake(); }
  stop() { if (!this.on) return; this.on = false; this.c.remove(); document.documentElement.classList.remove('flying'); this.sizes.disconnect(); removeEventListener('scroll', this.wake); cancelAnimationFrame(this.raf); this.raf = 0; }

  /* Lay the route through the empty spaces: down the outer margins, across the gaps */
  plan() {
    const W = this.w = document.documentElement.clientWidth, H = this.h = innerHeight, wide = W > 800 && W > H, end = this.end = Math.max(1, document.documentElement.scrollHeight - H);
    this.size = wide ? clamp(W * 0.062, 70, 118) : 58;
    const L = wide ? W * 0.027 : -50, R = wide ? W * 0.973 : W + 50, off = 160;
    const inside = (e) => Math.max(...[...e.children].map(bottom)), knots = [];
    const files = ['tiny-learner', 'continuum', 'minimal-intelligence', 'labyraze'].map((i) => document.getElementById(i)), blue = $('.blueprint'), aula = $('#aula-semilla'), hs = $('#studio h2');
    const between = (a, b) => { const y0 = inside(a), y1 = top(b); return [(y0 + y1) / 2, Math.max(20, (y1 - y0) / 2)]; };
    const legs = [];
    legs.push({ y: bottom($('.hero')) + 46, g: 60, a: W * 0.70, b: R, first: true });
    legs.push({ y: between(files[0], files[1].querySelector('h3')), a: R, b: L, loop: 0.55 });
    legs.push({ y: between(files[1], files[2].querySelector('h3')), a: L, b: R });
    legs.push({ y: between(files[2], $('#projects h2')), a: R, b: L, loop: 0.42 });
    { const y0 = inside(files[3]), y1 = top(blue) - 66; legs.push({ y: [(y0 + y1) / 2, Math.max(20, (y1 - y0) / 2)], a: L, b: W + off }); }
    { const y0 = bottom(blue) + 66, y1 = top(aula.querySelector('h3')); legs.push({ y: [(y0 + y1) / 2, Math.max(20, (y1 - y0) / 2)], a: -off, b: R, loop: 0.40 }); }
    legs.push({ y: between(aula, hs), a: R, b: L });
    legs.forEach((l) => { if (Array.isArray(l.y)) [l.y, l.g] = l.y; });

    let len = 0; const pts = []; // sampled route: x, y, distance
    const add = (list) => { for (const [x, y] of list) { const q = pts[pts.length - 1]; if (q) len += Math.hypot(x - q[0], y - q[1]); pts.push([x, y, len]); } return len; };
    const curve = (k) => { // centripetal spline: no kinks where the stops are unevenly spaced
      const out = [], step = (p, q) => Math.max(0.001, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
      for (let i = 1; i < k.length - 2; i++) {
        const [a, b, c, d] = [k[i - 1], k[i], k[i + 1], k[i + 2]], t1 = step(a, b), t2 = t1 + step(b, c), t3 = t2 + step(c, d), n = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 9));
        for (let j = 0; j < n; j++) { const t = mix(t1, t2, j / n), f = (m) => { const A = mix(a[m], b[m], t / t1), B = mix(b[m], c[m], (t - t1) / (t2 - t1)), C = mix(c[m], d[m], (t - t2) / (t3 - t2)); return mix(mix(A, B, t / t2), mix(B, C, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)); }; out.push([f(0), f(1)]); }
      }
      return out;
    };
    const knot = (s, d) => knots.push([Math.max(s, knots.length ? knots[knots.length - 1][0] + 1 : 0), d]);
    legs.forEach((l, i) => {
      const { y, a, b } = l, g = Math.min(l.g, 120), d = Math.sign(b - a), span = Math.abs(b - a), bend = Math.min(70, span * 0.12);
      const k = l.first ? [[a, y - 150], [a, y - 110], [a + 26, y - 34]] : [[a, y - g * 3], [a, y - g * 1.15], [a + d * bend * 0.35, y - g * 0.38]];
      if (!l.first) k.push([a + d * bend * 1.5, y + g * 0.10], [a + d * span * 0.27, y - g * 0.12]);
      if (l.loop && wide) { const r = Math.min(g * 0.46, 58), cx = a + d * span * l.loop; k.push([cx - d * r * 1.6, y + r * 0.82]); for (let j = 0; j <= 8; j++) { const t = j / 8 * 6.283; k.push([cx + d * (r * Math.sin(t) + j * r * 0.10), y + r * Math.cos(t)]); } k.push([cx + d * r * 2.6, y + r * 0.72]); }
      k.push([a + d * span * 0.72, y + g * 0.10], [b - d * bend * 1.4, y - g * 0.08], [b - d * bend * 0.3, y + g * 0.42], [b, y + g * 1.2], [b, y + g * 3]);
      const list = curve(k); add([list[0]]); knot(l.first ? H * 0.04 : y - H * 0.80, len); knot(y - H * (l.first ? 0.42 : 0.34), add(list));
      if (i === 4) { this.jump = len; const nx = legs[5]; add([[W + off, nx.y - nx.g * 3], [-off, nx.y - nx.g * 3]]); } // unseen, behind the blueprint
    });
    { // the line ends as the underline of the address
      const m = $('.mail'), r = document.createRange(); r.selectNodeContents(m); const q = [...r.getClientRects()].filter((x) => x.width > 4).pop(), y = q.bottom + scrollY + 6, x0 = q.left, room = q.right + this.size * 1.3 < W, x1 = room ? q.right + this.size * 0.75 : W - this.size * 0.75, y1 = room ? y : y + this.size * 0.78, a = pts[pts.length - 1][0];
      const list = curve([[a, y - 260], [a, y - 170], [a, y - 62], [a + (x0 - a) * 0.40, y - 9], [x0 + 12, y], [mix(x0, x1, 0.5), y + 2], ...(room ? [] : [[mix(x0, x1, 0.82), y + 6]]), [x1, y1], [x1 + 60, room ? y - 3 : y1 + 6]]);
      knot(Math.max(end - H * 0.42, knots[knots.length - 1][0] + H * 0.12), add([list[0]])); knot(Math.max(end - 24, knots[knots.length - 1][0]), add(list));
      if (knots[knots.length - 1][0] > end) { const s = (end - 4) / knots[knots.length - 1][0]; knots.forEach((n) => { n[0] *= s; }); }
    }
    this.pts = pts; this.knots = knots; this.len = len;
    this.dpr = Math.min(devicePixelRatio || 1, 1.5); this.ch = Math.min(Math.round(H * 2.2), document.documentElement.scrollHeight); this.y0 = null;
    this.c.width = Math.round(W * this.dpr); this.c.height = Math.round(this.ch * this.dpr); this.c.style.width = W + 'px'; this.c.style.height = this.ch + 'px';
  }
  target() { const k = this.knots, s = scrollY; if (s <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (s <= k[i][0]) return mix(k[i - 1][1], k[i][1], (s - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return this.len; }
  index(d) { let a = 0, b = this.pts.length - 1; while (a < b) { const m = (a + b) >> 1; this.pts[m][2] < d ? a = m + 1 : b = m; } return Math.max(1, a); }
  point(d) { const i = this.index(d), [a, b] = [this.pts[i - 1], this.pts[i]], t = clamp((d - a[2]) / Math.max(0.001, b[2] - a[2])); return [mix(a[0], b[0], t), mix(a[1], b[1], t), i]; }
  wake() { if (!this.raf && this.on) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } }
  frame(now) {
    const dt = Math.min(60, now - this.last || 16) / 1000; this.last = now;
    const goal = this.target(), gap = goal - (this.at < 0 ? goal : this.at);
    if (this.at < 0 || Math.abs(gap) > this.h * 5) this.at = goal; else this.at += gap * (1 - Math.exp(-dt * 7.5));
    if (Math.abs(gap) > 1.5) this.dir = Math.sign(gap);
    const [x, y] = this.point(this.at), a = this.point(Math.max(0, this.at - 9)), b = this.point(Math.min(this.len, this.at + 9));
    const want = Math.atan2((b[1] - a[1]) * this.dir, (b[0] - a[0]) * this.dir); let turn = 0;
    if (this.angle === null) this.angle = want; else { turn = Math.atan2(Math.sin(want - this.angle), Math.cos(want - this.angle)); this.angle += turn * (1 - Math.exp(-dt * 13)); }
    this.draw(x, y, turn);
    this.raf = Math.abs(gap) > 0.4 || Math.abs(turn) > 0.01 ? requestAnimationFrame(this.frame) : 0;
  }
  draw(x, y, turn) {
    const { g, dpr, ch, h } = this, view = scrollY;
    // the sheet is attached to the page, so the line scrolls exactly with the text; it is re-laid only now and then
    if (this.y0 === null || view < this.y0 + 10 || view + h > this.y0 + ch - 10) { this.y0 = Math.round(clamp(view - (ch - h) / 2, 0, Math.max(0, this.end + h - ch - 2))); this.c.style.top = this.y0 + 'px'; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, this.w, ch); g.translate(0, -this.y0); g.lineJoin = g.lineCap = 'round';
    const lo = this.y0 - 40, hi = this.y0 + ch + 40, tip = this.index(this.at), path = (from, ox, oy) => { g.beginPath(); let pen = false; for (let i = from; i < tip; i++) { const p = this.pts[i]; if (p[1] < lo || p[1] > hi || (p[0] < -80 && this.pts[i + 1]?.[0] < -80)) { pen = false; continue; } pen ? g.lineTo(p[0] + ox, p[1] + oy) : g.moveTo(p[0] + ox, p[1] + oy); pen = true; } if (pen) g.lineTo(x + ox, y + oy); g.stroke(); };
    g.strokeStyle = '#dc4a2b'; g.globalAlpha = 0.13; g.lineWidth = 8; path(0, 1, 2);
    g.globalAlpha = 0.88; g.lineWidth = 2.3; path(0, 0, 0);
    g.globalAlpha = 0.5; g.lineWidth = 0.9; g.setLineDash([90, 26, 210, 48, 34, 60]); path(0, 2.6, 2.2); g.setLineDash([]);
    // vapour from the wing tips, thinning out behind
    g.strokeStyle = '#7f9fb0'; g.lineWidth = 1.5;
    for (const s of [-1, 1]) { let q = null; for (let i = Math.max(1, tip - 34); i < tip; i++) { const p = this.pts[i], o = this.pts[i - 1], l = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1, w = this.size * 0.36 * s, v = [p[0] - (p[1] - o[1]) / l * w, p[1] + (p[0] - o[0]) / l * w]; if (q && l < 60) { g.globalAlpha = 0.5 * (1 - (tip - i) / 34); g.beginPath(); g.moveTo(...q); g.lineTo(...v); g.stroke(); } q = v; } }
    g.globalAlpha = 1;
    if (this.ship.complete && this.ship.naturalWidth) { g.translate(x, y); g.rotate(this.angle); g.scale(1, 1 - Math.min(0.5, Math.abs(turn) * 1.6)); const s = this.size, r = this.ship.naturalHeight / this.ship.naturalWidth; g.drawImage(this.ship, -s / 2, -s * r / 2, s, s * r); }
  }
}

/* ---------- drawings that are made as you arrive ---------- */
function field(w, h, seed) { // soft noise, enough to make water look like water
  const v = (n, s) => { const t = new Float32Array((n + 2) * (n + 2)).map((_, i) => { const x = Math.sin((i + 1) * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }); return (x, y) => { const a = x * n, b = y * n, i = Math.floor(a), j = Math.floor(b), f = (k) => k * k * (3 - 2 * k), p = f(a - i), q = f(b - j), k = n + 2; return mix(mix(t[i + j * k], t[i + 1 + j * k], p), mix(t[i + (j + 1) * k], t[i + 1 + (j + 1) * k], p), q); }; };
  const A = v(4, seed), B = v(11, seed + 3), C = v(31, seed + 7), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x + y * w] = A(x / w, y / h) * 0.55 + B(x / w, y / h) * 0.3 + C(x / w, y / h) * 0.15; return o;
}
const inks = new Map();
function fetchAhead(img) { // one screen before it is needed
  img.loading = 'eager'; if (img.classList.contains('plan') || inks.has(img)) return;
  const i = new Image(); i.src = img.src.replace('.webp', '-ink.webp'); inks.set(img, i);
}
async function make(img, seed) {
  fetchAhead(img);
  const lines = img.classList.contains('plan'), ink = lines ? img : inks.get(img);
  // on a slow connection the drawing simply appears when it arrives
  await Promise.race([Promise.all([img.decode(), ink.decode()]), new Promise((_, no) => setTimeout(() => no(new Error('late')), 1500))]);
  const box = img.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(Math.min(box.width * k, img.naturalWidth)), H = Math.round(W * img.naturalHeight / img.naturalWidth);
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, c = sheet(W, H), g = c.getContext('2d'), layer = sheet(W, H), lg = layer.getContext('2d');
  c.className = lines ? 'plan' : 'plate'; c.setAttribute('aria-hidden', 'true');
  const mw = 150, mh = Math.round(150 * H / W), m = sheet(mw, mh), mg = m.getContext('2d'), data = mg.createImageData(mw, mh), n = field(mw, mh, seed);
  const lay = (src, alpha) => { for (let i = 0; i < n.length; i++) data.data[i * 4 + 3] = 255 * alpha(i % mw / mw, Math.floor(i / mw) / mh, n[i]); mg.putImageData(data, 0, 0); lg.globalCompositeOperation = 'copy'; lg.drawImage(src, 0, 0, W, H); lg.globalCompositeOperation = 'destination-in'; lg.imageSmoothingQuality = 'high'; lg.drawImage(m, 0, 0, W, H); g.drawImage(layer, 0, 0); };
  const order = (x, y, v) => Math.hypot((x - 0.5) * 1.1, y - 0.52) * 0.85 + v * 0.75; // from the middle outwards
  const paint = (t) => {
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const a = lines ? t : t / 0.52, b = (t - 0.30) / 0.70;
    lay(ink, (x, y, v) => smooth(0, 0.14, a * 1.62 + 0.20 - x * 0.75 - v * 0.75));
    if (!lines && b > 0) { lay(img, (x, y, v) => smooth(0, 0.10, b * 1.38 - order(x, y, v) + 0.02)); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.45; lay(img, (x, y, v) => { const f = smooth(0, 0.10, b * 1.38 - order(x, y, v) + 0.02); return f * (1 - smooth(0.05, 0.26, b * 1.38 - order(x, y, v))); }); g.globalAlpha = 1; }
  };
  paint(0); img.after(c); img.classList.add('under'); img.classList.remove('wait'); // now being drawn
  const span = lines ? 1900 : 2300; let t0 = 0, last = -99;
  await new Promise((done) => { const f = (now) => { t0 ||= now; const t = (now - t0) / span; if (t >= 1 || !c.isConnected) return done(); if (now - last > 38) { last = now; paint(t); } requestAnimationFrame(f); }; requestAnimationFrame(f); });
  img.classList.remove('under'); c.remove();
}

let flight = null, watch = null;
export function setMotion(on) {
  document.documentElement.classList.toggle('motion', on);
  if (!on) { flight?.stop(); watch?.forEach((w) => w.disconnect()); watch = null; document.querySelectorAll('.wait, .under').forEach((e) => e.classList.remove('wait', 'under')); document.querySelectorAll('canvas.plate, canvas.plan').forEach((c) => c.remove()); return; }
  (flight ||= new Flight()).start();
  if (watch) return;
  // headings are watched through their article: a clipped element does not count as visible
  const arrive = (t) => { if (t.tagName === 'IMG') make(t, seed++).catch(() => t.classList.remove('wait', 'under')); else t.querySelectorAll('h3.wait, .opening.wait').forEach((h) => h.classList.remove('wait')); };
  let seed = 1;
  watch = [new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { watch?.[0].unobserve(e.target); arrive(e.target); } }), { threshold: 0.28 }), new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { watch?.[1].unobserve(e.target); arrive(e.target); } }), { rootMargin: '0px 0px -14% 0px' }), new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { watch?.[2].unobserve(e.target); fetchAhead(e.target); } }), { rootMargin: '120% 0px' })];
  // only what has not been seen yet waits for its turn
  document.querySelectorAll('.plate, .plan, .file h3, .opening').forEach((e) => { if (e.done) return; e.done = true; if (e.getBoundingClientRect().top > innerHeight * 0.9) { e.classList.add('wait'); if (e.tagName === 'IMG') watch[2].observe(e); watch[e.tagName === 'IMG' ? 0 : 1].observe(e.tagName === 'IMG' ? e : e.parentElement); } });
}
