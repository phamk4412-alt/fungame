// Vẽ cá, nhân vật và đồ vật bằng pixel. Mọi hình đều dựng từ thông số (sp) trong pixelfish/data.js,
// không cần file ảnh nào, nên thêm loài mới chỉ cần thêm một dòng số liệu.

const GW = 36; // khung lưới của một con cá
const GH = 20;
const OUTLINE = '#141018';

/** Số giả ngẫu nhiên cố định theo tọa độ, để hoa văn không nhảy mỗi lần vẽ. */
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Lưới pixel của một con cá: mảng GW*GH, mỗi ô là màu hoặc null. */
export function fishGrid(sp) {
  const g = new Array(GW * GH).fill(null);
  const set = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < GW && y < GH) g[y * GW + x] = c;
  };
  const get = (x, y) => (x >= 0 && y >= 0 && x < GW && y < GH ? g[y * GW + x] : null);
  const k = sp.k || 'fish';
  if (k === 'squid') return squid(sp, set, g);
  if (k === 'sandal') return sandal(sp, set, g);

  const cy = 10;
  const L = sp.L;
  const H = sp.H;
  const x0 = k === 'sword' ? 4 : Math.max(4, Math.floor((GW - L - (k === 'eel' ? 1 : 4)) / 2) + 3);
  const x1 = x0 + L - 1;
  const half = (x) => {
    const t = (x - x0) / (L - 1);
    if (k === 'eel') return Math.max(1, H * Math.min(1, t * 5, (1 - t) * 4 + 0.5));
    if (k === 'round') return Math.max(1, H * Math.sqrt(Math.max(0, 1 - ((t - 0.5) / 0.52) ** 2)));
    // thân thon dần về đuôi, đầu hơi nhọn
    return Math.max(1, H * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.92 + 0.04), 0.75)), 0.8));
  };
  const body = [];
  // thân
  for (let x = x0; x <= x1; x++) {
    const hh = half(x);
    for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) {
      const rel = (y - cy) / hh;
      let col = rel < -0.35 ? sp.c[0] : rel > 0.4 ? sp.c[2] : sp.c[1];
      const t = (x - x0) / (L - 1);
      const p = sp.p;
      if (p === 'stripe' && (x - x0) % 4 === 1 && rel > -0.85 && rel < 0.55 && t > 0.15 && t < 0.82) col = sp.pc;
      else if (p === 'spot' && hash(x, y, 3) < 0.16 && rel < 0.5) col = sp.pc;
      else if (p === 'dots' && hash(x, y, 7) < 0.13) col = sp.pc;
      else if (p === 'scale' && (x + y) % 3 === 0 && x % 2 === 0 && rel > -0.75 && rel < 0.6 && t < 0.85) col = sp.pc;
      else if (p === 'koi' && hash(x >> 2, (y + 1) >> 1, 11) < 0.42 && t < 0.86) col = sp.pc;
      set(x, y, col);
      body.push([x, y]);
    }
  }
  // đuôi
  if (k === 'eel') {
    for (let x = x0; x < x0 + L * 0.75; x++) {
      const hh = half(x);
      set(x, Math.round(cy - hh) - 1, sp.f);
      if (x > x0 + 2) set(x, Math.round(cy + hh) + 1, sp.f);
    }
    set(x0 - 1, cy, sp.f);
    set(x0 - 2, cy, sp.f);
  } else if (k === 'round') {
    for (let y = cy - Math.round(H * 0.7); y <= cy + Math.round(H * 0.7); y++) {
      set(x0 - 1, y, sp.f);
      if (Math.abs(y - cy) % 3 !== 2) set(x0 - 2, y, sp.f);
    }
    for (let i = 1; i <= 5; i++) {
      const w = i < 3 ? 3 : 2;
      for (let d = 0; d < w; d++) {
        set(x0 + 2 + d - Math.floor(i / 2), cy - H - i, sp.f);
        set(x0 + 2 + d - Math.floor(i / 2), cy + H + i, sp.f);
      }
    }
  } else {
    const T = Math.max(3, Math.round(H * 0.95));
    for (let i = 1; i <= T; i++) {
      const spread = 1 + (i * H * 0.95) / T;
      for (let y = Math.round(cy - spread); y <= Math.round(cy + spread); y++) {
        const fork = !sp.fan && i > 1 && Math.abs(y - cy) < spread * 0.42;
        if (!fork) set(x0 - i, y, sp.f);
      }
    }
    // vây lưng và vây bụng
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / (L - 1);
      if (t > 0.28 && t < 0.68) {
        const top = Math.round(cy - half(x));
        const fh = Math.round(Math.sin(((t - 0.28) / 0.4) * Math.PI) * (H > 4 ? 3 : 2));
        for (let d = 1; d <= fh; d++) set(x - (d > 1 ? 1 : 0), top - d, sp.f);
      }
      if ((sp.fan && t > 0.3 && t < 0.62) || (t > 0.5 && t < 0.6)) {
        const bot = Math.round(cy + half(x));
        const fh = sp.fan ? 2 : 1;
        for (let d = 1; d <= fh; d++) set(x - d + 1, bot + d, sp.f);
      }
    }
  }
  // mỏ cá kiếm
  if (k === 'sword') for (let i = 1; i <= 9; i++) set(x1 + i, cy - 1, i < 4 ? sp.c[0] : sp.c[1]);
  // mắt, miệng, râu
  const ex = x1 - Math.max(2, Math.round(L * 0.13));
  const ey = Math.round(cy - half(ex) * 0.35);
  if (H >= 4) set(ex - 1, ey, '#ffffff');
  set(ex, ey, '#0c0c14');
  set(x1, cy + 1, sp.c[0]);
  if (sp.whisker) {
    set(x1 + 1, cy + 2, sp.f);
    set(x1 + 2, cy + 3, sp.f);
    set(x1 - 1, cy + Math.round(half(x1 - 1)) + 1, sp.f);
    set(x1 - 2, cy + Math.round(half(x1 - 1)) + 2, sp.f);
  }
  // mảng sáng trên lưng cho có khối
  for (let x = x0 + 2; x < x1 - 2; x++) {
    const y = Math.round(cy - half(x)) + 1;
    if (get(x, y) === sp.c[0] && hash(x, y, 5) < 0.35) set(x, y, sp.c[1]);
  }
  return outline(g);
}

