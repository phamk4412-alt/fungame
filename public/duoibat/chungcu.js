// ĐUỔI BẮT — bản đồ "Chung cư": toà nhà cũ ba tầng và sân thượng, hai cầu thang ở hai đầu, sân trước và ngõ sau.
// Chỉ khai báo vật cản, sàn, cầu thang, chỗ nấp; va chạm và tìm đường nằm ở mapcore.js, hình khối ở world-chungcu.js.
(function (root) {
  'use strict';
  const X0 = -32, X1 = 32, Z0 = -22, Z1 = 24;
  const H = 3.2, W = 3; // cao mỗi tầng, cao tường (sàn dày 0,2)
  const BX = 25, BZ = 8, SX = 16.5, C = 1.2; // nửa dài, nửa rộng toà nhà; mép buồng thang; nửa rộng hành lang
  const boxes = [], circles = [], lockers = [], slabs = [], ramps = [], lampSpots = [], decor = [];
  const box = (x, z, w, d, h, kind, y0 = 0) => { const o = { x, z, w, d, h, kind, y0 }; boxes.push(o); return o; };
  const circle = (x, z, r, h, kind, y0 = 0) => circles.push({ x, z, r, h, kind, y0 });
  const lamp = (x, y, z, kind) => lampSpots.push([x, y, z, kind]);

  /** Tường dọc trục ('x' hoặc 'z') từ from tới to. gaps = [[tâm, rộng, bệ, loại bệ], ...]; bệ > 0 là cửa sổ. */
  function wall(axis, fixed, from, to, y0, gaps = [], kind = 'wall', h = W) {
    const put = (a, b, hh, k) => { if (b - a > 0.02) { if (axis === 'x') box((a + b) / 2, fixed, b - a, 0.2, hh, k, y0); else box(fixed, (a + b) / 2, 0.2, b - a, hh, k, y0); } };
    let at = from;
    for (const [c, w, sill, sk] of gaps.slice().sort((p, q) => p[0] - q[0])) {
      put(at, c - w / 2, h, kind); at = c + w / 2;
      if (sill) put(c - w / 2, c + w / 2, sill, sk || 'sill');
      if (h === W && kind === 'wall') decor.push({ kind: sill ? 'window' : 'lintel', axis, fixed, c, w, y0, sill: sill || 0, bars: sk === 'bars' });
    }
    put(at, to, h, kind);
  }

  const HIDE = { tu: { h: 2.1, eye: 0.1, look: 1.55 }, thung: { w: 1.7, d: 1.1, h: 1.35, eye: 0.35, look: 1.05 }, bui: { r: 1.35, h: 2, eye: 1.15, look: 1.05 }, bon: { r: 1.15, h: 2.3, eye: 1, look: 1.25 } };
  /** Chỗ nấp quay cửa theo hướng (dx,dz), đứng trên sàn cao y: tủ gỗ, thùng rác lớn, bụi rậm, bồn nước rỗng. */
  function hide(kind, x, z, dx, dz, y = 0) {
    const o = HIDE[kind], out = o.r ? o.r + 0.5 : (o.d || 0.8) / 2 + 0.55, w = o.w || 1.1, d = o.d || 0.8;
    if (o.r) circle(x, z, o.r, o.h, 'hide', y); else box(x, z, dx ? d : w, dx ? w : d, o.h, 'hide', y);
    lockers.push({ i: lockers.length, kind, x, y, z, dx, dz, sx: x + dx * out, sz: z + dz * out, eye: o.eye, look: o.look });
  }

  // ---- Tường bao khu đất ----
  box(0, Z0 - 1, X1 - X0 + 4, 2, 9, 'edge'); box(0, Z1 + 1, X1 - X0 + 4, 2, 9, 'edge');
  box(X0 - 1, 1, 2, Z1 - Z0 + 4, 9, 'edge'); box(X1 + 1, 1, 2, Z1 - Z0 + 4, 9, 'edge');

  // ---- Sàn và cầu thang ----
  const R0 = 18, R1 = 23, LA = [-2.85, -1.3], LB = [-4.6, -3.05]; // hai vế thang song song; vế lẻ và vế chẵn đi ngược chiều nhau
  for (let l = 1; l <= 3; l++) {
    const y = l * H, hole = l % 2 ? LA : LB, put = (x0, x1, z0, z1) => slabs.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y });
    put(-SX, SX, -BZ, BZ);
    for (const s of [1, -1]) { // hai đầu nhà đối xứng qua tâm
      const p = (x0, x1, z0, z1) => (s > 0 ? put(x0, x1, z0, z1) : put(-x1, -x0, -z1, -z0));
      p(SX, R0, -BZ, BZ); p(R1, BX, -BZ, BZ); p(R0, R1, -BZ, hole[0]); p(R0, R1, hole[1], BZ);
    }
    if (l < 3) put(-SX, SX, BZ, BZ + 1.6); // ban công mặt trước
  }
  for (const s of [1, -1]) {
    const mz = (z) => z * s, zz = (a, b) => (s > 0 ? [a, b] : [-b, -a]);
    for (let l = 0; l < 3; l++) {
      const lane = l % 2 ? LB : LA, dir = (l % 2 ? -1 : 1) * s, [z0, z1] = zz(...lane), x0 = s > 0 ? R0 : -R1, x1 = s > 0 ? R1 : -R0;
      const r = { x0, x1, z0, z1, y0: l * H, y1: l * H + H, dir, level: l }; ramps.push(r);
      for (let i = 1; i < 10; i++) { // khối đặc dưới bậc thang
        const lo = i * 0.5, h = lo / 5 * H - 0.25, cx = dir > 0 ? x0 + lo + 0.25 : x1 - lo - 0.25;
        if (h > 0.1) box(cx, (z0 + z1) / 2, 0.5, z1 - z0, h, 'under', l * H);
      }
      wall('x', mz(-C), Math.min(s * R0, s * R1), Math.max(s * R0, s * R1), l * H);
      box(s * (R0 + R1) / 2, mz(-2.95), 5, 0.2, W + 0.2, 'wall', l * H);
      wall('x', mz(-4.7), Math.min(s * SX, s * BX), Math.max(s * SX, s * BX), l * H, [[s * 17.35, 1.5]]);
      wall('z', s * SX, Math.min(mz(-BZ), mz(-C)), Math.max(mz(-BZ), mz(-C)), l * H);
      lamp(s * 24, l * H + 2.75, mz(-2.9), 'bulb');
      if (l) { const o = l % 2 ? LA : LB; box(s * (l % 2 ? R0 : R1), mz((o[0] + o[1]) / 2), 0.1, o[1] - o[0], 1, 'rail', l * H); } // lan can miệng thang
    }
    // buồng thang trên sân thượng
    const y = 3 * H, a = Math.min(s * SX, s * BX), b = Math.max(s * SX, s * BX);
    wall('x', mz(-C), a, b, y, [[s * 23.9, 1.5]], 'hut', 2.8); wall('x', mz(-4.7), a, b, y, [], 'hut', 2.8);
    box(s * (R0 + R1) / 2, mz(-2.95), 5, 0.2, 2.8, 'hut', y);
    for (const x of [SX, BX - 0.1]) wall('z', s * x, Math.min(mz(-4.7), mz(-C)), Math.max(mz(-4.7), mz(-C)), y, [], 'hut', 2.8);
    box(s * R0, mz((LA[0] + LA[1]) / 2), 0.1, LA[1] - LA[0], 1, 'rail', y);
    slabs.push({ x: s * 20.75, z: mz(-2.95), w: 8.9, d: 3.9, y: y + 3, roof: true }); lamp(s * 24, y + 2.5, mz(-2.9), 'bulb');
  }

  // ---- Tường ngoài và hành lang ----
  const U = [-16.5, -8.5, 0, 8.5, 16.5]; // ranh giới các căn hộ
  const mid = (i) => (U[i] + U[i + 1]) / 2;
  for (let l = 0; l < 3; l++) {
    const y = l * H, up = l > 0;
    for (const s of [1, -1]) box(s * BX, 0, 0.2, BZ * 2, W, 'wall', y);
    // mặt sau (bắc): cửa sổ; tầng 2 trèo ra được, tầng 3 có song sắt
    const back = l === 0 ? [[0, 5], [-20.5, 1.5]] : [[-20.5, 1.6, 1, l === 1 ? 'sill' : 'bars'], ...[0, 1, 2, 3].map((i) => [mid(i) + (i % 2 ? -1.6 : 1.6), 1.6, 1, l === 1 ? 'sill' : 'bars'])];
    wall('x', -BZ, -BX, BX, y, back);
    // mặt trước (nam)
    const front = l === 0 ? [[0, 3.4], [-12.5, 3.6], [12.5, 2], [20.5, 1.5]] : [...[0, 1, 2, 3].map((i) => [mid(i) + (i % 2 ? -2 : 2), 1.5]), ...[0, 1, 2, 3].map((i) => [mid(i) + (i % 2 ? 1.4 : -1.4), 1.8, 1, 'bars']), [20.5, 1.6, 1, 'bars']];
    wall('x', BZ, -BX, BX, y, front);
    // hai bên hành lang
    const north = up ? [[-20.5, 1.5], ...[0, 1, 2, 3].map((i) => [mid(i) + (l === 1 ? 1 : -1), 1.5])] : [[-20.5, 1.5], [mid(0), 1.5], [0, 3], [mid(3), 1.5]];
    const south = up ? [[20.5, 1.5], ...[0, 1, 2, 3].map((i) => [mid(i) + (l === 1 ? -1 : 1), 1.5])] : [[20.5, 1.5], [mid(0) - 1, 1.5], [0, 5], [mid(3) + 1, 1.5]];
    wall('x', -C, -BX, SX, y, north); wall('x', C, -SX, BX, y, south);
    // tường ngăn căn hộ, đục thông để không có ngõ cụt
    const thru = (z) => [[z, 1.5]];
    if (up) {
      wall('z', U[0], -BZ, -C, y, thru(-6)); wall('z', U[4], C, BZ, y, thru(6));
      for (let i = 1; i < 4; i++) {
        wall('z', U[i], -BZ, -C, y, l === 1 ? (i === 2 ? [] : thru(-6)) : (i === 1 ? [] : thru(-6)));
        wall('z', U[i], C, BZ, y, []);
      }
      // ban công
      for (const s of [1, -1]) box(s * SX, BZ + 0.8, 0.2, 1.6, W, 'wall', y);
      box(0, BZ + 1.52, SX * 2, 0.12, l === 1 ? 1 : W, l === 1 ? 'balcony' : 'cage', y);
    } else {
      wall('z', U[0], -BZ, -C, 0, thru(-6)); wall('z', U[4], C, BZ, 0, thru(6));
      wall('z', U[1], -BZ, -C, 0, thru(-4)); wall('z', U[3], -BZ, -C, 0, thru(-4)); wall('z', U[1], C, BZ, 0, thru(4)); wall('z', U[3], C, BZ, 0, thru(4));
    }
    for (const x of [-20, -10, 0, 10, 20]) lamp(x, y + 2.86, 0, 'tube');
  }

  // ---- Đồ đạc căn hộ ----
  /** Một căn: x0..x0+w theo chiều ngang, sâu vào từ hành lang theo hướng dir (−1 bắc, 1 nam). (u, v) = vị trí trong căn. */
  function flat(x0, w, dir, y, type, flip) {
    const X = (u) => (flip ? x0 + w - u : x0 + u), Z = (v) => dir * (C + v), put = (u, v, a, b, h, kind) => box(X(u), Z(v), a, b, h, kind, y);
    wall('x', Z(3.4), x0, x0 + w, y, [[X(w * 0.55), 1.8]]); // vách ngăn phòng khách và phòng ngủ
    if (type === 'khach') { put(0.75, 1.9, 0.9, 2, 0.75, 'sofa'); put(2.1, 1.9, 0.7, 1.2, 0.45, 'low'); put(w - 0.45, 2.1, 0.5, 1.5, 0.6, 'tv'); put(1, 5.7, 1.6, 2, 0.6, 'bed'); put(w - 1.2, 6.45, 1.2, 0.45, 1.95, 'shelf'); } else if (type === 'bep') { put(1.5, 0.5, 2.4, 0.6, 0.9, 'counter'); put(3.1, 0.5, 0.7, 0.65, 1.7, 'fridge'); put(w - 1.5, 2, 1.2, 0.9, 0.75, 'dinner'); put(w - 1.1, 5.7, 1.6, 2, 0.6, 'bed'); put(0.7, 4.4, 0.9, 1.2, 0.9, 'washer'); } else if (type === 'tho') { put(w - 1, 0.55, 1.6, 0.6, 1.1, 'altar'); put(1.2, 1.8, 1.8, 1.1, 0.5, 'mat'); put(1, 5.8, 1.5, 1.9, 0.6, 'bed'); put(w - 0.6, 4.7, 0.6, 1.6, 0.75, 'desk'); } else { put(1, 0.9, 1.1, 1, 1, 'crate'); put(2.1, 0.8, 0.9, 0.9, 0.55, 'crate'); put(w - 0.9, 2.3, 1.2, 1.1, 1.2, 'crate'); put(1.1, 5.9, 1, 1.7, 1.1, 'crate'); put(w - 1.3, 5.6, 2, 0.8, 0.6, 'rubble'); }
    lamp(x0 + w / 2, y + 2.7, Z(1.7), 'room');
  }
  const T = ['khach', 'bep', 'tho', 'bo'];
  for (const l of [1, 2]) for (let i = 0; i < 4; i++) { flat(U[i], U[i + 1] - U[i], -1, l * H, T[(i + l) % 4], i % 2 === 1); flat(U[i], U[i + 1] - U[i], 1, l * H, T[(i + l + 2) % 4], i % 2 === 0); }
  // căn góc hai đầu
  for (const l of [1, 2]) for (const s of [1, -1]) {
    const y = l * H, b = (x, z, w, d, h, k) => box(s * x, s * z, w, d, h, k, y);
    b(23.9, 2.6, 1.6, 2, 0.6, 'bed'); b(17.6, 2, 0.9, 1.2, 0.75, 'desk'); b(21, 5, 1.8, 0.9, 0.75, 'dinner'); b(24.4, 6.6, 0.7, 1.6, 0.75, 'sofa'); lamp(s * 20.8, y + 2.7, s * 3.4, 'room');
  }
  // phòng kỹ thuật sau buồng thang
  for (let l = 0; l < 3; l++) for (const s of [1, -1]) { box(s * 24.3, s * -6.3, 0.9, 2.4, 1.6, 'shelf', l * H); box(s * 20.4, s * -7.4, 1.4, 0.8, 1, 'crate', l * H); if (l) box(s * 17.4, s * -7.3, 1, 1, 0.9, 'washer', l * H); }

  // ---- Tầng trệt ----
  // sảnh giữa
  box(-5.4, 5.6, 0.8, 2.6, 1.05, 'counter'); box(-7.9, 2.6, 0.5, 2, 1.7, 'mail'); box(6.6, 6.9, 2.4, 0.9, 0.75, 'sofa'); box(6.6, 5.4, 1.2, 0.7, 0.45, 'low'); circle(3, 7.3, 0.35, 1.5, 'plant'); circle(-3, 7.3, 0.35, 1.5, 'plant');
  for (const x of [-3.2, 3.2]) box(x, 3.4, 0.5, 0.5, W, 'pillar');
  // tiệm tạp hoá (góc tây nam)
  for (const x of [-14.6, -12.6, -10.6]) box(x, 4.1, 0.6, 2.4, 1.7, 'shelf'); box(-15.6, 6.9, 0.8, 1.6, 1, 'counter'); box(-9.3, 6.8, 0.8, 1.4, 1.9, 'fridge');
  // tiệm giặt (đông nam) và phòng quản lý
  for (const z of [2.4, 3.5]) box(9.3, z, 0.9, 0.9, 0.9, 'washer'); for (const x of [10.6, 11.7]) box(x, 1.85, 0.9, 0.9, 0.9, 'washer'); box(14.6, 4.8, 1.8, 0.9, 0.85, 'dinner'); box(12.6, 5.6, 1.6, 0.6, 0.5, 'low');
  box(20.8, 4.6, 1.8, 0.9, 0.75, 'desk'); box(24.3, 6.4, 0.8, 1.8, 1.9, 'shelf'); box(17.5, 2.2, 1, 1.4, 0.75, 'sofa');
  // nhà xe (giữa, thông ra ngõ sau): xe máy dựng thành hàng
  for (const z of [-3.3, -6.3]) for (let i = 0; i < 6; i++) { if (z < -6 && Math.abs(-6.8 + i * 1.1) < 3.4) continue; const x = -6.9 + i * 1.05 + (i > 2 ? 3.2 : 0); if (Math.abs(x) > 1.8) box(x, z, 0.6, 1.8, 1.05, 'moto'); }
  for (const x of [-3.6, 3.6]) box(x, -4.8, 0.5, 0.5, W, 'pillar');
  // kho (tây bắc), phòng điện (đông bắc), phòng trọ góc tây bắc
  box(-15.4, -2.3, 1.4, 1, 1, 'crate'); box(-14.2, -5.4, 2.2, 0.8, 1.7, 'shelf'); box(-10.6, -6.8, 1.6, 1.2, 1.2, 'crate'); box(-10, -2.5, 1, 1.2, 0.6, 'crate');
  box(15.6, -5.6, 0.9, 3, 1.9, 'cabinet'); box(12.4, -6.6, 2.2, 1.2, 1.3, 'machine'); box(10.2, -2.6, 1, 1, 1, 'crate');
  box(-23.8, -3, 1.6, 2, 0.6, 'bed'); box(-18, -6.9, 1.4, 0.8, 0.75, 'desk'); box(-23.9, -6.9, 1.2, 1, 1, 'crate');
  for (const [x, z] of [[-12.5, 4], [12.5, 4], [20.8, 3], [-12.5, -4], [12.5, -4], [0, -4.8], [0, 4.6], [-20.8, -4]]) lamp(x, 2.75, z, 'room');

  // ---- Sân thượng ----
  {
    const y = 3 * H;
    for (const s of [1, -1]) { box(0, s * (BZ - 0.1), BX * 2, 0.2, 1.15, 'parapet', y); box(s * (BX - 0.1), 0, 0.2, BZ * 2 - 0.4, 1.15, 'parapet', y); }
    for (const [x, z] of [[-9, -5.6], [12.6, 5.4]]) circle(x, z, 1.15, 2.3, 'tank', y);
    for (const [x, z, w] of [[-3, 3, 4.6], [-3, 5, 4.6], [5.5, -3.4, 5], [5.5, -5.4, 5]]) box(x, z, w, 0.12, 1.75, 'sheet', y); // dây phơi
    for (const [x, z] of [[-13.4, 1.2], [-13.4, 2.8], [13.6, -1.4], [9.6, 1.2], [0.4, -5.8]]) box(x, z, 1, 0.9, 0.95, 'ac', y);
    box(-9, 5.6, 3, 1.4, 0.9, 'solar', y); box(18.6, 4.4, 3, 1, 0.55, 'planter', y); box(-18.6, -4.4, 3, 1, 0.55, 'planter', y); box(3, 0.3, 1.8, 0.9, 0.75, 'dinner', y); box(-8, -1, 2.4, 0.8, 1.1, 'crate', y);
    for (const x of [-11, 11]) lamp(x, y + 2.6, 0, 'pole'); for (const x of [-11, 11]) circle(x, 0, 0.12, 2.8, 'pole', y);
  }

  // ---- Sân trước ----
  box(-3.4, 23, 1, 1, 2.8, 'post'); box(3.4, 23, 1, 1, 2.8, 'post');
  for (const [x, z, a] of [[-16, 14.4, 0], [-10.4, 14.4, 0], [24.6, 12.6, 1]]) box(x, z, a ? 1.9 : 4.2, a ? 4.2 : 1.9, 1.4, 'car');
  box(10.5, 12.4, 5, 1.2, 0.55, 'planter'); box(-23.6, 11.4, 5, 1.2, 0.55, 'planter'); box(0, 15.6, 2.4, 2.4, 0.6, 'fountain'); box(10.5, 20.4, 5, 1.2, 0.55, 'planter');
  box(-6, 20.6, 2, 0.6, 0.48, 'bench'); box(6, 17.4, 2, 0.6, 0.48, 'bench'); box(17, 21.4, 2, 0.6, 0.48, 'bench'); box(-8.4, 22, 2.2, 2.2, 2.5, 'booth');
  box(18, 16.4, 1, 3.4, 1.5, 'slide'); box(22, 19, 2.8, 0.5, 0.5, 'seesaw'); box(13.6, 16.6, 2.6, 2.6, 0.25, 'sand');
  for (const [x, z] of [[-29, 20.6], [-20, 20.8], [9, 16.4], [28.6, 21], [28.4, 8.6], [-28.8, 5], [-15, 19]]) circle(x, z, 0.38, 7, 'tree');
  for (const [x, z] of [[-9, 11.4], [9, 21.9], [29.6, -2], [-29.6, -3]]) { circle(x, z, 0.14, 4.6, 'pole'); lamp(x, 4.3, z, 'street'); }
  box(-22.6, 17.6, 0.2, 5, 1.3, 'lowwall'); box(27.6, 16, 0.2, 5.6, 1.3, 'lowwall');
  // ---- Hai bên và ngõ sau ----
  box(-28.6, -9, 5.4, 0.25, 2.4, 'yardwall'); box(29.6, 2.4, 3.6, 0.25, 2.4, 'yardwall');
  for (const [x, z, w, d, h] of [[-13, -20, 2.2, 1.4, 1.2], [-11.2, -20.4, 1.1, 1.1, 0.9], [7.4, -19.6, 1.3, 1.3, 1.1], [15, -11, 1.2, 1.8, 1], [27, -7, 1.4, 1.4, 1.2]]) box(x, z, w, d, h, 'crate');
  for (const [x, z, w] of [[-6, -14.6, 5.6], [-6, -16.8, 5.6], [12, -15.6, 5]]) box(x, z, w, 0.12, 1.75, 'sheet');
  box(1, -18.6, 4.2, 1.9, 1.4, 'car'); box(19.5, -15.6, 2.4, 1.4, 1.5, 'machine'); box(-19, -13, 0.25, 6, 2.4, 'yardwall'); box(23.8, -19, 0.25, 5, 2.4, 'yardwall'); box(-26, -20.6, 3, 0.9, 1.1, 'tires');
  for (const x of [-4.4, 4.4]) for (let i = 0; i < 2; i++) box(x + (x < 0 ? -1 : 1) * i * 1.05, -10.4, 0.6, 1.8, 1.05, 'moto');
  circle(-22.4, -16.4, 0.38, 7, 'tree'); circle(28.4, -13, 0.38, 7, 'tree'); circle(0, -12.6, 0.14, 4.6, 'pole'); lamp(0, 4.3, -12.6, 'street');

  // ---- Mười chỗ nấp: 4 ngoài trời và trệt, 2 mỗi tầng trên, 1 sân thượng ----
  hide('bui', -27.6, 14.6, 1, 0); hide('thung', -28.2, -13, 1, 0); hide('thung', 27.8, -17.6, -1, 0);
  hide('tu', 21.4, -3.83, -1, 0); hide('tu', -9.1, -5.6, -1, 0);
  hide('tu', -24.35, -5.6, 1, 0, H); hide('tu', 4.2, 7.4, 0, -1, H);
  hide('tu', 12.4, -7.4, 0, 1, 2 * H); hide('tu', -15.9, 5.6, 1, 0, 2 * H);
  hide('bon', 9.4, 5.6, 0, -1, 3 * H);

  const face = (x, z) => Math.atan2(x, z);
  const spawns = [[0, 19, 0], [-24, -11, 0], [18, -18.6, 0], [0, 3, 0], [-6, 0, 1], [6, 0, 2]].map(([x, z, l]) => ({ x, y: l * H, z, a: face(x, z) }));
  /** Điểm đi dạo cho người chơi máy, cũng là chỗ rải vật phẩm. */
  const pois = [[0, 2.6, 0], [-4, 12, 0], [6, 14, 0], [20, 13, 0], [-26, 21, 0], [-12, 17.6, 0], [28, -4, 0], [-29, 0, 0], [-10, -12, 0], [9, -12.6, 0], [22, -12, 0], [-24, -18, 0], [0, -6.6, 0], [12.5, 3, 0], [-12, 2, 0], [22, 2.6, 0], [-21, -5, 0], [12.6, -4, 0], [-12, -4, 0], [14, 0, 0], [-14, 0, 0],
    [0, 0, 1], [-20, 0, 1], [20, 0, 1], [-12, -5.6, 1], [12, -5.6, 1], [-21, -4, 1], [21, 6.6, 1], [4.6, 5.4, 1], [-12, 5.4, 1], [12.5, 8.8, 1], [-4, 8.8, 1],
    [0, 0, 2], [-20, 0, 2], [20, 0, 2], [4.6, -5.6, 2], [-5, -3, 2], [12.4, -3, 2], [-21, -4, 2], [21, 6.6, 2], [-12, 3, 2], [5, 3, 2], [4, 8.8, 2],
    [0, 1.8, 3], [-16, 5, 3], [15, -5.6, 3], [9, 3, 3], [-6, -3.4, 3], [21, 1.6, 3], [-21, -1, 3]].map(([x, z, l]) => ({ x, y: l * H, z }));

  /** Vật leo lên đứng được. Vật không có trong bảng thì không leo được. */
  const tops = { sofa: 0.45, low: 0.45, tv: 0.6, bed: 0.6, counter: (o) => o.h, dinner: (o) => o.h, desk: 0.75, washer: 0.9, altar: 1.1, mat: 0.5, crate: (o) => o.h, rubble: 0.6, sill: 1, balcony: 1, rail: 1, moto: 0.95, ac: 0.95, solar: 0.9, planter: 0.55, car: 1.4, fountain: 0.6, bench: 0.48, slide: 1.5, seesaw: 0.5, sand: 0.25, lowwall: 1.3, machine: (o) => o.h, tires: 1.1 };
  const clear = ['rail', 'balcony', 'cage'];
  const floors = ['tầng trệt', 'tầng 2', 'tầng 3', 'sân thượng'];
  /** Trong nhà, dưới mái: tiếng bước vang khác và đèn trần. */
  const indoors = (x, z, y = 0) => Math.abs(x) < BX && Math.abs(z) < BZ && y < 3 * H - 0.5;
  const makeMap = typeof module !== 'undefined' && module.exports ? require('./mapcore') : root.DB_MAKE_MAP;
  const MAP = makeMap({ id: 'chungcu', name: 'Chung cư', X0, X1, Z0, Z1, storey: H, levels: 4, floors, boxes, circles, slabs, ramps, lockers, spawns, pois, lampSpots, decor, tops, clear, indoors, dropIndoors: true, BX, BZ });
  if (typeof module !== 'undefined' && module.exports) module.exports = MAP;
  else (root.DB_MAPS = root.DB_MAPS || {}).chungcu = MAP;
})(typeof window !== 'undefined' ? window : this);
