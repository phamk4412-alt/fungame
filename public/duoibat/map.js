// ĐUỔI BẮT — bản đồ làng quê: vật cản, tủ trốn, điểm xuất phát, va chạm, tầm nhìn, tìm đường.
// Dùng chung cho máy chủ (require) và trình duyệt (thẻ script). x sang đông, z xuống nam, góc 0 nhìn về -z.
(function (root) {
  'use strict';
  const HALF = 32;
  const T = 0.3; // bề dày tường
  const boxes = []; // {x,z,w,d,h,y0?,kind}
  const circles = []; // {x,z,r,h,kind}
  const houses = [];
  const lockers = []; // {x,z,dir:[dx,dz],sx,sz}

  const box = (x, z, w, d, h, kind) => boxes.push({ x, z, w, d, h, kind });
  const circle = (x, z, r, h, kind) => circles.push({ x, z, r, h, kind });

  /** Tường thẳng theo trục, có các ô trống [tâm, rộng, bậu]: bậu > 0 là cửa sổ (chỉ chặn chân). */
  function wall(axis, fixed, from, to, h, kind, gaps = []) {
    const put = (a, b, hh) => {
      if (b - a < 0.05) return;
      if (axis === 'x') box((a + b) / 2, fixed, b - a, T, hh, kind); else box(fixed, (a + b) / 2, T, b - a, hh, kind);
    };
    let at = from;
    for (const [c, w, sill] of gaps.slice().sort((p, q) => p[0] - q[0])) {
      put(at, c - w / 2, h);
      if (sill) put(c - w / 2, c + w / 2, sill);
      at = c + w / 2;
    }
    put(at, to, h);
  }

  /** Nhà ngói: mặt trước (front 's' hoặc 'n') có cửa giữa và hai cửa sổ, đầu hồi (side 'e'/'w') có cửa phụ. */
  function house(id, x, z, w, d, front, side) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, h = 2.7;
    const f = [[x, 2.2], [x - w * 0.32, 1.4, 1], [x + w * 0.32, 1.4, 1]];
    wall('x', z0, x0, x1, h, 'house', front === 'n' ? f : []);
    wall('x', z1, x0, x1, h, 'house', front === 's' ? f : []);
    wall('z', x0, z0, z1, h, 'house', side === 'w' ? [[z, 1.6]] : []);
    wall('z', x1, z0, z1, h, 'house', side === 'e' ? [[z, 1.6]] : []);
    houses.push({ id, x, z, w, d, front, side, h });
    const back = front === 's' ? -1 : 1; // phía lưng nhà
    const far = side === 'e' ? -1 : 1; // đầu hồi không có cửa
    box(x, z + back * (d / 2 - 0.55), 1.8, 0.7, 1.1, 'altar');
    box(x + far * (w / 2 - 1.3), z + back * (d / 2 - 1.05), 2, 1.5, 0.5, 'bed');
    locker(x - far * (w / 2 - 1.1), z + back * (d / 2 - 0.6), 0, -back);
    lampSpots.push([x, 2.1, z]);
  }

  /** Tủ trốn 1,1 x 0,8 x 2,1 m, quay mặt theo hướng (dx,dz). */
  function locker(x, z, dx, dz) {
    const w = dx ? 0.8 : 1.1, d = dx ? 1.1 : 0.8;
    box(x, z, w, d, 2.1, 'locker');
    lockers.push({ i: lockers.length, x, z, dx, dz, sx: x + dx * 0.95, sz: z + dz * 0.95 });
  }
  const lampSpots = [];

  // ---- Rìa làng: luỹ tre và cổng ----
  box(0, -HALF - 1, HALF * 2 + 4, 2, 8, 'edge'); box(0, HALF + 1, HALF * 2 + 4, 2, 8, 'edge');
  box(-HALF - 1, 0, 2, HALF * 2 + 4, 8, 'edge'); box(HALF + 1, 0, 2, HALF * 2 + 4, 8, 'edge');
  box(-2.6, 31.2, 1.4, 1.4, 5, 'gate'); box(2.6, 31.2, 1.4, 1.4, 5, 'gate');

  // ---- Giữa làng: cây đa, giếng, ao sen ----
  circle(0, 0, 1.5, 9, 'banyan');
  [[2.6, 1.4], [-2.4, 1.9], [-2, -2.3], [2.2, -2.1]].forEach(([x, z]) => circle(x, z, 0.2, 5, 'root'));
  circle(-9, 8, 1.1, 0.9, 'well');
  circle(8, 22, 4, 0, 'pond'); circle(12, 22, 5, 0, 'pond'); circle(16, 22, 4, 0, 'pond');
  box(5, 5.5, 1.8, 1.1, 0.45, 'table'); box(-5.5, 3.5, 1.8, 0.6, 0.45, 'bench');

  // ---- Đình làng (mở mặt nam, có cửa hai bên) ----
  wall('x', -24.5, -8, 8, 3.2, 'dinh');
  wall('z', -8, -24.5, -15.8, 3.2, 'dinh', [[-19, 1.8]]);
  wall('z', 8, -24.5, -15.8, 3.2, 'dinh', [[-19, 1.8]]);
  [-7.6, -2.7, 2.7, 7.6].forEach((x) => circle(x, -15.6, 0.28, 3.2, 'column'));
  [-2.7, 2.7].forEach((x) => circle(x, -20, 0.28, 3.2, 'column'));
  box(0, -23.6, 3.6, 1, 1.3, 'altar');
  box(0, -21.4, 3, 0.2, 2, 'screen');
  circle(5.9, -17.4, 0.7, 1.5, 'drum');
  locker(-6.4, -23.9, 0, 1); locker(6.4, -23.9, 0, 1);
  lampSpots.push([0, 2.6, -18]);

  // ---- Năm nhà ngói ----
  house('H1', -21, -13, 9.6, 6.6, 's', 'e');
  house('H2', -22, 9.4, 9.6, 6.6, 'n', 'e');
  house('H3', 21, -13.4, 9.6, 6.6, 's', 'w');
  house('H4', 23, 9.6, 9.6, 6.6, 'n', 'w');
  house('H5', -6, 24, 9.6, 6.2, 'n', 'e');

  // ---- Chuồng trâu ----
  wall('x', -4.6, 25.4, 30.6, 2.2, 'barn'); wall('x', 1, 25.4, 30.6, 2.2, 'barn'); wall('z', 30.6, -4.6, 1, 2.2, 'barn');
  box(29.1, -2.6, 1.1, 2.3, 1.4, 'buffalo');
  locker(29.8, 0.2, -1, 0);

  // ---- Miếu nhỏ góc tây bắc ----
  box(-28.6, -28.4, 2.4, 2, 2.2, 'shrine');

  // ---- Ngõ gạch: tường thấp ngang ngực, đứng thì thấy qua, ngồi thì khuất ----
  const L = 1.45;
  wall('x', -5.4, -30, -17.5, L, 'low'); wall('x', 2.6, -27.5, -15, L, 'low');
  wall('z', -12.6, -21, -9, L, 'low'); wall('z', 12.8, -21, -9, L, 'low');
  wall('x', -6.6, 14.5, 23.5, L, 'low'); wall('x', 3.2, 17.5, 27.5, L, 'low');
  wall('z', 14.2, 5.5, 13, L, 'low'); wall('x', 17.4, -28, -15.5, L, 'low');
  wall('z', -13.6, 19.5, 27.5, L, 'low'); wall('x', 28, 4.5, 15, L, 'low');

  // ---- Đống rơm, bụi chuối, cau, chum nước ----
  [[-15.6, -1.2], [15.4, -2], [-29, -1.4], [27.5, 20.5], [11, -28], [-21, 23], [-14, -27.5]].forEach(([x, z]) => circle(x, z, 1.5, 3, 'straw'));
  [[-29.5, 14], [29.6, -9], [-10, 14.5], [21.5, 29], [-17.5, 29.5], [29.8, 5], [19, -23], [-8.5, -8.5], [9.5, 9.5], [2.5, 14], [-25, -22]].forEach(([x, z]) => circle(x, z, 0.75, 2.4, 'banana'));
  [[-11, -5], [11, -5.5], [-11.5, 3], [11.4, 2.4], [4.5, -12], [-4.5, -12], [22, 24], [-26, 29]].forEach(([x, z]) => circle(x, z, 0.2, 7, 'areca'));
  [[-15.4, -16.8], [-15.4, -15.6], [15.5, -17.2], [17.4, 13.8], [-16.4, 13.4], [-0.3, 27.4]].forEach(([x, z]) => circle(x, z, 0.5, 1.1, 'jar'));

  // ---- Tủ trốn ngoài trời (tủ gỗ cũ kê dưới hiên, trong ngõ, cạnh ao) ----
  locker(-31, -9, 1, 0); locker(-30.9, 5, 1, 0); locker(-9, -29.8, 0, 1); locker(24, -29.9, 0, 1);
  locker(30.9, 15.5, -1, 0); locker(19.8, 30.6, 0, -1); locker(-12, 30.6, 0, -1); locker(-29.8, 25, 1, 0);
  locker(13.6, -5.2, 1, 0); locker(-13.8, 6.4, 1, 0); locker(6.6, 13, 0, 1);

  /** Sáu điểm xuất phát rải đều quanh làng. */
  const spawns = [[-27, -8], [25, -20], [0, -11.5], [-25, 20.5], [27, 26], [3, 29]].map(([x, z]) => ({ x, z, a: Math.atan2(x, z) }));
  /** Chỗ máy cưa có thể rơi xuống. */
  const drops = [[0, 5], [0, -8.5], [-9, -1.5], [8.5, 0.5], [-7, 12], [10, -13]].map(([x, z]) => ({ x, z }));
  /** Điểm đi dạo cho người chơi máy. */
  const pois = [[0, 7], [0, -9], [-9, 0], [9, 0], [0, -18], [-21, -12.5], [-22, 9], [21, -13], [23, 9], [-6, 24], [-24, -26], [16, -27], [26, 24], [-25, 27], [-20, 20], [2, 18], [20, 15.5], [27, -2], [-23, -1.5], [20, -2], [-10, -14], [10.4, -14], [0, -28], [-29, -18], [29.5, -20]].map(([x, z]) => ({ x, z }));

  // ---------- Va chạm ----------
  /** Đẩy hình tròn bán kính r ra khỏi mọi vật cản. Trả về [x, z]. */
  function collide(x, z, r) {
    for (let k = 0; k < 3; k++) {
      let hit = false;
      for (const b of boxes) {
        const cx = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, x)), cz = Math.max(b.z - b.d / 2, Math.min(b.z + b.d / 2, z));
        let dx = x - cx, dz = z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-9) { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; continue; }
        // tâm nằm trong hộp: đẩy ra cạnh gần nhất
        const l = x - (b.x - b.w / 2), rr = b.x + b.w / 2 - x, u = z - (b.z - b.d / 2), dn = b.z + b.d / 2 - z, m = Math.min(l, rr, u, dn);
        if (m === l) x = b.x - b.w / 2 - r; else if (m === rr) x = b.x + b.w / 2 + r; else if (m === u) z = b.z - b.d / 2 - r; else z = b.z + b.d / 2 + r;
      }
      for (const c of circles) {
        const dx = x - c.x, dz = z - c.z, R = c.r + r, d = Math.hypot(dx, dz);
        if (d >= R - 1e-9) continue;
        hit = true;
        if (d < 1e-6) { x = c.x + R; continue; }
        x = c.x + dx / d * R; z = c.z + dz / d * R;
      }
      if (!hit) break;
    }
    return [x, z];
  }

  /** Đi từ (x0,z0) tới (x1,z1) theo bước nhỏ, trượt dọc tường. */
  function slide(x0, z0, x1, z1, r) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2));
    let x = x0, z = z0; const dx = (x1 - x0) / n, dz = (z1 - z0) / n;
    for (let i = 0; i < n; i++) [x, z] = collide(x + dx, z + dz, r);
    return [x, z];
  }

  /** Có nhìn thấy nhau không: tia từ a tới b ({x,y,z} là vị trí mắt), vật thấp hơn tia thì không che. */
  function sees(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    for (const o of boxes) {
      if (o.h < Math.min(a.y, b.y)) continue;
      let t0 = 0, t1 = 1;
      for (const [p, d, lo, hi] of [[a.x, dx, o.x - o.w / 2, o.x + o.w / 2], [a.z, dz, o.z - o.d / 2, o.z + o.d / 2]]) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) t0 = 2; continue; }
        const u = (lo - p) / d, v = (hi - p) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 < t1 && Math.min(a.y + dy * t0, a.y + dy * t1) < o.h) return false;
    }
    const len2 = dx * dx + dz * dz || 1e-9;
    for (const c of circles) {
      if (c.h < Math.min(a.y, b.y)) continue;
      const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2));
      if (Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < c.r && a.y + dy * t < c.h) return false;
    }
    return true;
  }

  // ---------- Tìm đường (A* trên lưới 0,5 m) ----------
  const CELL = 0.5, N = (HALF * 2) / CELL, PAD = 0.4;
  const free = new Uint8Array(N * N);
  const wx = (i) => -HALF + (i + 0.5) * CELL;
  const ix = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const [x, z] = [wx(i), wx(j)];
    let ok = 1;
    for (const b of boxes) if (Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2)) < PAD) { ok = 0; break; }
    if (ok) for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + PAD) { ok = 0; break; }
    free[j * N + i] = ok;
  }
  function nearestFree(x, z) {
    const ci = ix(x), cj = ix(z);
    let best = -1, bd = Infinity;
    for (let r = 0; r < 12; r++) {
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= N || j >= N || Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || !free[j * N + i]) continue;
        const d = Math.hypot(wx(i) - x, wx(j) - z);
        if (d < bd) { bd = d; best = j * N + i; }
      }
      if (best >= 0) return best;
    }
    return best;
  }
  function clearLine(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2) || 1;
    for (let k = 0; k <= n; k++) if (!free[ix(z0 + (z1 - z0) * k / n) * N + ix(x0 + (x1 - x0) * k / n)]) return false;
    return true;
  }
  const G = new Float32Array(N * N), FROM = new Int32Array(N * N);
  /** Đường đi [{x,z},...] từ (x0,z0) tới (x1,z1), hoặc null nếu không tới được. */
  function path(x0, z0, x1, z1) {
    const s = nearestFree(x0, z0), e = nearestFree(x1, z1);
    if (s < 0 || e < 0) return null;
    G.fill(Infinity); FROM.fill(-1);
    const ei = e % N, ej = (e / N) | 0;
    const H = (k) => { const a = Math.abs(k % N - ei), b = Math.abs(((k / N) | 0) - ej); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const heap = [[H(s), s]]; G[s] = 0;
    const push = (n) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
    let found = false;
    while (heap.length) {
      const [f, k] = pop();
      if (k === e) { found = true; break; }
      if (f > G[k] + H(k) + 1e-3) continue;
      const i = k % N, j = (k / N) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= N || b >= N || !free[b * N + a]) continue;
        if (di && dj && (!free[j * N + a] || !free[b * N + i])) continue;
        const g = G[k] + (di && dj ? 1.414 : 1), n = b * N + a;
        if (g < G[n]) { G[n] = g; FROM[n] = k; push([g + H(n), n]); }
      }
    }
    if (!found) return null;
    const pts = [];
    for (let k = e; k >= 0; k = FROM[k]) pts.push({ x: wx(k % N), z: wx((k / N) | 0) });
    pts.reverse();
    // kéo thẳng những đoạn không vướng
    const out = [pts[0]]; let a = 0;
    while (a < pts.length - 1) {
      let b = Math.min(pts.length - 1, a + 40);
      while (b > a + 1 && !clearLine(pts[a].x, pts[a].z, pts[b].x, pts[b].z)) b--;
      out.push(pts[b]); a = b;
    }
    return out;
  }

  const MAP = { HALF, boxes, circles, houses, lockers, spawns, drops, pois, lampSpots, collide, slide, sees, path, nearestFree };
  if (typeof module !== 'undefined' && module.exports) module.exports = MAP;
  else root.DB_MAP = MAP;
})(typeof window !== 'undefined' ? window : this);
