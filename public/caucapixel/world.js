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
    block: new Uint8Array(n), keep: new Uint8Array(n), spot: new Int8Array(n).fill(-1), depth: new Float32Array(n),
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
        if (m.path[j] > 0 || m.plaza[j] > 0 || m.lava[j] > 0 || m.block[j] || m.field[j] > 0 || m.keep[j]) ok = false;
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
  decorateHub(m, rng(919));
  hubExtra(m);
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
  m.spawn = { x: 17 * T + 8, y: 42 * T };
  const rd = rng(seed * 313);
  decorateFishing(m, rd, place);
  decorateExtra(m, rd, place);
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
  if (o.t === 'banana') {
    shadow(g, x + 2, y + 2, 7 * s);
    P(g, x - 1, y - 6, 3, 8, '#7a8a3a');
    P(g, x - 1, y - 6, 1, 8, '#9aaa4a');
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + o.s * 2;
      for (let i = 2; i < 11 * s; i++) {
        const lx = x + Math.cos(a) * i;
        const ly = y - 9 + Math.sin(a) * i * 0.75 + (i * i) / 40;
        const wd = Math.max(1, 3 - Math.abs(i - 6 * s) / 2.2);
        disc(top, lx, ly, wd, '#3a8a2a');
        P(top, lx, ly - 1, 1, 1, '#7ac84a');
        P(top, lx, ly, 1, 1, '#2a6a1e');
      }
    }
    return;
  }
  // cây tán tròn nhiều chùm lá (xanh, xanh đậm hoặc hoa hồng)
  const giant = o.t === 'giant';
  const r = (giant ? 13 : 8) * s;
  shadow(g, x + 3, y + 2, r * 1.05, 0.45);
  if (giant) {
    P(g, x - 3, y - 5, 6, 8, '#4a2e1a');
    P(g, x - 3, y - 5, 2, 8, '#6a4428');
    P(g, x - 6, y + 1, 4, 2, '#4a2e1a');
    P(g, x + 3, y + 1, 4, 2, '#4a2e1a');
  } else {
    P(g, x - 1, y - 3, 3, 6, '#5a3a22');
    P(g, x - 1, y - 3, 1, 6, '#7a5232');
  }
  const pal = o.t === 'blossom' ? LEAVES[2] : giant ? LEAVES[1] : LEAVES[o.c || 0];
  canopy(top, x, y - (giant ? 13 : 8), r, pal, o.s);
  if (o.t === 'fruit') for (let k = 0; k < 7; k++) { const fx = x - 5 + hash2(k, 1, x) * 10; const fy = y - 13 + hash2(k, 2, y) * 9; P(top, fx, fy, 2, 2, '#ff9a1a'); P(top, fx, fy, 1, 1, '#ffd070'); }
  else if (o.t !== 'blossom' && !giant && o.s > 0.72) for (let k = 0; k < 4; k++) P(top, x - 4 + k * 3, y - 10 + (k % 2) * 4, 1, 1, '#ff5a4a'); // quả chín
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
    case 'tree': return drawTree(g, m.leafG || top, o);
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
      disc(g, x, y - 1, 5, o.dark ? '#3a2e38' : '#6a6a72', 0.7);
      disc(g, x - 1, y - 2, 3.5, o.dark ? '#4e3e4a' : '#8a8a92', 0.7);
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
      shadow(g, x, y + 6, 24, 0.5);
      disc(g, x, y + 1, 23, '#8a7a68', 0.75);
      disc(g, x, y, 22, '#d8ccb4', 0.75);
      disc(g, x, y, 20, '#b8a890', 0.75);
      disc(g, x, y, 18, '#2a6a9a', 0.75);
      disc(g, x, y - 1, 16, '#3a8ac0', 0.75);
      disc(g, x - 3, y - 3, 9, '#5ab0e0', 0.75);
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        P(g, x + Math.cos(a) * 21, y + Math.sin(a) * 15.5, 2, 1, k % 2 ? '#efe4cc' : '#a89880');
      }
      for (let k = 0; k < 5; k++) P(g, x - 8 + k * 4, y + 3 + (k % 2) * 3, 1, 1, '#ffd23a');
      disc(g, x, y - 2, 7, '#c8b8a0', 0.75);
      disc(g, x, y - 3, 5.5, '#3a8ac0', 0.75);
      P(g, x - 2, y - 16, 4, 14, '#d8c8b0');
      P(g, x - 2, y - 16, 1, 14, '#f0e4cc');
      disc(top, x, y - 17, 4, '#c8b8a0', 0.6);
      disc(top, x, y - 18, 3, '#5ab0e0', 0.6);
      P(top, x, y - 24, 1, 5, '#e8f8ff');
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
      drawProp(g, top, o, m);
  }
}


// ---------- làm dày bản đồ: rừng viền, lùm cây, nhà dân, đồ vật ----------
/** Giữ trống quanh một điểm (cổng, cột mốc chỗ câu, cửa tiệm) để cây không mọc chắn lối. */
function reserve(m, px, py, rad) {
  const tx = Math.floor(px / T);
  const ty = Math.floor(py / T);
  for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (inside(m, tx + dx, ty + dy)) m.keep[idx(m, tx + dx, ty + dy)] = 1;
}
function freeTile(m, x, y) {
  if (!inside(m, x, y)) return false;
  const j = idx(m, x, y);
  return m.water[j] <= 0 && m.path[j] <= 0 && m.plaza[j] <= 0 && m.lava[j] <= 0 && !m.block[j] && m.field[j] <= 0 && !m.keep[j];
}
/** Trồng rừng: rất dày sát mép bản đồ, và thành từng lùm bên trong theo nhiễu. */
function forest(m, r, kinds, opts = {}) {
  const edge = opts.edge ?? 3;
  const clump = opts.clump ?? 0.6;
  const dens = opts.dens ?? 0.85;
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const d = Math.min(x, y, m.w - 1 - x, m.h - 1 - y) - vnoise(x * 0.35, y * 0.35, m.seed + 3) * 2;
      const n = fbm(x * 16, y * 16, m.seed + 9);
      const want = d < edge ? 0.95 : n > clump ? 0.8 : 0;
      if (!want || r() > want * dens) continue;
      let ok = freeTile(m, x, y);
      for (let dy = -1; dy <= 1 && ok; dy++) {
        for (let dx = -1; dx <= 1 && ok; dx++) {
          if (!inside(m, x + dx, y + dy)) continue;
          const j = idx(m, x + dx, y + dy);
          if (m.path[j] > 0 || m.water[j] > 0 || m.plaza[j] > 0 || m.keep[j] || m.lava[j] > 0) ok = false;
        }
      }
      if (!ok) continue;
      const k = kinds[Math.floor(r() * kinds.length)];
      m.objects.push({ kind: 'tree', ...k, x: x * T + 3 + r() * 10, y: y * T + 5 + r() * 9, s: r() });
      m.block[idx(m, x, y)] = 1;
      if (d < edge - 1 && r() < 0.6) {
        const k2 = kinds[Math.floor(r() * kinds.length)];
        m.objects.push({ kind: 'tree', ...k2, x: x * T + r() * 16, y: y * T + r() * 6, s: r() * 0.7 });
      }
    }
  }
}
/** Tìm một khoảng đất trống w x h ô (có viền 1 ô) rồi chặn lại cho nhà cửa. */
function fitRect(m, r, w, h, area) {
  for (let t = 0; t < 400; t++) {
    const x = 1 + Math.floor(r() * (m.w - w - 2));
    const y = 1 + Math.floor(r() * (m.h - h - 2));
    if (area && !area(x, y)) continue;
    let ok = true;
    for (let yy = y - 1; yy <= y + h && ok; yy++) for (let xx = x - 1; xx <= x + w && ok; xx++) if (!freeTile(m, xx, yy)) ok = false;
    if (!ok) continue;
    rect(m, 'block', x, y, x + w - 1, y + h - 1);
    return { x, y };
  }
  return null;
}
function houses(m, r, n, variants, area) {
  for (let i = 0; i < n; i++) {
    const w = 3 + (r() < 0.5 ? 1 : 0);
    const p = fitRect(m, r, w, 3, area);
    if (!p) continue;
    m.objects.push({ kind: 'house2', x: p.x * T, y: p.y * T, w, h: 3, v: variants[i % variants.length], s: r() });
    m.lights.push({ x: (p.x + w / 2) * T, y: (p.y + 3) * T, r: 34, c: [255, 190, 110] });
    reserve(m, (p.x + w / 2) * T, (p.y + 3.5) * T, 0);
  }
}
function props(m, r, kind, n, opts = {}) {
  scatter(m, r, kind, n, { pad: opts.pad ?? 0, solid: opts.solid, area: opts.area, extra: opts.extra });
}

