// Cơ Trưởng — màn hình chính (PFD) và bản đồ dẫn đường (ND) vẽ bằng Canvas 2D.
import { AIRPORTS, UNITS, FLAPS } from './data.js';
import { WORLD, getGrid } from './terrain.js';

const DEG = Math.PI / 180;

/** Ảnh bản đồ địa hình nhìn từ trên (dùng cho ND). */
let mapImg = null;
export function mapImage() {
  if (mapImg) return mapImg;
  const g = getGrid(), N = WORLD.n + 1;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'); const im = x.createImageData(N, N);
  for (let k = 0; k < N * N; k++) {
    const h = g[k], o = k * 4;
    let r, gg, b;
    if (h < 0) { const d = Math.min(1, -h / 40); r = 10 + 20 * (1 - d); gg = 40 + 60 * (1 - d); b = 70 + 60 * (1 - d); }
    else if (h < 300) { r = 40 + h * 0.15; gg = 90 + h * 0.08; b = 40; }
    else if (h < 900) { r = 110; gg = 100; b = 60; }
    else { r = 150; gg = 130; b = 110; }
    im.data[o] = r; im.data[o + 1] = gg; im.data[o + 2] = b; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  mapImg = c;
  return c;
}

function tape(g, x, y, w, h, val, step, labelEvery, fmt, bands, target) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = 'rgba(40,46,56,0.85)'; g.fillRect(x, y, w, h);
  const pxPer = h / (step * 8);
  for (const b of bands || []) {
    const y1 = y + h / 2 - (b[1] - val) * pxPer, y0 = y + h / 2 - (b[0] - val) * pxPer;
    g.fillStyle = b[2]; g.fillRect(x + w - 7, y1, 7, y0 - y1);
  }
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.font = '12px "Barlow Condensed",sans-serif'; g.textAlign = 'center';
  const start = Math.floor((val - step * 5) / step) * step;
  for (let v = start; v < val + step * 5; v += step) {
    const yy = y + h / 2 - (v - val) * pxPer;
    g.beginPath(); g.moveTo(x + w - 10, yy); g.lineTo(x + w, yy); g.stroke();
    if (Math.round(v / step) % labelEvery === 0 && v >= 0) g.fillText(fmt(v), x + w / 2 - 4, yy + 4);
  }
  if (target != null) {
    const yy = y + h / 2 - (target - val) * pxPer;
    g.fillStyle = '#ff5cf0'; g.beginPath(); g.moveTo(x + w, yy); g.lineTo(x + w - 8, yy - 5); g.lineTo(x + w - 8, yy + 5); g.fill();
  }
  g.restore();
  g.fillStyle = '#000'; g.strokeStyle = '#ffd54a'; g.lineWidth = 1.5;
  g.fillRect(x - 2, y + h / 2 - 11, w + 4, 22); g.strokeRect(x - 2, y + h / 2 - 11, w + 4, 22);
  g.fillStyle = '#4dff7c'; g.font = 'bold 16px "Barlow Condensed",sans-serif'; g.textAlign = 'center';
  g.fillText(fmt(val, true), x + w / 2, y + h / 2 + 6);
}

