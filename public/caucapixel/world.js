// Thế giới nhìn từ trên xuống: sảnh chính (chợ cá, tiệm xe, tiệm đồ câu) và 6 bản đồ câu cá.
// Mặt đất được vẽ từng pixel một lần khi vào bản đồ (cỏ, đường đất, bờ nước, độ sâu),
// còn nước lấp lánh, bóng cá, xe và đèn đêm thì vẽ lại mỗi khung hình.

export const T = 16; // cạnh một ô đất, tính bằng pixel

// ---------- số ngẫu nhiên và nhiễu ----------
function hash2(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s);
  const b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s);
  const d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s) {
  return vnoise(x / 22, y / 22, s) * 0.55 + vnoise(x / 9, y / 9, s + 7) * 0.3 + vnoise(x / 3, y / 3, s + 13) * 0.15;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// ---------- bảng màu theo từng bản đồ ----------
const THEMES = {
  hub: { ground: ['#4f8f3a', '#5c9e40', '#68ab48', '#76b853'], tuft: '#8cc95e', path: ['#b9925c', '#a88250'], edge: '#3f7a30', shallow: '#59b8cf', deep: '#1f6a8f', rim: '#d8c48a' },
  ao: { ground: ['#4c8a34', '#5a9a3c', '#67a845', '#74b44f'], tuft: '#93cc62', path: ['#b48a54', '#a07a48'], edge: '#3d7429', shallow: '#5fae9c', deep: '#21645e', rim: '#8a7a48' },
  song: { ground: ['#6a9440', '#77a248', '#84ae50', '#90b95a'], tuft: '#a8cc6a', path: ['#c09a62', '#ab8752'], edge: '#557a34', shallow: '#7aa89a', deep: '#2f5e64', rim: '#9a8a5a' },
  suoi: { ground: ['#2f6a2e', '#387836', '#43843d', '#4f9246'], tuft: '#6aae56', path: ['#9a7a52', '#86683f'], edge: '#255a24', shallow: '#5ac8c0', deep: '#16607a', rim: '#7a7a6a' },
  bien: { ground: ['#e2cc8e', '#e8d498', '#eedca4', '#f3e4b2'], tuft: '#d4bc7a', path: ['#cdb27a', '#c0a46c'], edge: '#d0b878', shallow: '#4cc8dc', deep: '#0f4e8c', rim: '#f8f0d8' },
  bang: { ground: ['#d6e2ee', '#e0eaf4', '#e9f0f8', '#f3f7fc'], tuft: '#c4d4e6', path: ['#b8c4d4', '#a8b6c8'], edge: '#c2d0e2', shallow: '#78c6e6', deep: '#1e4f86', rim: '#ffffff' },
  hang: { ground: ['#2e2230', '#352834', '#3d2e3a', '#463642'], tuft: '#55414e', path: ['#5a4648', '#4c3a3e'], edge: '#261c28', shallow: '#2ab8b8', deep: '#0a2a44', rim: '#6affee' },
};

// ---------- dựng bản đồ ----------
function newMap(id, theme, w, h, seed) {
  const n = w * h;
  return {
    id, theme, w, h, seed,
    water: new Float32Array(n), path: new Float32Array(n), plaza: new Float32Array(n),
    lava: new Float32Array(n), ice: new Float32Array(n), field: new Float32Array(n),
    block: new Uint8Array(n), spot: new Int8Array(n).fill(-1), depth: new Float32Array(n),
    objects: [], zones: [], lights: [], labels: [], spawn: { x: (w * T) / 2, y: (h - 2) * T }, gates: {},
  };
}
const idx = (m, x, y) => y * m.w + x;
const inside = (m, x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h;

function blob(m, field, cx, cy, rx, ry, seed, val = 1, spot = -1) {
  for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) {
    for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
      if (!inside(m, x, y)) continue;
      const a = Math.atan2(y - cy, x - cx);
      const wob = 1 + (vnoise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, seed) - 0.5) * 0.45;
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (d <= wob) {
        m[field][idx(m, x, y)] = val;
        if (spot >= 0) m.spot[idx(m, x, y)] = spot;
      }
    }
  }
}
function rect(m, field, x0, y0, x1, y1, val = 1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(m, x, y)) m[field][idx(m, x, y)] = val;
}
function line(m, field, pts, width, val = 1, spot = -1) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 3);
    for (let k = 0; k <= steps; k++) {
      const x = ax + ((bx - ax) * k) / steps;
      const y = ay + ((by - ay) * k) / steps;
      for (let dy = -width; dy <= width; dy++) {
        for (let dx = -width; dx <= width; dx++) {
          if (dx * dx + dy * dy > width * width + 0.5) continue;
          const tx = Math.round(x + dx);
          const ty = Math.round(y + dy);
          if (!inside(m, tx, ty)) continue;
          m[field][idx(m, tx, ty)] = val;
          if (spot >= 0) m.spot[idx(m, tx, ty)] = spot;
        }
      }
    }
  }
}

/** Khoảng cách tới bờ (theo ô) cho từng ô nước, để tô nước sâu dần ra giữa. */
function computeDepth(m) {
  const q = [];
  for (let i = 0; i < m.w * m.h; i++) {
    m.depth[i] = m.water[i] > 0.5 ? 99 : 0;
    if (m.water[i] <= 0.5) q.push(i);
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const x = i % m.w;
    const y = Math.floor(i / m.w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inside(m, nx, ny)) continue;
      const j = idx(m, nx, ny);
      if (m.depth[j] > m.depth[i] + 1) {
        m.depth[j] = m.depth[i] + 1;
        q.push(j);
      }
    }
  }
  for (let i = 0; i < m.w * m.h; i++) if (m.depth[i] === 99) m.depth[i] = 6;
}

/** Đặt vật trang trí ngẫu nhiên lên những ô trống. */
function scatter(m, r, kind, count, opts = {}) {
  let placed = 0;
  for (let tries = 0; tries < count * 30 && placed < count; tries++) {
    const x = Math.floor(r() * m.w);
    const y = Math.floor(r() * m.h);
    if (opts.area && !opts.area(x, y)) continue;
    let ok = true;
    const pad = opts.pad ?? 1;
    for (let dy = -pad; dy <= pad && ok; dy++) {
      for (let dx = -pad; dx <= pad && ok; dx++) {
        if (!inside(m, x + dx, y + dy)) continue;
        const j = idx(m, x + dx, y + dy);
        if (m.water[j] > 0 && !opts.onWater) ok = false;
        if (m.path[j] > 0 || m.plaza[j] > 0 || m.lava[j] > 0 || m.block[j] || m.field[j] > 0) ok = false;
      }
    }
    if (opts.onWater) ok = m.water[idx(m, x, y)] > 0 && m.depth[idx(m, x, y)] >= (opts.minDepth || 1);
    if (!ok) continue;
    const o = { kind, x: x * T + 4 + r() * 8, y: y * T + 4 + r() * 8, s: r(), ...(opts.extra || {}) };
    m.objects.push(o);
    if (opts.solid) m.block[idx(m, x, y)] = 1;
    placed++;
  }
}

