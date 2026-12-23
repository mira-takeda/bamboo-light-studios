/* The sound of the clearing, synthesized on the spot: wind, fine rain, drops from
   the canopy, culms knocking together, and the low hum of the light. No recordings. */
export class Ambience {
  constructor() {
    const c = this.c = new (window.AudioContext || window.webkitAudioContext)();
    this.on = false; this.timers = [];
    this.out = c.createGain(); this.out.gain.value = 0;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 5;
    this.out.connect(limit).connect(c.destination);
    this.room = c.createConvolver(); this.room.buffer = this.impulse(3.4);
    const wet = c.createGain(); wet.gain.value = 0.55; this.room.connect(wet).connect(this.out);
    this.noise = this.pink(11);
    this.wind(210, 0.55, 0.34, 0.043, -0.35); this.wind(430, 0.8, 0.13, 0.071, 0.4);
    this.leaves(); this.rain(); this.hum();
  }
  pink(sec) {
    const { c } = this, n = c.sampleRate * sec, x = c.sampleRate, b = c.createBuffer(2, n, x);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), raw = new Float32Array(n + x);
      let a0 = 0, a1 = 0, a2 = 0;
      for (let i = 0; i < raw.length; i++) { const w = Math.random() * 2 - 1; a0 = .99765 * a0 + w * .099046; a1 = .963 * a1 + w * .2965164; a2 = .57 * a2 + w * 1.0526913; raw[i] = (a0 + a1 + a2 + w * .1848) * .16; }
      for (let i = 0; i < n; i++) { const k = i < x ? i / x : 1; d[i] = raw[i] * Math.sqrt(k) + (i < x ? raw[n + i] * Math.sqrt(1 - k) : 0); } // seamless loop
    }
    return b;
  }
  impulse(sec) {
    const { c } = this, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.45 * t); d[i] = lp * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1); } }
    return b;
  }
  source() { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(0, Math.random() * 10); return s; }
  lfo(rate, depth, target) { const o = this.c.createOscillator(), g = this.c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(target); o.start(); }
  chain(...n) { n.reduce((a, b) => (a.connect(b), b)); return n[n.length - 1]; }
  filter(type, f, q = 0.7) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  gain(v) { const g = this.c.createGain(); g.gain.value = v; return g; }
  pan(v) { const p = this.c.createStereoPanner(); p.pan.value = v; return p; }
  wind(f, q, level, rate, pan) { const b = this.filter('bandpass', f, q), g = this.gain(level); this.lfo(rate, f * 0.42, b.frequency); this.lfo(rate * 0.61, level * 0.55, g.gain); this.chain(this.source(), b, g, this.pan(pan), this.out); }
  leaves() { const g = this.gain(0.030); this.lfo(0.052, 0.022, g.gain); this.lfo(0.31, 0.007, g.gain); this.chain(this.source(), this.filter('highpass', 2600), this.filter('lowpass', 7200), g, this.out); }
  rain() { this.chain(this.source(), this.filter('highpass', 1100), this.filter('peaking', 5200, 0.6), this.gain(0.026), this.out); }
  hum() {
    const g = this.gain(0.050); this.lfo(0.067, 0.020, g.gain); g.connect(this.out); g.connect(this.room);
    for (const [f, a, p] of [[55, .9, 0], [82.5, .5, -.3], [110.3, .34, .3], [164.6, .16, -.5], [247.2, .055, .5], [329.9, .028, 0]]) {
      const o = this.c.createOscillator(); o.frequency.value = f; this.lfo(0.03 + Math.random() * 0.07, f * 0.0022, o.frequency); this.chain(o, this.gain(a), this.pan(p), g); o.start();
    }
  }
  drop() {
    const { c } = this, t = c.currentTime + 0.02, o = c.createOscillator(), g = c.createGain(), f = 620 + Math.random() * 1500, v = 0.010 + Math.random() ** 2 * 0.042;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1.25 + Math.random() * 0.5), t + 0.05);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09 + Math.random() * 0.08);
    const p = this.pan(Math.random() * 1.6 - 0.8); this.chain(o, g, p); p.connect(this.out); p.connect(this.room); o.start(t); o.stop(t + 0.25);
  }
  knock() {
    const { c } = this, p = this.pan(Math.random() * 1.6 - 0.8); p.connect(this.room); const dry = this.gain(0.3); p.connect(dry).connect(this.out);
    let t = c.currentTime + 0.03; const base = 190 + Math.random() * 170, hits = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < hits; i++) {
      for (const [m, a, d] of [[1, 1, .16], [2.62, .5, .075], [4.9, .22, .035]]) {
        const o = c.createOscillator(), g = c.createGain(); o.frequency.value = base * m;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.055 * a / (i + 1), t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(p); o.start(t); o.stop(t + d + 0.05);
      }
      t += 0.11 + Math.random() * 0.22;
    }
  }
  every(min, max, fn) { let id = 0; const go = () => { id = setTimeout(() => { fn.call(this); go(); }, (min + Math.random() * (max - min)) * 1000); }; go(); this.timers.push(() => clearTimeout(id)); }
  start() { if (this.timers.length) return; this.every(0.12, 0.9, this.drop); this.every(7, 19, this.knock); }
  stop() { this.timers.forEach((f) => f()); this.timers = []; }
  ramp(v, s) { const g = this.out.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + s); }
  async set(on) {
    this.on = on; clearTimeout(this.sleep);
    document.documentElement.dataset.sound = on ? 'on' : 'off';
    if (on) { await this.c.resume(); if (!this.on) return; this.ramp(0.9, 2.5); this.start(); }
    else { this.ramp(0, 0.7); this.stop(); this.sleep = setTimeout(() => { if (!this.on) this.c.suspend(); }, 900); }
  }
  hush(hidden) { if (!this.on) return; if (hidden) { this.stop(); this.c.suspend(); } else { this.c.resume(); this.start(); } }
}