/** Trang trí thêm cho bản đồ câu cá, sau khi đã cắm cột mốc chỗ câu và cổng. */
function decorateFishing(m, r, place) {
  for (const o of m.objects) if (o.kind === 'marker') reserve(m, o.x, o.y, 2);
  reserve(m, 17 * T + 8, 45 * T, 3);
  reserve(m, m.spawn.x, m.spawn.y, 1);
  if (place === 'ao') {
    houses(m, r, 3, ['thatch', 'tile', 'thatch']);
    for (let i = 0; i < 2; i++) {
      const p = fitRect(m, r, 4, 3);
      if (p) m.objects.push({ kind: 'garden', x: p.x * T, y: p.y * T, w: 4, h: 3 });
    }
    props(m, r, 'haystack', 5, { solid: true, pad: 1 });
    props(m, r, 'well', 1, { solid: true, pad: 1 });
    props(m, r, 'chicken', 7);
    forest(m, r, [{ t: 'round' }, { t: 'bamboo' }, { t: 'banana' }, { t: 'round', c: 1 }, { t: 'bamboo' }], { edge: 3, clump: 0.6 });
    props(m, r, 'tallgrass', 70);
    props(m, r, 'stump', 4, { solid: true });
  } else if (place === 'song') {
    houses(m, r, 2, ['thatch', 'tile']);
    props(m, r, 'woodpile', 3, { solid: true, pad: 1 });
    props(m, r, 'log', 5, { solid: true });
    props(m, r, 'rack', 2, { pad: 1 });
    forest(m, r, [{ t: 'round' }, { t: 'banana' }, { t: 'round', c: 1 }, { t: 'blossom' }, { t: 'round' }, { t: 'fruit' }, { t: 'palm' }, { t: 'round', c: 1 }], { edge: 3, clump: 0.6 });
    props(m, r, 'tallgrass', 70);
    props(m, r, 'chicken', 4);
  } else if (place === 'suoi') {
    const tp = fitRect(m, r, 2, 2);
    if (tp) {
      m.objects.push({ kind: 'tent', x: tp.x * T + 16, y: tp.y * T + 24 }, { kind: 'campfire', x: tp.x * T + 16, y: tp.y * T + 42 });
      m.lights.push({ x: tp.x * T + 16, y: tp.y * T + 40, r: 60, c: [255, 150, 60] });
    }
    props(m, r, 'log', 8, { solid: true });
    props(m, r, 'stump', 10, { solid: true });
    forest(m, r, [{ t: 'pine' }, { t: 'pine' }, { t: 'round', c: 1 }, { t: 'pine' }], { edge: 4, clump: 0.56, dens: 0.95 });
    props(m, r, 'mushroom', 30);
    props(m, r, 'tallgrass', 60);
    props(m, r, 'rock', 10, { solid: true });
  } else if (place === 'bien') {
    houses(m, r, 2, ['beach', 'beach'], (x, y) => y > 18);
    props(m, r, 'crate', 6, { solid: true });
    props(m, r, 'barrel', 5, { solid: true });
    props(m, r, 'beachchair', 5, { pad: 1 });
    props(m, r, 'umbrella', 3, { solid: true, pad: 1 });
    forest(m, r, [{ t: 'palm' }, { t: 'palm' }, { t: 'banana' }], { edge: 3, clump: 0.66, dens: 0.75 });
    props(m, r, 'tallgrass', 40, { extra: { dune: 1 } });
    props(m, r, 'starfish', 16);
  } else if (place === 'bang') {
    props(m, r, 'snowman', 3, { solid: true, pad: 1 });
    const tp = fitRect(m, r, 2, 2);
    if (tp) {
      m.objects.push({ kind: 'tent', x: tp.x * T + 16, y: tp.y * T + 24, snow: 1 }, { kind: 'campfire', x: tp.x * T + 16, y: tp.y * T + 42 });
      m.lights.push({ x: tp.x * T + 16, y: tp.y * T + 40, r: 60, c: [255, 150, 60] });
    }
    props(m, r, 'woodpile', 2, { solid: true, pad: 1, extra: { snow: 1 } });
    forest(m, r, [{ t: 'pine', snow: 1 }, { t: 'pine', snow: 1 }, { t: 'pine' }], { edge: 3, clump: 0.6 });
    props(m, r, 'icespike', 14, { solid: true });
    props(m, r, 'rock', 8, { solid: true, extra: { snow: 1 } });
  } else if (place === 'hang') {
    for (const o of m.objects) if (o.kind === 'crystal') o.lit = 1;
    props(m, r, 'crystal', 20, { solid: true, pad: 1 });
    props(m, r, 'stalag', 24, { solid: true });
    props(m, r, 'glowmush', 26);
    props(m, r, 'bones', 8);
    props(m, r, 'minecart', 2, { solid: true, pad: 1 });
    props(m, r, 'rock', 12, { solid: true, extra: { dark: 1 } });
    for (const o of m.objects) {
      if (o.kind === 'crystal' && !o.lit) {
        o.lit = 1;
        m.lights.push({ x: o.x, y: o.y - 4, r: 30, c: [120, 255, 230] });
      }
      if (o.kind === 'glowmush') m.lights.push({ x: o.x, y: o.y - 2, r: 18, c: [120, 200, 255] });
    }
  }
}

/** Trang trí thêm cho sảnh: hàng cây viền, nhà dân, chậu hoa, thùng hàng trước chợ. */
function decorateHub(m, r) {
  for (const g of Object.values(m.gates)) reserve(m, g.x, g.y, 3);
  for (const z of m.zones) reserve(m, z.x, z.y, 1);
  reserve(m, m.spawn.x, m.spawn.y, 1);
  houses(m, r, 6, ['tile', 'blue', 'tile', 'thatch', 'blue', 'tile']);
  m.objects.push({ kind: 'crate', x: 11 * T + 2, y: 22 * T + 6, s: 0.2 }, { kind: 'barrel', x: 2 * T + 4, y: 22 * T + 8, s: 0.4 }, { kind: 'crate', x: 11 * T + 4, y: 21 * T + 2, s: 0.7 });
  m.objects.push({ kind: 'barrel', x: 18 * T + 4, y: 22 * T + 8, s: 0.1 }, { kind: 'crate', x: 27 * T + 4, y: 22 * T + 8, s: 0.6 });
  forest(m, r, [{ t: 'round' }, { t: 'round', c: 1 }, { t: 'blossom' }, { t: 'round' }, { t: 'pine' }], { edge: 2.4, clump: 0.66 });
  props(m, r, 'pot', 24, { area: (x, y) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(m, x + dx, y + dy) && m.plaza[idx(m, x + dx, y + dy)] > 0) return true; return false; } });
  props(m, r, 'tallgrass', 40);
  props(m, r, 'chicken', 3);
}


/** Hàng rào gỗ ngang dài len px; chừa khoảng trống ở gap (cổng nhỏ). */
function fence(g, x, y, len, rails, gapAt = -99, gapW = 0) {
  for (let k = 0; k <= len; k += 6) {
    if (k > gapAt && k < gapAt + gapW) continue;
    P(g, x + k, y - 6, 2, 8, '#7a5230');
    P(g, x + k, y - 6, 1, 8, '#9a6a3a');
    P(g, x + k, y - 7, 2, 1, '#5a3a20');
  }
  if (rails) {
    for (let k = 0; k < len; k++) {
      if (k > gapAt && k < gapAt + gapW) continue;
      P(g, x + k, y - 4, 1, 1, '#a87444');
      P(g, x + k, y - 1, 1, 1, '#8a5a30');
    }
  }
}

/** Mở một lối đi (xóa cây đá chắn đường) — dùng cho khu bí mật. */
function carve(m, pts, width, clearing) {
  line(m, 'path', pts, width);
  if (clearing) blob(m, 'path', clearing[0], clearing[1], clearing[2], clearing[2], m.seed + 5);
  m.objects = m.objects.filter((o) => {
    if (!['tree', 'rock', 'bush', 'stump', 'log', 'flower', 'tallgrass', 'mushroom'].includes(o.kind)) return true;
    const i = idx(m, Math.floor(o.x / T), Math.floor(o.y / T));
    if (m.path[i] > 0 || m.path[Math.max(0, i - 1)] > 0) {
      if (m.block[i] === 1) m.block[i] = 0;
      return false;
    }
    return true;
  });
}

/** Cầu tàu gỗ nhỏ từ cột mốc chỗ câu chìa ra mặt nước. */
function addPiers(m) {
  for (const o of m.objects.filter((k) => k.kind === 'marker')) {
    const tx = Math.floor(o.x / T);
    const ty = Math.floor(o.y / T);
    let best = null;
    for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
      let n = 0;
      for (let k = 1; k <= 3; k++) if (inside(m, tx + dx * k, ty + dy * k) && m.water[idx(m, tx + dx * k, ty + dy * k)] > 0) n++;
      if (!best || n > best.n) best = { dx, dy, n };
    }
    if (!best || best.n < 2) continue;
    m.objects.push({ kind: 'pier', x: o.x + best.dx * 4, y: o.y - 4 + best.dy * 4, dx: best.dx, dy: best.dy, len: 30, sortY: o.y - 30 });
  }
}

/** Đèn lồng đỏ dọc đường đất, cứ vài ô một cây, có ánh sáng ban đêm. */
function pathLanterns(m, r, every) {
  let k = 0;
  for (let y = 1; y < m.h - 1; y++) {
    for (let x = 1; x < m.w - 1; x++) {
      if (m.path[idx(m, x, y)] <= 0) continue;
      if ((k++ % every) !== 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0]]) {
        const nx = x + dx;
        if (!freeTile(m, nx, y) || m.path[idx(m, nx, y)] > 0) continue;
        m.objects.push({ kind: 'lantern', x: nx * T + 4, y: y * T + 12, s: r() });
        m.block[idx(m, nx, y)] = 1;
        m.lights.push({ x: nx * T + 7, y: y * T, r: 34, c: [255, 120, 80] });
        break;
      }
    }
  }
}

