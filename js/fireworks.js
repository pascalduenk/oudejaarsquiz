// Vuurwerk op canvas. Kleur en vorm horen bij een team.
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
export class Fireworks {
  constructor(canvas, { max = 3200 } = {}) {
    this.c = canvas; this.x = canvas.getContext('2d'); this.p = []; this.r = []; this.max = max; this.flash = []; this.running = false; this.show = null;
    const fit = () => { const b = canvas.getBoundingClientRect(); canvas.width = Math.max(1, Math.round(b.width)); canvas.height = Math.max(1, Math.round(b.height)); };
    new ResizeObserver(fit).observe(canvas); fit();
  }
  get w() { return this.c.width; } get h() { return this.c.height; }
  start() { if (!this.running) { this.running = true; this.t = performance.now(); requestAnimationFrame(n => this.loop(n)); } }
  launch({ x = rnd(0.12, 0.88), y = rnd(0.12, 0.42), from = 1, fromX, color = '#FFB71B', effect = 'pioen', size = 1, delay = 0, onBurst } = {}) {
    if (document.hidden) { onBurst?.(); return; }
    setTimeout(() => { const T = rnd(0.75, 1.05); this.r.push({ x: (fromX ?? x + rnd(-0.03, 0.03)) * this.w, y: from * this.h, sx: (fromX ?? x) * this.w, sy: from * this.h, tx: x * this.w, ty: y * this.h, t: 0, T, color, effect, size, onBurst }); this.start(); }, delay);
  }
  burst(x, y, color, effect = 'pioen', size = 1) {
    const S = this.h * 0.36 * size, add = (a, v, o = {}) => { if (this.p.length < this.max) this.p.push({ x, y, vx: Math.cos(a) * v * S, vy: Math.sin(a) * v * S, l: 0, m: rnd(1.1, 1.7), c: color, s: 2.1 * size ** 0.5, d: 1.9, g: 0.16 * S, k: 0.055, tw: Math.random() < 0.35, ...o }); };
    this.flash.push({ x, y, c: color, l: 0, r: S * 0.9 });
    const pt = (px, py, o) => add(Math.atan2(py, px), Math.hypot(px, py), o);
    if (effect === 'ring') { const k = rnd(0.35, 0.75), rot = rnd(0, TAU); for (let i = 0; i < 90; i++) { const a = i / 90 * TAU, px = Math.cos(a), py = Math.sin(a) * k; pt((px * Math.cos(rot) - py * Math.sin(rot)) * 1.5, (px * Math.sin(rot) + py * Math.cos(rot)) * 1.5); } for (let i = 0; i < 40; i++) add(rnd(0, TAU), rnd(0, 0.5), { c: '#FFF1D0' }); }
    else if (effect === 'hart') { for (let i = 0; i < 110; i++) { const a = i / 110 * TAU; pt(16 * Math.sin(a) ** 3 / 11.5, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 11.5, { g: 0.06 * S, m: rnd(1.4, 1.7) }); } }
    else if (effect === 'ster') { for (let i = 0; i < 120; i++) { const u = i / 120 * 10, k = Math.floor(u), f = u - k, P = n => { const a = n / 10 * TAU - TAU / 4, R = n % 2 ? 0.62 : 1.6; return [Math.cos(a) * R, Math.sin(a) * R]; }, A = P(k), B = P(k + 1); pt(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, { g: 0.06 * S, m: rnd(1.4, 1.7) }); } }
    else if (effect === 'palm') { for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + rnd(-0.1, 0.1); for (let j = 0; j < 9; j++) add(a, 1.5 - j * 0.07, { g: 0.42 * S, m: 1.9, s: 3.4 * size ** 0.5, c: j < 2 ? '#FFF1D0' : color, k: 0.09 }); } }
    else if (effect === 'treurwilg') { for (let i = 0; i < 150; i++) add(rnd(0, TAU), rnd(0.35, 1.25), { g: 0.36 * S, m: rnd(2, 2.9), d: 2.3, k: 0.13, c: i % 3 ? color : '#FFD98A' }); }
    else { for (let i = 0; i < 170; i++) add(rnd(0, TAU), Math.sqrt(Math.random()) * 1.45, { c: i % 7 === 0 ? '#FFF1D0' : color }); }
    this.start();
  }
  sparks(x, y, n = 3, color = '#FFD23F') { for (let i = 0; i < n && this.p.length < this.max; i++) this.p.push({ x, y, vx: rnd(-190, 190), vy: rnd(-240, 90), l: 0, m: rnd(0.2, 0.55), c: Math.random() < 0.4 ? '#FFF1D0' : color, s: rnd(1.4, 2.8), d: 2.4, g: 420, k: 0.035 }); this.start(); }
  finale(on, colors) { clearInterval(this.show); this.show = null; if (on) { const E = ['pioen', 'ring', 'treurwilg', 'hart', 'ster', 'palm']; const f = () => this.launch({ color: colors[Math.floor(Math.random() * colors.length)], effect: E[Math.floor(Math.random() * 6)], size: rnd(0.7, 1.25) }); f(); f(); this.show = setInterval(f, 420); } }
  loop(now) {
    const dt = Math.min(0.05, (now - this.t) / 1000); this.t = now; const { x } = this;
    x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, this.w, this.h); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    this.r = this.r.filter(r => {
      r.t += dt / r.T; const e = 1 - (1 - Math.min(1, r.t)) ** 2, nx = r.sx + (r.tx - r.sx) * e, ny = r.sy + (r.ty - r.sy) * e;
      for (let i = 0; i < 2 && this.p.length < this.max; i++) this.p.push({ x: nx, y: ny, vx: rnd(-22, 22), vy: rnd(20, 90), l: 0, m: rnd(0.25, 0.6), c: '#FFCF7A', s: 1.8, d: 1, g: 60, k: 0.04 });
      r.x = nx; r.y = ny; if (r.t >= 1) { this.burst(nx, ny, r.color, r.effect, r.size); r.onBurst?.(); return false; } return true;
    });
    this.flash = this.flash.filter(f => { f.l += dt; const a = 1 - f.l / 0.32; if (a <= 0) return false; const g = x.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); g.addColorStop(0, f.c); g.addColorStop(1, 'transparent'); x.globalAlpha = a * 0.5; x.fillStyle = g; x.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); return true; });
    this.p = this.p.filter(p => {
      p.l += dt; if (p.l >= p.m) return false; const q = Math.exp(-p.d * dt); p.vx *= q; p.vy = p.vy * q + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const a = 1 - (p.l / p.m) ** 2; x.globalAlpha = p.tw && p.l > p.m * 0.5 ? a * (Math.random() < 0.5 ? 0.25 : 1) : a; x.strokeStyle = p.c; x.lineWidth = p.s; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * p.k, p.y - p.vy * p.k); x.stroke(); return p.y < this.h + 40;
    });
    x.globalAlpha = 1;
    if (this.p.length || this.r.length || this.flash.length) requestAnimationFrame(n => this.loop(n)); else { this.running = false; x.clearRect(0, 0, this.w, this.h); }
  }
}