function gate(m, id, tx, ty, label, to, side) {
  const g = { id, x: tx * T + T / 2, y: ty * T + T / 2, label, to, side };
  m.gates[id] = g;
  m.objects.push({ kind: 'gate', x: g.x, y: g.y, to, side });
  m.zones.push({ kind: 'gate', x: g.x, y: g.y, r: 22, to, label });
}

/** Sảnh chính: quảng trường đài phun nước, chợ cá, tiệm xe, tiệm đồ câu, bảng tin và 6 cổng ra bản đồ. */
function buildHub() {
  const m = newMap('hub', 'hub', 30, 44, 7);
  const r = rng(77);
  // hai đại lộ ngang và một phố chính dọc
  line(m, 'plaza', [[0, 12], [29, 12]], 1.2);
  line(m, 'plaza', [[0, 34], [29, 34]], 1.2);
  line(m, 'plaza', [[15, 0], [15, 43]], 1.2);
  blob(m, 'plaza', 15, 23, 5.5, 5.5, 3);
  // lối nhỏ tới cửa các tiệm
  line(m, 'path', [[7, 24], [7, 27], [12, 25]], 0.8);
  line(m, 'path', [[23, 24], [23, 27], [18, 25]], 0.8);
  line(m, 'path', [[7, 10], [7, 11]], 0.8);
  line(m, 'path', [[22, 10], [22, 11]], 0.8);
  // các tòa nhà: x0, y0, rộng, cao (ô), cửa nhìn xuống dưới
  const B = [
    { id: 'market', x: 3, y: 17, w: 8, h: 6, name: 'Chợ Cá', roof: ['#2a6ab0', '#f2f2f2'], sign: '🐟', door: [7, 23] },
    { id: 'garage', x: 19, y: 17, w: 8, h: 6, name: 'Tiệm Xe', roof: ['#b8342a', '#d8483a'], sign: '🛵', door: [23, 23] },
    { id: 'tackle', x: 3, y: 4, w: 8, h: 6, name: 'Tiệm Đồ Câu', roof: ['#3a8a4a', '#4aa05a'], sign: '🎣', door: [7, 10] },
    { id: 'board', x: 19, y: 5, w: 6, h: 5, name: 'Bảng Tin & Lão Ngư', roof: ['#8a5a2a', '#a06a34'], sign: '📜', door: [22, 10] },
  ];
  for (const b of B) {
    rect(m, 'block', b.x, b.y, b.x + b.w - 1, b.y + b.h - 1);
    m.objects.push({ kind: 'building', ...b });
    m.zones.push({ kind: 'shop', shop: b.id, x: b.door[0] * T + 8, y: b.door[1] * T + 12, r: 20, label: b.name });
    m.labels.push({ x: (b.x + b.w / 2) * T, y: b.y * T - 4, text: b.name });
    m.lights.push({ x: b.door[0] * T + 8, y: b.door[1] * T + 2, r: 40, c: [255, 200, 120] });
  }
  // đài phun nước giữa quảng trường
  rect(m, 'block', 14, 22, 16, 24);
  m.objects.push({ kind: 'fountain', x: 15 * T + 8, y: 23 * T + 8 });
  // sạp cá trước chợ, xe trưng bày trước tiệm xe
  m.objects.push({ kind: 'stall', x: 4 * T, y: 24 * T + 2 }, { kind: 'stall', x: 9 * T, y: 24 * T + 2, alt: 1 });
  m.objects.push({ kind: 'display', v: 'cub', x: 20 * T + 4, y: 25 * T + 8 }, { kind: 'display', v: 'jeep', x: 26 * T, y: 25 * T + 8 });
  m.objects.push({ kind: 'rack', x: 4 * T, y: 11 * T - 2 });
  // cổng ra 6 bản đồ
  gate(m, 'ao', 0, 12, 'Ao Làng', 'ao', 'w');
  gate(m, 'song', 15, 0, 'Sông Quê', 'song', 'n');
  gate(m, 'suoi', 29, 12, 'Suối Thác Rừng', 'suoi', 'e');
  gate(m, 'bien', 0, 34, 'Biển Đảo', 'bien', 'w');
  gate(m, 'bang', 15, 43, 'Hồ Băng Cực Quang', 'bang', 's');
  gate(m, 'hang', 29, 34, 'Hang Dung Nham', 'hang', 'e');
  // đèn đường dọc đại lộ
  for (const x of [4, 10, 20, 26]) for (const y of [10, 14, 32, 36]) addLamp(m, x, y);
  for (const y of [5, 17, 29, 39]) for (const x of [13, 17]) addLamp(m, x, y);
  // công viên phía dưới: hồ cảnh nhỏ, bồn hoa, ghế đá
  blob(m, 'water', 7, 40, 3, 1.8, 9);
  m.objects.push({ kind: 'bench', x: 6 * T, y: 37 * T + 6 }, { kind: 'bench', x: 22 * T, y: 37 * T + 6 }, { kind: 'bench', x: 11 * T, y: 28 * T + 4 });
  m.objects.push({ kind: 'house', x: 20, y: 38, w: 5, h: 4 });
  rect(m, 'block', 20, 38, 24, 41);
  computeDepth(m);
  scatter(m, r, 'flowerbed', 14, { pad: 1, extra: {} });
  scatter(m, r, 'tree', 46, { pad: 1, solid: true, extra: { t: 'round' } });
  scatter(m, r, 'bush', 20, { pad: 0 });
  // hàng rào cây ở mép, chừa lối cổng
  m.spawn = { x: 15 * T + 8, y: 28 * T };
  return m;
}

function addLamp(m, x, y) {
  if (!inside(m, x, y) || m.block[idx(m, x, y)] || m.plaza[idx(m, x, y)] > 0 || m.water[idx(m, x, y)] > 0) return;
  m.objects.push({ kind: 'lamp', x: x * T + 8, y: y * T + 10 });
  m.block[idx(m, x, y)] = 1;
  m.lights.push({ x: x * T + 8, y: y * T - 2, r: 46, c: [255, 210, 130] });
}