/** Lớp chi tiết thứ hai cho từng bản đồ: vườn rau, hàng rào, cầu tàu, khu bí mật, tàu đắm, đá quý, khu thủy quái. */
function decorateExtra(m, r, place) {
  if (place !== 'hang') addPiers(m);
  if (place === 'ao') {
    for (const h of m.objects.filter((o) => o.kind === 'house2')) {
      m.objects.push({ kind: 'fence', x: h.x - 26, y: h.y + h.h * T + 4, len: 22 }, { kind: 'fence', x: h.x + h.w * T + 4, y: h.y + h.h * T + 4, len: 22 });
    }
    pathLanterns(m, r, 22);
    props(m, r, 'fern', 12);
  } else if (place === 'song') {
    scatter(m, r, 'tree', 10, { pad: 1, solid: true, extra: { t: 'fruit' } });
    pathLanterns(m, r, 30);
    props(m, r, 'fern', 10);
  } else if (place === 'suoi') {
    // khu bí mật: lối mòn nhỏ xuyên rừng phía tây dẫn tới miếu cổ và rương báu
    carve(m, [[8, 26], [5, 28], [3, 31]], 0.55, [2.6, 32, 1.7]);
    m.objects.push({ kind: 'shrine', x: 2 * T + 10, y: 31 * T + 6 }, { kind: 'chest', x: 4 * T + 2, y: 33 * T + 2, glow: [255, 210, 80] });
    rect(m, 'block', 2, 31, 2, 31);
    m.lights.push({ x: 2 * T + 10, y: 31 * T, r: 40, c: [255, 160, 90] });
    for (let k = 0; k < 6; k++) m.objects.push({ kind: 'glowmush', x: (1.4 + r() * 3) * T, y: (32 + r() * 2) * T, s: r() });
    scatter(m, r, 'tree', 6, { pad: 1, solid: true, extra: { t: 'giant' } });
    props(m, r, 'fern', 30);
  } else if (place === 'bien') {
    props(m, r, 'coral', 28, { extra: {} });
    scatter(m, r, 'coral', 28, { onWater: true, minDepth: 1 });
    m.objects = m.objects.filter((o) => !(o.kind === 'coral' && !inWater(m, o)));
    for (const [tx, ty] of [[9, 3], [25, 3], [8, 5]]) {
      if (m.water[idx(m, tx, ty)] > 0 && m.depth[idx(m, tx, ty)] >= 2) {
        m.objects.push({ kind: 'wreck', x: tx * T, y: ty * T + 8 });
        break;
      }
    }
    const c = fitRect(m, r, 1, 1, (x, y) => y < 16);
    if (c) m.objects.push({ kind: 'chest', x: c.x * T + 8, y: c.y * T + 12, glow: [255, 210, 80] });
  } else if (place === 'bang') {
    props(m, r, 'icecrystal', 8, { solid: true, pad: 1, extra: { glow: [140, 230, 255] } });
  } else if (place === 'hang') {
    const cols = ['#ff4a8a', '#4ae0ff', '#b86aff', '#ffd23a', '#6aff8a'];
    for (let k = 0; k < 12; k++) {
      const before = m.objects.length;
      props(m, r, 'gem', 1, { solid: true, pad: 1 });
      if (m.objects.length > before) {
        const o = m.objects[m.objects.length - 1];
        o.c = cols[k % cols.length];
        o.glow = hex(o.c);
      }
    }
    // khu thủy quái: hai lò lửa và hai cột sọ hai bên chỗ câu sâu nhất
    const mk = m.objects.find((o) => o.kind === 'marker' && o.i === 2);
    if (mk) {
      for (const [dx, kind] of [[-30, 'brazier'], [30, 'brazier'], [-46, 'pillar'], [46, 'pillar']]) {
        const tx = Math.floor((mk.x + dx) / T);
        const ty = Math.floor((mk.y + 6) / T);
        if (!inside(m, tx, ty) || m.water[idx(m, tx, ty)] > 0) continue;
        m.objects.push({ kind, x: mk.x + dx, y: mk.y + 6 });
        m.block[idx(m, tx, ty)] = 1;
        if (kind === 'brazier') m.lights.push({ x: mk.x + dx, y: mk.y - 10, r: 56, c: [255, 120, 40] });
      }
    }
  }
}
function inWater(m, o) {
  const i = idx(m, Math.floor(o.x / T), Math.floor(o.y / T));
  return m.water[i] > 0 && m.depth[i] <= 3;
}

/** Sảnh: bảng nhiệm vụ, xe cá, NPC. */
function hubExtra(m) {
  const spot = (cands) => cands.find(([tx, ty]) => freeTile(m, tx, ty) || (inside(m, tx, ty) && m.plaza[idx(m, tx, ty)] > 0 && !m.block[idx(m, tx, ty)]));
  const q = spot([[18, 14], [12, 14], [18, 15], [12, 15], [16, 18]]);
  if (q) {
    m.objects.push({ kind: 'questboard', x: q[0] * T + 8, y: q[1] * T + 12 });
    m.block[idx(m, q[0], q[1])] = 1;
    m.lights.push({ x: q[0] * T + 8, y: q[1] * T - 2, r: 30, c: [255, 200, 120] });
  }
  const c = spot([[12, 27], [11, 27], [12, 26], [10, 28]]);
  if (c) {
    m.objects.push({ kind: 'fishcart', x: c[0] * T + 8, y: c[1] * T + 10 });
    m.block[idx(m, c[0], c[1])] = 1;
  }
  const qb = q ? { x: q[0] * T + 8, y: q[1] * T + 12 } : { x: 22 * T, y: 13 * T };
  m.npcs = [
    { x: 5 * T + 8, y: 24 * T + 14, ang: Math.PI / 2, shirt: '#2a6ab0', shade: '#1a4a80', hat: 'nonla', hair: '#3a2a1a', pants: '#4a3a5a' },
    { x: 25 * T, y: 24 * T + 14, ang: Math.PI / 2, shirt: '#e0a02a', shade: '#a8701a', hat: 'muluoitrai', hatC: '#2a2a2a', pants: '#3a3a3a' },
    { x: 9 * T, y: 11 * T + 6, ang: Math.PI / 2, shirt: '#3a8a4a', shade: '#2a6a34', hat: 'mutrom', pants: '#5a4a3a' },
    { x: qb.x + 16, y: qb.y + 2, ang: Math.PI, shirt: '#ece6d8', shade: '#bcb4a2', hat: 'nonla', hair: '#d8d8d8', beard: '#f0f0f0', pants: '#6a5a4a', bang: 1 },
    { path: [[13, 20], [17, 20], [19, 23], [17, 26], [13, 26], [11, 23]], shirt: '#c8302a', shade: '#8a1e1a', hair: '#5a3a20', pants: '#2a3550' },
    { path: [[15, 3], [15, 10], [10, 12], [4, 12], [10, 12], [15, 10]], shirt: '#ff7a9a', shade: '#c85a7a', hat: 'mulen', hatC: '#ffd23a', hair: '#1a1010', pants: '#5a3a6a', spd: 12 },
    { path: [[15, 41], [15, 34], [22, 34], [27, 34], [22, 34], [15, 34]], shirt: '#1aa898', shade: '#0e7466', hat: 'nonla', pants: '#2a2a3a', spd: 10 },
    { path: [[3, 34], [10, 34], [15, 30], [10, 34]], shirt: '#8a5ac0', shade: '#5a3a8a', hair: '#8a4a2a', pants: '#2a3550', spd: 15 },
  ];
}

const NPC_HAT = { nonla: '#e8c46a', mutrom: '#f0d070', muluoitrai: '#d0302a', mulen: '#2a7ad0' };
/** Cập nhật và vẽ NPC: người đứng bán hàng và người dân đi dạo theo lộ trình. */
export function drawNPCs(ctx, m, cam, t, dt, vw, vh) {
  if (!m.npcs) return;
  for (const n of m.npcs) {
    let walk = 0;
    if (n.path) {
      if (n.x === undefined) {
        n.i = 0;
        n.x = n.path[0][0] * T + 8;
        n.y = n.path[0][1] * T + 8;
        n.ang = 0;
        n.w = 0;
        n.wait = 0;
      }
      const [tx, ty] = n.path[(n.i + 1) % n.path.length];
      const gx = tx * T + 8;
      const gy = ty * T + 8;
      const d = Math.hypot(gx - n.x, gy - n.y);
      if (n.wait > 0) n.wait -= dt;
      else if (d < 2) {
        n.i = (n.i + 1) % n.path.length;
        n.wait = hash2(n.i, 3, gx) > 0.6 ? 1.5 : 0;
      } else {
        const sp = n.spd || 14;
        n.x += ((gx - n.x) / d) * sp * dt;
        n.y += ((gy - n.y) / d) * sp * dt;
        n.ang = Math.atan2(gy - n.y, gx - n.x);
        n.w += dt * sp * 0.4;
        walk = n.w || 0.01;
      }
    }
    const sx = Math.round(n.x - cam.x);
    const sy = Math.round(n.y - cam.y);
    if (sx < -30 || sy < -40 || sx > vw + 30 || sy > vh + 40) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1.5, 1.5);
    ctx.fillStyle = 'rgba(10,20,20,0.3)';
    ctx.beginPath();
    ctx.ellipse(1, 0, 5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    drawWalker(ctx, n.ang, walk, { hat: n.hat }, n.shirt, n.shade, n.hatC || NPC_HAT[n.hat], 0, { hair: n.hair, pants: n.pants, beard: n.beard, noBasket: true });
    ctx.restore();
    if (n.bang) {
      const b = Math.round(Math.sin(t * 4) * 2);
      P(ctx, sx - 4, sy - 48 + b, 9, 11, '#2a1a10');
      P(ctx, sx - 3, sy - 47 + b, 7, 9, '#ffd23a');
      P(ctx, sx - 1, sy - 46 + b, 3, 4, '#2a1a10');
      P(ctx, sx - 1, sy - 41 + b, 3, 2, '#2a1a10');
    }
  }
}

