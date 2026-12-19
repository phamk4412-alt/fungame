// Vẽ khung cảnh pixel: bầu trời theo giờ Việt Nam thật, cảnh xa của từng địa điểm, mặt nước, cầu ván.

/** Bảng màu trời theo giờ: [giờ, màu đỉnh, màu chân trời]. */
const SKY = [
  [0, '#070b22', '#1a2450'],
  [4.5, '#0b1030', '#26305a'],
  [6, '#4a4a8e', '#ffa66e'],
  [8, '#3d86d6', '#a8dcff'],
  [12, '#3a8ee6', '#c4eaff'],
  [16, '#3f80cc', '#bfe0f4'],
  [18, '#4a3878', '#ff8a52'],
  [19.5, '#141a44', '#5a3a6a'],
  [24, '#070b22', '#1a2450'],
];

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

function skyAt(hour) {
  for (let i = 0; i < SKY.length - 1; i++) {
    const [h0, t0, b0] = SKY[i];
    const [h1, t1, b1] = SKY[i + 1];
    if (hour >= h0 && hour <= h1) {
      const t = (hour - h0) / (h1 - h0);
      return [mix(hex(t0), hex(t1), t), mix(hex(b0), hex(b1), t)];
    }
  }
  return [hex(SKY[0][1]), hex(SKY[0][2])];
}

/** Độ tối 0 (trưa) đến 1 (nửa đêm). */
export function darkness(hour) {
  if (hour >= 7 && hour <= 17) return 0;
  if (hour >= 19.5 || hour <= 4.5) return 1;
  if (hour < 7) return 1 - (hour - 4.5) / 2.5;
  return (hour - 17) / 2.5;
}

