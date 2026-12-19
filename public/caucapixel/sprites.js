// Vẽ cá, nhân vật và đồ vật bằng pixel. Mọi hình đều dựng từ thông số (sp) trong pixelfish/data.js,
// không cần file ảnh nào, nên thêm loài mới chỉ cần thêm một dòng số liệu.

const GW = 40; // khung lưới của một con cá
const GH = 24;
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
  if (k === 'can') return can(sp, set, g);
  if (k === 'boot') return boot(sp, set, g);
  if (k === 'bottle') return bottle(sp, set, g);
  if (k === 'ray') return ray(sp, set, g);

  const cy = 12;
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
      else if (p === 'orca' && ((rel > -0.1 && t > 0.15) || (t > 0.72 && t < 0.86 && rel > -0.75 && rel < -0.3))) col = sp.pc;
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
  // vây lưng cá mập: tam giác cao
  if (sp.shark) {
    const mx = Math.round(x0 + (L - 1) * 0.5);
    const top = Math.round(cy - half(mx));
    for (let d = 1; d <= 5; d++) for (let w = 0; w < 6 - d; w++) set(mx - 2 + w + Math.floor(d / 2), top - d, sp.c[0]);
  }
  // mỏ cá kiếm hoặc ngà kỳ lân
  if (k === 'sword') for (let i = 1; i <= (sp.tusk ? 11 : 9); i++) set(x1 + i, cy - 1 - (sp.tusk ? Math.floor(i / 4) : 0), sp.tusk || (i < 4 ? sp.c[0] : sp.c[1]));
  // cần đèn của cá đèn lồng
  if (k === 'angler') {
    const hx = x1 - 3;
    const ty = Math.round(cy - half(hx));
    for (let i = 1; i <= 4; i++) set(hx + Math.floor(i / 2), ty - i, sp.f);
    set(hx + 3, ty - 4, sp.lure);
    set(hx + 4, ty - 4, sp.lure);
    set(hx + 3, ty - 5, sp.lure);
    set(hx + 4, ty - 5, '#ffffff');
    // răng
    for (let i = 0; i < 3; i++) set(x1 - i * 2, cy + 1, '#f0f0e0');
  }
  // mắt, miệng, râu
  const ex = x1 - Math.max(2, Math.round(L * 0.13));
  const ey = Math.round(cy - half(ex) * 0.35);
  if (sp.blind) set(ex, ey, '#f8e8e4');
  else {
    if (H >= 4) set(ex - 1, ey, '#ffffff');
    set(ex, ey, '#0c0c14');
  }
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
  const cy = 12;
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
  const cy = 12;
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

function can(sp, set, g) {
  // lon nước nằm nghiêng, chữ trắng, nắp bạc
  for (let x = 12; x < 26; x++) {
    for (let y = 9; y <= 15; y++) {
      let col = y <= 10 ? sp.c[0] : y >= 14 ? sp.c[0] : sp.c[1];
      if (y === 12 && x > 14 && x < 23 && x % 2 === 0) col = sp.c[2];
      if (x === 12 || x === 25) col = sp.f;
      set(x, y, col);
    }
  }
  set(26, 11, sp.f);
  set(26, 12, sp.f);
  set(26, 13, sp.f);
  set(18, 9, '#ffffff');
  return outline(g);
}

function boot(sp, set, g) {
  // ống ủng đứng, mũi quay sang phải
  for (let y = 4; y <= 17; y++) for (let x = 13; x < 20; x++) set(x, y, x === 13 ? sp.c[0] : y < 6 ? sp.c[2] : sp.c[1]);
  for (let y = 13; y <= 17; y++) for (let x = 20; x < 27 - Math.max(0, 15 - y); x++) set(x, y, sp.c[1]);
  for (let x = 13; x < 27; x++) set(x, 18, sp.f);
  // rong rêu vắt trên ủng
  set(16, 3, '#4a8a3a');
  set(17, 2, '#4a8a3a');
  set(17, 3, '#4a8a3a');
  return outline(g);
}

function bottle(sp, set, g) {
  // chai thủy tinh nằm ngang, trong có cuộn giấy
  for (let x = 10; x < 24; x++) for (let y = 9; y <= 15; y++) set(x, y, y <= 10 ? sp.c[2] : sp.c[1]);
  for (let x = 24; x < 29; x++) for (let y = 11; y <= 13; y++) set(x, y, sp.c[1]);
  set(29, 11, sp.f);
  set(29, 12, sp.f);
  set(29, 13, sp.f);
  for (let x = 13; x < 21; x++) for (let y = 11; y <= 13; y++) set(x, y, y === 12 && x % 3 === 0 ? '#a08a5a' : '#f4e8c8');
  return outline(g);
}