/** Bản đồ câu cá: cổng về sảnh ở dưới, đường đất vòng qua 3 vũng nước. */
function buildFishing(place, spots) {
  const seed = { ao: 11, song: 23, suoi: 37, bien: 41, bang: 53, hang: 67 }[place];
  const m = newMap(place, place, 34, 46, seed);
  const r = rng(seed * 101);
  const loop = [[17, 45], [17, 37], [9, 31], [8, 22], [13, 16], [21, 16], [26, 22], [26, 31], [17, 37]];
  line(m, 'path', loop, 1);
  // ba vũng nước: gần cổng, bên phải, vũng sâu phía trên
  const W = {
    ao: [[6, 39, 3.5, 2.6], [28, 27, 3.6, 5], [16, 8, 9, 5]],
    song: [[6, 39, 4, 2.5], [30, 26, 3, 7], [17, 7, 15, 4.5]],
    suoi: [[6, 39, 3, 2.4], [29, 26, 3.4, 4.2], [15, 8, 8, 5]],
    bien: [[6, 40, 4, 3], [29, 27, 3.8, 4.4], [17, 4, 20, 6.5]],
    bang: [[6, 39, 2.6, 2.2], [28, 27, 4, 4.6], [16, 8, 9.5, 5.2]],
    hang: [[6, 39, 3.2, 2.4], [28, 27, 3.8, 4.6], [16, 8, 9, 5]],
  }[place];
  W.forEach(([cx, cy, rx, ry], i) => blob(m, 'water', cx, cy, rx, ry, seed + i, 1, i));
  if (place === 'song') line(m, 'water', [[33, 13], [31, 20], [30, 30], [33, 36]], 1.6, 1, 1); // nhánh sông chảy qua
  if (place === 'suoi') line(m, 'water', [[15, 12], [20, 18], [24, 21], [29, 24]], 0.9, 1, 1); // dòng suối nối hai vũng
  // nối đường tới mép từng vũng
  line(m, 'path', [[9, 34], [8, 37]], 0.8);
  line(m, 'path', [[26, 26], [24, 27]], 0.6);
  line(m, 'path', [[16, 16], [16, 14]], 0.8);
  // đường không được chạy qua nước: chỗ trùng thì làm cầu ván
  for (let i = 0; i < m.w * m.h; i++) {
    if (m.path[i] > 0 && m.water[i] > 0) {
      m.water[i] = 0;
      m.spot[i] = -1;
      m.objects.push({ kind: 'bridge', x: (i % m.w) * T, y: Math.floor(i / m.w) * T });
    }
  }
  computeDepth(m);
  // địa hình riêng
  if (place === 'ao') {
    rect(m, 'field', 19, 33, 31, 41);
    rect(m, 'field', 1, 24, 5, 32);
    for (let i = 0; i < m.w * m.h; i++) if (m.path[i] > 0) m.field[i] = 0;
    for (let i = 0; i < m.w * m.h; i++) if (m.field[i] > 0) m.block[i] = 1;
    scatter(m, r, 'lotus', 22, { onWater: true, minDepth: 1 });
    scatter(m, r, 'tree', 30, { pad: 1, solid: true, extra: { t: 'bamboo' } });
    scatter(m, r, 'tree', 14, { pad: 1, solid: true, extra: { t: 'round' } });
    m.objects.push({ kind: 'hut', x: 27 * T, y: 9 * T });
    rect(m, 'block', 26, 8, 29, 10);
    scatter(m, r, 'buffalo', 2, { pad: 2, solid: true });
  } else if (place === 'song') {
    scatter(m, r, 'boat', 3, { onWater: true, minDepth: 2 });
    scatter(m, r, 'reed', 30, { pad: 0, area: (x, y) => nearWater(m, x, y, 2) });
    scatter(m, r, 'tree', 36, { pad: 1, solid: true, extra: { t: 'round' } });
    scatter(m, r, 'tree', 10, { pad: 1, solid: true, extra: { t: 'palm' } });
  } else if (place === 'suoi') {
    m.objects.push({ kind: 'falls', x: 15 * T, y: 1 * T });
    rect(m, 'block', 9, 0, 22, 2);
    scatter(m, r, 'rock', 14, { onWater: true, minDepth: 1 });
    scatter(m, r, 'rock', 16, { pad: 1, solid: true });
    scatter(m, r, 'tree', 70, { pad: 0, solid: true, extra: { t: 'pine' } });
    scatter(m, r, 'tree', 20, { pad: 1, solid: true, extra: { t: 'round' } });
  } else if (place === 'bien') {
    scatter(m, r, 'tree', 24, { pad: 1, solid: true, extra: { t: 'palm' } });
    scatter(m, r, 'rock', 18, { pad: 0, solid: true, area: (x, y) => x > 22 && y > 20 && y < 34 });
    scatter(m, r, 'shell', 30, { pad: 0 });
    scatter(m, r, 'umbrella', 4, { pad: 1, solid: true });
    scatter(m, r, 'boat', 2, { onWater: true, minDepth: 3 });
  } else if (place === 'bang') {
    for (let i = 0; i < m.w * m.h; i++) {
      const x = i % m.w;
      const y = Math.floor(i / m.w);
      if (m.water[i] <= 0 && nearWater(m, x, y, 2) && m.path[i] <= 0) m.ice[i] = 1;
    }
    scatter(m, r, 'tree', 46, { pad: 1, solid: true, extra: { t: 'pine', snow: 1 } });
    m.objects.push({ kind: 'igloo', x: 4 * T, y: 16 * T });
    rect(m, 'block', 3, 15, 5, 16);
    scatter(m, r, 'rock', 8, { pad: 1, solid: true, extra: { snow: 1 } });
  } else if (place === 'hang') {
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const edge = Math.min(x, y, m.w - 1 - x) + vnoise(x * 0.4, y * 0.4, 5) * 3;
        if (edge < 2.2 && m.water[idx(m, x, y)] <= 0 && m.path[idx(m, x, y)] <= 0) m.block[idx(m, x, y)] = 2;
      }
    }
    blob(m, 'lava', 25, 39, 4, 2.5, 3);
    blob(m, 'lava', 4, 22, 2, 3, 4);
    blob(m, 'lava', 28, 9, 2.6, 2, 5);
    for (let i = 0; i < m.w * m.h; i++) if (m.path[i] > 0) m.lava[i] = 0;
    for (let i = 0; i < m.w * m.h; i++) if (m.lava[i] > 0) m.block[i] = 1;
    scatter(m, r, 'crystal', 26, { pad: 1, solid: true });
    scatter(m, r, 'stalag', 30, { pad: 1, solid: true });
    for (const o of m.objects) if (o.kind === 'crystal') m.lights.push({ x: o.x, y: o.y - 4, r: 30, c: [120, 255, 230] });
    for (const [x, y] of [[25, 39], [4, 22], [28, 9]]) m.lights.push({ x: x * T, y: y * T, r: 70, c: [255, 120, 40] });
  }
  if (place !== 'hang') scatter(m, r, 'bush', 24, { pad: 0 });
  if (['ao', 'song', 'suoi'].includes(place)) scatter(m, r, 'flower', 50, { pad: 0 });
  // chỗ câu: mỗi vũng một cột mốc có đèn và tên
  spots.forEach((sp, i) => {
    const s = shoreNearPath(m, i);
    if (!s) return;
    m.objects.push({ kind: 'marker', x: s.x, y: s.y, i });
    m.lights.push({ x: s.x, y: s.y - 10, r: 40, c: [255, 220, 140] });
    m.labels.push({ x: s.x, y: s.y - 22, text: sp.name, spot: i });
  });
  gate(m, 'hub', 17, 45, 'Sảnh Chính', 'hub', 's');
  m.spawn = { x: 17 * T + 8, y: 42 * T };
  return m;
}

function nearWater(m, x, y, r) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inside(m, x + dx, y + dy) && m.water[idx(m, x + dx, y + dy)] > 0) return true;
  return false;
}

/** Ô đất sát vũng nước thứ i và gần đường nhất, để cắm cột mốc chỗ câu. */
function shoreNearPath(m, spotI) {
  let best = null;
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const i = idx(m, x, y);
      if (m.water[i] > 0 || m.block[i]) continue;
      let touch = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(m, x + dx, y + dy) && m.spot[idx(m, x + dx, y + dy)] === spotI) touch = true;
      if (!touch) continue;
      let dPath = 99;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (inside(m, x + dx, y + dy) && m.path[idx(m, x + dx, y + dy)] > 0) dPath = Math.min(dPath, Math.hypot(dx, dy));
      if (!best || dPath < best.d) best = { x: x * T + 8, y: y * T + 10, d: dPath };
    }
  }
  return best;
}

