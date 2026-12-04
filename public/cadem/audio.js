// ĐÈN KHUYA — âm thanh tổng hợp bằng Web Audio: tiếng tủ lạnh, đèn huỳnh quang, mưa, chuông cửa,
// máy quét, điện thoại reo, tiếng gõ, nhạc phim. Không cần tệp âm thanh nào.
const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);

function noiseBuffer(ctx, sec = 2, color = 'white') {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0, s = 12345;
  for (let i = 0; i < d.length; i++) {
    s = (s * 16807) % 2147483647;
    const w = (s / 2147483647) * 2 - 1;
    if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return b;
}

/** Các âm ngắn, dùng chung cho game (thời gian thật) và phim (lên lịch trước). */
export function makeSfx(ctx, out) {
  const nz = noiseBuffer(ctx, 2);
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const tone = (t, f, dur, type = 'sine', vol = 0.2, dest = out) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.connect(g); g.connect(dest);
    env(g, t, 0.005, vol, dur); o.start(t); o.stop(t + dur + 0.05);
    return o;
  };
  const noise = (t, dur, f, q, vol, type = 'bandpass', dest = out) => {
    const s = ctx.createBufferSource(); s.buffer = nz; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); s.connect(fl); fl.connect(g); g.connect(dest);
    env(g, t, Math.min(0.02, dur / 3), vol, dur); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.1);
  };
  return {
    chime(t) { tone(t, NOTE(88), 1.4, 'sine', 0.12); tone(t + 0.28, NOTE(84), 1.8, 'sine', 0.12); tone(t, NOTE(100), 0.5, 'sine', 0.03); },
    beep(t) { tone(t, 2600, 0.09, 'square', 0.04); },
    drawer(t) { noise(t, 0.25, 900, 1, 0.25); tone(t + 0.2, 1900, 0.3, 'triangle', 0.08); tone(t + 0.22, 2850, 0.3, 'triangle', 0.05); },
    click(t) { noise(t, 0.03, 3000, 2, 0.2); },
    ring(t) { for (let k = 0; k < 2; k++) { const s = t + k * 0.45; for (let i = 0; i < 14; i++) { tone(s + i * 0.025, 440, 0.03, 'square', 0.035); tone(s + i * 0.025, 480, 0.03, 'square', 0.035); } } },
    knock(t, n = 3, gap = 0.32, vol = 0.6) { for (let i = 0; i < n; i++) { tone(t + i * gap, 90, 0.18, 'sine', vol); noise(t + i * gap, 0.06, 700, 1.2, vol * 0.5, 'lowpass'); } },
    glassKnock(t, n = 3) { for (let i = 0; i < n; i++) { tone(t + i * 0.3, 1200, 0.08, 'triangle', 0.08); noise(t + i * 0.3, 0.05, 2500, 3, 0.25); } },
    sting(t, vol = 0.35) {
      [0, 1, 6, 11, 13].forEach((m, i) => tone(t, NOTE(41 + m), 3.2, i % 2 ? 'sawtooth' : 'triangle', vol * 0.18));
      noise(t, 2.2, 400, 0.6, vol * 0.6, 'lowpass');
      tone(t, 32, 2.5, 'sine', vol);
    },
    hit(t, vol = 0.5) { tone(t, 55, 1.8, 'sine', vol); noise(t, 0.6, 180, 0.7, vol, 'lowpass'); tone(t, NOTE(73), 1.2, 'sawtooth', vol * 0.08); tone(t, NOTE(74), 1.2, 'sawtooth', vol * 0.08); },
    heart(t, n = 4, bpm = 70) { for (let i = 0; i < n; i++) { const s = t + i * 60 / bpm; tone(s, 52, 0.18, 'sine', 0.5); tone(s + 0.16, 48, 0.2, 'sine', 0.35); } },
    whisper(t, dur = 2) { for (let i = 0; i < dur * 6; i++) noise(t + i / 6 + Math.random() * 0.05, 0.12, 2500 + Math.random() * 3000, 6, 0.05); },
    blip(t, pitch = 1) { tone(t, 210 * pitch + Math.random() * 30, 0.05, 'triangle', 0.035); },
    flicker(t) { for (let i = 0; i < 6; i++) noise(t + i * 0.07 + Math.random() * 0.03, 0.03, 5000, 1, 0.12); },
    thud(t) { tone(t, 70, 0.5, 'sine', 0.6); noise(t, 0.2, 300, 0.8, 0.5, 'lowpass'); },
    /** Tiếng thét: nhiễu dải hẹp trượt cao độ + hợp âm lệch, kết bằng cú đập trầm. */
    scream(t, kind = 'wom') {
      const base = kind === 'man' || kind === 'crawler' ? 300 : kind === 'child' ? 900 : 650;
      for (let i = 0; i < 3; i++) {
        const s = ctx.createBufferSource(); s.buffer = nz; s.loop = true;
        const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 9;
        fl.frequency.setValueAtTime(base * (1 + i * 0.37), t); fl.frequency.exponentialRampToValueAtTime(base * (2.2 + i * 0.5), t + 0.18); fl.frequency.exponentialRampToValueAtTime(base * 0.6, t + 1.1);
        const g = ctx.createGain(); s.connect(fl); fl.connect(g); g.connect(out);
        env(g, t, 0.02, 0.5, 1.0); s.start(t, Math.random()); s.stop(t + 1.2);
      }
      [0, 1, 6].forEach((m) => { const o = tone(t, NOTE(76 + m), 0.9, 'sawtooth', 0.06); o.frequency.exponentialRampToValueAtTime(NOTE(60 + m), t + 0.9); });
      tone(t, 40, 1.4, 'sine', 0.9); noise(t, 0.4, 120, 0.7, 0.8, 'lowpass');
    },
    drip(t) { tone(t, 1400, 0.06, 'sine', 0.08).frequency.exponentialRampToValueAtTime(500, t + 0.06); },
    scratch(t, dur = 1.5) { for (let i = 0; i < dur * 9; i++) noise(t + i / 9 + Math.random() * 0.04, 0.07, 1500 + Math.random() * 2500, 4, 0.12); },
    breath(t) { noise(t, 1.2, 700, 0.8, 0.12, 'lowpass'); noise(t + 1.5, 1.4, 500, 0.8, 0.1, 'lowpass'); },
    tone, noise,
  };
}

