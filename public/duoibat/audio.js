// ĐUỔI BẮT — âm thanh tổng hợp bằng Web Audio, có hướng và khoảng cách: máy cưa, bước chân, cửa tủ, tim đập, dế kêu.
export class Sound {
  /** y = độ cao mặt sàn nơi phát ra tiếng, đặt trước khi gọi các hàm tiếng động bên dưới. */
  constructor() { this.ctx = null; this.vol = 0.8; this.y = 0; this.ear = 1.6; }
  /** Phải gọi sau một cú bấm của người chơi. */
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    this.out = c.createGain(); this.out.gain.value = this.vol;
    const comp = c.createDynamicsCompressor(); this.out.connect(comp); comp.connect(c.destination);
    const nb = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // gió đêm
    const w = this.loopNoise(), wf = c.createBiquadFilter(), wg = c.createGain(); wf.type = 'lowpass'; wf.frequency.value = 260; wg.gain.value = 0.1; w.connect(wf).connect(wg).connect(this.out);
    const lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = 0.11; lg.gain.value = 0.05; lf.connect(lg).connect(wg.gain); lf.start();
    this.makeEngine();
  }
  setVolume(v) { this.vol = v; if (this.out) this.out.gain.value = v; }
  loopNoise() { const s = this.ctx.createBufferSource(); s.buffer = this.nb; s.loop = true; s.start(0, Math.random()); return s; }
  panner(x, y, z, ref = 3, max = 40) {
    const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.refDistance = ref; p.maxDistance = max; p.rolloffFactor = 1;
    this.move(p, x, y, z); p.connect(this.out); return p;
  }
  move(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
  listen(cam, yaw) {
    this.ear = cam.y; if (!this.ctx) return; const l = this.ctx.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) { l.positionX.value = cam.x; l.positionY.value = cam.y; l.positionZ.value = cam.z; l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else { l.setPosition(cam.x, cam.y, cam.z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }
  makeEngine() {
    const c = this.ctx, e = this.eng = { p: this.panner(0, 1, 0, 2, 34), g: c.createGain(), o: [], f: c.createBiquadFilter() };
    e.g.gain.value = 0; e.f.type = 'lowpass'; e.f.frequency.value = 1500; e.f.connect(e.g).connect(e.p);
    [['sawtooth', 1, 0.3], ['square', 0.5, 0.22], ['sawtooth', 2.02, 0.13]].forEach(([t, k, v]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; o.frequency.value = 50 * k; g.gain.value = v; o.connect(g).connect(e.f); o.start(); e.o.push([o, k]); });
    const n = this.loopNoise(), nf = c.createBiquadFilter(), ng = c.createGain(); nf.type = 'bandpass'; nf.frequency.value = 2300; nf.Q.value = 0.8; ng.gain.value = 0.16; n.connect(nf).connect(ng).connect(e.f);
    const am = c.createOscillator(), ag = c.createGain(); am.type = 'square'; am.frequency.value = 27; ag.gain.value = 0.12; am.connect(ag).connect(ng.gain); am.start(); e.am = am;
  }
  /** Mỗi khung hình: on = máy đang nổ, rev 0..1 = đang rồ ga. */
  engine(on, x, z, rev, self, y = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime, e = this.eng;
    e.g.gain.setTargetAtTime(on ? (self ? 0.2 : this.far(y) ? 0.3 : 0.62) : 0, t, on ? 0.12 : 0.06);
    if (!on) return; this.move(e.p, x, y + 1.1, z);
    const f = 46 + rev * 70 + Math.sin(t * 7) * 2.5; for (const [o, k] of e.o) o.frequency.setTargetAtTime(f * k, t, 0.05);
    e.am.frequency.setTargetAtTime(24 + rev * 34, t, 0.05); e.f.frequency.setTargetAtTime(!self && this.far(y) ? 500 : 1300 + rev * 3200, t, 0.05);
  }
  tone(f0, f1, dur, vol, type = 'sine', dest, at = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(dest || this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(f, q, dur, vol, type = 'bandpass', dest, at = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl).connect(g).connect(dest || this.out); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  }
  /** Tiếng qua một lớp sàn thì nhỏ và đục hơn hẳn. */
  far(y) { return Math.abs(y + 1.6 - this.ear) > 2.4; }
  at(x, z, max = 26) {
    if (!this.ctx) return null; const p = this.panner(x, this.y + 1, z, 2, max); if (!this.far(this.y)) return p;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.connect(p); return f;
  }
  step(x, z, run, self) { if (!this.ctx) return; const d = self ? this.out : this.at(x, z, run ? 20 : 10), v = (run ? 0.3 : 0.16) * (self ? 0.45 : 1.3); this.noise(run ? 330 : 260, 1, 0.09, v, 'lowpass', d); this.noise(1900, 1.2, 0.05, v * 0.25, 'bandpass', d, 0.012); }
  splash(x, z, run, self) { if (!this.ctx) return; const d = self ? this.out : this.at(x, z, 22), v = (run ? 0.4 : 0.24) * (self ? 0.5 : 1.3); this.noise(700, 0.8, 0.2, v, 'bandpass', d); this.noise(2600, 0.9, 0.28, v * 0.5, 'bandpass', d, 0.05); this.tone(320, 140, 0.12, v * 0.35, 'sine', d, 0.08); }
  leaf(x, z, self) { if (!this.ctx) return; const d = self ? this.out : this.at(x, z, 14); this.noise(480, 1, 0.1, self ? 0.2 : 0.4, 'lowpass', d); this.tone(210, 150, 0.09, 0.12, 'sine', d); }
  door(x, z) { const d = this.at(x, z); this.tone(190, 330, 0.24, 0.13, 'sawtooth', d); this.noise(420, 1, 0.12, 0.5, 'lowpass', d, 0.24); }
  creak(x, z) { const d = this.at(x, z, 20); this.tone(240, 390, 0.4, 0.13, 'sawtooth', d); this.tone(400, 210, 0.35, 0.1, 'sawtooth', d, 0.45); }
  rustle(x, z) { const d = this.at(x, z, 22); for (let i = 0; i < 6; i++) this.noise(2200 + Math.random() * 2600, 0.8, 0.12, 0.32, 'bandpass', d, i * 0.07 + Math.random() * 0.03); }
  rattle(x, z) { const d = this.at(x, z); for (let i = 0; i < 5; i++) this.noise(600, 1.5, 0.07, 0.6, 'lowpass', d, i * 0.17); }
  pull(x, z) { const d = this.at(x, z, 40); for (let i = 0; i < 3; i++) { this.noise(900, 0.8, 0.28, 0.6, 'bandpass', d, i * 0.75); this.tone(50, 95, 0.3, 0.35, 'sawtooth', d, i * 0.75 + 0.05); } }
  scream(x, z) { const d = this.at(x, z, 60); this.tone(720, 1250, 0.18, 0.28, 'sawtooth', d); this.tone(1250, 380, 0.85, 0.28, 'sawtooth', d, 0.17); this.noise(1700, 2, 0.9, 0.4, 'bandpass', d, 0.05); }
  thud() { this.tone(110, 32, 0.9, 0.7); this.noise(180, 0.7, 0.5, 0.6, 'lowpass'); }
  crash(x, z) { const d = this.at(x, z, 90); this.tone(120, 35, 0.7, 0.9, 'sine', d); [523, 811, 1290, 1777].forEach((f, i) => this.tone(f, f * 0.97, 0.8 - i * 0.1, 0.14, 'triangle', d, i * 0.015)); }
  plunge(x, z) { const d = this.at(x, z, 90); this.tone(160, 40, 0.6, 0.8, 'sine', d); this.noise(900, 0.6, 0.7, 0.9, 'bandpass', d); this.noise(2800, 0.7, 0.9, 0.5, 'bandpass', d, 0.12); }
  whistle() { this.tone(1500, 260, 1.5, 0.1); }
  sting() { [98, 104, 139, 147].forEach((f) => this.tone(f, f * 0.94, 2.4, 0.11, 'sawtooth')); this.tone(60, 30, 1.8, 0.6); }
  drum(n = 1) { for (let i = 0; i < n; i++) { this.tone(130, 55, 0.5, 0.55, 'sine', null, i * 0.26); this.noise(300, 0.8, 0.08, 0.25, 'lowpass', null, i * 0.26); } }
  pick() { this.tone(520, 780, 0.12, 0.14, 'triangle'); this.noise(2600, 1, 0.08, 0.12); }
  heal() { this.tone(440, 660, 0.3, 0.13, 'triangle'); this.tone(660, 880, 0.35, 0.11, 'triangle', null, 0.15); }
  drink(x, z) { const d = this.at(x, z, 12); this.noise(4200, 0.7, 0.3, 0.3, 'highpass', d); for (let i = 0; i < 3; i++) this.tone(210, 150, 0.1, 0.2, 'sine', d, 0.35 + i * 0.2); }
  whoosh(x, z) { this.noise(900, 0.7, 0.35, 0.5, 'bandpass', this.at(x, z)); }
  fuse(x, z, sec) { this.noise(5200, 1, sec, 0.16, 'highpass', this.at(x, z, 20)); }
  firecracker(x, z, sec) { if (!this.ctx) return; const d = this.at(x, z, 80); for (let t = 0; t < sec; t += 0.05 + Math.random() * 0.09) { this.noise(1200 + Math.random() * 1500, 0.6, 0.07, 1, 'bandpass', d, t); this.tone(170, 60, 0.06, 0.6, 'square', d, t); } }
  scan() { this.noise(500, 0.8, 1.1, 0.5, 'bandpass'); this.tone(70, 130, 0.9, 0.4, 'sine'); this.tone(196, 185, 1.3, 0.07, 'sawtooth', null, 0.15); }
  wire(x, z) { const d = this.at(x, z, 14); [1900, 2850, 3700].forEach((f, i) => this.tone(f, f * 1.25, 0.35 - i * 0.07, 0.07, 'triangle', d, i * 0.02)); this.noise(5200, 2, 0.12, 0.16, 'bandpass', d); }
  strain(x, z) { const d = this.at(x, z, 14); for (let i = 0; i < 5; i++) { this.noise(3400 + i * 260, 3, 0.09, 0.22, 'bandpass', d, i * 0.18); this.tone(320 + i * 60, 380 + i * 70, 0.1, 0.05, 'sawtooth', d, i * 0.18); } }
  trip(x, z, self, range) { const d = self ? this.out : this.at(x, z, range); this.tone(2400, 500, 0.35, 0.16, 'triangle', d); this.noise(4300, 1.4, 0.3, 0.4, 'bandpass', d); this.tone(140, 45, 0.3, 0.5, 'sine', d, 0.06); for (let i = 0; i < 4; i++) this.tone(1500 + i * 370, 1400 + i * 350, 0.12, 0.07, 'triangle', d, 0.12 + i * 0.07); }
  tick() { this.tone(880, 860, 0.09, 0.1, 'triangle'); }
  heart(k) { this.tone(62, 40, 0.16, 0.6 * k); this.tone(54, 36, 0.18, 0.42 * k, 'sine', null, 0.17); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.7, 0.13, 'triangle', null, i * 0.15)); }
  cricket(x, z) { const d = this.at(x, z, 45); for (let i = 0; i < 7; i++) this.tone(4300, 4250, 0.035, 0.05, 'sine', d, i * 0.06); }
  frog(x, z) { const d = this.at(x, z, 45); this.tone(170, 120, 0.16, 0.16, 'square', d); this.tone(185, 125, 0.2, 0.16, 'square', d, 0.2); }
}