// ---------- lấy mẫu trường mềm (bờ cong thay vì ô vuông) ----------
function sample(m, arr, px, py) {
  const u = px / T - 0.5;
  const v = py / T - 0.5;
  const x0 = Math.max(0, Math.min(m.w - 1, Math.floor(u)));
  const y0 = Math.max(0, Math.min(m.h - 1, Math.floor(v)));
  const x1 = Math.min(m.w - 1, x0 + 1);
  const y1 = Math.min(m.h - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, u - x0));
  const fy = Math.max(0, Math.min(1, v - y0));
  const a = arr[y0 * m.w + x0];
  const b = arr[y0 * m.w + x1];
  const c = arr[y1 * m.w + x0];
  const d = arr[y1 * m.w + x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function waterVal(m, px, py) {
  return sample(m, m.water, px, py) + (vnoise(px / 7, py / 7, m.seed) - 0.5) * 0.36;
}
function softVal(m, arr, px, py, s) {
  return sample(m, arr, px, py) + (vnoise(px / 5, py / 5, m.seed + s) - 0.5) * 0.3;
}

/** Điểm (px, py) có bị chặn không: nước, dung nham, cây, đá, nhà, mép bản đồ. */
export function blocked(m, px, py) {
  if (px < 2 || py < 2 || px > m.w * T - 2 || py > m.h * T - 2) return true;
  const tx = Math.floor(px / T);
  const ty = Math.floor(py / T);
  if (m.block[idx(m, tx, ty)]) return true;
  if (waterVal(m, px, py) > 0.5) return true;
  if (sample(m, m.lava, px, py) > 0.55) return true;
  return false;
}

/** Vũng nước gần nhất trong bán kính r (pixel), trả về chỉ số vũng hoặc -1. */
export function spotNear(m, px, py, r = 20) {
  let best = -1;
  let bd = 1e9;
  for (let a = 0; a < 16; a++) {
    for (const rr of [8, 14, r]) {
      const x = px + Math.cos((a / 16) * Math.PI * 2) * rr;
      const y = py + Math.sin((a / 16) * Math.PI * 2) * rr;
      if (waterVal(m, x, y) <= 0.5) continue;
      const tx = Math.max(0, Math.min(m.w - 1, Math.floor(x / T)));
      const ty = Math.max(0, Math.min(m.h - 1, Math.floor(y / T)));
      let s = m.spot[idx(m, tx, ty)];
      if (s < 0) s = nearestSpot(m, tx, ty);
      if (s >= 0 && rr < bd) {
        bd = rr;
        best = s;
      }
    }
  }
  return best;
}
function nearestSpot(m, tx, ty) {
  for (let r = 1; r < 4; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (inside(m, tx + dx, ty + dy) && m.spot[idx(m, tx + dx, ty + dy)] >= 0) return m.spot[idx(m, tx + dx, ty + dy)];
    }
  }
  return -1;
}

// ---------- vẽ mặt đất từng pixel ----------
function paintGround(m) {
  const th = THEMES[m.theme];
  const W = m.w * T;
  const H = m.h * T;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(W, H);
  const d = img.data;
  const ground = th.ground.map(hex);
  const tuft = hex(th.tuft);
  const pathC = th.path.map(hex);
  const edge = hex(th.edge);
  const shallow = hex(th.shallow);
  const deep = hex(th.deep);
  const rim = hex(th.rim);
  const stone = [hex('#c9b99c'), hex('#bba98a'), hex('#d6c8ae'), hex('#b29e80')];
  const mortar = hex('#8e7c62');
  const iceC = [hex('#cfe6f6'), hex('#bcdcf0'), hex('#e4f2fc')];
  const lavaC = [hex('#ff5a10'), hex('#ffb02a'), hex('#c02a08')];
  const fieldC = [hex('#6cbf3a'), hex('#5aa832'), hex('#3f8f9a')];
  m.sparkles = [];
  m.shore = [];
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      let c;
      const wv = waterVal(m, px, py);
      const n = fbm(px, py, m.seed);
      const tb = m.block[Math.floor(py / T) * m.w + Math.floor(px / T)];
      if (tb === 2) {
        // vách đá hang
        const k = vnoise(px / 5, py / 5, 12);
        c = k > 0.6 ? [74, 58, 70] : k > 0.35 ? [52, 40, 50] : [34, 26, 34];
        if (hash2(px, py, 14) < 0.02) c = [110, 90, 100];
      } else if (sample(m, m.lava, px, py) > 0.5 + (vnoise(px / 6, py / 6, 9) - 0.5) * 0.3) {
        const k = vnoise(px / 4, py / 4, 3);
        c = k > 0.62 ? lavaC[1] : k < 0.3 ? lavaC[2] : lavaC[0];
      } else if (wv > 0.5) {
        const dep = Math.min(1, sample(m, m.depth, px, py) / 3.2);
        const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(py & 3) * 4 + (px & 3)] / 16;
        const q = Math.min(1, Math.floor(dep * 6 + bayer) / 6);
        c = mix(shallow, deep, q);
        if (wv < 0.56) c = mix(c, [255, 255, 255], 0.45);
        else if (vnoise(px / 3, py / 1.2, 21) > 0.78) c = mix(c, [255, 255, 255], 0.12);
        if (m.theme === 'hang') c = mix(c, [120, 255, 240], Math.max(0, 0.25 - dep * 0.25));
        if (wv < 0.53 && hash2(px, py, 2) < 0.25) m.shore.push(px, py);
        else if (hash2(px, py, 5) < 0.004) m.sparkles.push(px, py);
      } else if (wv > 0.42) {
        c = mix(rim, ground[0], (0.5 - wv) * 6);
        if (m.theme === 'bien' || m.theme === 'bang') c = rim;
      } else {
        const shade = Math.min(3, Math.floor(n * 4.2 - 0.3));
        c = ground[Math.max(0, shade)];
        const h = hash2(px, py, 1);
        if (h < 0.045) c = h < 0.02 ? tuft : mix(c, [0, 0, 0], 0.12);
        const pv = softVal(m, m.path, px, py, 3);
        const pl = softVal(m, m.plaza, px, py, 4) + (vnoise(px / 5, py / 5, 4) - 0.5) * -0.3;
        const iv = softVal(m, m.ice, px, py, 6);
        const fv = sample(m, m.field, px, py);
        if (fv > 0.5) {
          // ruộng lúa: luống xanh xen nước
          c = (py >> 2) % 3 === 2 ? fieldC[2] : (px + (py >> 2)) % 5 === 0 ? fieldC[1] : fieldC[0];
          if ((py >> 2) % 3 === 2 && hash2(px, py, 8) < 0.1) c = mix(c, [255, 255, 255], 0.4);
        } else if (pl > 0.5) {
          // gạch lát quảng trường
          const row = Math.floor(py / 5);
          const off = (row % 2) * 4;
          const col = Math.floor((px + off) / 8);
          if (py % 5 === 0 || (px + off) % 8 === 0) c = mortar;
          else c = stone[Math.floor(hash2(col, row, 9) * 4)];
          if (pl < 0.56) c = mix(c, edge, 0.5);
        } else if (pv > 0.5) {
          c = hash2(px, py, 3) < 0.07 ? pathC[1] : pathC[0];
          if (hash2(px >> 1, py >> 1, 4) < 0.025) c = mix(c, [255, 255, 255], 0.3);
          if (pv < 0.56) c = mix(c, edge, 0.35);
        } else if (pv > 0.44) {
          c = edge;
        } else if (iv > 0.5) {
          c = iceC[Math.floor(vnoise(px / 6, py / 6, 2) * 2.99)];
          if (hash2(px, py, 6) < 0.01) c = [255, 255, 255];
        }
      }
      const o = (py * W + px) * 4;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
      d[o + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0);
  return cv;
}