function rnd(i, s) {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function px(ctx, x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function circle(ctx, cx, cy, r, c) {
  ctx.fillStyle = c;
  for (let y = -r; y <= r; y++) {
    const w = Math.round(Math.sqrt(r * r - y * y));
    ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
  }
}

/** Đường chân trời (mặt nước bắt đầu) theo chiều cao màn hình. */
export function horizonY(H) {
  return Math.round(H * 0.4);
}

/**
 * Vẽ toàn cảnh. o: { place, hour (số thực), t (giây), rain (bool) }.
 * Trả về vài tọa độ để game đặt ông câu và phao.
 */
export function drawScene(ctx, W, H, o) {
  const Hy = horizonY(H);
  if (o.place === 'hang') return drawCave(ctx, W, H, Hy, o);
  const dark = darkness(o.hour);
  let [top, bot] = skyAt(o.hour);
  if (o.rain) {
    top = mix(top, [70, 78, 92], 0.55);
    bot = mix(bot, [110, 118, 130], 0.55);
  }
  // trời: dải màu từng 3 pixel cho ra chất pixel
  for (let y = 0; y < Hy; y += 3) {
    const t = Math.round((y / Hy) * 10) / 10;
    px(ctx, 0, y, W, 3, rgb(mix(top, bot, t)));
  }
  if (o.place === 'bang' && dark > 0.3 && !o.rain) drawAurora(ctx, W, Hy, dark, o);
  // sao
  if (dark > 0.2 && !o.rain) {
    for (let i = 0; i < 60; i++) {
      const sx = rnd(i, 1) * W;
      const sy = rnd(i, 2) * Hy * 0.8;
      const tw = 0.5 + 0.5 * Math.sin(o.t * 2 + i);
      if (tw * dark > 0.45) px(ctx, sx, sy, 1, 1, i % 7 === 0 ? '#ffe9a8' : '#dfe8ff');
    }
  }
  // mặt trời hoặc mặt trăng đi theo giờ
  const dayT = (o.hour - 6) / 12;
  const night = o.hour >= 18 || o.hour < 6;
  const nt = ((o.hour + 6) % 24) / 12;
  const arc = night ? nt : dayT;
  if (!o.rain && arc > -0.05 && arc < 1.05) {
    const sx = W * (0.1 + 0.8 * arc);
    const sy = Hy - 8 - Math.sin(arc * Math.PI) * Hy * 0.62;
    if (night) {
      circle(ctx, sx, sy, 6, '#f4f0d8');
      circle(ctx, sx + 3, sy - 2, 5, rgb(mix(top, bot, sy / Hy)));
    } else {
      const warm = Math.abs(arc - 0.5) > 0.38;
      circle(ctx, sx, sy, 9, warm ? 'rgba(255,170,90,0.35)' : 'rgba(255,250,200,0.3)');
      circle(ctx, sx, sy, 6, warm ? '#ffb45a' : '#fff4c0');
    }
  }
  // mây
  const cloudCol = o.rain ? '#8a92a0' : rgb(mix(mix(bot, [255, 255, 255], 0.65), [40, 40, 70], dark * 0.75));
  for (let i = 0; i < (o.rain ? 7 : 4); i++) {
    const cw = 18 + rnd(i, 3) * 26;
    const cx = ((rnd(i, 4) * (W + 60) + o.t * (1.5 + rnd(i, 5) * 2)) % (W + 60)) - 40;
    const cy = 10 + rnd(i, 6) * Hy * 0.45;
    px(ctx, cx, cy, cw, 4, cloudCol);
    px(ctx, cx + cw * 0.2, cy - 3, cw * 0.45, 3, cloudCol);
    px(ctx, cx + cw * 0.5, cy - 5, cw * 0.3, 2, cloudCol);
  }

  const far = mix(mix(bot, [30, 50, 50], 0.55), [10, 14, 30], dark * 0.6);
  const near = mix(far, [10, 20, 18], 0.45);
  if (o.place === 'ao') drawAo(ctx, W, H, Hy, far, near, dark, o);
  else if (o.place === 'song') drawSong(ctx, W, H, Hy, far, near, dark, o);
  else if (o.place === 'suoi') drawSuoi(ctx, W, H, Hy, far, near, dark, o);
  else if (o.place === 'bang') drawBang(ctx, W, H, Hy, far, near, dark, o);
  else drawBien(ctx, W, H, Hy, far, near, dark, o);

  drawWater(ctx, W, H, Hy, top, bot, dark, o, arc, night);
  if (o.place === 'ao') drawLotus(ctx, W, H, Hy, dark, o);
  if (o.place === 'song') drawBoat(ctx, W, Hy, dark, o);
  if (o.place === 'bien') drawGulls(ctx, W, Hy, dark, o);
  if (o.place === 'suoi') drawFallsBase(ctx, W, Hy, o);
  if (o.place === 'bang') drawIce(ctx, W, H, Hy, dark);
  const dock = drawDock(ctx, W, H, dark, o.lit);
  if (o.place === 'bang') drawSnow(ctx, W, H, o);
  if (o.place === 'ao' && dark > 0.5) drawFireflies(ctx, W, H, Hy, o);
  if (o.rain) drawRain(ctx, W, H, Hy, o);
  return { Hy, dock };
}

function drawAo(ctx, W, H, Hy, far, near, dark, o) {
  // đồng lúa xa
  px(ctx, 0, Hy - 6, W, 6, rgb(mix(far, [120, 150, 60], 0.35 * (1 - dark))));
  // lũy tre
  for (let i = 0; i < 9; i++) {
    const bx = i * 22 + rnd(i, 7) * 10 - 6;
    const bh = 18 + rnd(i, 8) * 14;
    for (let k = 0; k < 5; k++) {
      const sway = Math.sin(o.t * 0.8 + i + k) * 1.2;
      const kx = bx + k * 3;
      const kh = bh - Math.abs(k - 2) * 3;
      px(ctx, kx + sway * 0.5, Hy - 6 - kh, 1, kh, rgb(near));
      px(ctx, kx - 2 + sway, Hy - 6 - kh, 5, 3, rgb(near));
      px(ctx, kx - 3 + sway, Hy - 3 - kh, 6, 2, rgb(near));
    }
  }
  // mái nhà tranh
  const hx = W * 0.62;
  px(ctx, hx, Hy - 14, 22, 8, rgb(mix(near, [80, 60, 30], 0.4)));
  for (let r = 0; r < 7; r++) px(ctx, hx - 3 + r, Hy - 21 + r, 28 - r * 2 + r * 2, 1, rgb(mix(far, [150, 120, 60], 0.5 * (1 - dark * 0.7))));
  px(ctx, hx + 8, Hy - 11, 4, 5, dark > 0.5 ? '#ffcf6a' : rgb(near));
}

function drawSong(ctx, W, H, Hy, far, near, dark) {
  // hai lớp đồi
  for (let x = 0; x < W; x++) {
    const h1 = 22 + Math.sin(x * 0.035) * 9 + Math.sin(x * 0.11) * 3;
    px(ctx, x, Hy - h1, 1, h1, rgb(mix(far, [90, 120, 140], 0.25)));
  }
  for (let x = 0; x < W; x++) {
    const h2 = 9 + Math.sin(x * 0.07 + 2) * 4 + (rnd(x >> 2, 9) > 0.6 ? 3 : 0);
    px(ctx, x, Hy - h2, 1, h2, rgb(near));
  }
  // cây cau trên bờ xa
  for (let i = 0; i < 4; i++) {
    const tx = 20 + i * 47 + rnd(i, 10) * 10;
    px(ctx, tx, Hy - 26, 1, 16, rgb(near));
    px(ctx, tx - 4, Hy - 27, 9, 1, rgb(near));
    px(ctx, tx - 3, Hy - 28, 7, 1, rgb(near));
    px(ctx, tx - 5, Hy - 26, 2, 1, rgb(near));
    px(ctx, tx + 4, Hy - 26, 2, 1, rgb(near));
  }
}

function drawBien(ctx, W, H, Hy, far, near, dark) {
  const rock = mix(far, [70, 110, 100], 0.3 * (1 - dark));
  const pillars = [[12, 34, 16], [44, 52, 22], [70, 24, 12], [118, 60, 26], [150, 38, 18], [170, 22, 12]];
  for (const [x, h, w] of pillars) {
    for (let dx = 0; dx < w; dx++) {
      const t = dx / (w - 1);
      const hh = h * (0.75 + 0.25 * Math.sqrt(Math.sin(t * Math.PI))) - (rnd(x + dx, 12) > 0.7 ? 2 : 0);
      px(ctx, x + dx, Hy - hh, 1, hh, rgb(dx < w * 0.35 ? mix(rock, [255, 255, 255], 0.08) : rock));
    }
    // mảng cây xanh trên đỉnh đá
    px(ctx, x + w * 0.2, Hy - h + 1, w * 0.5, 2, rgb(mix(near, [40, 90, 40], 0.4 * (1 - dark))));
  }
}

function drawWater(ctx, W, H, Hy, top, bot, dark, o, arc, night) {
  const tint = { ao: [40, 90, 70], song: [50, 100, 100], suoi: [30, 110, 100], bang: [90, 140, 170], bien: [20, 70, 130] }[o.place] || [20, 70, 130];
  const wTop = mix(mix(bot, tint, 0.55), [6, 10, 26], dark * 0.65);
  const wBot = mix(mix(top, tint, 0.75), [4, 6, 18], 0.35 + dark * 0.55);
  for (let y = Hy; y < H; y += 2) {
    const t = Math.round(((y - Hy) / (H - Hy)) * 8) / 8;
    px(ctx, 0, y, W, 2, rgb(mix(wTop, wBot, t)));
  }
  // dải sáng phản chiếu mặt trời/trăng
  if (!o.rain && arc > 0 && arc < 1) {
    const sx = W * (0.1 + 0.8 * arc);
    const col = night ? 'rgba(240,240,210,0.45)' : 'rgba(255,230,160,0.45)';
    for (let y = Hy + 2; y < H - 20; y += 3) {
      const w = 2 + ((y - Hy) / H) * 14 + Math.sin(o.t * 3 + y) * 3;
      px(ctx, sx - w / 2 + Math.sin(o.t * 2 + y * 0.3) * 2, y, w, 1, col);
    }
  }
  // gợn sóng
  const flow = o.place === 'song' ? 8 : 2;
  const hl = rgb(mix(wTop, [255, 255, 255], 0.35 - dark * 0.15));
  for (let i = 0; i < 46; i++) {
    const y = Hy + 3 + rnd(i, 13) * (H - Hy - 6);
    const len = 2 + ((y - Hy) / (H - Hy)) * 7;
    const x = (rnd(i, 14) * (W + 20) + o.t * flow * (0.5 + rnd(i, 15))) % (W + 20) - 10;
    if (Math.sin(o.t * 1.5 + i) > -0.3) px(ctx, x, y, len, 1, hl);
  }
  if (o.place === 'bien') {
    for (let i = 0; i < 5; i++) {
      const y = Hy + 6 + i * 13;
      const x = (o.t * 6 + i * 40) % (W + 30) - 15;
      px(ctx, x, y, 10, 1, 'rgba(255,255,255,0.55)');
    }
  }
}

function drawLotus(ctx, W, H, Hy, dark, o) {
  const leaf = rgb(mix([60, 130, 60], [10, 25, 20], dark * 0.7));
  const leafHi = rgb(mix([100, 170, 80], [20, 35, 30], dark * 0.7));
  const pads = [[150, 0.25], [168, 0.4], [120, 0.15], [140, 0.55], [8, 0.3], [100, 0.35], [160, 0.7]];
  pads.forEach(([x, f], i) => {
    const y = Hy + 6 + f * (H - Hy - 70);
    const w = 6 + f * 8;
    px(ctx, x - w / 2, y, w, 2, leaf);
    px(ctx, x - w / 2 + 1, y - 1, w - 3, 1, leafHi);
    if (i % 3 === 0) {
      const b = Math.sin(o.t + i) > 0 ? 0 : 1;
      px(ctx, x - 1, y - 4 + b, 3, 3, dark > 0.6 ? '#a06080' : '#f48ab0');
      px(ctx, x, y - 5 + b, 1, 1, dark > 0.6 ? '#c08098' : '#ffd0e0');
    }
  });
}

function drawBoat(ctx, W, Hy, dark, o) {
  const x = ((o.t * 3) % (W + 60)) - 30;
  const y = Hy + 9 + Math.sin(o.t * 1.3) * 0.6;
  const wood = dark > 0.5 ? '#2a2018' : '#5a3a22';
  px(ctx, x, y, 22, 2, wood);
  px(ctx, x + 2, y + 2, 18, 1, wood);
  px(ctx, x + 8, y - 4, 7, 4, dark > 0.5 ? '#3a3020' : '#a08050');
  px(ctx, x + 4, y - 7, 3, 1, '#e8c46a');
  px(ctx, x + 5, y - 6, 1, 6, '#2a1a10');
  if (dark > 0.5) px(ctx, x + 18, y - 3, 2, 2, '#ffd86a');
}

function drawGulls(ctx, W, Hy, dark, o) {
  if (dark > 0.7) return;
  for (let i = 0; i < 3; i++) {
    const x = (o.t * (8 + i * 3) + i * 70) % (W + 20) - 10;
    const y = 18 + i * 12 + Math.sin(o.t + i) * 3;
    const up = Math.sin(o.t * 6 + i) > 0;
    const c = '#f4f4f4';
    px(ctx, x, y, 1, 1, c);
    px(ctx, x - 2, y + (up ? -1 : 1), 2, 1, c);
    px(ctx, x + 1, y + (up ? -1 : 1), 2, 1, c);
  }
}

function drawDock(ctx, W, H, dark, lit) {
  const top = H - 56;
  const edge = 72;
  const plank = rgb(mix([150, 104, 62], [30, 24, 30], dark * 0.65));
  const plankDk = rgb(mix([110, 72, 40], [20, 16, 22], dark * 0.65));
  const post = rgb(mix([80, 54, 32], [16, 12, 18], dark * 0.6));
  // cột chống xuống nước
  for (const x of [6, 34, edge - 6]) {
    px(ctx, x, top + 6, 4, H - top, post);
    px(ctx, x - 2, H - 10, 8, 1, 'rgba(255,255,255,0.25)');
  }
  // mặt ván
  for (let y = top; y < top + 7; y++) {
    px(ctx, 0, y, edge, 1, y % 3 === 0 ? plankDk : plank);
  }
  for (let x = 0; x < edge; x += 9) px(ctx, x, top, 1, 7, plankDk);
  px(ctx, 0, top + 7, edge, 2, post);
  // xô cá và hộp mồi cho có đồ
  px(ctx, 10, top - 6, 7, 6, rgb(mix([70, 110, 150], [20, 20, 30], dark * 0.6)));
  px(ctx, 10, top - 7, 7, 1, rgb(mix([150, 180, 200], [30, 30, 40], dark * 0.6)));
  px(ctx, 22, top - 3, 6, 3, rgb(mix([170, 60, 50], [30, 16, 20], dark * 0.6)));
  if (dark > 0.4 && !lit) {
    // đèn dầu
    px(ctx, 3, top - 8, 3, 8, '#3a2a1a');
    px(ctx, 2, top - 11, 5, 4, '#ffcf6a');
    circle(ctx, 4, top - 9, 7, 'rgba(255,200,100,0.12)');
  }
  return { top, edge };
}

function drawFireflies(ctx, W, H, Hy, o) {
  for (let i = 0; i < 10; i++) {
    const x = (rnd(i, 20) * W + Math.sin(o.t * 0.7 + i) * 8 + W) % W;
    const y = Hy - 14 + rnd(i, 21) * 40 + Math.cos(o.t * 0.9 + i * 2) * 5;
    if (Math.sin(o.t * 3 + i * 1.7) > 0) px(ctx, x, y, 1, 1, '#e8ff7a');
  }
}

function drawRain(ctx, W, H, Hy, o) {
  ctx.fillStyle = 'rgba(200,215,235,0.5)';
  for (let i = 0; i < 70; i++) {
    const x = (rnd(i, 30) * W + o.t * 40) % W;
    const y = (rnd(i, 31) * H + o.t * 160) % H;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 3);
  }
  for (let i = 0; i < 10; i++) {
    const x = rnd(i + Math.floor(o.t * 2), 32) * W;
    const y = Hy + rnd(i + Math.floor(o.t * 2), 33) * (H - Hy - 60);
    ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1);
  }
}