/** Âm nền trong tiệm: tủ lạnh ù, đèn rè, mưa ngoài kính. Trả về các núm chỉnh. */
export function makeAmbience(ctx, out) {
  const mk = (buf, f, q, type, vol) => {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol; s.connect(fl); fl.connect(g); g.connect(out); s.start();
    return g;
  };
  const rain = mk(noiseBuffer(ctx, 3), 1800, 0.4, 'lowpass', 0.14);
  const rumble = mk(noiseBuffer(ctx, 3, 'brown'), 180, 0.5, 'lowpass', 0.25);
  const humG = ctx.createGain(); humG.gain.value = 0.05; humG.connect(out);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 100;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 400; bp.Q.value = 3;
  o1.connect(bp); bp.connect(humG); o1.start();
  const fridgeG = ctx.createGain(); fridgeG.gain.value = 0.05; fridgeG.connect(out);
  const o2 = ctx.createOscillator(); o2.frequency.value = 55; o2.connect(fridgeG); o2.start();
  const dread = ctx.createGain(); dread.gain.value = 0; dread.connect(out);
  [36, 37, 43].forEach((m) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = NOTE(m); const lf = ctx.createOscillator(); lf.frequency.value = 0.13 + m * 0.002; const lg = ctx.createGain(); lg.gain.value = 3; lf.connect(lg); lg.connect(o.frequency); lf.start(); o.connect(dread); o.start(); });
  return {
    set({ rainK = 1, hum = 1, dreadK = 0 } = {}) {
      const t = ctx.currentTime;
      rain.gain.setTargetAtTime(0.14 * rainK, t, 0.3);
      humG.gain.setTargetAtTime(0.045 * hum, t, 0.05);
      fridgeG.gain.setTargetAtTime(0.05 * hum, t, 0.2);
      dread.gain.setTargetAtTime(0.05 * dreadK, t, 0.8);
    },
  };
}