/** Vẽ PFD lên canvas g (kích thước W×H). */
export function drawPFD(g, W, H, f) {
  const s = f.sim, spec = f.spec;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(8,12,18,0.82)'; g.fillRect(0, 0, W, H);
  // Chân trời nhân tạo
  const cx = W / 2, cy = H / 2 + 6, R = Math.min(W * 0.3, H * 0.36);
  g.save();
  g.beginPath(); g.rect(cx - R, cy - R, R * 2, R * 2); g.clip();
  g.translate(cx, cy); g.rotate(-s.phi);
  const ppd = R / 22;
  const off = s.theta / DEG * ppd;
  g.fillStyle = '#2f7fd6'; g.fillRect(-R * 3, -R * 3 + off, R * 6, R * 3);
  g.fillStyle = '#8a5a2b'; g.fillRect(-R * 3, off, R * 6, R * 3);
  g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-R * 3, off); g.lineTo(R * 3, off); g.stroke();
  g.font = '10px sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'right';
  for (let p = -20; p <= 20; p += 5) {
    if (!p) continue;
    const y = off - p * ppd, w = p % 10 === 0 ? 26 : 12;
    g.beginPath(); g.moveTo(-w, y); g.lineTo(w, y); g.stroke();
    if (p % 10 === 0) g.fillText(Math.abs(p), -w - 3, y + 3);
  }
  // Vectơ quỹ đạo (chim bay)
  const fpaY = off - (s.gamma / DEG) * ppd;
  g.restore();
  g.save(); g.translate(cx, cy);
  g.strokeStyle = '#4dff7c'; g.lineWidth = 2;
  const fy = (s.theta - s.gamma) / DEG * ppd;
  g.beginPath(); g.arc(0, fy, 6, 0, Math.PI * 2); g.moveTo(-16, fy); g.lineTo(-6, fy); g.moveTo(6, fy); g.lineTo(16, fy); g.moveTo(0, fy - 6); g.lineTo(0, fy - 12); g.stroke();
  // Biểu tượng máy bay cố định
  g.strokeStyle = '#ffd54a'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-R * 0.7, 0); g.lineTo(-R * 0.25, 0); g.lineTo(-R * 0.25, 7); g.moveTo(R * 0.7, 0); g.lineTo(R * 0.25, 0); g.lineTo(R * 0.25, 7); g.stroke();
  g.fillStyle = '#ffd54a'; g.fillRect(-3, -3, 6, 6);
  // Thang góc nghiêng
  g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const r = R + 2, ang = (a - 90) * DEG;
    g.beginPath(); g.moveTo(Math.cos(ang) * r, Math.sin(ang) * r); g.lineTo(Math.cos(ang) * (r - (a % 30 === 0 ? 10 : 6)), Math.sin(ang) * (r - (a % 30 === 0 ? 10 : 6))); g.stroke();
  }
  g.rotate(-s.phi);
  const over = Math.abs(s.bankDeg) > 33;
  g.fillStyle = over ? '#ffb020' : '#fff';
  g.beginPath(); g.moveTo(0, -R + 2); g.lineTo(-7, -R + 13); g.lineTo(7, -R + 13); g.fill();
  g.restore();
  // ILS
  const dev = f.ils.dev(s.pos);
  const inc = f.incident;
  if (dev.ok && dev.dist < 26000 && !f.dest.grass) {
    g.fillStyle = '#ff5cf0';
    const lx = cx + Math.max(-2.2, Math.min(2.2, dev.loc / 1.2)) * R * 0.38;
    const gy = cy - Math.max(-2.2, Math.min(2.2, dev.gs / 0.35)) * R * 0.38;
    g.strokeStyle = '#fff'; g.lineWidth = 1;
    for (let k = -2; k <= 2; k++) { if (!k) continue; g.beginPath(); g.arc(cx + k * R * 0.38, cy + R + 9, 3, 0, 7); g.stroke(); g.beginPath(); g.arc(cx + R + 10, cy + k * R * 0.38, 3, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(lx, cy + R + 3); g.lineTo(lx + 6, cy + R + 9); g.lineTo(lx, cy + R + 15); g.lineTo(lx - 6, cy + R + 9); g.fill();
    if (!(inc && inc.gsInop)) { g.beginPath(); g.moveTo(cx + R + 4, gy); g.lineTo(cx + R + 10, gy - 6); g.lineTo(cx + R + 16, gy); g.lineTo(cx + R + 10, gy + 6); g.fill(); }
  }
  // Băng tốc độ
  const ias = s.ias, stall = s.stallKt();
  const vfe = spec.vfe[Math.round(s.flap)] || spec.vmo;
  const vmax = Math.min(spec.vmo, s.flap > 0.5 ? vfe : 999, s.gear > 0.1 ? spec.vle : 999);
  tape(g, 8, cy - R * 1.15, 54, R * 2.3, ias, 10, 2, (v, big) => Math.round(v),
    [[0, stall, '#d33'], [stall, stall * 1.13, '#e9b22b'], [vmax, 600, '#d33']], s.ap.on && s.ap.at ? s.ap.ias : null);
  // Băng độ cao
  const ft = s.pos[1] * UNITS.FT;
  tape(g, W - 72, cy - R * 1.15, 64, R * 2.3, ft, 100, 5, (v) => Math.round(v), [], s.ap.on ? s.ap.alt * UNITS.FT : null);
  // Tốc độ lên xuống
  g.fillStyle = Math.abs(s.fpm) > 3500 ? '#ffb020' : '#cfe';
  g.font = '12px "Barlow Condensed",sans-serif'; g.textAlign = 'right';
  g.fillText((s.fpm > 0 ? '+' : '') + Math.round(s.fpm / 10) * 10, W - 8, cy + R * 1.15 + 16);
  // Độ cao radio
  if (f.aglFt < 2500 && !s.onGround) {
    g.fillStyle = f.aglFt < 500 ? '#ffd54a' : '#4dff7c'; g.font = 'bold 18px "Barlow Condensed",sans-serif'; g.textAlign = 'center';
    g.fillText(Math.round(f.aglFt), cx, cy + R + 32);
  }
  // Hướng
  const hdg = s.hdgDeg;
  g.save(); g.beginPath(); g.rect(cx - R, H - 22, R * 2, 22); g.clip();
  g.fillStyle = 'rgba(40,46,56,0.9)'; g.fillRect(cx - R, H - 22, R * 2, 22);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.font = '11px "Barlow Condensed",sans-serif';
  for (let d = Math.floor(hdg / 5) * 5 - 40; d < hdg + 40; d += 5) {
    const x = cx + (d - hdg) * 3;
    g.beginPath(); g.moveTo(x, H - 22); g.lineTo(x, H - (d % 10 === 0 ? 14 : 18)); g.stroke();
    if (d % 10 === 0) g.fillText(String((((d % 360) + 360) % 360) / 10 | 0).padStart(2, '0'), x, H - 3);
  }
  if (s.ap.on) { const x = cx + (((s.ap.hdg / DEG - hdg + 540) % 360) - 180) * 3; g.fillStyle = '#ff5cf0'; g.fillRect(x - 3, H - 22, 6, 5); }
  g.restore();
  g.strokeStyle = '#ffd54a'; g.beginPath(); g.moveTo(cx, H - 24); g.lineTo(cx, H - 12); g.stroke();
  // Dòng chế độ trên cùng (FMA)
  g.font = 'bold 12px "Barlow Condensed",sans-serif'; g.textAlign = 'left';
  const fma = [];
  fma.push([s.ap.on ? 'AP1' : 'AP TẮT', s.ap.on ? '#4dff7c' : '#888']);
  fma.push([s.aFloor ? 'A.FLOOR' : s.ap.on && s.ap.at ? 'A/THR ' + s.ap.ias : 'GA TAY', s.aFloor ? '#ffb020' : s.ap.on ? '#4dff7c' : '#aaa']);
  fma.push(['CÁNH TÀ ' + FLAPS.label[Math.round(s.flapCmd)] + (s.maxFlap === 4 ? '' : ' (KẸT)'), Math.abs(s.flap - s.flapCmd) > 0.05 ? '#ffd54a' : '#cfe']);
  fma.push([s.gear > 0.98 ? 'CÀNG ▼▼▼' : s.gear < 0.02 ? 'CÀNG THU' : 'CÀNG …', s.gear > 0.98 ? '#4dff7c' : s.gear < 0.02 ? '#aaa' : '#ffb020']);
  const law = s.opts.law === 'normal';
  fma.push([law ? 'LUẬT THƯỜNG' : 'KHÔNG BẢO VỆ', law ? '#89a' : '#ff8a5c']);
  if (s.ap.on && s.ap.rollRate) fma.push(['NGHIÊNG: TAY', '#ffb020']);
  let fx = 8;
  for (const [t, c] of fma) { g.fillStyle = c; g.fillText(t, fx, 15); fx += g.measureText(t).width + 12; }
  // Ga
  const thr = s.engines.map((e) => e.n);
  g.fillStyle = '#89a'; g.fillText('N1', 8, H - 8);
  thr.forEach((n, i) => {
    const x = 26 + i * 14, h = 34;
    g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x, H - 8 - h, 9, h);
    g.fillStyle = s.engines[i].failed ? '#d33' : s.engines[i].rev > 0.1 ? '#ffb020' : '#4dff7c';
    g.fillRect(x, H - 8 - h * Math.max(n, s.engines[i].rev), 9, h * Math.max(n, s.engines[i].rev));
  });
}

