// Âm thanh tổng hợp bằng WebAudio: tiếng máy theo vòng tua, gió, rít lốp, cà gối, va chạm.

export class Sound {
  constructor() { this.ctx = null; this.on = true; }

  /** Phải gọi sau một thao tác của người chơi (trình duyệt chặn âm thanh tự phát). */
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.on ? 0.55 : 0; this.master.connect(c.destination);
    // máy: hai dao động + méo + lọc thông thấp
    this.eLp = c.createBiquadFilter(); this.eLp.type = 'lowpass'; this.eLp.frequency.value = 600; this.eLp.Q.value = 2;
    this.eGain = c.createGain(); this.eGain.gain.value = 0;
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3); }
    shaper.curve = curve;
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = c.createOscillator(); this.o2.type = 'square';
    const g2 = c.createGain(); g2.gain.value = 0.5;
    this.o1.connect(shaper); this.o2.connect(g2); g2.connect(shaper);
    shaper.connect(this.eLp); this.eLp.connect(this.eGain); this.eGain.connect(this.master);
    this.o1.start(); this.o2.start();
    // nguồn nhiễu dùng chung
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const loop = (type, f, q) => {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(fl); fl.connect(g); g.connect(this.master); s.start();
      return { g, fl };
    };
    this.wind = loop('lowpass', 500, 0.5);
    this.squeal = loop('bandpass', 2400, 9);
    this.scrape = loop('highpass', 3000, 0.7);
    this.gravel = loop('bandpass', 700, 1.2);
    this.rainS = loop('highpass', 1500, 0.3);
  }

  setOn(on) { this.on = on; if (this.master) this.master.gain.value = on ? 0.55 : 0; }

  /** Cập nhật theo trạng thái xe mỗi khung. */
  update(b, inp, rain) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, sp = b.spec;
    const ride = b.state !== 'crash';
    const rpm = ride ? b.rpm || sp.idle : sp.idle * 0.8;
    const f = rpm / 60 * (sp.cyl === 4 ? 2 : 0.5);
    this.o1.frequency.setTargetAtTime(f, t, 0.03);
    this.o2.frequency.setTargetAtTime(f * (sp.cyl === 4 ? 0.5 : 1.01), t, 0.03);
    this.eLp.frequency.setTargetAtTime(350 + inp.throttle * 2200 + rpm / 8, t, 0.05);
    this.eGain.gain.setTargetAtTime(ride ? 0.07 + inp.throttle * 0.11 : 0.03, t, 0.05);
    this.wind.g.gain.setTargetAtTime(Math.min(0.35, (b.v / 45) ** 2 * 0.35), t, 0.1);
    this.wind.fl.frequency.setTargetAtTime(300 + b.v * 30, t, 0.1);
    const slide = ride && b.usage > 0.97 && b.v > 4 ? Math.min(1, (b.usage - 0.97) * 6) : 0;
    this.squeal.g.gain.setTargetAtTime(slide * 0.28, t, 0.04);
    this.scrape.g.gain.setTargetAtTime(b.knee ? 0.08 : (b.state === 'crash' && b.v > 2 ? 0.25 : 0), t, 0.04);
    this.gravel.g.gain.setTargetAtTime(b.surface === 'le' && b.v > 2 ? 0.3 : 0, t, 0.05);
    this.rainS.g.gain.setTargetAtTime(rain ? 0.08 : 0, t, 0.3);
  }

  /** Tiếng va chạm. */
  crash() {
    if (!this.ctx) return;
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900;
    const g = c.createGain(); g.gain.setValueAtTime(0.9, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.9);
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start(); s.stop(c.currentTime + 1);
  }

  /** Tiếng "ting" khi qua cua sạch, cao dần theo chuỗi. */
  ding(combo) {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = 660 * Math.pow(1.06, Math.min(combo, 12));
    g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.2, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.35);
    o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + 0.4);
  }

  beep(hi) {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = hi ? 880 : 440;
    g.gain.setValueAtTime(0.12, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (hi ? 0.6 : 0.25));
    o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + 0.7);
  }

  mute(m) { if (this.master) this.master.gain.setTargetAtTime(m ? 0 : (this.on ? 0.55 : 0), this.ctx.currentTime, 0.05); }
}