function squid(sp, set, g) {
  const cy = 10;
  // thân ống nhọn ở bên trái, vây hình thoi
  for (let x = 4; x < 20; x++) {
    const t = (x - 4) / 16;
    const hh = Math.max(1, Math.min(sp.H, t * 9));
    for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) {
      const rel = (y - cy) / hh;
      let col = rel < -0.3 ? sp.c[0] : rel > 0.45 ? sp.c[2] : sp.c[1];
      if (hash(x, y, 2) < 0.18) col = sp.pc;
      set(x, y, col);
    }
  }
  for (let i = 0; i < 4; i++) {
    for (let d = 0; d <= i; d++) {
      set(5 + i, cy - 2 - d, sp.f);
      set(5 + i, cy + 2 + d, sp.f);
    }
  }
  // đầu và mắt
  for (let x = 20; x < 23; x++) for (let y = cy - 2; y <= cy + 2; y++) set(x, y, sp.c[1]);
  set(21, cy - 1, '#ffffff');
  set(22, cy - 1, '#0c0c14');
  // xúc tu lượn sóng
  for (let k = -2; k <= 2; k++) {
    const len = Math.abs(k) === 1 ? 10 : 7;
    for (let i = 0; i < len; i++) set(23 + i, cy + k + Math.round(Math.sin(i * 0.9 + k) * 0.6), i % 3 === 2 ? sp.c[0] : sp.c[1]);
  }
  return outline(g);
}

