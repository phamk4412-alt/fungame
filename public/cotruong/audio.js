// Cơ Trưởng — âm thanh tổng hợp bằng WebAudio: động cơ, gió, chuông, sấm, cảnh báo, giọng đọc.
export class Sound {
  constructor() { this.ctx = null; this.on = true; this.voice = true; this.lastSay = {}; }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.on ? 0.55 : 0; this.master.connect(c.destination);
    const noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = noiseBuf;
    const mkNoise = (type, freq) => {
      const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const gn = c.createGain(); gn.gain.value = 0;
      src.connect(f); f.connect(gn); gn.connect(this.master); src.start();
      return { f, g: gn };
    };
    this.roar = mkNoise('lowpass', 600);
    this.wind = mkNoise('bandpass', 900);
    this.rain = mkNoise('highpass', 3000);
    this.whine = c.createOscillator(); this.whine.type = 'sawtooth';
    this.whineG = c.createGain(); this.whineG.gain.value = 0;
    const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 2500;
    this.whine.connect(wf); wf.connect(this.whineG); this.whineG.connect(this.master); this.whine.start();
    this.hum = c.createOscillator(); this.hum.type = 'triangle';
    this.humG = c.createGain(); this.humG.gain.value = 0;
    this.hum.connect(this.humG); this.humG.connect(this.master); this.hum.start();
  }
  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.55 : 0; if (!v && window.speechSynthesis) speechSynthesis.cancel(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  /** Cập nhật âm động cơ/gió mỗi khung. */
  update(sim, jet, rain, inside, openAir = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = sim.engines.reduce((a, e) => a + (e.failed ? 0 : Math.max(e.n, sim.fuel > 0 ? 0.12 : 0)), 0) / sim.engines.length;
    const k = inside ? 0.45 : 1;
    this.roar.g.gain.setTargetAtTime((0.05 + n * 0.5) * k, t, 0.1);
    this.roar.f.frequency.setTargetAtTime(jet ? 300 + n * 900 : 200 + n * 400, t, 0.1);
    this.whineG.gain.setTargetAtTime(jet ? n * 0.025 * k : 0, t, 0.1);
    this.whine.frequency.setTargetAtTime(900 + n * 2600, t, 0.2);
    this.humG.gain.setTargetAtTime(jet ? 0 : n * 0.06 * k, t, 0.1);
    this.hum.frequency.setTargetAtTime(60 + n * 50, t, 0.2);
    const v = sim.V;
    this.wind.g.gain.setTargetAtTime((openAir ? 0.6 : Math.min(0.35, v / 400)) * (inside && !openAir ? 0.6 : 1), t, 0.2);
    this.wind.f.frequency.setTargetAtTime(400 + v * 6, t, 0.2);
    this.rain.g.gain.setTargetAtTime(rain ? 0.12 : 0, t, 0.4);
  }
  _tone(freq, dur, type = 'sine', vol = 0.25, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    const t = c.currentTime + delay;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  /** Tiếng "ding dong" của đèn thắt dây / phát thanh. */
  chime(two = true) { this._tone(1175, 1.3, 'sine', 0.22); if (two) this._tone(880, 1.6, 'sine', 0.22, 0.45); }
  click() { this._tone(2400, 0.025, 'square', 0.05); this._tone(1100, 0.03, 'triangle', 0.06, 0.012); }
  warn() { this._tone(660, 0.18, 'square', 0.12); this._tone(660, 0.18, 'square', 0.12, 0.25); }
  thunder(near) {
    if (!this.ctx) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = near ? 500 : 180;
    const g = c.createGain(); const t = c.currentTime + (near ? 0 : 0.8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(near ? 1 : 0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + 3);
  }
  thump(v) { this._tone(70, 0.35, 'sine', Math.min(0.9, 0.2 + v / 900)); }
  crash() { this.thunder(true); this._tone(50, 1.5, 'sawtooth', 0.6); }
  /** Giọng đọc tiếng Anh như máy bay thật ("Fifty", "Pull up"...). */
  say(text, key = text, gap = 2.5) {
    if (!this.on || !this.voice || !window.speechSynthesis) return;
    const now = performance.now() / 1000;
    if (this.lastSay[key] && now - this.lastSay[key] < gap) return;
    this.lastSay[key] = now;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = 1.15; u.pitch = 0.8; u.volume = 0.9;
    speechSynthesis.speak(u);
  }
}