function ray(sp, set, g) {
  // cá đuối nhìn từ trên xuống: thân hình thoi, đuôi dài
  const cx = 16;
  const cy = 12;
  for (let y = -sp.H; y <= sp.H; y++) {
    const w = Math.round((sp.L / 2) * (1 - Math.abs(y) / (sp.H + 1)));
    for (let x = cx - w; x <= cx + w; x++) {
      let col = Math.abs(y) < sp.H * 0.4 && Math.abs(x - cx) < w * 0.6 ? sp.c[1] : sp.c[0];
      if (hash(x, y, 4) < 0.14) col = sp.pc;
      set(x, cy + y, col);
    }
  }
  for (let i = 1; i <= 14; i++) set(cx - sp.L / 2 - i + 8, cy + Math.round(Math.sin(i * 0.5)), i > 10 ? sp.f : sp.c[0]);
  set(cx + 4, cy - 2, '#0c0c14');
  set(cx + 4, cy + 2, '#0c0c14');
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

// Ông câu ngồi mép cầu ván, nhìn sang phải. Mỗi ký tự một pixel. 4 hàng đầu là mũ, thay theo đồ đang mặc.
const BODY = [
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
const HATS = {
  nonla: { rows: ['.....oooo......', '...oyyyyyyo....', '.oyyyyyyyyyyo..', 'oooooooooooooo.'], c: { o: '#5a3d1a', y: '#e8c46a' } },
  mutrom: { rows: ['...............', '....yyyyyy.....', '....rrrrrr.....', '.yyyyyyyyyyyy..'], c: { y: '#f0d070', r: '#d02a1a' } },
  muluoitrai: { rows: ['...............', '....rrrrr......', '...rrrrrrr.....', '...rrrrrrrrrr..'], c: { r: '#d0302a' } },
  mulen: { rows: ['......w........', '....bbbbb......', '...bbbbbbb.....', '...wwwwwww.....'], c: { w: '#f4f4f4', b: '#2a7ad0' } },
  muca: { rows: ['..o.ooooo......', '..oooooooeo....', '..o.ooooooo....', '...ooooooo.....'], c: { o: '#ff8a2a', e: '#1a1010' } },
  vuongmien: { rows: ['...g.g.g.g.....', '...ggggggg.....', '...grgggbg.....', '...ggggggg.....'], c: { g: '#ffd23a', r: '#e0202a', b: '#2a8aff' } },
};
const SHIRTS = {
  aoxanh: { b: '#3f6fb0', h: '#2f5590' },
  aobaba: { b: '#ece6d8', h: '#c8c0b0' },
  aodo: { b: '#c8302a', h: '#902018' },
  aohoa: { b: '#1aa898', h: '#0e7a70', dot: '#ffd23a' },
  aophao: { b: '#ff7a1a', h: '#c05a10', stripe: '#f4f4f4' },
};
const SKIN = { k: '#2a1a10', s: '#f0b888', e: '#1a1010', p: '#2a2a3a' };

/** Vẽ ông câu, góc trên trái ở (x, y). bob là độ nhấp nhô khi đang kéo cá, look là đồ đang mặc. */
export function drawFisher(ctx, x, y, bob = 0, look = {}) {
  const hat = HATS[look.hat] || HATS.nonla;
  const shirt = SHIRTS[look.shirt] || SHIRTS.aoxanh;
  const rows = [...hat.rows, ...BODY];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const dy = r < 11 ? bob : 0;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      let col;
      if (r < 4) col = hat.c[ch];
      else if (ch === 'b' || ch === 'h') {
        col = shirt[ch];
        if (shirt.dot && ch === 'b' && (r + c) % 3 === 0) col = shirt.dot;
        if (shirt.stripe && r === 9 && ch === 'b') col = shirt.stripe;
      } else col = SKIN[ch];
      ctx.fillStyle = col;
      ctx.fillRect(x + c, y + r + dy, 1, 1);
    }
  }
}

/** Vị trí bàn tay cầm cần, so với góc trên trái của ông câu. */
export const FISHER_HAND = { x: 11, y: 8 };

function art(ctx, x, y, rows, colors) {
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch === '.') continue;
      ctx.fillStyle = colors[ch];
      ctx.fillRect(Math.round(x + c), Math.round(y + r), 1, 1);
    }
  }
}

/**
 * Vẽ thú cưng, đèn và đồ trang trí trên cầu ván. top là mặt ván, t là giây, dark là độ tối.
 * Trả về true nếu đã có đèn (để cảnh không vẽ thêm đèn dầu mặc định).
 */