function sandal(sp, set, g) {
  const cy = 10;
  for (let x = 6; x < 30; x++) {
    const t = (x - 6) / 24;
    const hh = 3.2 + Math.sin(t * Math.PI) * 0.8 - (t > 0.45 && t < 0.6 ? 0.8 : 0);
    for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) {
      let col = sp.c[1];
      if (y <= cy - hh + 0.6) col = sp.c[2];
      else if ((x + (y % 2) * 2) % 4 === 0 && Math.abs(y - cy) < hh - 1 && x > 7 && x < 28) col = sp.c[0];
      set(x, y, col);
    }
  }
  // quai dép
  for (let x = 19; x < 27; x++) {
    set(x, cy - 5, sp.f);
    if (x === 19 || x === 26) set(x, cy - 4, sp.f);
  }
  for (let y = cy - 4; y <= cy; y++) set(22, y, sp.f);
  return outline(g);
}

function outline(g) {
  const out = g.slice();
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      if (g[y * GW + x]) continue;
      const n = (x > 0 && g[y * GW + x - 1]) || (x < GW - 1 && g[y * GW + x + 1])
        || (y > 0 && g[(y - 1) * GW + x]) || (y < GH - 1 && g[(y + 1) * GW + x]);
      if (n) out[y * GW + x] = OUTLINE;
    }
  }
  return out;
}

const cache = new Map();

/**
 * Canvas đã vẽ sẵn con cá, phóng to scale lần.
 * shadow: true thì vẽ thành bóng đen (loài chưa câu được trong sổ cá).
 */
export function fishCanvas(sp, scale = 1, shadow = false) {
  const key = JSON.stringify(sp) + scale + shadow;
  if (cache.has(key)) return cache.get(key);
  const g = fishGrid(sp);
  const cv = document.createElement('canvas');
  cv.width = GW * scale;
  cv.height = GH * scale;
  const cx = cv.getContext('2d');
  // canh giữa con cá trong khung
  let x0 = GW;
  let x1 = 0;
  let y0 = GH;
  let y1 = 0;
  g.forEach((c, i) => {
    if (!c) return;
    const x = i % GW;
    const y = Math.floor(i / GW);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  });
  const ox = Math.floor((GW - 1 - x1 - x0) / 2);
  const oy = Math.floor((GH - 1 - y1 - y0) / 2);
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      const c = g[y * GW + x];
      if (!c) continue;
      cx.fillStyle = shadow ? (c === OUTLINE ? '#0b0f18' : '#222b3b') : c;
      cx.fillRect((x + ox) * scale, (y + oy) * scale, scale, scale);
    }
  }
  cache.set(key, cv);
  return cv;
}

export const FISH_W = GW;
export const FISH_H = GH;

// Ông câu đội nón lá ngồi mép cầu ván, nhìn sang phải. Mỗi ký tự một pixel.
const FISHER = [
  '.....oooo......',
  '...oyyyyyyo....',
  '.oyyyyyyyyyyo..',
  'oooooooooooooo.',
  '....kssss......',
  '....ksses......',
  '....kssss......',
  '...bbbbbbb.....',
  '..bbbbbbbbhs...',
  '..bbbbbbbb.....',
  '..bbbbbbbb.....',
  '..ppppppppppp..',
  '..ppppppppppp..',
  '...........pp..',
  '...........pp..',
  '...........pp..',
  '..........sss..',
];
const FISHER_COLORS = {
  o: '#5a3d1a', y: '#e8c46a', k: '#2a1a10', s: '#f0b888', e: '#1a1010',
  b: '#3f6fb0', h: '#2f5590', p: '#2a2a3a',
};

/** Vẽ ông câu, góc trên trái ở (x, y). bob là độ nhấp nhô (pixel) khi đang kéo cá. */
export function drawFisher(ctx, x, y, bob = 0) {
  for (let r = 0; r < FISHER.length; r++) {
    const row = FISHER[r];
    const dy = r < 11 ? bob : 0;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      ctx.fillStyle = FISHER_COLORS[ch];
      ctx.fillRect(x + c, y + r + dy, 1, 1);
    }
  }
}

/** Vị trí bàn tay cầm cần, so với góc trên trái của ông câu. */
export const FISHER_HAND = { x: 11, y: 8 };