/** Vòng gợn nước hình elip (pixel) quanh phao. */
export function ripple(ctx, x, y, r, a) {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  const n = Math.max(8, Math.round(r * 4));
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    ctx.fillRect(Math.round(x + Math.cos(ang) * r), Math.round(y + Math.sin(ang) * r * 0.35), 1, 1);
  }
}

function drawSuoi(ctx, W, H, Hy, far, near, dark, o) {
  // rừng già: hai lớp tán cây tròn
  for (let i = 0; i < 16; i++) {
    const x = i * 12 + rnd(i, 40) * 6 - 6;
    const h = 26 + rnd(i, 41) * 16;
    const col = rgb(mix(far, [40, 90, 50], 0.35 * (1 - dark)));
    circle(ctx, x, Hy - h, 7 + rnd(i, 42) * 3, col);
    px(ctx, x, Hy - h, 2, h, col);
  }
  for (let i = 0; i < 12; i++) {
    const x = i * 16 + rnd(i, 43) * 8 - 4;
    const h = 12 + rnd(i, 44) * 8;
    circle(ctx, x, Hy - h, 6, rgb(mix(near, [20, 60, 30], 0.3 * (1 - dark))));
    px(ctx, x, Hy - h, 2, h, rgb(near));
  }
  // vách đá và thác nước
  const fx = Math.round(W * 0.66);
  const rock = rgb(mix([90, 90, 80], [20, 20, 30], dark * 0.7));
  px(ctx, fx - 14, Hy - 44, 42, 44, rock);
  px(ctx, fx - 18, Hy - 30, 6, 30, rock);
  for (let x = fx; x < fx + 14; x++) {
    for (let y = Hy - 46; y < Hy; y += 1) {
      const v = Math.sin(y * 0.7 - o.t * 14 + x * 1.3);
      px(ctx, x, y, 1, 1, v > 0.3 ? 'rgba(255,255,255,0.9)' : rgb(mix([170, 220, 240], [40, 60, 90], dark * 0.6)));
    }
  }
}