// ---------- vẽ các đồ vật mới ----------
const ROOFS = {
  tile: ['#e07a50', '#c8502e', '#a8402a', '#7a2a1a'],
  blue: ['#7aa8e0', '#4a7ac0', '#3a62a0', '#24406a'],
  thatch: ['#f0d080', '#d8b060', '#b8903e', '#7a5a26'],
  beach: ['#f4dc98', '#e0c070', '#c4a050', '#8a6a30'],
};
function drawHouse(g, o) {
  const x = o.x;
  const y = o.y;
  const w = o.w * T;
  const h = o.h * T;
  const wallH = 16;
  const roofH = h - wallH;
  const R = ROOFS[o.v] || ROOFS.tile;
  const straw = o.v === 'thatch' || o.v === 'beach';
  disc(g, x + w / 2 + 4, y + h - 1, w / 2 + 3, 'rgba(10,20,20,0.3)', 0.22);
  // tường
  const wall = straw ? '#b88a52' : o.v === 'blue' ? '#f2ead8' : '#efe0c0';
  P(g, x, y + roofH, w, wallH, wall);
  if (straw) for (let k = 0; k < w; k += 6) P(g, x + k, y + roofH, 1, wallH, '#8a6236');
  else P(g, x, y + h - 3, w, 3, '#b8a888');
  // cửa, cửa sổ, đèn lồng đỏ
  const dx = Math.round(w / 2 - 5);
  P(g, x + dx, y + roofH + 3, 10, wallH - 3, '#6a4426');
  P(g, x + dx + 1, y + roofH + 4, 8, wallH - 4, '#4a2c18');
  P(g, x + dx + 4, y + roofH + 4, 1, wallH - 4, '#6a4426');
  P(g, x + dx + 6, y + roofH + 9, 1, 2, '#ffd23a');
  for (const wx of [3, w - 13]) {
    P(g, x + wx, y + roofH + 4, 10, 7, '#5a3a22');
    P(g, x + wx + 1, y + roofH + 5, 8, 5, '#8ac4e4');
    P(g, x + wx + 1, y + roofH + 5, 3, 2, '#d8f0ff');
    P(g, x + wx + 4, y + roofH + 5, 1, 5, '#5a3a22');
    P(g, x + wx - 1, y + roofH + 11, 12, 2, '#7a4a2a');
    for (let k = 0; k < 5; k++) P(g, x + wx + k * 2, y + roofH + 10, 1, 1, ['#ff4a7a', '#ffd23a', '#ffffff', '#ff8ad0', '#7ad04a'][(k + Math.floor(o.s * 5)) % 5]);
  }
  P(g, x + dx - 4, y + roofH + 2, 3, 4, '#e03a2a');
  P(g, x + dx - 3, y + roofH + 6, 1, 1, '#ffd23a');
  // mái: sáng ở nóc, tối dần xuống mép
  for (let rr = 0; rr < roofH; rr++) {
    const t = rr / roofH;
    const c = t < 0.12 ? R[0] : t < 0.55 ? R[1] : t < 0.9 ? R[2] : R[3];
    P(g, x - 3, y + rr, w + 6, 1, c);
  }
  if (straw) {
    for (let k = 0; k < (w * roofH) / 5; k++) {
      const px = x - 3 + hash2(k, 1, o.x) * (w + 6);
      const py = y + 2 + hash2(k, 2, o.y) * (roofH - 3);
      P(g, px, py, 1, 3, hash2(k, 3, 1) > 0.5 ? R[0] : R[3]);
    }
  } else {
    for (let rr = 3; rr < roofH - 1; rr += 4) {
      P(g, x - 3, y + rr, w + 6, 1, 'rgba(0,0,0,0.18)');
      for (let k = ((rr / 4) % 2) * 3; k < w + 6; k += 6) P(g, x - 3 + k, y + rr - 3, 1, 3, 'rgba(0,0,0,0.12)');
    }
    P(g, x + w - 12, y - 5, 6, 8, '#8a7a6a');
    P(g, x + w - 12, y - 5, 6, 2, '#5a4a40');
  }
  P(g, x - 3, y, w + 6, 2, R[0]);
  P(g, x - 3, y, w + 6, 1, 'rgba(255,255,255,0.35)');
  P(g, x - 3, y + roofH, w + 6, 2, 'rgba(0,0,0,0.35)');
}

const LEAVES = [
  ['#173a18', '#2a6226', '#3c7e32', '#56a040', '#8ccc64'],
  ['#12321c', '#1f5230', '#2c6a3c', '#408a4e', '#6aae6a'],
  ['#6a1a3a', '#b8487a', '#dc74a0', '#f4a4c4', '#ffd8e8'],
];
/** Tán cây tròn nhiều chùm lá, viền tối và ánh sáng từ góc trên bên trái. */
function canopy(top, x, y, r, pal, seed) {
  const lobes = [];
  const n = 5 + Math.floor(seed * 3);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + seed * 3;
    lobes.push([x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.38, r * (0.55 + hash2(k, 9, seed * 99) * 0.15)]);
  }
  lobes.push([x, y, r * 0.6]);
  for (const [lx, ly, lr] of lobes) disc(top, lx, ly, lr + 1, pal[0]);
  for (const [lx, ly, lr] of lobes) disc(top, lx, ly, lr, pal[1]);
  for (const [lx, ly, lr] of lobes) disc(top, lx - lr * 0.18, ly - lr * 0.22, lr * 0.72, pal[2]);
  for (const [lx, ly, lr] of lobes) if (lx <= x + 1 && ly <= y + 1) disc(top, lx - lr * 0.3, ly - lr * 0.35, lr * 0.4, pal[3]);
  for (let k = 0; k < r * 2; k++) {
    const px = x - r + hash2(k, 4, seed * 77) * r * 1.6;
    const py = y - r * 0.9 + hash2(k, 5, seed * 77) * r;
    P(top, px, py, 1, 1, pal[4]);
  }
}