/** Nhạc + hiệu ứng của một phim, lên lịch từ giây `from`. Dùng được với OfflineAudioContext để xuất MP4. */
export function scheduleFilm(ctx, dest, film, from, at) {
  const bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(dest);
  const sfx = makeSfx(ctx, bus);
  const T = (s) => at + (s - from);
  const dur = film.duration;
  // nền: drone + mưa (tuỳ cảnh)
  const nz = noiseBuffer(ctx, 3);
  const drone = (s0, s1, notes, vol, type = 'triangle') => {
    if (s1 <= from) return;
    const a = Math.max(s0, from);
    notes.forEach((m) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = NOTE(m);
      o.connect(g); g.connect(bus);
      g.gain.setValueAtTime(0.0001, T(a)); g.gain.linearRampToValueAtTime(vol, T(a) + Math.min(2.5, (s1 - a) / 3));
      g.gain.setValueAtTime(vol, T(s1) - 1.5); g.gain.linearRampToValueAtTime(0.0001, T(s1));
      o.start(T(a)); o.stop(T(s1) + 0.1);
    });
  };
  const rainBed = (s0, s1, vol) => {
    if (s1 <= from) return;
    const a = Math.max(s0, from);
    const s = ctx.createBufferSource(); s.buffer = nz; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
    const g = ctx.createGain(); s.connect(f); f.connect(g); g.connect(bus);
    g.gain.setValueAtTime(0.0001, T(a)); g.gain.linearRampToValueAtTime(vol, T(a) + 1.2);
    g.gain.setValueAtTime(vol, T(s1) - 1); g.gain.linearRampToValueAtTime(0.0001, T(s1));
    s.start(T(a)); s.stop(T(s1) + 0.1);
  };
  // giai điệu piano buồn (thang thứ), mỗi nốt là một "hit" ngắn
  const piano = (s0, s1, seq, step, base, vol = 0.09) => {
    for (let i = 0, s = s0; s < s1; i++, s += step) {
      if (s < from) continue;
      const m = seq[i % seq.length]; if (m === null) continue;
      sfx.tone(T(s), NOTE(base + m), 2.2, 'triangle', vol);
      sfx.tone(T(s), NOTE(base + m + 12), 1.2, 'sine', vol * 0.35);
    }
  };
  const ev = (s, fn) => { if (s >= from && s < dur) fn(T(s)); };
  const shotsOf = (k) => film.shots.find((x) => x.card === k || x.set === k);

  switch (film.id) {
    case 'intro':
      rainBed(0, 45, 0.12);
      drone(0, 30, [33, 40], 0.05);
      piano(7, 42, [0, 3, 7, 3, 12, 10, 7, null, 5, 3, 2, null], 0.95, 57);
      ev(7.2, (t) => sfx.tone(t, 900, 0.15, 'square', 0.04));
      [9, 11, 13].forEach((s) => ev(s, (t) => { sfx.tone(t, 1400, 0.06, 'sine', 0.06); sfx.tone(t + 0.08, 1800, 0.08, 'sine', 0.05); }));
      drone(30, 55, [31, 38, 43], 0.06, 'sawtooth');
      ev(44, (t) => sfx.flicker(t));
      ev(50, (t) => sfx.chime(t));
      drone(55, 68, [29, 36, 41, 44], 0.06);
      ev(55.2, (t) => sfx.thud(t));
      ev(62, (t) => sfx.heart(t, 6, 64));
      ev(68, (t) => sfx.sting(t, 0.45));
      ev(70.5, (t) => sfx.flicker(t));
      ev(72, (t) => sfx.hit(t, 0.5));
      break;
    case 'morning1':
      drone(0, 26, [45, 52, 57], 0.035, 'sine');
      piano(0.5, 25, [0, 4, 7, 11, 9, 7, 4, null], 1.2, 60, 0.07);
      ev(12, (t) => sfx.tone(t, 1200, 0.1, 'square', 0.03));
      drone(26, 37, [40, 47], 0.04);
      ev(27, (t) => sfx.breath(t));
      ev(37, (t) => sfx.sting(t, 0.35));
      ev(39, (t) => sfx.hit(t, 0.45));
      break;
    case 'morning2':
      ev(0.3, (t) => sfx.ring(t));
      drone(1, 14, [48, 55], 0.03, 'sine');
      drone(14, 38, [33, 40, 46], 0.05);
      [20.5, 26, 31].forEach((s) => ev(s, (t) => { sfx.noise(t, 0.35, 3500, 1.5, 0.06); }));
      ev(31, (t) => sfx.heart(t, 8, 58));
      ev(38, (t) => sfx.sting(t, 0.4));
      ev(40, (t) => sfx.hit(t, 0.5));
      break;
    case 'end_true':
      drone(0, 30, [48, 55, 60, 64], 0.035, 'sine');
      piano(1, 30, [0, 7, 12, 16, 14, 12, 7, 9, 11, 12, null, null], 0.8, 60, 0.08);
      ev(23, (t) => { sfx.tone(t, NOTE(84), 0.6, 'sine', 0.05); });
      drone(30, 42, [48, 55, 59, 64], 0.04, 'sine');
      ev(30.2, (t) => sfx.chime(t));
      break;
    case 'end_normal':
      rainBed(0, 26, 0.06);
      drone(0, 26, [45, 52, 55], 0.04, 'sine');
      piano(1, 26, [0, 3, 7, 3, 0, null, -2, null], 1.1, 57, 0.07);
      ev(15, (t) => sfx.flicker(t));
      ev(26, (t) => sfx.sting(t, 0.3));
      break;
    case 'end_dark':
      ev(0.5, (t) => sfx.hit(t, 0.4));
      drone(1, 24, [28, 35, 41], 0.06, 'sawtooth');
      ev(10, (t) => sfx.chime(t));
      ev(18, (t) => sfx.heart(t, 6, 52));
      ev(24, (t) => sfx.sting(t, 0.45));
      ev(26, (t) => sfx.whisper(t, 3));
      break;
    case 'end_death':
      ev(0.2, (t) => sfx.flicker(t));
      ev(1, (t) => sfx.hit(t, 0.6));
      ev(1.5, (t) => sfx.whisper(t, 4));
      drone(1, 14, [24, 25, 31], 0.08, 'sawtooth');
      ev(5.5, (t) => sfx.scratch(t, 2.5));
      for (let i = 0; i < 6; i++) ev(7 + i * 0.45, (t) => sfx.drip(t));
      ev(8, (t) => sfx.heart(t, 4, 96));
      ev(10.6, (t) => sfx.scream(t, 'wom'));
      ev(13.8, (t) => sfx.sting(t, 0.55));
      break;
  }
  void shotsOf;
  return bus;
}

/** WAV 16-bit từ AudioBuffer (để xuất MP4). */
export function toWav(buf) {
  const ch = buf.numberOfChannels, len = buf.length, rate = buf.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + len * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, rate, true);
  out.setUint32(28, rate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, len * ch * 2, true);
  const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, v * 0x7fff, true); o += 2; }
  return new Uint8Array(out.buffer);
}