/** Vẽ bản đồ ND quay theo hướng bay. range: bán kính hiển thị (m). */
export function drawND(g, W, H, f, range) {
  const s = f.sim;
  g.clearRect(0, 0, W, H);
  g.save();
  g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#0a2238'; g.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H * 0.62;
  const sc = (H * 0.55) / range;
  g.translate(cx, cy);
  g.rotate(-s.psi);
  const img = mapImage();
  g.globalAlpha = 0.75;
  g.imageSmoothingEnabled = true;
  const ms = WORLD.size * sc;
  g.drawImage(img, (-WORLD.half - s.pos[0]) * sc, (-WORLD.half - s.pos[2]) * sc, ms, ms);
  g.globalAlpha = 1;
  const P = (x, z) => [(x - s.pos[0]) * sc, (z - s.pos[2]) * sc];
  // Giông (chỉ những ổ nằm trong tầm radar thời tiết)
  for (const st of f.radarStorms()) {
    const [x, z] = P(st.x, st.z);
    const gr = g.createRadialGradient(x, z, 0, x, z, st.r * sc * 1.2);
    gr.addColorStop(0, 'rgba(255,40,60,0.85)'); gr.addColorStop(0.35, 'rgba(255,200,40,0.7)'); gr.addColorStop(0.7, 'rgba(40,220,90,0.45)'); gr.addColorStop(1, 'rgba(40,220,90,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, z, st.r * sc * 1.2, 0, Math.PI * 2); g.fill();
  }
  // Đường bay: sân đi → điểm vào tiếp cận → sân đến
  const entry = f.ils.point(15000);
  g.strokeStyle = '#4dff7c'; g.lineWidth = 2; g.setLineDash([]);
  g.beginPath();
  const [ex, ez] = P(entry[0], entry[2]);
  if (!f.sim.landed) { g.moveTo(0, 0); g.lineTo(ex, ez); }
  const aim = f.ils.point(0);
  const [ax, az] = P(aim[0], aim[2]);
  g.lineTo(ax, az); g.stroke();
  g.fillStyle = '#4dff7c'; g.beginPath(); g.arc(ex, ez, 4, 0, 7); g.fill();
  // Sân bay
  g.font = 'bold 12px "Barlow Condensed",sans-serif';
  for (const ap of f.dest.grass ? [...Object.values(AIRPORTS), f.dest] : Object.values(AIRPORTS)) {
    const id = ap.id;
    const [x, z] = P(ap.x, ap.z);
    const h = ap.hdg * DEG, l = ap.len * sc / 2;
    g.strokeStyle = id === f.dest.id ? '#ff5cf0' : '#cfe'; g.lineWidth = Math.max(2, ap.wid * sc * 2);
    g.beginPath(); g.moveTo(x - Math.sin(h) * l, z + Math.cos(h) * l); g.lineTo(x + Math.sin(h) * l, z - Math.cos(h) * l); g.stroke();
    g.save(); g.translate(x, z); g.rotate(s.psi);
    g.fillStyle = id === f.dest.id ? '#ff5cf0' : '#cfe'; g.textAlign = 'center';
    g.fillText(id, 0, -10);
    g.restore();
  }
  g.restore();
  // Máy bay
  g.strokeStyle = '#ffd54a'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10); g.moveTo(cx - 10, cy - 1); g.lineTo(cx + 10, cy - 1); g.moveTo(cx - 4, cy + 8); g.lineTo(cx + 4, cy + 8); g.stroke();
  // Vạch hướng đi thật (track)
  g.save(); g.translate(cx, cy); g.rotate(s.track - s.psi);
  g.strokeStyle = 'rgba(77,255,124,0.6)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, -12); g.lineTo(0, -H * 0.5); g.stroke();
  g.restore();
  // Vòng cự ly
  g.setLineDash([2, 4]); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1;
  g.beginPath(); g.arc(cx, cy, H * 0.275, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#9ab'; g.font = '11px "Barlow Condensed",sans-serif'; g.textAlign = 'left';
  g.fillText(Math.round(range / 2000) + ' km', cx + H * 0.2, cy - H * 0.2);
  // Hướng đầu bản đồ
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 13px "Barlow Condensed",sans-serif';
  g.fillText(String(Math.round(s.hdgDeg)).padStart(3, '0') + '°', W / 2, 16);
  // Gió
  const wnd = f.air.base;
  const wspd = Math.hypot(wnd[0], wnd[2]) * UNITS.KT;
  if (wspd > 1) {
    const wa = Math.atan2(wnd[0], -wnd[2]);
    g.save(); g.translate(26, 34); g.rotate(wa - s.psi - Math.PI);
    g.strokeStyle = '#7fd6ff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -11); g.lineTo(0, 11); g.moveTo(-5, 5); g.lineTo(0, 11); g.lineTo(5, 5); g.stroke();
    g.restore();
    g.fillStyle = '#7fd6ff'; g.font = '11px "Barlow Condensed",sans-serif'; g.textAlign = 'left';
    g.fillText(Math.round(f.air.from) + '°/' + Math.round(wspd) + 'kt', 8, 58);
  }
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 2;
  g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); g.stroke();
}
