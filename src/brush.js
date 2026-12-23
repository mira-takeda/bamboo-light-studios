/* Ink strokes generated as vector paths: dry, tapering, never the same twice on the page. */
function rand(seed) { let s = seed; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296; }
const NS = 'http://www.w3.org/2000/svg';
const svg = (w, h, d, cls) => {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'currentColor');
  s.append(p); return s;
};

export function stroke(seed) {
  const r = rand(seed); let d = '';
  for (let i = 0; i < 26; i++) {              // each bristle lifts off at its own point
    const y = 3 + (i / 26) * 20 + r(), x0 = r() * 14, x1 = 1000 - Math.pow(r(), 1.6) * 720;
    const t = 0.35 + r() * 0.9, bow = (r() - 0.5) * 3;
    d += `M${x0.toFixed(1)} ${y.toFixed(1)}Q${((x0 + x1) / 2).toFixed(0)} ${(y - t + bow).toFixed(1)} ${x1.toFixed(0)} ${y.toFixed(1)}Q${((x0 + x1) / 2).toFixed(0)} ${(y + t + bow).toFixed(1)} ${x0.toFixed(1)} ${(y + t).toFixed(1)}Z`;
  }
  return svg(1000, 26, d, 'stroke');
}

export function raggedEdge(seed) {
  const r = rand(seed); let d = 'M-20 72V42', x = -20, y = 42;
  while (x < 1600) { x += 5 + r() * 26; y += (34 + Math.sin(x * 0.006 + seed) * 18 - y) * 0.25 + (r() - 0.5) * 13; d += `L${x.toFixed(0)} ${Math.min(70, y).toFixed(1)}`; }
  d += 'L1640 40V72Z';
  for (let i = 0; i < 46; i++) {              // streaks and drops above the edge
    const a = r() * 1600, b = 4 + r() * 32, w = 30 + r() * 210, t = 0.4 + r() * 1.5;
    d += i % 4 ? `M${a.toFixed(0)} ${b.toFixed(1)}l${w.toFixed(0)} ${(r() * 3 - 1.5).toFixed(1)}l${(-w * 0.4).toFixed(0)} ${t.toFixed(1)}Z` : `M${a.toFixed(0)} ${b.toFixed(1)}m${-t * 2} 0a${t * 2} ${t * 2} 0 1 0 ${t * 4} 0a${t * 2} ${t * 2} 0 1 0 ${-t * 4} 0`;
  }
  return svg(1600, 72, d);
}

export function dress() {
  document.querySelectorAll('.file + .file').forEach((f, i) => f.before(stroke(11 + i * 7)));
  document.querySelectorAll('.blueprint').forEach((m) => { m.prepend(raggedEdge(5)); m.append(raggedEdge(9)); });
}