function drawProp(g, top, o, m) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  switch (o.kind) {
    case 'house2': return drawHouse(g, o);
    case 'haystack':
      shadow(g, x + 1, y + 2, 7, 0.4);
      disc(g, x, y - 3, 7, '#9a7024', 0.85);
      disc(g, x, y - 4, 6, '#c8962e', 0.85);
      disc(g, x - 1, y - 6, 4, '#e0b44a', 0.85);
      disc(g, x - 2, y - 8, 2, '#f4d070', 0.85);
      for (let k = 0; k < 8; k++) P(g, x - 5 + hash2(k, 1, x) * 10, y - 8 + hash2(k, 2, y) * 8, 1, 2, '#f8e090');
      return;
    case 'well':
      shadow(g, x + 1, y + 2, 7, 0.5);
      disc(g, x, y, 7, '#6a6a72', 0.7);
      disc(g, x, y - 1, 6, '#9a9aa2', 0.7);
      disc(g, x, y - 1, 4, '#1f4a6a', 0.7);
      P(top, x - 7, y - 14, 1, 13, '#5a3a20');
      P(top, x + 6, y - 14, 1, 13, '#5a3a20');
      P(top, x - 9, y - 17, 19, 4, '#a8402a');
      P(top, x - 9, y - 17, 19, 1, '#d8603a');
      P(top, x, y - 13, 1, 6, '#c8b89c');
      return;
    case 'woodpile':
      shadow(g, x + 1, y + 2, 9, 0.35);
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 4 - row; k++) {
          const lx = x - 8 + row * 2 + k * 5;
          const ly = y - 2 - row * 4;
          disc(g, lx, ly, 2.4, '#6a4426');
          disc(g, lx, ly, 1.6, '#d8b07a');
          P(g, lx, ly, 1, 1, '#a87a4a');
        }
      }
      if (o.snow) P(g, x - 6, y - 12, 10, 2, '#f4f8ff');
      return;
    case 'stump':
      shadow(g, x + 1, y + 1, 4);
      P(g, x - 4, y - 3, 8, 4, '#5a3a22');
      disc(g, x, y - 4, 4, '#c8a06a', 0.6);
      disc(g, x, y - 4, 2.5, '#a87a4a', 0.6);
      P(g, x, y - 4, 1, 1, '#c8a06a');
      return;
    case 'log':
      shadow(g, x + 1, y + 2, 10, 0.3);
      P(g, x - 10, y - 3, 18, 5, '#6a4426');
      P(g, x - 10, y - 3, 18, 1, '#8a5a32');
      for (let k = 0; k < 4; k++) P(g, x - 8 + k * 4, y - 1, 2, 1, '#4a2c18');
      disc(g, x + 8, y - 1, 2.6, '#d8b07a');
      P(g, x + 8, y - 1, 1, 1, '#a87a4a');
      P(g, x - 4, y - 5, 2, 2, '#5aa444');
      return;
    case 'mushroom':
      for (let k = 0; k < 2 + Math.floor(o.s * 2); k++) {
        const mx = x + k * 4 - 3;
        const my = y + ((k * 3) % 4);
        P(g, mx, my - 2, 1, 3, '#f0e8d8');
        P(g, mx - 2, my - 4, 5, 2, '#d8302a');
        P(g, mx - 1, my - 5, 3, 1, '#e84a3a');
        P(g, mx - 1, my - 4, 1, 1, '#ffffff');
        P(g, mx + 1, my - 3, 1, 1, '#ffffff');
      }
      return;
    case 'glowmush':
      for (let k = 0; k < 3; k++) {
        const mx = x + k * 3 - 3;
        const my = y + ((k * 5) % 3);
        P(top, mx, my - 3, 1, 4, '#a8d8e8');
        P(top, mx - 2, my - 5, 5, 2, '#3ac8ff');
        P(top, mx - 1, my - 6, 3, 1, '#9af0ff');
      }
      return;
    case 'tallgrass': {
      const cols = o.dune ? ['#a8a858', '#c4bc6a', '#8a8a46'] : m.theme === 'bang' ? ['#c4d4e6'] : m.theme === 'hang' ? ['#55414e'] : m.theme === 'suoi' ? ['#2a6a2a', '#3f8a3a', '#5aa850'] : ['#3f7a2c', '#5a9a3a', '#7ab84e', '#9ad060'];
      for (let k = 0; k < 9; k++) {
        const bx = x - 5 + k * 1.2 + hash2(k, 1, x) * 2;
        const bh = 3 + Math.floor(hash2(k, 2, y) * 5);
        P(g, bx, y - bh, 1, bh, cols[k % cols.length]);
      }
      return;
    }
    case 'barrel':
      shadow(g, x + 1, y + 1, 4);
      P(g, x - 4, y - 9, 8, 10, '#8a5a2a');
      P(g, x - 3, y - 9, 2, 10, '#a87038');
      P(g, x - 4, y - 7, 8, 1, '#3a3a3a');
      P(g, x - 4, y - 2, 8, 1, '#3a3a3a');
      disc(g, x, y - 10, 4, '#6a4222', 0.4);
      return;
    case 'crate':
      shadow(g, x + 1, y + 1, 5);
      P(g, x - 5, y - 9, 10, 10, '#a87a44');
      P(g, x - 5, y - 9, 10, 3, '#c89a5a');
      P(g, x - 5, y - 9, 10, 1, '#5a3a20');
      P(g, x - 5, y, 10, 1, '#5a3a20');
      P(g, x - 5, y - 9, 1, 10, '#5a3a20');
      P(g, x + 4, y - 9, 1, 10, '#5a3a20');
      P(g, x - 4, y - 5, 8, 1, '#7a5430');
      return;
    case 'chicken': {
      const f = o.s > 0.5 ? 1 : -1;
      P(g, x - 2, y - 3, 5, 3, '#f8f4ec');
      P(g, x - 2, y - 1, 5, 1, '#d8d0c4');
      P(g, x + f * 2, y - 5, 2, 2, '#f8f4ec');
      P(g, x + f * 2, y - 6, 1, 1, '#e02a2a');
      P(g, x + f * 3 + (f > 0 ? 0 : -1), y - 4, 1, 1, '#ffb02a');
      P(g, x, y, 1, 1, '#e0a02a');
      return;
    }
    case 'tent':
      shadow(g, x + 2, y + 2, 13, 0.35);
      for (let rr = 0; rr < 16; rr++) {
        const hw = Math.round(2 + rr * 0.75);
        P(top, x - hw, y - 16 + rr, hw * 2, 1, rr < 3 && o.snow ? '#f4f8ff' : rr % 4 === 0 ? '#c85a2a' : '#e8782e');
        P(top, x - hw, y - 16 + rr, 2, 1, '#a8441a');
      }
      for (let rr = 6; rr < 16; rr++) P(top, x - Math.round((rr - 6) * 0.4), y - 16 + rr, Math.round((rr - 6) * 0.8), 1, '#3a2010');
      return;
    case 'campfire':
      disc(g, x, y, 6, '#6a6a72', 0.6);
      disc(g, x, y, 4, '#2a1a14', 0.6);
      P(g, x - 4, y - 1, 8, 2, '#6a4426');
      P(g, x - 1, y - 3, 2, 6, '#5a3a20');
      P(top, x - 2, y - 6, 4, 5, '#ff7a1a');
      P(top, x - 1, y - 8, 2, 4, '#ffd23a');
      P(top, x, y - 9, 1, 2, '#fff4c0');
      return;
    case 'snowman':
      shadow(g, x + 1, y + 1, 6);
      disc(g, x, y - 4, 6, '#c8d8ea');
      disc(g, x - 1, y - 5, 5, '#ffffff');
      disc(top, x, y - 12, 4, '#c8d8ea');
      disc(top, x - 1, y - 13, 3, '#ffffff');
      P(top, x - 4, y - 9, 8, 2, '#d8302a');
      P(top, x + 2, y - 8, 2, 4, '#d8302a');
      P(top, x - 3, y - 19, 6, 3, '#1a1a22');
      P(top, x - 4, y - 16, 8, 1, '#1a1a22');
      P(top, x - 2, y - 14, 1, 1, '#1a1a22');
      P(top, x + 1, y - 14, 1, 1, '#1a1a22');
      P(top, x - 1, y - 12, 3, 1, '#ff8a2a');
      return;
    case 'icespike':
      shadow(g, x, y + 1, 4);
      for (let k = 0; k < 3; k++) {
        const hx = x - 3 + k * 3;
        const hh = 6 + ((k * 3 + Math.floor(o.s * 7)) % 5);
        for (let i = 0; i < hh; i++) P(top, hx, y - i, Math.max(1, 2 - Math.floor(i / (hh / 2))), 1, i % 2 ? '#a8e0ff' : '#d8f4ff');
      }
      return;
    case 'beachchair':
      shadow(g, x + 2, y + 2, 7, 0.4);
      for (let k = 0; k < 12; k++) P(g, x - 4, y - 8 + k, 8, 1, k % 3 === 0 ? '#ffffff' : '#2a9ad0');
      P(g, x - 4, y - 8, 8, 3, '#1a7ab0');
      return;
    case 'starfish':
      P(g, x, y - 2, 1, 5, '#ff7a4a');
      P(g, x - 2, y, 5, 1, '#ff7a4a');
      P(g, x - 1, y + 1, 1, 1, '#ff7a4a');
      P(g, x + 1, y + 1, 1, 1, '#ff7a4a');
      return;
    case 'pot':
      P(g, x - 3, y - 3, 6, 4, '#b8603a');
      P(g, x - 3, y - 3, 6, 1, '#d8804a');
      disc(g, x, y - 5, 3.2, '#3f8434');
      for (let k = 0; k < 3; k++) P(g, x - 2 + k * 2, y - 6 - (k % 2), 1, 1, ['#ff4a7a', '#ffd23a', '#ffffff'][Math.floor(o.s * 3 + k) % 3]);
      return;
    case 'bones':
      P(g, x - 3, y, 7, 1, '#e8e0d0');
      P(g, x - 4, y - 1, 2, 3, '#e8e0d0');
      P(g, x + 3, y - 1, 2, 3, '#e8e0d0');
      disc(g, x + 6, y - 2, 2, '#e8e0d0');
      P(g, x + 5, y - 2, 1, 1, '#2a1a14');
      return;
    case 'minecart':
      shadow(g, x + 1, y + 2, 9, 0.35);
      P(g, x - 12, y + 1, 24, 1, '#5a4a40');
      P(g, x - 12, y + 4, 24, 1, '#5a4a40');
      P(g, x - 7, y - 7, 14, 9, '#5a5a62');
      P(g, x - 7, y - 7, 14, 2, '#7a7a82');
      for (let k = 0; k < 4; k++) P(g, x - 5 + k * 3, y - 9, 3, 3, ['#ffd23a', '#6affe8', '#ff8a3a', '#ffd23a'][k]);
      P(g, x - 6, y + 2, 3, 3, '#1a1a1a');
      P(g, x + 3, y + 2, 3, 3, '#1a1a1a');
      return;
    case 'garden': {
      const gw = o.w * T;
      const gh = o.h * T;
      P(g, o.x, o.y, gw, gh, '#5e4026');
      for (let ry = 3; ry < gh - 2; ry += 6) {
        P(g, o.x + 2, o.y + ry, gw - 4, 3, '#7a5432');
        P(g, o.x + 2, o.y + ry + 3, gw - 4, 1, '#4a301c');
        const crop = Math.floor(hash2(ry, 1, o.x) * 3);
        for (let px = 5; px < gw - 4; px += 6) {
          const cx = o.x + px;
          const cy = o.y + ry + 1;
          if (crop === 0) { disc(g, cx, cy, 2.4, '#3f8a34'); disc(g, cx - 0.5, cy - 0.5, 1.4, '#9ad070'); }
          else if (crop === 1) { P(g, cx - 1, cy - 3, 3, 3, '#2f7a2a'); P(g, cx - 1, cy - 1, 1, 1, '#e8402a'); P(g, cx + 1, cy - 2, 1, 1, '#e8402a'); }
          else { P(g, cx - 1, cy - 3, 1, 3, '#5ab040'); P(g, cx + 1, cy - 3, 1, 3, '#4a9a34'); P(g, cx - 1, cy, 3, 1, '#ff8a2a'); }
        }
      }
      fence(g, o.x - 2, o.y - 2, gw + 4, true);
      fence(g, o.x - 2, o.y + gh, gw + 4, true, gw / 2 - 6, 12);
      for (let k = 0; k <= gh; k += 6) { P(g, o.x - 3, o.y - 2 + k, 2, 5, '#7a5230'); P(g, o.x + gw + 1, o.y - 2 + k, 2, 5, '#7a5230'); }
      return;
    }
    case 'fence':
      fence(g, o.x, o.y, o.len, true);
      return;
    case 'lantern':
      shadow(g, x, y, 3);
      P(g, x, y - 18, 1, 18, '#6a5a2a');
      P(g, x, y - 18, 5, 1, '#6a5a2a');
      P(top, x + 3, y - 17, 1, 2, '#3a2a10');
      P(top, x + 1, y - 15, 5, 6, '#d8302a');
      P(top, x + 2, y - 15, 1, 6, '#ff6a4a');
      P(top, x + 1, y - 16, 5, 1, '#ffd23a');
      P(top, x + 1, y - 9, 5, 1, '#ffd23a');
      P(top, x + 3, y - 8, 1, 3, '#ffd23a');
      return;
    case 'pier': {
      const L = o.len;
      const hz = o.dx !== 0;
      for (let k = 0; k < L; k += 4) {
        const px = hz ? o.x + o.dx * k : o.x - 5;
        const py = hz ? o.y - 5 : o.y + o.dy * k;
        disc(g, px + (hz ? 0 : 5), py + (hz ? 6 : 1), 3, 'rgba(10,30,40,0.25)', 0.5);
        P(g, px, py, hz ? 3 : 11, hz ? 11 : 3, k % 8 ? '#a87444' : '#b8844e');
        P(g, px, py, hz ? 1 : 11, hz ? 11 : 1, '#c8945a');
      }
      const ex = hz ? o.x + o.dx * (L - 2) : o.x;
      const ey = hz ? o.y : o.y + o.dy * (L - 2);
      for (const [a, b] of hz ? [[ex, ey - 6], [ex, ey + 5]] : [[ex - 6, ey], [ex + 5, ey]]) { P(g, a, b, 2, 3, '#4a2c18'); P(top, a, b - 2, 2, 2, '#5a3a20'); }
      return;
    }
    case 'coral': {
      const cols = [['#ff7a9a', '#ffb0c4'], ['#ff9a4a', '#ffc890'], ['#b86aff', '#d8b0ff'], ['#ffd23a', '#fff0a0']][Math.floor(o.s * 4)];
      for (let k = 0; k < 4; k++) {
        const a = -Math.PI / 2 + (k - 1.5) * 0.5;
        for (let i = 0; i < 5; i++) P(g, x + Math.cos(a) * i, y + Math.sin(a) * i, 1, 1, i > 3 ? cols[1] : cols[0]);
      }
      P(g, x - 1, y, 3, 1, cols[0]);
      return;
    }
    case 'wreck': {
      disc(g, x + 4, y + 6, 28, 'rgba(6,30,60,0.35)', 0.4);
      for (let i = -24; i <= 24; i++) {
        const hh = Math.round(9 * Math.sqrt(1 - (i / 25) ** 2));
        const yy = y + Math.round(i * 0.25);
        P(g, x + i, yy - hh, 1, hh * 2, i % 5 ? '#5a3a22' : '#3a2414');
        if (Math.abs(i) < 20) P(g, x + i, yy - hh + 2, 1, hh * 2 - 4, i % 4 ? '#7a5230' : '#6a4428');
      }
      for (let i = 0; i < 8; i++) P(g, x - 4 + i * 2, y - 10 + i, 2, 3, 'rgba(30,90,130,0.85)');
      P(g, x - 12, y - 3, 22, 2, '#3a2414');
      for (let i = 0; i < 26; i++) P(top, x + 6 - i * 0.6, y - 4 - i, 2, 1, '#4a2c18');
      for (let i = 0; i < 10; i++) P(top, x - 6 - i * 0.6 + 2, y - 26 + i, 8 - (i >> 1), 1, i % 3 ? '#d8ccb0' : '#b8ac90');
      disc(g, x + 20, y + 4, 3, '#e8f4ff', 0.4);
      disc(g, x - 22, y - 2, 2, '#e8f4ff', 0.4);
      return;
    }
    case 'chest':
      shadow(g, x + 1, y + 1, 6);
      P(g, x - 6, y - 8, 12, 9, '#6a3a1a');
      P(g, x - 6, y - 10, 12, 4, '#8a4e24');
      P(g, x - 6, y - 10, 12, 1, '#a86a34');
      P(g, x - 6, y - 7, 12, 1, '#ffc83a');
      P(g, x - 3, y - 10, 1, 11, '#ffc83a');
      P(g, x + 2, y - 10, 1, 11, '#ffc83a');
      P(g, x - 1, y - 7, 2, 3, '#ffe890');
      for (let k = 0; k < 4; k++) P(g, x - 4 + k * 2, y - 11, 1, 1, ['#ffd23a', '#fff4b0', '#6affe8', '#ff6a9a'][k]);
      return;
    case 'gem': {
      shadow(g, x, y + 1, 5);
      const c = o.c || '#ff4a8a';
      for (let k = 0; k < 3; k++) {
        const gx = x - 4 + k * 4;
        const gh = 4 + ((k * 3 + Math.floor(o.s * 5)) % 4);
        for (let i = 0; i < gh; i++) P(top, gx - Math.min(i, gh - i) * 0.5, y - i, 1 + Math.min(i, gh - i), 1, i < gh / 2 ? c : '#ffffff');
      }
      return;
    }
    case 'brazier':
      shadow(g, x, y + 1, 5);
      P(g, x - 2, y - 8, 4, 9, '#5a5258');
      P(g, x - 5, y - 11, 10, 4, '#6a626a');
      P(g, x - 5, y - 11, 10, 1, '#8a828a');
      P(top, x - 3, y - 15, 6, 4, '#ff6a1a');
      P(top, x - 2, y - 18, 4, 4, '#ffb02a');
      P(top, x - 1, y - 20, 2, 3, '#fff0a0');
      return;
    case 'pillar':
      shadow(g, x + 1, y + 1, 5);
      P(g, x - 4, y - 18, 8, 19, '#4a3e48');
      P(g, x - 4, y - 18, 2, 19, '#5e5260');
      P(g, x - 5, y - 2, 10, 3, '#3a2e38');
      P(top, x - 5, y - 21, 10, 3, '#5e5260');
      disc(top, x, y - 25, 3.4, '#e8e0d0');
      P(top, x - 2, y - 26, 1, 2, '#1a1010');
      P(top, x + 1, y - 26, 1, 2, '#1a1010');
      P(top, x - 1, y - 23, 3, 1, '#b8b0a0');
      return;
    case 'fern':
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI / 2 + (k - 2.5) * 0.45;
        for (let i = 1; i < 7; i++) P(g, x + Math.cos(a) * i, y + Math.sin(a) * i * 0.8, 1, 1, i % 2 ? '#2f7a2a' : '#4a9a3a');
      }
      return;
    case 'questboard':
      shadow(g, x + 2, y + 2, 12, 0.3);
      P(g, x - 11, y - 4, 2, 6, '#4a2c18');
      P(g, x + 9, y - 4, 2, 6, '#4a2c18');
      P(g, x - 13, y - 20, 26, 17, '#5a3a20');
      P(g, x - 12, y - 19, 24, 15, '#8a5a30');
      P(g, x - 14, y - 22, 28, 3, '#6a2a1a');
      P(g, x - 14, y - 22, 28, 1, '#a8402a');
      for (let k = 0; k < 5; k++) {
        const px = x - 10 + (k % 3) * 7 + (k > 2 ? 3 : 0);
        const py = y - 17 + (k > 2 ? 7 : 0);
        P(g, px, py, 5, 6, k % 2 ? '#f4ecd0' : '#fff6b0');
        P(g, px + 1, py + 2, 3, 1, '#9a8a6a');
        P(g, px + 1, py + 4, 2, 1, '#9a8a6a');
        P(g, px + 2, py, 1, 1, '#d8302a');
      }
      return;
    case 'fishcart':
      shadow(g, x + 2, y + 3, 12, 0.35);
      P(g, x - 12, y - 8, 22, 10, '#8a5a2a');
      P(g, x - 12, y - 8, 22, 2, '#a87038');
      for (let k = 0; k < 5; k++) { P(g, x - 10 + k * 4, y - 10, 3, 3, ['#8ac8e0', '#c8d8e0', '#ffb080', '#8ac8e0', '#e0c060'][k]); P(g, x - 8 + k * 4, y - 10, 1, 1, '#1a1a1a'); }
      for (let k = 0; k < 8; k++) P(g, x - 12 + k * 3, y - 4, 2, 2, 'rgba(220,240,255,0.7)');
      disc(g, x - 8, y + 3, 3, '#3a2a1a');
      disc(g, x + 6, y + 3, 3, '#3a2a1a');
      disc(g, x - 8, y + 3, 1, '#a88a5a');
      disc(g, x + 6, y + 3, 1, '#a88a5a');
      P(g, x + 10, y - 4, 8, 1, '#6a4426');
      return;
    case 'shrine':
      shadow(g, x + 2, y + 2, 10, 0.35);
      P(g, x - 9, y - 4, 18, 5, '#8a8a90');
      P(g, x - 7, y - 14, 14, 11, '#c8b89c');
      P(g, x - 3, y - 11, 6, 7, '#5a1a14');
      P(g, x - 1, y - 9, 2, 3, '#ffd23a');
      P(top, x - 11, y - 19, 22, 6, '#a8302a');
      P(top, x - 11, y - 19, 22, 1, '#d8503a');
      P(top, x - 13, y - 14, 4, 2, '#a8302a');
      P(top, x + 9, y - 14, 4, 2, '#a8302a');
      P(g, x - 6, y - 2, 1, 3, '#c8a050');
      P(g, x + 5, y - 2, 1, 3, '#c8a050');
      return;
    case 'icecrystal':
      shadow(g, x, y + 1, 7);
      for (let k = 0; k < 4; k++) {
        const gx = x - 6 + k * 4;
        const gh = 9 + ((k * 5 + Math.floor(o.s * 7)) % 7);
        for (let i = 0; i < gh; i++) {
          const wd = Math.max(1, Math.round(3 - (i / gh) * 2.5));
          P(top, gx, y - i, wd, 1, i % 3 === 0 ? '#e8faff' : k % 2 ? '#7ad8ff' : '#a8ecff');
        }
        P(top, gx, y - gh, 1, 1, '#ffffff');
      }
      return;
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
  if (kind === 'dibo') ctx.ellipse(1, 0, 5, 2.2, 0, 0, Math.PI * 2);
  else ctx.ellipse(2, 3, len, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(ang);
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(a, b, w, h);
  };
  const shirt = { aoxanh: '#3f6fb0', aobaba: '#ece6d8', aodo: '#c8302a', aohoa: '#1aa898', aophao: '#ff7a1a' }[look.shirt] || '#3f6fb0';
  const hat = { nonla: '#e8c46a', mutrom: '#f0d070', muluoitrai: '#d0302a', mulen: '#2a7ad0', muca: '#ff8a2a', vuongmien: '#ffd23a' }[look.hat] || '#e8c46a';
  const shade = { aoxanh: '#2a4f86', aobaba: '#bcb4a2', aodo: '#8a1e1a', aohoa: '#0e7466', aophao: '#c85a0a' }[look.shirt] || '#2a4f86';
  // người lái nhìn từ trên: vai áo, hai tay vươn tới tay lái, đầu tóc và nón
  const rider = (rx) => {
    R(rx - 3, -4, 5, 8, shade);
    R(rx - 2, -4, 4, 7, shirt);
    R(rx - 2, -3, 1, 3, 'rgba(255,255,255,0.25)');
    R(rx + 1, -4, 4, 1, '#f2c294');
    R(rx + 1, 3, 4, 1, '#f2c294');
    R(rx + 4, -4, 1, 1, '#d89c6c');
    R(rx + 4, 3, 1, 1, '#d89c6c');
    ctx.fillStyle = '#2a1a14';
    ctx.beginPath();
    ctx.arc(rx, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (look.hat === 'nonla' || look.hat === 'mutrom') {
      ctx.fillStyle = '#b8903e';
      ctx.beginPath();
      ctx.arc(rx, 0, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hat;
      ctx.beginPath();
      ctx.arc(rx - 0.5, -0.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
      R(rx - 1, -1, 2, 2, '#fff0b0');
    } else if (look.hat) {
      ctx.fillStyle = hat;
      ctx.beginPath();
      ctx.arc(rx, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (look.hat === 'muluoitrai') R(rx + 2, -2, 2, 4, hat);
      R(rx - 1, -1, 1, 1, 'rgba(255,255,255,0.5)');
    }
  };
  if (kind === 'dibo') {
    ctx.rotate(-ang);
    drawWalker(ctx, ang, walk, look, shirt, shade, hat, bagFill);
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


/** Người đi bộ vẽ nghiêng 3/4 theo 4 hướng: chân bước, tay vung, mặt, tóc, nón và giỏ cá. */
function drawWalker(ctx, ang, walk, look, shirt, shade, hat, bagFill, opt = {}) {
  const c = Math.cos(ang);
  const sn = Math.sin(ang);
  const dir = Math.abs(c) > Math.abs(sn) * 1.1 ? (c > 0 ? 'r' : 'l') : sn > 0 ? 'd' : 'u';
  const R = (a, b, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(a, b, w, h);
  };
  const moving = walk !== 0;
  const sw = Math.round(Math.sin(walk) * 1.6);
  const bob = moving && Math.abs(Math.sin(walk)) > 0.7 ? -1 : 0;
  const skin = opt.skin || '#f2c294';
  const skinD = opt.skinD || '#d89c6c';
  const hair = opt.hair || '#2a1a14';
  const pants = opt.pants || '#2a3550';
  if (dir === 'l') ctx.scale(-1, 1);
  const side = dir === 'l' || dir === 'r';
  ctx.translate(0, bob);
  // chân
  if (side) {
    R(-2 + sw, -5, 2, 5, pants);
    R(0 - sw, -5, 2, 5, '#1e2840');
    R(-2 + sw, -1, 3, 1, '#1a1a1a');
    R(0 - sw, -1, 3, 1, '#111');
  } else {
    R(-3, -5 - Math.max(0, sw), 2, 5, pants);
    R(1, -5 - Math.max(0, -sw), 2, 5, pants);
    R(-3, -1 - Math.max(0, sw), 2, 1, '#1a1a1a');
    R(1, -1 - Math.max(0, -sw), 2, 1, '#1a1a1a');
  }
  // giỏ cá cầm tay (phía sau thân khi nhìn từ sau)
  const basket = (bx, by) => {
    if (opt.noBasket) return;
    R(bx, by, 5, 4, '#8a5a2a');
    R(bx, by, 5, 1, '#c89a5a');
    R(bx + 1, by + 2, 3, 1, '#6a4422');
    if (bagFill > 0) R(bx + 1, by - 1, 3, 1, '#7ac0e0');
    R(bx + 2, by - 2, 1, 2, '#6a4422');
  };
  if (dir === 'u') basket(3, -8 - sw);
  // thân áo
  if (side) {
    R(-3, -11, 6, 7, shirt);
    R(1, -11, 2, 7, shade);
    R(-3, -5, 6, 1, shade);
  } else {
    R(-3, -11, 6, 1, shirt);
    R(-4, -10, 8, 6, shirt);
    R(2, -10, 2, 6, shade);
    R(-4, -5, 8, 1, shade);
    if (dir === 'd') R(-1, -11, 2, 2, skinD);
  }
  // tay
  if (side) {
    R(-1 - sw, -10, 2, 4, shade);
    R(-1 - sw, -6, 2, 1, skin);
    basket(-2 - sw, -5);
  } else {
    R(-5, -10 + sw, 1, 4, shirt);
    R(-5, -6 + sw, 1, 1, skin);
    R(4, -10 - sw, 1, 4, shade);
    R(4, -6 - sw, 1, 1, skin);
    if (dir === 'd') basket(4, -6 - sw);
  }
  // đầu
  const hc = dir === 'u' ? hair : skin;
  R(-3, -19, 6, 1, hair);
  R(-4, -18, 8, 6, hc);
  R(-3, -12, 6, 1, hc);
  if (dir === 'u') {
    R(-2, -18, 3, 1, '#4a3020');
    R(-3, -17, 1, 2, '#4a3020');
  }
  if (dir === 'd') {
    R(-4, -18, 8, 2, hair);
    R(-4, -16, 1, 3, hair);
    R(3, -16, 1, 3, hair);
    R(-2, -15, 1, 2, '#1a1010');
    R(1, -15, 1, 2, '#1a1010');
    R(-3, -13, 1, 1, '#f08a7a');
    R(2, -13, 1, 1, '#f08a7a');
    R(-1, -12, 2, 1, skinD);
  } else if (side) {
    R(-4, -18, 8, 2, hair);
    R(-4, -16, 4, 4, hair);
    R(-3, -12, 2, 1, hair);
    R(2, -15, 1, 2, '#1a1010');
    R(3, -13, 1, 1, skinD);
    R(-1, -14, 1, 2, skinD);
  }
  if (opt.beard && dir !== 'u') R(side ? 0 : -3, -13, side ? 4 : 6, 3, opt.beard);
  // nón
  const hx = 0;
  if (look.hat === 'nonla' || look.hat === 'mutrom') {
    const straw = look.hat === 'nonla';
    for (let i = 0; i < 6; i++) {
      const hw = straw ? 1 + i * 1.3 : i < 3 ? 3 : 6;
      R(Math.round(hx - hw), -24 + i, Math.round(hw * 2), 1, i === 5 ? '#b8903e' : i % 2 ? hat : '#f4dc8a');
    }
    if (!straw) R(-3, -22, 6, 1, '#c8302a');
  } else if (look.hat === 'muluoitrai') {
    R(-4, -21, 8, 3, hat);
    R(-3, -22, 6, 1, hat);
    if (dir === 'd') R(-4, -18, 8, 1, '#8a1a14');
    else if (side) R(3, -19, 4, 1, '#8a1a14');
    R(-2, -21, 2, 1, 'rgba(255,255,255,0.4)');
  } else if (look.hat === 'mulen') {
    R(-4, -21, 8, 4, hat);
    R(-4, -18, 8, 1, '#f4f4f4');
    R(-1, -23, 2, 2, '#f4f4f4');
  } else if (look.hat === 'muca') {
    R(-5, -22, 10, 4, hat);
    R(5, -22, 2, 1, hat);
    R(5, -19, 2, 1, hat);
    R(-3, -21, 1, 1, '#1a1a1a');
    R(-5, -18, 10, 1, '#c8601a');
  } else if (look.hat === 'vuongmien') {
    R(-4, -21, 8, 2, hat);
    R(-4, -23, 1, 2, hat);
    R(-1, -24, 2, 3, hat);
    R(3, -23, 1, 2, hat);
    R(-1, -21, 2, 1, '#e02a5a');
  }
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
  const leaf = document.createElement('canvas');
  leaf.width = m.w * T;
  leaf.height = m.h * T;
  m.leafG = leaf.getContext('2d');
  m.leaf = leaf;
  const g = m.ground.getContext('2d');
  m.objects.sort((a, b) => a.y - b.y);
  for (const o of m.objects) drawObject(g, tg, o, m);
  delete m.leafG;
  m.top = top;
  collectFx(m);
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
        P(ctx, o.x + Math.cos(ang) * r * 1.3 - cam.x, o.y - 22 + Math.sin(ang) * r * 0.8 + a * 18 - Math.sin(a * Math.PI) * 8 - cam.y, 1, 1, `rgba(220,245,255,${1 - a})`);
      }
      for (let k = 0; k < 2; k++) {
        const a = (t * 0.5 + k / 2) % 1;
        ctx.strokeStyle = `rgba(230,250,255,${0.5 - a * 0.5})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(o.x - cam.x, o.y - 1 - cam.y, 4 + a * 11, (4 + a * 11) * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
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


/** Điểm mẫu cho hiệu ứng động: gợn nước, dòng chảy, bọt dung nham, vật phát sáng. */
function collectFx(m) {
  const r = rng(m.seed * 13 + 1);
  m.waves = [];
  for (let k = 0; k < 2600 && m.waves.length < 260; k++) {
    const x = r() * m.w * T;
    const y = r() * m.h * T;
    if (waterVal(m, x, y) < 0.7) continue;
    const s = m.spot[idx(m, Math.floor(x / T), Math.floor(y / T))];
    m.waves.push({ x, y, p: r() * 6.28, l: 2 + Math.floor(r() * 4), s });
  }
  m.lavaPts = [];
  for (let i = 0; i < m.w * m.h; i++) if (m.lava[i] > 0.4) m.lavaPts.push(((i % m.w) + r()) * T, (Math.floor(i / m.w) + r()) * T, r() * 6.28);
  m.glows = m.objects.filter((o) => o.glow);
  m.motes = [];
  for (let k = 0; k < 40; k++) m.motes.push({ x: r() * m.w * T, y: r() * m.h * T, p: r() * 6.28, v: 0.5 + r() });
}

/** Gợn sóng, nước chảy, sóng vỗ bờ biển, dung nham sôi và hào quang vật quý (gọi sau drawAnimated). */
export function drawWaterFx(ctx, m, t, cam, vw, vh) {
  const inView = (x, y, pad = 8) => x > cam.x - pad && y > cam.y - pad && x < cam.x + vw + pad && y < cam.y + vh + pad;
  const flow = m.theme === 'song' || m.theme === 'suoi';
  for (const w of m.waves) {
    let x = w.x;
    if (flow && w.s === 1) x = w.x + (((t * 10 + w.p * 4) % 16) - 8);
    if (!inView(x, w.y)) continue;
    const a = Math.sin(t * 1.6 + w.p);
    if (a < 0.2) continue;
    const c = m.theme === 'hang' ? `rgba(140,255,240,${a * 0.35})` : `rgba(230,250,255,${a * 0.32})`;
    P(ctx, x - cam.x, w.y - cam.y + Math.round(Math.sin(t + w.p)), w.l, 1, c);
  }
  if (m.theme === 'bien') {
    for (let i = 0; i < m.shore.length; i += 6) {
      const x = m.shore[i];
      const y = m.shore[i + 1];
      if (!inView(x, y)) continue;
      const k = Math.sin(t * 1.3 - x * 0.02 - y * 0.03);
      if (k > 0.3) P(ctx, x - cam.x - 1, y - cam.y, 3, 1, `rgba(255,255,255,${(k - 0.3) * 0.9})`);
    }
  }
  for (let i = 0; i < m.lavaPts.length; i += 3) {
    const x = m.lavaPts[i];
    const y = m.lavaPts[i + 1];
    if (!inView(x, y, 16)) continue;
    const ph = (t * 0.8 + m.lavaPts[i + 2]) % 3;
    if (ph < 0.6) {
      const rr = 1 + ph * 4;
      ctx.strokeStyle = `rgba(255,230,120,${0.9 - ph * 1.4})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x - cam.x - rr), Math.round(y - cam.y - rr * 0.6), Math.round(rr * 2), Math.round(rr * 1.2));
    } else if (ph < 1.4) P(ctx, x - cam.x, y - cam.y, 2, 2, '#fff0a0');
    else P(ctx, x - cam.x, y - cam.y, 2, 1, `rgba(255,${120 + Math.round(Math.sin(t * 3 + i) * 60)},40,0.8)`);
  }
}

/** Tán cây vẽ theo dải ngang, mỗi dải lệch 1 px theo nhịp gió để cây lay nhẹ. */
export function drawLeaves(ctx, m, cam, vw, vh, t) {
  if (!m.leaf) return;
  const band = 3;
  for (let y = 0; y < vh; y += band) {
    const wy = cam.y + y;
    const off = Math.round(Math.sin(t * 1.4 + wy * 0.05) * 0.6 + Math.sin(t * 0.7 + wy * 0.013) * 0.6);
    ctx.drawImage(m.leaf, cam.x, wy, vw, band, off, y, vw, band);
  }
}

let vig = null;
/** Không khí: hoàng hôn, sương mù, đom đóm, lá và cánh hoa bay, cực quang, hào quang vật quý, viền tối. */
export function drawAmbient(ctx, m, cam, vw, vh, t, o) {
  const { dark, hour, rain } = o;
  // hoàng hôn và bình minh nhuộm cam
  const dusk = m.theme === 'hang' ? 0 : Math.max(0, 1 - Math.abs(hour - 17.6) / 1.3) + Math.max(0, 1 - Math.abs(hour - 5.8) / 1) * 0.6;
  if (dusk > 0) {
    ctx.fillStyle = `rgba(255,120,50,${dusk * 0.16})`;
    ctx.fillRect(0, 0, vw, vh);
  }
  if (rain) {
    ctx.fillStyle = 'rgba(30,40,60,0.18)';
    ctx.fillRect(0, 0, vw, vh);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // hào quang vật quý: rương báu, đá quý, tinh thể băng
  for (const g of m.glows) {
    const x = g.x - cam.x;
    const y = g.y - cam.y - 6;
    if (x < -30 || y < -30 || x > vw + 30 || y > vh + 30) continue;
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.4 + g.x);
    const gr = ctx.createRadialGradient(x, y, 0, x, y, 16);
    gr.addColorStop(0, `rgba(${g.glow[0]},${g.glow[1]},${g.glow[2]},${0.35 * pulse + dark * 0.2})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - 16, y - 16, 32, 32);
    const sp = (t * 1.5 + g.x * 0.1) % 2;
    if (sp < 1) {
      const sx = x - 6 + hash2(Math.floor(t * 1.5 + g.x * 0.1), 1, g.y) * 12;
      const sy = y - 4 - sp * 8;
      P(ctx, sx - 1, sy, 3, 1, 'rgba(255,255,230,0.9)');
      P(ctx, sx, sy - 1, 1, 3, 'rgba(255,255,230,0.9)');
    }
  }
  // đom đóm ban đêm
  if (dark > 0.35 && ['ao', 'song', 'suoi', 'hub'].includes(m.theme)) {
    for (const f of m.motes) {
      const x = f.x + Math.sin(t * 0.6 * f.v + f.p) * 18 - cam.x;
      const y = f.y + Math.cos(t * 0.45 * f.v + f.p * 2) * 12 - cam.y;
      if (x < -4 || y < -4 || x > vw + 4 || y > vh + 4) continue;
      const a = (0.5 + 0.5 * Math.sin(t * 3 * f.v + f.p)) * dark;
      ctx.fillStyle = `rgba(210,255,120,${a * 0.35})`;
      ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      ctx.fillStyle = `rgba(240,255,170,${a})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }
  // cực quang trên Hồ Băng
  if (m.theme === 'bang' && dark > 0.3) {
    for (let x = 0; x < vw; x += 2) {
      const wx = x + cam.x * 0.3;
      const y0 = 60 + Math.sin(wx * 0.025 + t * 0.4) * 14 + Math.sin(wx * 0.06 - t * 0.7) * 6;
      const hgt = 56 + Math.sin(wx * 0.04 + t) * 16;
      const g2 = ctx.createLinearGradient(0, y0, 0, y0 + hgt);
      const k = 0.5 + 0.5 * Math.sin(wx * 0.008 + t * 0.2);
      const cr = Math.round(70 + 110 * k);
      const cg = Math.round(255 - 165 * k);
      const cb = Math.round(170 + 85 * k);
      const a = (0.16 + 0.12 * Math.sin(wx * 0.05 + t * 1.3)) * dark;
      g2.addColorStop(0, 'rgba(0,0,0,0)');
      g2.addColorStop(0.3, `rgba(${cr},${cg},${cb},${a})`);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(x, y0, 2, hgt);
    }
  }
  ctx.restore();
  // lá rơi, cánh hoa (ban ngày) hoặc tàn tro trong hang
  if (dark < 0.5 && ['ao', 'song', 'suoi', 'hub'].includes(m.theme)) {
    const col = m.theme === 'song' || m.theme === 'hub' ? '#f8a8c4' : m.theme === 'suoi' ? '#d8a030' : '#9ad060';
    for (let i = 0; i < 14; i++) {
      const fall = (t * (10 + (i % 4) * 3) + i * 47) % (vh + 20);
      const x = ((i * 97 + Math.sin(t * 0.8 + i) * 14 + t * 6) % (vw + 20)) - 10;
      P(ctx, x, fall - 10, 2, 1, col);
      if (Math.sin(t * 4 + i) > 0) P(ctx, x + 1, fall - 11, 1, 1, col);
    }
  }
  // sương mù: ban đêm, sáng sớm, trong rừng suối, hơi nước trên dung nham
  const fog = m.theme === 'hang' ? 0.35 : m.theme === 'suoi' ? 0.35 + dark * 0.4 : (hour >= 4.5 && hour < 8 ? 0.6 : 0) + dark * 0.45;
  if (fog > 0.05) {
    for (let i = 0; i < 7; i++) {
      const fx = ((i * 131 + t * (4 + i)) % (vw + 160)) - 80;
      const fy = (i * 83) % vh;
      const gr = ctx.createRadialGradient(fx, fy, 0, fx, fy, 70);
      const c = m.theme === 'hang' ? '255,150,110' : '220,230,245';
      gr.addColorStop(0, `rgba(${c},${0.13 * fog})`);
      gr.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(fx - 70, fy - 70, 140, 140);
    }
  }
  // viền tối nhẹ quanh khung hình cho có chiều sâu
  if (!vig || vig.width !== vw || vig.height !== vh) {
    vig = document.createElement('canvas');
    vig.width = vw;
    vig.height = vh;
    const g = vig.getContext('2d');
    const gr = g.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.45, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(6,8,20,0.42)');
    g.fillStyle = gr;
    g.fillRect(0, 0, vw, vh);
  }
  ctx.drawImage(vig, 0, 0);
}

export { hash2 };