function drawFallsBase(ctx, W, Hy, o) {
  const fx = Math.round(W * 0.66);
  for (let i = 0; i < 18; i++) {
    const a = (o.t * 1.5 + i / 18) % 1;
    px(ctx, fx - 4 + rnd(i, 45) * 22, Hy + 1 - a * 6, 2, 1, `rgba(255,255,255,${0.8 - a * 0.7})`);
  }
  px(ctx, fx - 6, Hy, 26, 2, 'rgba(255,255,255,0.55)');
}

function drawBang(ctx, W, H, Hy, far, near, dark) {
  const rock = mix(far, [120, 140, 170], 0.3);
  const snow = rgb(mix([240, 246, 255], [60, 70, 100], dark * 0.7));
  const peaks = [[20, 46], [62, 38], [100, 54], [146, 42]];
  for (const [cx, h] of peaks) {
    for (let dx = -40; dx <= 40; dx++) {
      const hh = h - Math.abs(dx) * 1.1 + (rnd(cx + dx, 46) > 0.7 ? 1 : 0);
      if (hh <= 0) continue;
      px(ctx, cx + dx, Hy - hh, 1, hh, rgb(dx < 0 ? mix(rock, [255, 255, 255], 0.1) : rock));
      const cap = Math.max(0, hh - h * 0.6);
      if (cap > 0) px(ctx, cx + dx, Hy - hh, 1, Math.min(cap, 8), snow);
    }
  }
  // rừng thông phủ tuyết
  for (let i = 0; i < 14; i++) {
    const x = i * 13 + rnd(i, 47) * 6;
    for (let r = 0; r < 9; r++) px(ctx, x - Math.floor(r / 2), Hy - 12 + r, Math.floor(r / 2) * 2 + 1, 1, r % 3 === 0 ? snow : rgb(near));
  }
  px(ctx, 0, Hy - 3, W, 3, snow);
}