export function drawDecor(ctx, look, top, t, dark, W, H) {
  const blink = Math.floor(t * 2) % 2;
  if (look.deco === 'odu') {
    // ô dù sọc che ông câu
    ctx.fillStyle = '#6a4a2a';
    ctx.fillRect(52, top - 30, 1, 30);
    const stripes = ['#e8302a', '#f4f4f4'];
    for (let r = 0; r < 6; r++) {
      const w = 6 + r * 3;
      for (let c = -w; c <= w; c++) {
        ctx.fillStyle = stripes[Math.floor((c + 30) / 4) % 2];
        ctx.fillRect(52 + c, top - 36 + r, 1, 1);
      }
    }
  }
  if (look.deco === 'chauhoa') {
    art(ctx, 27, top - 10, ['.p.m.p', 'mpmpmp', '.gggg.', '.gggg.', '..bb..', '.bbbb.', '.bbbb.', '.bbbb.', '..bb..'].slice(0, 9),
      { p: '#ff4a9a', m: '#c02a7a', g: '#3a8a3a', b: '#b0602a' });
  }
  if (look.deco === 'radio') {
    art(ctx, 27, top - 6, ['....a.', 'rrrrrr', 'rwkkwr', 'rkkkkr', 'rwkkwr', 'rrrrrr'], { a: '#c0c0c0', r: '#2a6aa0', w: '#e0e0e0', k: '#1a1a2a' });
    // nốt nhạc bay lên
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.5 + i / 3) % 1;
      const nx = 30 + Math.sin(u * 6 + i) * 4 + u * 6;
      const ny = top - 8 - u * 20;
      ctx.fillStyle = `rgba(255,230,120,${1 - u})`;
      ctx.fillRect(Math.round(nx), Math.round(ny), 2, 1);
      ctx.fillRect(Math.round(nx) + 1, Math.round(ny) - 3, 1, 3);
    }
  }
  let lit = false;
  if (look.light === 'denlong') {
    lit = true;
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(3, top - 22, 1, 22);
    ctx.fillRect(3, top - 22, 6, 1);
    art(ctx, 5, top - 21, ['.yy.', 'rrrr', 'rRRr', 'rRRr', 'rrrr', '.yy.', '.y..'], { y: '#ffd23a', r: '#c8201a', R: dark > 0.3 ? '#ffb02a' : '#e8402a' });
    if (dark > 0.3) {
      ctx.fillStyle = 'rgba(255,120,60,0.12)';
      ctx.fillRect(0, top - 28, 16, 20);
    }
  }
  if (look.light === 'dayden') {
    lit = true;
    const cols = ['#ff4a4a', '#ffd23a', '#4aff8a', '#4ab0ff', '#ff6aff'];
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(1, top - 24, 1, 24);
    ctx.fillRect(70, top - 24, 1, 24);
    for (let x = 2; x < 70; x++) {
      const y = top - 24 + Math.round(Math.sin(((x - 2) / 68) * Math.PI) * 5);
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(x, y, 1, 1);
      if (x % 6 === 0) {
        const on = (Math.floor(t * 3) + x / 6) % 2 < 1 || dark < 0.3;
        ctx.fillStyle = on ? cols[(x / 6) % cols.length] : '#3a3a3a';
        ctx.fillRect(x, y + 1, 1, 2);
      }
    }
  }
  if (look.pet === 'meo') {
    const tail = Math.sin(t * 3) > 0 ? 0 : 1;
    art(ctx, 38, top - 7, ['.o.o...', '.ooo...', '.eoe...', '.ooo..' + (tail ? '.' : 't'), 'oooooo' + (tail ? 't' : '.'), 'oooooo.', '.o..o..'],
      { o: '#d88a3a', e: '#2a1a10', t: '#d88a3a' });
    if (Math.floor(t * 0.7) % 5 === 0) {
      ctx.fillStyle = '#2a1a10';
      ctx.fillRect(40, top - 5, 3, 1); // mèo nhắm mắt lim dim
    }
  }
  if (look.pet === 'cho') {
    const wag = Math.floor(t * 6) % 2;
    art(ctx, 36, top - 8, ['oo......', 'ooo.....', 'oeoo....', 'oooon...', '.ooooooo', '.oooooo' + (wag ? 't' : '.'), '.oooooo.', '.o.o.o.o'],
      { o: '#e0b060', e: '#1a1010', n: '#1a1010', t: '#e0b060' });
  }
  if (look.pet === 'vit') {
    const vx = 80 + Math.sin(t * 0.3) * 14;
    const vy = top + 10 + Math.round(Math.sin(t * 2));
    const flip = Math.cos(t * 0.3) < 0;
    const rows = ['..yy.', '.yyeo', '.yy..', 'yyyy.', 'yyyyy', '.www.'];
    art(ctx, vx, vy, flip ? rows.map((r) => [...r].reverse().join('')) : rows, { y: '#ffd83a', e: '#1a1010', o: '#ff8a1a', w: 'rgba(255,255,255,0.5)' });
  }
  return lit;
}