// ---------- vẽ vật thể ----------
function P(ctx, x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
function disc(ctx, cx, cy, r, c, sy = 1) {
  ctx.fillStyle = c;
  for (let y = -Math.ceil(r * sy); y <= Math.ceil(r * sy); y++) {
    const w = Math.round(Math.sqrt(Math.max(0, r * r - (y / sy) * (y / sy))));
    ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
  }
}
function shadow(ctx, x, y, r, sy = 0.5) {
  disc(ctx, x + 2, y + 2, r, 'rgba(10,20,20,0.28)', sy);
}

function drawTree(g, top, o) {
  const s = 0.8 + o.s * 0.5;
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  if (o.t === 'bamboo') {
    shadow(g, x, y + 2, 7 * s);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + o.s;
      const lx = x + Math.cos(a) * 4 * s;
      const ly = y - 6 + Math.sin(a) * 3 * s;
      disc(top, lx, ly, 4 * s, '#2f6a24');
      disc(top, lx - 1, ly - 1, 3 * s, '#4f9a34');
      P(top, lx - 1, ly - 2, 2, 1, '#8ad05a');
    }
    P(g, x - 1, y - 2, 1, 4, '#8a9a3a');
    P(g, x + 1, y - 2, 1, 4, '#7a8a2a');
    return;
  }
  if (o.t === 'pine') {
    shadow(g, x, y + 1, 6 * s);
    P(g, x - 1, y - 2, 2, 4, '#5a3a22');
    for (let r = 0; r < 4; r++) {
      const rad = (7 - r * 1.6) * s;
      disc(top, x, y - 5 - r * 3, rad, r % 2 ? '#1f5a34' : '#2a6e40');
      disc(top, x - 1, y - 6 - r * 3, rad * 0.55, '#3f8a52');
      if (o.snow) disc(top, x - 1, y - 7 - r * 3, rad * 0.5, '#f4f8ff');
    }
    return;
  }
  if (o.t === 'palm') {
    shadow(g, x + 3, y + 1, 7 * s);
    P(g, x - 1, y - 4, 2, 6, '#8a6a3a');
    const cols = ['#2f8a3a', '#46a84a', '#6ac85a'];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + o.s;
      for (let i = 1; i < 9 * s; i++) P(top, x + Math.cos(a) * i, y - 8 + Math.sin(a) * i * 0.8 + (i * i) / 30, 2, 1, cols[i % 3]);
    }
    disc(top, x, y - 8, 2, '#6a4a2a');
    return;
  }
  // cây tán tròn
  const r = 8 * s;
  shadow(g, x + 2, y + 2, r * 0.95);
  P(g, x - 1, y - 2, 3, 5, '#5a3a22');
  disc(top, x, y - 7, r + 1, '#1e4a1e');
  disc(top, x, y - 7, r, '#2f6a2a');
  disc(top, x - 1, y - 8, r * 0.78, '#3f8434');
  disc(top, x - 2, y - 10, r * 0.45, '#5aa444');
  P(top, x - 3, y - 12, 2, 1, '#86c862');
  if (o.s > 0.7) for (let k = 0; k < 3; k++) P(top, x - 4 + k * 4, y - 9 + (k % 2) * 3, 1, 1, '#ff6a6a'); // quả chín
}

function drawBuilding(g, o) {
  const x = o.x * T;
  const y = o.y * T;
  const w = o.w * T;
  const h = o.h * T;
  const wallH = 18;
  shadow(g, x + w / 2 + 3, y + h - 2, w / 2, 0.25);
  // mái
  const roofH = h - wallH;
  for (let r = 0; r < roofH; r++) {
    const stripe = Math.floor(r / 4) % 2;
    P(g, x - 2, y + r, w + 4, 1, o.roof[stripe]);
    if (r % 4 === 3) P(g, x - 2, y + r, w + 4, 1, 'rgba(0,0,0,0.15)');
  }
  P(g, x - 2, y, w + 4, 2, 'rgba(255,255,255,0.25)');
  P(g, x - 2, y + roofH - 2, w + 4, 2, 'rgba(0,0,0,0.3)');
  // tường và cửa
  P(g, x, y + roofH, w, wallH, '#e8dcc4');
  P(g, x, y + roofH, w, 2, '#c8b89c');
  const dx = (o.door[0] - o.x) * T + 2;
  P(g, x + dx, y + roofH + 5, 12, wallH - 5, '#5a3a22');
  P(g, x + dx + 2, y + roofH + 7, 8, wallH - 7, '#3a2414');
  P(g, x + dx + 9, y + roofH + 12, 1, 2, '#ffd23a');
  for (const wx of [6, w - 18]) {
    if (Math.abs(wx - dx) < 14) continue;
    P(g, x + wx, y + roofH + 5, 12, 8, '#6a4a2a');
    P(g, x + wx + 1, y + roofH + 6, 10, 6, '#9ad0f0');
    P(g, x + wx + 1, y + roofH + 6, 4, 2, '#d8f0ff');
  }
  // bảng hiệu
  P(g, x + w / 2 - 22, y + roofH - 8, 44, 10, '#2a1a10');
  P(g, x + w / 2 - 21, y + roofH - 7, 42, 8, '#f4e2b0');
  g.font = '8px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(o.sign, x + w / 2, y + roofH - 3);
}