function drawAurora(ctx, W, Hy, dark, o) {
  const cols = ['rgba(90,255,170,', 'rgba(150,120,255,', 'rgba(80,220,255,'];
  for (let b = 0; b < 3; b++) {
    for (let x = 0; x < W; x += 2) {
      const y = Hy * (0.2 + b * 0.1) + Math.sin(x * 0.05 + o.t * 0.4 + b) * 8;
      const h = 8 + Math.sin(x * 0.11 + o.t * 0.7 + b * 2) * 5;
      ctx.fillStyle = cols[b] + (0.22 * dark) + ')';
      ctx.fillRect(x, Math.round(y), 2, Math.round(h));
    }
  }
}

function drawIce(ctx, W, H, Hy, dark) {
  const ice = rgb(mix([230, 244, 255], [70, 80, 110], dark * 0.7));
  const edge = rgb(mix([160, 200, 230], [40, 50, 80], dark * 0.7));
  for (const [x, f, w] of [[120, 0.1, 18], [30, 0.25, 12], [145, 0.45, 22], [95, 0.3, 9]]) {
    const y = Hy + 4 + f * (H - Hy - 70);
    px(ctx, x, y, w, 2, ice);
    px(ctx, x + 1, y + 2, w - 2, 1, edge);
  }
}

