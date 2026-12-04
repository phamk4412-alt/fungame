// ĐÈN KHUYA — hù doạ toàn màn hình: khuôn mặt ma lao vào camera, rung, nhiễu, chớp đỏ.
// Vẽ hoàn toàn bằng canvas (không dùng ảnh), mỗi loại ma một khuôn mặt riêng.
const PI = Math.PI;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Vẽ một khung của khuôn mặt `kind` ở pha k (0..1), cỡ w×h. Ánh sáng hắt từ dưới cằm lên. */
export function drawScare(g, w, h, kind, k) {
  seed = 7;
  const jit = (1 - k) * 0.4 + 0.6;
  const cx = w / 2 + (rnd() - 0.5) * 24 * jit, cy = h * 0.54;
  const R = Math.min(w, h) * (0.36 + k * 0.42);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const skin = kind === 'man' ? [12, 12, 12] : kind === 'child' ? [150, 160, 155] : kind === 'vy' ? [205, 172, 145] : kind === 'ba' ? [170, 150, 130] : [168, 172, 164];
  const rgb = (m, a = 1) => `rgba(${skin.map((v) => Math.round(v * m)).join(',')},${a})`;
  g.save(); g.translate(cx, cy); g.rotate(Math.sin(k * 40) * 0.04 + (kind === 'wom' ? 0.2 : 0));
  // hộp sọ: trán rộng, gò má, cằm nhọn dài
  const head = () => {
    g.beginPath();
    g.moveTo(0, -R * 1.02);
    g.bezierCurveTo(R * 0.62, -R * 1.02, R * 0.8, -R * 0.55, R * 0.76, -R * 0.1);
    g.bezierCurveTo(R * 0.74, R * 0.25, R * 0.55, R * 0.62, R * 0.32, R * 0.9);
    g.bezierCurveTo(R * 0.18, R * 1.06, -R * 0.18, R * 1.06, -R * 0.32, R * 0.9);
    g.bezierCurveTo(-R * 0.55, R * 0.62, -R * 0.74, R * 0.25, -R * 0.76, -R * 0.1);
    g.bezierCurveTo(-R * 0.8, -R * 0.55, -R * 0.62, -R * 1.02, 0, -R * 1.02);
  };
  const lit = g.createRadialGradient(0, R * 0.9, R * 0.1, 0, R * 0.2, R * 1.4);
  lit.addColorStop(0, rgb(1.15)); lit.addColorStop(0.45, rgb(0.75)); lit.addColorStop(1, rgb(0.08));
  head(); g.fillStyle = lit; g.fill();
  g.save(); head(); g.clip();
  const shadow = (x, y, rx, ry, a) => { const s = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry)); s.addColorStop(0, `rgba(0,0,0,${a})`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(x, y); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); g.translate(-x, -y); g.fillStyle = s; g.beginPath(); g.arc(x, y, Math.max(rx, ry), 0, 2 * PI); g.fill(); g.restore(); };
  // hốc mắt sâu, má hóp, thái dương lõm
  for (const s of [-1, 1]) { shadow(s * R * 0.3, -R * 0.2, R * 0.34, R * 0.3, 0.85); shadow(s * R * 0.5, R * 0.3, R * 0.3, R * 0.42, 0.6); shadow(s * R * 0.78, -R * 0.35, R * 0.25, R * 0.5, 0.7); }
  // gân xanh dưới da
  g.strokeStyle = 'rgba(30,45,55,0.35)'; g.lineWidth = Math.max(1, R * 0.008);
  for (let i = 0; i < 14; i++) { let x = (rnd() - 0.5) * R * 1.2, y = (rnd() - 0.6) * R * 1.4; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (rnd() - 0.5) * R * 0.12; y += rnd() * R * 0.1; g.lineTo(x, y); } g.stroke(); }
  // đốm mốc
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(20,25,15,${rnd() * 0.25})`; g.beginPath(); g.arc((rnd() - 0.5) * R * 1.4, (rnd() - 0.5) * R * 1.8, rnd() * R * 0.05, 0, 2 * PI); g.fill(); }
  g.restore();
  // mắt
  for (const s of [-1, 1]) {
    const ex = s * R * 0.29, ey = -R * 0.2;
    if (kind === 'crawler') {
      const eg = g.createRadialGradient(ex, ey, 0, ex, ey, R * 0.14); eg.addColorStop(0, '#f6f0d8'); eg.addColorStop(0.8, '#c9b98e'); eg.addColorStop(1, 'rgba(80,20,20,0.9)');
      g.fillStyle = eg; g.beginPath(); g.ellipse(ex, ey, R * 0.15, R * 0.11, s * 0.15, 0, 2 * PI); g.fill();
      g.strokeStyle = 'rgba(170,10,10,0.75)'; g.lineWidth = R * 0.005; for (let i = 0; i < 12; i++) { const a = rnd() * 2 * PI; g.beginPath(); g.moveTo(ex + Math.cos(a) * R * 0.14, ey + Math.sin(a) * R * 0.1); g.quadraticCurveTo(ex + Math.cos(a + 0.3) * R * 0.07, ey + Math.sin(a) * R * 0.05, ex + Math.cos(a) * R * 0.03, ey); g.stroke(); }
      g.fillStyle = '#000'; g.beginPath(); g.arc(ex + s * R * 0.03, ey + R * 0.01, R * 0.018, 0, 2 * PI); g.fill();
    } else if (kind === 'man') {
      const gl = g.createRadialGradient(ex, ey, 0, ex, ey, R * 0.06); gl.addColorStop(0, '#fff'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(ex, ey, R * 0.06, 0, 2 * PI); g.fill();
    } else {
      const hg = g.createRadialGradient(ex, ey, 0, ex, ey, R * 0.19);
      hg.addColorStop(0, '#000'); hg.addColorStop(0.75, '#000'); hg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = hg; g.beginPath(); g.ellipse(ex, ey, R * 0.16, R * 0.2, 0, 0, 2 * PI); g.fill();
      if (kind !== 'wom') { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(ex - s * R * 0.02, ey - R * 0.03, R * 0.012, 0, 2 * PI); g.fill(); }
      // nước mắt đen chảy xuống
      g.strokeStyle = 'rgba(8,0,0,0.9)'; g.lineWidth = R * 0.028; g.lineCap = 'round';
      g.beginPath(); g.moveTo(ex + s * R * 0.02, ey + R * 0.17); g.bezierCurveTo(ex + s * R * 0.05, ey + R * 0.42, ex - s * R * 0.02, ey + R * 0.6, ex + s * R * 0.01, ey + R * 0.82); g.stroke();
    }
  }
  // mũi: hai lỗ tối
  g.fillStyle = 'rgba(0,0,0,0.75)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * R * 0.05, R * 0.17, R * 0.025, R * 0.045, s * 0.4, 0, 2 * PI); g.fill(); }
  // miệng
  const wide = kind === 'crawler' || kind === 'man' || kind === 'vy';
  const mw = wide ? R * 0.6 : R * 0.2, mh = kind === 'wom' ? R * 0.5 * (0.6 + k * 0.6) : wide ? R * 0.26 : R * 0.3;
  const my = R * 0.42;
  const mg = g.createRadialGradient(0, my, 0, 0, my, Math.max(mw, mh));
  mg.addColorStop(0, '#000'); mg.addColorStop(0.7, '#0a0000'); mg.addColorStop(1, '#3a0606');
  g.fillStyle = mg; g.beginPath();
  if (wide) { g.moveTo(-mw, my - R * 0.12); g.bezierCurveTo(-mw * 0.5, my + mh * 1.6, mw * 0.5, my + mh * 1.6, mw, my - R * 0.12); g.bezierCurveTo(mw * 0.4, my + R * 0.04, -mw * 0.4, my + R * 0.04, -mw, my - R * 0.12); }
  else g.ellipse(0, my + mh * 0.3, mw, mh, 0, 0, 2 * PI);
  g.fill();
  if (wide) {
    // răng không đều, ố vàng, cả hàm trên lẫn hàm dưới
    for (const row of [0, 1]) for (let i = -12; i <= 12; i++) {
      const x = (i / 12.5) * mw * 0.92, edge = 1 - Math.abs(i) / 13;
      const y0 = row ? my + mh * 1.05 * edge - R * 0.02 : my - R * 0.1 + R * 0.12 * edge * 0.35;
      const len = R * (0.05 + rnd() * 0.05) * (0.4 + edge);
      g.fillStyle = `rgb(${200 + rnd() * 30},${185 + rnd() * 25},${140 + rnd() * 30})`;
      g.beginPath(); g.moveTo(x - mw * 0.035, y0); g.lineTo(x + mw * 0.035, y0); g.lineTo(x + (rnd() - 0.5) * mw * 0.02, y0 + (row ? -len : len)); g.fill();
    }
  }
  g.restore();
  // tóc che mặt
  if (kind === 'wom' || kind === 'child') {
    g.strokeStyle = '#030303'; g.lineCap = 'round';
    const n = kind === 'wom' ? 220 : 70;
    for (let i = 0; i < n; i++) {
      const x0 = cx + (rnd() - 0.5) * R * 1.9; const part = kind === 'wom' && Math.abs(x0 - cx) < R * 0.22 ? 0.35 : 1;
      g.lineWidth = R * (0.006 + rnd() * 0.02) * part;
      g.beginPath(); g.moveTo(x0, cy - R * 1.15); g.bezierCurveTo(x0 + (rnd() - 0.5) * R * 0.3, cy - R * 0.2, x0 + (rnd() - 0.5) * R * 0.6, cy + R * 0.6, x0 + (rnd() - 0.5) * R * 0.5, kind === 'wom' ? h + 20 : cy - R * 0.35); g.stroke();
    }
  }
  // tối dần ra rìa: không thấy rõ đường viền đầu
  const vg = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.25);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.95)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
  // lệch màu (đỏ một bên) + nhiễu + vạch quét
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.18; g.drawImage(g.canvas, R * 0.03, 0); g.globalAlpha = 1;
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ff9a9a'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 1800; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.35)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  const y = (k * 7 % 1) * h; g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, y, w, h * 0.05);
  if (k < 0.06 || (k > 0.5 && k < 0.54)) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, 0, w, h); }
}

/**
 * Bộ hù doạ gắn vào một canvas toàn màn hình.
 * play(kind) → Promise xong sau ~1 giây. Tắt được bằng enabled = false (chỉ chớp đỏ).
 */
export function makeScare(canvas, sfxPlay) {
  const g = canvas.getContext('2d');
  const S = {
    enabled: true,
    busy: false,
    play(kind = 'wom', ms = 1050) {
      if (S.busy) return Promise.resolve();
      S.busy = true;
      sfxPlay('scream', kind);
      canvas.width = Math.floor(innerWidth / 2); canvas.height = Math.floor(innerHeight / 2);
      canvas.classList.remove('hide');
      canvas.classList.toggle('soft', !S.enabled);
      const t0 = performance.now();
      return new Promise((res) => {
        const f = () => {
          const k = Math.min(1, (performance.now() - t0) / ms);
          if (S.enabled) {
            drawScare(g, canvas.width, canvas.height, kind, k);
            canvas.style.transform = `translate(${(Math.random() - 0.5) * 24}px, ${(Math.random() - 0.5) * 24}px) scale(${1 + k * 0.15})`;
          } else { g.fillStyle = `rgba(160,0,0,${0.6 * (1 - k)})`; g.clearRect(0, 0, canvas.width, canvas.height); g.fillRect(0, 0, canvas.width, canvas.height); }
          if (k < 1) requestAnimationFrame(f);
          else { canvas.classList.add('hide'); canvas.style.transform = ''; S.busy = false; res(); }
        };
        f();
      });
    },
  };
  return S;
}
