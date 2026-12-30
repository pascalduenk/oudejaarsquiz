// Muziekfragmenten en gemaakte geluidseffecten. Alles klinkt uit het quizmasterscherm op de laptop.
export class Sound {
  constructor() { this.els = new Map(); this.now = null; }
  unlock() {
    if (!this.ctx) {
      const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.sfxG = c.createGain(); this.musG = c.createGain(); this.an = c.createAnalyser(); this.an.fftSize = 128; this.an.smoothingTimeConstant = 0.72;
      this.sfxG.connect(c.destination); this.musG.connect(this.an); this.an.connect(c.destination); this.bins = new Uint8Array(64); this.volumes();
      const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  volumes(s) { if (s) this.set = s; if (this.ctx && this.set) { this.sfxG.gain.value = this.set.sfx ? this.set.sfxVol : 0; this.musG.gain.value = this.set.musicVol; } }
  load(id, blob) {
    if (this.els.has(id)) return this.els.get(id);
    const el = new Audio(URL.createObjectURL(blob)); el.preload = 'auto'; const o = { el }; this.els.set(id, o); return o;
  }
  drop(id) { const o = this.els.get(id); if (o) { o.el.pause(); URL.revokeObjectURL(o.el.src); this.els.delete(id); } }
  async play(id, blob, { start = 0, dur = 30, key, from } = {}) {
    this.unlock(); this.stop(0); const o = this.load(id, blob), { el } = o;
    if (!o.g) { o.g = this.ctx.createGain(); this.ctx.createMediaElementSource(el).connect(o.g); o.g.connect(this.musG); }
    clearTimeout(o.t); const t = this.ctx.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(0.0001, t); o.g.gain.linearRampToValueAtTime(1, t + 0.12);
    el.currentTime = from ?? start; await el.play(); this.now = { id, key, o, start, end: dur ? start + dur : null };
  }
  stop(fade = 0.7) {
    const n = this.now; if (!n) return; this.now = null; const { o } = n, t = this.ctx.currentTime;
    if (!fade) { o.el.pause(); return; } o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0.0001, t + fade); clearTimeout(o.t); o.t = setTimeout(() => { if (this.now?.o !== o) o.el.pause(); }, fade * 1000 + 40);
  }
  // Geeft true terug als het fragment net is afgelopen.
  tick() { const n = this.now; if (!n) return false; if (n.o.el.ended || (n.end && n.o.el.currentTime >= n.end)) { this.stop(n.o.el.ended ? 0 : 1.2); return true; } return false; }
  status() { const n = this.now; return n ? { key: n.key, pos: Math.max(0, n.o.el.currentTime - n.start), at: n.o.el.currentTime, dur: n.end ? n.end - n.start : null, len: n.o.el.duration || null } : null; }
  levels() { if (!this.now) return null; this.an.getByteFrequencyData(this.bins); const out = []; for (let i = 0; i < 24; i++) out.push(this.bins[Math.floor(1 + i ** 1.18)] || 0); return out; }

  tone(f, t0, len, { type = 'triangle', v = 0.25, to } = {}) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(this.sfxG); o.start(t); o.stop(t + len + 0.05); }
  hiss(t0, len, { f = 1200, q = 0.7, v = 0.3, type = 'lowpass', to } = {}) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + t0; s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(g); g.connect(this.sfxG); s.start(t, Math.random()); s.stop(t + len); }
  boom(t = 0, v = 1) { this.hiss(t, 1.1, { f: 900, to: 90, v: 0.55 * v }); this.tone(120, t, 0.6, { type: 'sine', v: 0.6 * v, to: 38 }); for (let i = 0; i < 7; i++) this.hiss(t + 0.25 + Math.random() * 0.6, 0.05, { type: 'highpass', f: 3500, v: 0.1 * v }); }
  whistle(t = 0, len = 0.8) { this.tone(700, t, len, { type: 'sine', v: 0.12, to: 2600 }); this.hiss(t, len, { type: 'bandpass', f: 1500, to: 4000, q: 2, v: 0.08 }); }
  fuse(on) {
    clearInterval(this.fuseT); this.fuseT = null; if (!on || !this.ctx) return;
    this.hiss(0, 0.35, { type: 'highpass', f: 2500, v: 0.3 });
    this.fuseT = setInterval(() => { for (let i = 0; i < 3; i++) this.hiss(Math.random() * 0.25, 0.05, { type: 'highpass', f: 3000 + Math.random() * 3000, v: 0.035 + Math.random() * 0.05 }); }, 250);
  }
  drum(len = 2.6) { const n = Math.round(len * 22); for (let i = 0; i < n; i++) { const t = i / 22; this.hiss(t, 0.07, { f: 420, v: 0.1 + 0.3 * (i / n) }); } }
  play1(name) {
    if (!this.ctx || !this.set?.sfx) return;
    switch (name) {
      case 'join': [523, 659, 784].forEach((f, i) => this.tone(f, i * 0.07, 0.22)); this.boom(0.25, 0.35); break;
      case 'in': this.tone(880, 0, 0.12, { v: 0.16 }); this.tone(1320, 0.07, 0.16, { v: 0.13 }); break;
      case 'allin': [659, 784, 988, 1318].forEach((f, i) => this.tone(f, i * 0.08, 0.25, { v: 0.18 })); break;
      case 'tick': this.tone(1000, 0, 0.07, { type: 'square', v: 0.08 }); break;
      case 'timeup': this.boom(0, 0.9); this.tone(196, 0.05, 0.7, { type: 'sawtooth', v: 0.12, to: 98 }); break;
      case 'vraag': this.whistle(0, 0.45); this.tone(988, 0.4, 0.3, { v: 0.16 }); break;
      case 'ronde': this.whistle(0, 0.8); this.boom(0.8); [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.95 + i * 0.11, 0.4, { type: 'sawtooth', v: 0.1 })); break;
      case 'antwoord': this.boom(0, 0.8); [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.12 + i * 0.03, 0.9, { v: 0.15 })); break;
      case 'stand': for (let i = 0; i < 4; i++) this.whistle(0.4 + i * 0.16, 0.9); break;
      case 'drum': this.drum(2.8); break;
      case 'plek': this.boom(0, 0.7); [440, 554, 659].forEach(f => this.tone(f, 0.05, 0.7, { v: 0.12 })); break;
      case 'winnaar': [523, 523, 523, 698, 880, 784, 698, 880, 1046].forEach((f, i) => { const t = [0, 0.15, 0.3, 0.45, 0.75, 1.0, 1.15, 1.3, 1.6][i]; this.tone(f, t, i === 8 ? 1.6 : 0.3, { type: 'sawtooth', v: 0.13 }); this.tone(f / 2, t, i === 8 ? 1.6 : 0.3, { type: 'square', v: 0.05 }); }); for (let i = 0; i < 9; i++) this.boom(0.3 + i * 0.45 + Math.random() * 0.2, 0.6); break;
      case 'joker': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, i * 0.06, 0.2, { type: 'square', v: 0.08 })); break;
    }
  }
}