function drawSnow(ctx, W, H, o) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 40; i++) {
    const x = (rnd(i, 48) * W + Math.sin(o.t + i) * 6 + o.t * 4) % W;
    const y = (rnd(i, 49) * H + o.t * (12 + rnd(i, 50) * 10)) % H;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}

function drawCave(ctx, W, H, Hy, o) {
  // trần hang tối, nham thạch sáng ở chân trời
  for (let y = 0; y < Hy; y += 3) {
    const t = y / Hy;
    px(ctx, 0, y, W, 3, rgb(mix([18, 10, 16], [90, 30, 16], t * t)));
  }
  // nhũ đá
  for (let i = 0; i < 14; i++) {
    const x = i * 12 + rnd(i, 51) * 8;
    const len = 8 + rnd(i, 52) * 26;
    for (let r = 0; r < len; r++) px(ctx, x + Math.floor(r / len * 3), r, Math.max(1, Math.round((1 - r / len) * 5)), 1, '#140a10');
    if (Math.floor(o.t * 0.5 + i) % 7 === 0) px(ctx, x + 2, len + ((o.t * 30) % 40), 1, 2, '#ffb05a');
  }
  // vách đá xa với khe nham thạch
  for (let x = 0; x < W; x++) {
    const h = 18 + Math.sin(x * 0.06) * 8 + Math.sin(x * 0.17) * 3;
    px(ctx, x, Hy - h, 1, h, '#2a1612');
    if (rnd(x >> 2, 53) > 0.82) px(ctx, x, Hy - h * 0.6, 1, h * 0.6, `rgba(255,${120 + Math.round(Math.sin(o.t * 2 + x) * 40)},40,0.8)`);
  }
  // thác dung nham
  const lx = Math.round(W * 0.22);
  for (let y = Hy - 34; y < Hy; y++) px(ctx, lx, y, 6, 1, Math.sin(y * 0.6 - o.t * 8) > 0 ? '#ffd23a' : '#ff6a1a');
  // mặt hồ ngầm
  for (let y = Hy; y < H; y += 2) {
    const t = Math.round(((y - Hy) / (H - Hy)) * 8) / 8;
    px(ctx, 0, y, W, 2, rgb(mix([70, 24, 14], [10, 6, 12], t)));
  }
  px(ctx, lx - 6, Hy, 18, 2, '#ffb02a');
  for (let i = 0; i < 40; i++) {
    const y = Hy + 3 + rnd(i, 54) * (H - Hy - 6);
    const x = (rnd(i, 55) * (W + 20) + o.t * 2) % (W + 20) - 10;
    if (Math.sin(o.t * 1.5 + i) > -0.2) px(ctx, x, y, 2 + ((y - Hy) / (H - Hy)) * 6, 1, 'rgba(255,120,50,0.35)');
  }
  // tàn lửa bay lên
  for (let i = 0; i < 24; i++) {
    const x = (rnd(i, 56) * W + Math.sin(o.t + i) * 5) % W;
    const y = H - ((o.t * (10 + rnd(i, 57) * 14) + rnd(i, 58) * H) % H);
    px(ctx, x, y, 1, 1, i % 3 ? '#ff8a2a' : '#ffd23a');
  }
  const dock = drawDock(ctx, W, H, 0.55, o.lit);
  return { Hy, dock };
}