function drawObject(g, top, o, m) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  switch (o.kind) {
    case 'tree': return drawTree(g, top, o);
    case 'building': return drawBuilding(g, o);
    case 'bush':
      shadow(g, x, y + 1, 4);
      disc(g, x, y - 1, 4, m.theme === 'bang' ? '#a8b8c8' : '#2f6a2a');
      disc(g, x - 1, y - 2, 3, m.theme === 'bang' ? '#e8f0f8' : '#4a8a3a');
      P(g, x - 2, y - 3, 1, 1, '#8ad05a');
      return;
    case 'flower': {
      const cols = ['#ff6a9a', '#ffd23a', '#ffffff', '#b86aff', '#ff8a3a'];
      for (let k = 0; k < 3; k++) P(g, x + k * 3 - 3, y + ((k * 7) % 3), 2, 2, cols[Math.floor(o.s * 5 + k) % 5]);
      return;
    }
    case 'flowerbed':
      P(g, x - 9, y - 5, 18, 10, '#7a5a3a');
      P(g, x - 8, y - 4, 16, 8, '#4a3020');
      for (let k = 0; k < 14; k++) P(g, x - 7 + (k % 7) * 2 + (k > 6 ? 1 : 0), y - 3 + (k > 6 ? 3 : 0), 2, 2, ['#ff4a7a', '#ffd23a', '#ff8ad0', '#ffffff'][k % 4]);
      return;
    case 'rock':
      shadow(g, x, y + 1, 5);
      disc(g, x, y - 1, 5, '#6a6a72', 0.7);
      disc(g, x - 1, y - 2, 3.5, '#8a8a92', 0.7);
      P(g, x - 2, y - 4, 2, 1, '#b0b0b8');
      if (o.snow) disc(g, x - 1, y - 3, 3, '#f4f8ff', 0.5);
      return;
    case 'lotus':
      disc(g, x, y, 4, '#3a8a3a', 0.7);
      disc(g, x - 1, y - 1, 3, '#5aac4a', 0.7);
      P(g, x, y, 4, 1, '#2a6a2a');
      if (o.s > 0.55) {
        P(g, x - 1, y - 3, 3, 2, '#ff8ab8');
        P(g, x, y - 4, 1, 1, '#ffd0e4');
      }
      return;
    case 'reed':
      for (let k = 0; k < 4; k++) {
        P(g, x + k * 2, y - 6 + (k % 2), 1, 7, '#6a8a3a');
        P(g, x + k * 2, y - 8 + (k % 2), 1, 3, '#7a4a2a');
      }
      return;
    case 'boat':
      shadow(g, x, y + 2, 9, 0.3);
      for (let i = -9; i <= 9; i++) {
        const hh = Math.round(3.5 * Math.sqrt(1 - (i / 10) ** 2));
        P(g, x + i, y - hh, 1, hh * 2 + 1, '#6a4428');
      }
      for (let i = -7; i <= 7; i++) {
        const hh = Math.round(2.4 * Math.sqrt(1 - (i / 8) ** 2));
        P(g, x + i, y - hh, 1, hh * 2 + 1, '#a87a4a');
      }
      P(g, x - 2, y - 2, 4, 5, '#d8c48a');
      return;
    case 'bridge':
      for (let k = 0; k < 4; k++) P(g, o.x, o.y + k * 4, T, 3, k % 2 ? '#9a6a3a' : '#b07a44');
      P(g, o.x, o.y, 1, T, '#5a3a20');
      P(g, o.x + T - 1, o.y, 1, T, '#5a3a20');
      return;
    case 'falls':
      // vách đá phía trên vũng sâu, nước đổ xuống vẽ động trong drawAnimated
      for (let i = 0; i < 14 * T; i++) {
        const hh = 30 + Math.sin(i * 0.1) * 6 + hash2(i, 1, 4) * 4;
        P(g, x - 6 * T + i, 0, 1, hh, i % 7 === 0 ? '#5a5a52' : '#7a7a70');
        P(g, x - 6 * T + i, hh - 3, 1, 3, '#4a4a44');
      }
      return;
    case 'shell':
      P(g, x, y, 2, 2, o.s > 0.5 ? '#ffb0a0' : '#f8f0e0');
      P(g, x + 1, y, 1, 1, '#ffffff');
      return;
    case 'umbrella': {
      shadow(g, x + 3, y + 2, 9, 0.6);
      P(g, x - 9, y - 1, 18, 8, '#3a8ad0');
      P(g, x - 8, y, 16, 6, '#f2f2f2');
      const cols = ['#ff4a3a', '#f4f4f4'];
      for (let a = 0; a < 8; a++) {
        for (let r2 = 0; r2 < 8; r2++) {
          const ang = (a / 8) * Math.PI * 2;
          disc(top, x + Math.cos(ang + 0.2) * r2 * 0.8, y - 10 + Math.sin(ang + 0.2) * r2 * 0.8, 1.2, cols[a % 2]);
        }
      }
      disc(top, x, y - 10, 1, '#ffd23a');
      return;
    }
    case 'igloo':
      shadow(g, x + 6, y + 10, 14, 0.4);
      disc(g, x + 8, y + 8, 13, '#e8f0fa', 0.8);
      for (let r2 = 0; r2 < 4; r2++) P(g, x - 4, y + r2 * 5, 25, 1, '#c0d0e4');
      P(g, x + 5, y + 10, 7, 8, '#3a4a6a');
      return;
    case 'crystal': {
      shadow(g, x, y + 1, 5);
      const cols = ['#6affe8', '#2ac8c8', '#d8fffa'];
      for (let k = 0; k < 3; k++) {
        const hx = x - 3 + k * 3;
        const hh = 7 + ((k * 5 + Math.floor(o.s * 9)) % 6);
        for (let i = 0; i < hh; i++) P(top, hx, y - i, Math.max(1, 3 - Math.floor(i / (hh / 2))), 1, cols[(i + k) % 2]);
        P(top, hx, y - hh, 1, 1, cols[2]);
      }
      return;
    }
    case 'stalag':
      shadow(g, x, y + 1, 5);
      for (let i = 0; i < 12; i++) P(top, x - Math.round((12 - i) / 3), y - i, Math.max(1, Math.round((12 - i) / 1.5)), 1, i % 3 ? '#4a3a44' : '#5a4852');
      return;
    case 'hut':
      shadow(g, x + 24, y + 30, 26, 0.3);
      for (let r2 = 0; r2 < 26; r2++) P(g, x, y + r2, 64, 1, r2 % 3 ? '#c8a050' : '#a8802e');
      P(g, x + 4, y + 26, 56, 14, '#8a6a3a');
      P(g, x + 26, y + 30, 10, 10, '#3a2414');
      for (const px of [4, 58]) P(g, x + px, y + 40, 3, 8, '#5a3a20');
      return;
    case 'buffalo':
      shadow(g, x, y + 3, 8, 0.4);
      P(g, x - 7, y - 4, 13, 7, '#4a4a52');
      P(g, x + 5, y - 3, 5, 5, '#3a3a42');
      P(g, x + 9, y - 5, 3, 1, '#e8e0d0');
      P(g, x + 9, y + 2, 3, 1, '#e8e0d0');
      P(g, x - 6, y - 3, 11, 1, '#6a6a72');
      return;
    case 'lamp':
      shadow(g, x, y, 3);
      P(g, x - 1, y - 14, 2, 15, '#2a2a32');
      P(g, x - 3, y - 18, 6, 5, '#3a3a42');
      P(g, x - 2, y - 17, 4, 3, '#ffe8a0');
      return;
    case 'bench':
      shadow(g, x + 8, y + 5, 10, 0.3);
      P(g, x, y, 18, 3, '#8a5a2a');
      P(g, x, y + 4, 18, 3, '#a06a34');
      P(g, x + 1, y + 7, 2, 3, '#3a3a3a');
      P(g, x + 15, y + 7, 2, 3, '#3a3a3a');
      return;
    case 'house':
      drawBuilding(g, { x: o.x, y: o.y, w: o.w, h: o.h, roof: ['#7a3a8a', '#8a4a9a'], door: [o.x + 2, o.y + o.h], sign: '🏠' });
      return;
    case 'stall':
      shadow(g, x + 18, y + 12, 18, 0.3);
      P(g, x, y + 4, 36, 12, '#8a5a2a');
      for (let k = 0; k < 6; k++) {
        P(g, x + 2 + k * 6, y + 6, 5, 8, '#3a6a9a');
        P(g, x + 3 + k * 6, y + 7, 3, 2, ['#c8d8e0', '#ffb080', '#e0c060'][(k + (o.alt || 0)) % 3]);
      }
      for (let k = 0; k < 9; k++) P(g, x + k * 4, y, 4, 4, k % 2 ? '#f2f2f2' : '#2a6ab0');
      return;
    case 'rack':
      for (let k = 0; k < 5; k++) {
        P(g, x + 4 + k * 6, y - 18, 1, 18, ['#c8a05a', '#3a3a3a', '#5a8a5a', '#a04a3a', '#ffd23a'][k]);
        P(g, x + 3 + k * 6, y - 4, 3, 3, '#2a2a2a');
      }
      P(g, x, y - 1, 36, 2, '#5a3a20');
      return;
    case 'display':
      drawVehicleSprite(g, o.v, x, y, 0, 0, {});
      return;
    case 'fountain':
      shadow(g, x, y + 4, 20, 0.5);
      disc(g, x, y, 20, '#b8a890', 0.8);
      disc(g, x, y, 17, '#3a8ac0', 0.8);
      disc(g, x, y, 14, '#5ab0e0', 0.8);
      disc(g, x, y - 2, 5, '#c8b8a0', 0.8);
      P(g, x - 1, y - 10, 3, 8, '#d8c8b0');
      return;
    case 'marker':
      shadow(g, x, y, 4);
      P(g, x - 1, y - 16, 2, 16, '#5a3a20');
      P(g, x - 6, y - 16, 12, 7, '#3a2414');
      P(g, x - 5, y - 15, 10, 5, '#f4e2b0');
      g.font = '6px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🎣', x, y - 12);
      return;
    case 'gate': {
      // cổng gỗ có mái ngói, đặt ở mép bản đồ
      const horiz = o.side === 'n' || o.side === 's';
      const len = 34;
      const gx = horiz ? x - len / 2 : x;
      const gy = horiz ? y : y - len / 2;
      const post = (px, py) => {
        shadow(g, px + 2, py + 4, 3);
        P(g, px - 2, py - 18, 4, 20, '#7a2a1a');
        P(g, px - 2, py - 18, 1, 20, '#a8402a');
      };
      if (horiz) {
        post(gx, gy);
        post(gx + len, gy);
        P(top, gx - 6, gy - 24, len + 12, 5, '#2a5a3a');
        P(top, gx - 4, gy - 26, len + 8, 2, '#3a7a4a');
        P(top, gx + len / 2 - 10, gy - 19, 20, 6, '#f4e2b0');
      } else {
        post(gx, gy);
        post(gx, gy + len);
        P(top, gx - 4, gy - 22, 8, len + 8, '#2a5a3a');
        P(top, gx - 3, gy - 22, 2, len + 8, '#3a7a4a');
      }
      return;
    }
    default:
  }
}

// ---------- xe nhìn từ trên xuống ----------
const BODY = { xedap: '#2a8a4a', cub: '#2a6ab0', bagac: '#c8402a', jeep: '#4a6a2a', bantai: '#e8e8ec' };

/** Vẽ người hoặc xe tại (x, y), quay góc ang (0 là sang phải). walk là nhịp bước chân/bánh xe. */
export function drawVehicleSprite(ctx, kind, x, y, ang, walk, look, bagFill = 0, scale = 1) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(10,20,20,0.3)';
  const len = { dibo: 5, xedap: 9, cub: 10, bagac: 13, jeep: 11, bantai: 13 }[kind] || 6;
  ctx.beginPath();
  ctx.ellipse(2, 3, len, kind === 'dibo' ? 4 : 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(ang);
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(a, b, w, h);
  };
  const shirt = { aoxanh: '#3f6fb0', aobaba: '#ece6d8', aodo: '#c8302a', aohoa: '#1aa898', aophao: '#ff7a1a' }[look.shirt] || '#3f6fb0';
  const hat = { nonla: '#e8c46a', mutrom: '#f0d070', muluoitrai: '#d0302a', mulen: '#2a7ad0', muca: '#ff8a2a', vuongmien: '#ffd23a' }[look.hat] || '#e8c46a';
  const rider = (rx) => {
    R(rx - 2, -3, 4, 6, shirt);
    R(rx - 1, -4, 2, 1, '#f0b888');
    R(rx - 1, 3, 2, 1, '#f0b888');
    ctx.fillStyle = hat;
    ctx.beginPath();
    ctx.arc(rx, 0, look.hat === 'nonla' || look.hat === 'mutrom' ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
    R(rx - 1, -1, 1, 1, 'rgba(255,255,255,0.5)');
  };
  if (kind === 'dibo') {
    const step = Math.sin(walk) * 2;
    R(-1 + step, -3, 3, 2, '#2a2a3a');
    R(-1 - step, 1, 3, 2, '#2a2a3a');
    rider(0);
    // giỏ cá xách tay
    R(-1, 4, 3, 3, '#a07a3a');
  } else if (kind === 'xedap') {
    R(-8, -1, 4, 2, '#1a1a1a');
    R(5, -1, 4, 2, '#1a1a1a');
    R(-5, 0, 10, 1, BODY.xedap);
    R(4, -3, 1, 6, '#888');
    R(-7, -2, 3, 4, '#a07a3a');
    rider(-1);
  } else if (kind === 'cub') {
    R(-9, -1, 4, 3, '#1a1a1a');
    R(6, -1, 4, 3, '#1a1a1a');
    R(-6, -2, 12, 4, BODY.cub);
    R(-2, -2, 5, 4, '#2a2a2a');
    R(6, -4, 1, 8, '#aaa');
    R(9, -1, 1, 2, '#ffe8a0');
    R(-10, -3, 4, 6, '#3a8ac0');
    rider(0);
  } else if (kind === 'bagac') {
    R(5, -1, 5, 3, '#1a1a1a');
    R(-14, -6, 3, 2, '#1a1a1a');
    R(-14, 4, 3, 2, '#1a1a1a');
    R(-15, -6, 13, 12, '#8a5a2a');
    R(-14, -5, 11, 10, '#a87040');
    for (let i = 0; i < Math.min(4, Math.ceil(bagFill * 4)); i++) R(-13 + (i % 2) * 5, -4 + Math.floor(i / 2) * 5, 4, 4, '#3a7ab0');
    R(-2, -2, 10, 4, BODY.bagac);
    R(8, -4, 1, 8, '#aaa');
    rider(2);
  } else if (kind === 'jeep' || kind === 'bantai') {
    const L = kind === 'jeep' ? 22 : 26;
    const c = BODY[kind];
    R(-L / 2 + 2, -7, 5, 2, '#1a1a1a');
    R(L / 2 - 7, -7, 5, 2, '#1a1a1a');
    R(-L / 2 + 2, 5, 5, 2, '#1a1a1a');
    R(L / 2 - 7, 5, 5, 2, '#1a1a1a');
    R(-L / 2, -6, L, 12, c);
    R(-L / 2, -6, L, 1, 'rgba(255,255,255,0.3)');
    R(L / 2 - 1, -5, 1, 2, '#ffe8a0');
    R(L / 2 - 1, 3, 1, 2, '#ffe8a0');
    if (kind === 'jeep') {
      R(-2, -5, 8, 10, '#3a5a20');
      R(5, -5, 2, 10, '#9ad0f0');
      R(-L / 2 - 2, -3, 2, 6, '#1a1a1a');
      rider(1);
    } else {
      R(2, -5, 7, 10, '#c8302a');
      R(8, -5, 2, 10, '#9ad0f0');
      R(-L / 2 + 1, -5, 13, 10, '#5a5a62');
      for (let i = 0; i < Math.min(6, Math.ceil(bagFill * 6)); i++) R(-L / 2 + 2 + (i % 3) * 4, -4 + Math.floor(i / 3) * 5, 3, 4, '#3a9ad0');
    }
  }
  ctx.restore();
}

// ---------- bản đồ đã dựng ----------
const cache = new Map();

/** Lấy bản đồ theo id (hub hoặc id chỗ câu), dựng và vẽ mặt đất ở lần đầu. */
export function getMap(id, spots) {
  if (cache.has(id)) return cache.get(id);
  const m = id === 'hub' ? buildHub() : buildFishing(id, spots[id] || []);
  m.ground = paintGround(m);
  const top = document.createElement('canvas');
  top.width = m.w * T;
  top.height = m.h * T;
  const tg = top.getContext('2d');
  const g = m.ground.getContext('2d');
  m.objects.sort((a, b) => a.y - b.y);
  for (const o of m.objects) drawObject(g, tg, o, m);
  m.top = top;
  // bóng cá bơi trong từng vũng
  m.fish = [];
  const r = rng(m.seed * 7);
  for (let s = 0; s < 3; s++) {
    let n = 0;
    for (let tries = 0; tries < 400 && n < 4 + s; tries++) {
      const x = r() * m.w * T;
      const y = r() * m.h * T;
      const tx = Math.floor(x / T);
      const ty = Math.floor(y / T);
      if (m.spot[idx(m, tx, ty)] !== s || waterVal(m, x, y) < 0.62) continue;
      m.fish.push({ x, y, a: r() * 6.28, v: 4 + r() * 6, s, gold: s === 2 && n === 0, size: 3 + r() * 2 + s });
      n++;
    }
  }
  cache.set(id, m);
  return m;
}

/** Vẽ phần chuyển động: nước lấp lánh, sóng bờ, bóng cá, thác, đài phun nước. */
export function drawAnimated(ctx, m, t, cam, vw, vh) {
  const inView = (x, y, pad = 20) => x > cam.x - pad && y > cam.y - pad && x < cam.x + vw + pad && y < cam.y + vh + pad;
  for (let i = 0; i < m.shore.length; i += 2) {
    const x = m.shore[i];
    const y = m.shore[i + 1];
    if (!inView(x, y, 2)) continue;
    const a = 0.5 + 0.5 * Math.sin(t * 2.2 + x * 0.15 + y * 0.1);
    if (a > 0.55) P(ctx, x - cam.x, y - cam.y, 1, 1, `rgba(255,255,255,${(a - 0.5) * 1.4})`);
  }
  for (let i = 0; i < m.sparkles.length; i += 2) {
    const x = m.sparkles[i];
    const y = m.sparkles[i + 1];
    if (!inView(x, y, 2)) continue;
    const k = Math.sin(t * 3 + i * 1.7);
    if (k > 0.6) {
      P(ctx, x - cam.x - 1, y - cam.y, 3, 1, 'rgba(255,255,255,0.7)');
      if (k > 0.9) P(ctx, x - cam.x, y - cam.y - 1, 1, 3, 'rgba(255,255,255,0.6)');
    }
  }
  for (const f of m.fish) {
    const nx = f.x + Math.cos(f.a) * f.v * 0.016;
    const ny = f.y + Math.sin(f.a) * f.v * 0.016;
    const tx = Math.floor(nx / T);
    const ty = Math.floor(ny / T);
    if (inside(m, tx, ty) && m.spot[idx(m, tx, ty)] === f.s && waterVal(m, nx, ny) > 0.62) {
      f.x = nx;
      f.y = ny;
      f.a += Math.sin(t * 0.7 + f.size) * 0.02;
    } else f.a += 2.2;
    if (!inView(f.x, f.y)) continue;
    ctx.save();
    ctx.translate(Math.round(f.x - cam.x), Math.round(f.y - cam.y));
    ctx.rotate(f.a);
    ctx.fillStyle = f.gold ? 'rgba(255,210,60,0.55)' : 'rgba(8,24,36,0.35)';
    ctx.fillRect(-f.size, -1, f.size * 2, 3);
    ctx.fillRect(-f.size - 2 + Math.round(Math.sin(t * 8 + f.size)), -2, 2, 5);
    ctx.restore();
    if (f.gold && Math.sin(t * 4 + f.x) > 0.8) P(ctx, f.x - cam.x, f.y - cam.y - 3, 1, 1, '#fff6c0');
  }
  if (m.theme === 'suoi') {
    // thác nước đổ vào vũng sâu
    for (let x = 13 * T; x < 18 * T; x++) {
      for (let y = 20; y < 40; y++) {
        if (!inView(x, y, 2)) continue;
        const v = Math.sin(y * 0.6 - t * 16 + x * 1.7);
        P(ctx, x - cam.x, y - cam.y, 1, 1, v > 0.2 ? 'rgba(255,255,255,0.9)' : 'rgba(150,220,240,0.9)');
      }
    }
    for (let i = 0; i < 30; i++) {
      const a = (t * 1.2 + i / 30) % 1;
      P(ctx, 13 * T + hash2(i, 3, 1) * 5 * T - cam.x, 40 + a * 10 - cam.y, 2, 1, `rgba(255,255,255,${0.8 - a * 0.8})`);
    }
  }
  for (const o of m.objects) {
    if (o.kind === 'fountain' && inView(o.x, o.y, 30)) {
      for (let i = 0; i < 24; i++) {
        const a = (t * 0.9 + i / 24) % 1;
        const ang = (i / 24) * Math.PI * 2;
        const r = a * 12;
        P(ctx, o.x + Math.cos(ang) * r - cam.x, o.y - 10 + Math.sin(ang) * r * 0.6 - Math.sin(a * Math.PI) * 10 - cam.y, 1, 1, `rgba(220,245,255,${1 - a})`);
      }
    }
  }
}

/** Ánh sáng ban đêm: tối dần theo độ tối, đèn đường, cửa sổ, tinh thể, dung nham, đèn xe. */
export function drawLighting(ctx, m, cam, vw, vh, dark, t, extra = []) {
  if (dark <= 0.02) return;
  ctx.fillStyle = `rgba(14,18,48,${dark * 0.62})`;
  ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of [...m.lights, ...extra]) {
    const x = l.x - cam.x;
    const y = l.y - cam.y;
    if (x < -l.r || y < -l.r || x > vw + l.r || y > vh + l.r) continue;
    const flick = 1 + Math.sin(t * 7 + l.x) * 0.04;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, l.r * flick);
    gr.addColorStop(0, `rgba(${l.c[0]},${l.c[1]},${l.c[2]},${0.34 * dark})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - l.r, y - l.r, l.r * 2, l.r * 2);
  }
  ctx.restore();
}

export { hash2 };
