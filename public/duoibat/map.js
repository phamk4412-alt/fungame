// ĐUỔI BẮT — bản đồ: xóm nhỏ (x từ -32 tới 32) kế bên rừng rậm (x từ 32 tới 96). Vật cản, chỗ nấp, điểm xuất phát, va chạm, tầm nhìn, tìm đường.
// Dùng chung cho máy chủ (require) và trình duyệt (thẻ script). x sang đông, z xuống nam, góc 0 nhìn về -z.
(function (root) {
  'use strict';
  const X0 = -32, X1 = 96, Z0 = -32, Z1 = 32; // xóm 64 x 64 m, rừng 64 x 64 m
  const T = 0.3; // bề dày tường
  const boxes = []; // {x,z,w,d,h,y0?,kind}
  const circles = []; // {x,z,r,h,kind}
  const houses = [];
  const lockers = []; // chỗ nấp: {i,kind,x,z,dx,dz (hướng cửa),sx,sz (chỗ đứng trước cửa),eye (mắt nhô ra trước tâm)}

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
  function house(id, x, z, w, d, front, side, cabinet) {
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
    if (cabinet) hide('tu', x - far * (w / 2 - 1.1), z + back * (d / 2 - 0.6), 0, -back); else circle(x - far * (w / 2 - 0.9), z + back * (d / 2 - 0.9), 0.5, 1.1, 'jar');
    lampSpots.push([x, 2.1, z]);
  }

  /** Kích thước từng loại chỗ nấp: bán kính, cao, mắt người nấp nhô ra trước tâm bao nhiêu. */
  const HIDE = { tu: { h: 2.1, eye: 0.1 }, rom: { r: 1.5, h: 3, eye: 1.3 }, goc: { r: 1.15, h: 6, eye: 1 }, bui: { r: 1.35, h: 2, eye: 1.15 }, hang: { r: 1.8, h: 2.4, eye: 1.55 } };
  /** Chỗ nấp quay cửa theo hướng (dx,dz): tủ gỗ, đống rơm rỗng, gốc cây rỗng, bụi rậm, hang đá. */
  function hide(kind, x, z, dx, dz) {
    const o = HIDE[kind], out = o.r ? o.r + 0.5 : 0.95;
    if (o.r) circle(x, z, o.r, o.h, 'hide'); else box(x, z, dx ? 0.8 : 1.1, dx ? 1.1 : 0.8, o.h, 'hide');
    lockers.push({ i: lockers.length, kind, x, z, dx, dz, sx: x + dx * out, sz: z + dz * out, eye: o.eye });
  }
  const lampSpots = [];

  // ---- Rìa làng: luỹ tre và cổng ----
  const MX = (X0 + X1) / 2, MZ = (Z0 + Z1) / 2, LX = X1 - X0 + 4, LZ = Z1 - Z0 + 4;
  box(MX, Z0 - 1, LX, 2, 8, 'edge'); box(MX, Z1 + 1, LX, 2, 8, 'edge');
  box(X0 - 1, MZ, 2, LZ, 8, 'edge'); box(X1 + 1, MZ, 2, LZ, 8, 'edge');
  box(-2.6, 31.2, 1.4, 1.4, 5, 'gate'); box(2.6, 31.2, 1.4, 1.4, 5, 'gate');

  // ---- Giữa làng: cây đa, giếng, ao sen ----
  circle(0, 0, 1.5, 9, 'banyan');
  [[2.6, 1.4], [-2.4, 1.9], [-2, -2.3], [2.2, -2.1]].forEach(([x, z]) => circle(x, z, 0.2, 5, 'root'));
  circle(-9, 8, 1.1, 0.9, 'well');
  /** Ao sen: lội qua được nhưng chậm. */
  const ponds = [[8, 22, 4], [12, 22, 5], [16, 22, 4]].map(([x, z, r]) => ({ x, z, r }));
  const inPond = (x, z) => ponds.some((o) => Math.hypot(x - o.x, z - o.z) < o.r);
  /** Lá sen đứng được, xếp thành đường nhảy: một đường tây sang đông, hai nhánh ra bờ bắc và bờ nam. */
  const pads = [[6.3, 22.6], [9.2, 21.2], [11.9, 22.8], [14.6, 21.3], [17.6, 22.5], [11.6, 19.4], [12.9, 25.3]].map(([x, z]) => ({ x, z, r: 0.75 }));
  /** Số thứ tự lá sen dưới chân, -1 nếu không có. grace = phần châm chước ngoài mép lá. */
  const padAt = (x, z, grace) => pads.findIndex((o) => Math.hypot(x - o.x, z - o.z) < o.r + grace);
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
  hide('tu', -6.4, -23.9, 0, 1);
  lampSpots.push([0, 2.6, -18]);

  // ---- Năm nhà ngói ----
  house('H1', -21, -13, 9.6, 6.6, 's', 'e', true);
  house('H2', -22, 9.4, 9.6, 6.6, 'n', 'e');
  house('H3', 21, -13.4, 9.6, 6.6, 's', 'w');
  house('H4', 23, 9.6, 9.6, 6.6, 'n', 'w', true);
  house('H5', -6, 24, 9.6, 6.2, 'n', 'e');

  // ---- Chuồng trâu ----
  wall('x', -4.6, 25.4, 30.6, 2.2, 'barn'); wall('x', 1, 25.4, 30.6, 2.2, 'barn'); wall('z', 30.6, -4.6, 1, 2.2, 'barn');
  box(29.1, -2.6, 1.1, 2.3, 1.4, 'buffalo');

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
  [[-15.6, -1.2], [15.4, -2], [-29, -1.4], [27.5, 20.5], [11, -28], [-14, -27.5]].forEach(([x, z]) => circle(x, z, 1.5, 3, 'straw'));
  [[-29.5, 14], [29.6, -9], [-10, 14.5], [21.5, 29], [-17.5, 29.5], [29.8, 6.5], [19, -23], [-8.5, -8.5], [9.5, 9.5], [2.5, 14], [-25, -22]].forEach(([x, z]) => circle(x, z, 0.75, 2.4, 'banana'));
  [[-11, -5], [11, -5.5], [-11.5, 3], [11.4, 2.4], [4.5, -12], [-4.5, -12], [22, 24], [-26, 29]].forEach(([x, z]) => circle(x, z, 0.2, 7, 'areca'));
  [[-15.4, -16.8], [-15.4, -15.6], [15.5, -17.2], [17.4, 13.8], [-16.4, 13.4], [-0.3, 27.4]].forEach(([x, z]) => circle(x, z, 0.5, 1.1, 'jar'));

  hide('rom', -21.5, 21.8, 0.6, -0.8); hide('bui', 6, 14.5, -0.8, -0.6);

  // ---- Đồ đạc trong xóm: xe bò, đống củi, chồng gạch, chuồng gà, lu nước, rào tre ----
  box(-11, 18, 3, 1.5, 1.2, 'cart'); box(17, -8.6, 2.6, 1, 1.3, 'wood'); box(-17.5, -7.4, 2.4, 0.9, 1.3, 'wood');
  box(-6.5, 11.4, 1.6, 1.1, 1.1, 'bricks'); box(19.5, 2, 1.7, 1.1, 1.1, 'bricks'); box(-29.5, -10, 2, 1.6, 1.5, 'coop'); box(12.5, 14.6, 2, 1.6, 1.5, 'coop');
  box(-27, 1, 3, 1.5, 1.2, 'cart'); box(24.5, -26, 2.6, 1, 1.3, 'wood'); box(-3.5, 17.6, 2.6, 1, 1.3, 'wood');
  wall('z', 5, -10.4, -5.2, 1.2, 'fence'); wall('x', -10.6, -9.5, -4, 1.2, 'fence'); wall('z', -24.5, 25, 31, 1.2, 'fence'); wall('x', 14.8, 17, 26, 1.2, 'fence'); wall('z', 24.6, -24, -19, 1.2, 'fence');
  // bìa rừng: rào tre đứt quãng, bốn lối đi sang
  wall('z', 33, -31, -21, 1.2, 'fence'); wall('z', 33, -17, -7, 1.2, 'fence'); wall('z', 33, 2.5, 11, 1.2, 'fence'); wall('z', 33, 15.5, 25, 1.2, 'fence');

  // ---- Rừng rậm: lều thợ săn, chỗ nấp, thân cây đổ, tảng đá, gò mối, cây lớn ----
  house('H6', 77, -15, 7.4, 5.6, 's', 'w', true);
  hide('goc', 45.5, -21, 0.6, 0.8); hide('hang', 65, 23.5, -0.6, -0.8); hide('goc', 86, 11, -1, 0); hide('bui', 54, 2.6, 0, 1);
  box(41, 8, 6, 0.9, 0.95, 'log'); box(60, -9, 0.9, 7, 0.95, 'log'); box(72, 6.5, 7, 0.9, 0.95, 'log'); box(52, 20, 0.9, 6, 0.95, 'log'); box(88, -4, 6, 0.9, 0.95, 'log'); box(57, -26, 7, 0.9, 0.95, 'log'); box(80, 26, 0.9, 6, 0.95, 'log');
  [[38.5, -11, 1.5], [49, -7.5, 1.9], [62, 12, 1.7], [69, -24, 2], [75, 17, 1.6], [91, -22, 1.9], [91.5, 24, 2], [44, 27.5, 1.7], [57.5, 9.5, 1.2], [69.5, -4, 1.3], [84, -27.5, 1.4]].forEach(([x, z, r]) => circle(x, z, r, r * 1.25, 'rock'));
  [[43, 2], [51.5, -15], [66, 3.5], [80, 4], [70, 27.5], [92, 3.5], [38, 20.5]].forEach(([x, z]) => circle(x, z, 0.85, 1.7, 'mound'));
  [[63.5, -19], [61, -16.6], [66, -16.4]].forEach(([x, z]) => circle(x, z, 0.55, 2.6, 'ruin')); box(63.5, -14.2, 3, 0.8, 0.9, 'ruinwall');

  /** Đường mòn trong rừng (cũng để tô màu đất); cây không mọc trên đường. */
  const trails = [[28, -4, 40, -3], [40, -3, 55, -2], [55, -2, 66, -10], [66, -10, 77, -10], [77, -10, 90, -14], [55, -2, 63, 6], [63, 6, 77, 11], [77, 11, 92, 14], [40, -3, 45, 14], [45, 14, 59, 17], [59, 17, 61, 29], [33, 13.2, 45, 14], [33, -19, 48, -17], [48, -17, 55, -2], [77, -10, 77, 11], [33, 28, 45, 23], [45, 23, 45, 14], [77, 11, 86, 29], [48, -17, 52, -29], [77, -10, 74, -29]];
  const segDist = (x, z, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const trailDist = (x, z) => Math.min(...trails.map((q) => segDist(x, z, q)));
  /** Cây rừng rải theo hạt giống cố định, để máy chủ và mọi trình duyệt ra cùng một khu rừng. */
  let seed = 20261225;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const gap = (x, z) => { let d = Infinity; for (const c of circles) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - c.r); for (const b of boxes) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2))); return d; };
  for (let k = 0, n = 0; k < 6000 && n < 190; k++) {
    const x = 35 + rnd() * 60, z = -31 + rnd() * 62, big = rnd() < 0.75, rad = big ? 0.32 + rnd() * 0.38 : 0.95;
    if (trailDist(x, z) < 1.3 + rad || gap(x, z) < rad + 1.5 || lockers.some((l) => Math.hypot(x - l.sx, z - l.sz) < 2.6 + rad)) continue;
    if (houses.some((h) => Math.abs(x - h.x) < h.w / 2 + 1.6 && Math.abs(z - h.z) < h.d / 2 + 2)) continue;
    circle(x, z, rad, big ? 9 : 1.35, big ? 'tree' : 'shrub'); n++;
  }

  const facing = (x, z) => Math.atan2(x - 30, z); // nhìn về phía bìa rừng
  /** Sáu điểm xuất phát: ba trong xóm, ba trong rừng. */
  const spawns = [[-27, -8], [0, -11.5], [3, 29], [48, -17], [59, 17], [84, 12.6]].map(([x, z]) => ({ x, z, a: facing(x, z) }));
  /** Dưới mái nhà, đình hay chuồng trâu: máy cưa từ trời không rơi vào đây. */
  const ROOFS = [...houses.map((h) => [h.x, h.z, h.w / 2 + 0.8, h.d / 2 + 0.8]), [0, -20, 9.2, 6], [28, -1.8, 3.6, 3.6]];
  const indoors = (x, z) => ROOFS.some(([hx, hz, w, d]) => Math.abs(x - hx) < w && Math.abs(z - hz) < d);
  /** Điểm đi dạo cho người chơi máy. */
  const pois = [[0, 7], [0, -9], [-9, 0], [9, 0], [0, -18], [-21, -12.5], [-22, 9], [21, -13], [23, 9], [-6, 24], [-24, -26], [16, -27], [26, 24], [-25, 27], [-20, 18.8], [2, 18], [27, -2], [-23, -1.5], [-10, -14], [0, -28], [-29, -18], [29.5, -20],
    [40, -3], [45, 14], [55, -2], [66, -10], [77, -10.5], [90, -14], [63, 6], [77, 11], [92, 14], [59, 17], [61, 29], [48, -17], [45, 23], [86, 29], [52, -29], [74, -29], [77, -15], [36, 28], [36, -19]].map(([x, z]) => ({ x, z }));

  // ---------- Va chạm ----------
  /** Vật leo lên đứng được: mặt trên cao bao nhiêu. Vật không có trong bảng thì không leo được. */
  const TOPS = { low: 1.5, fence: 1.25, table: 0.49, bench: 0.49, bed: 0.62, cart: 1.15, wood: 1.15, bricks: 1.1, coop: 1.4, buffalo: 1.4, log: 0.93, ruinwall: 0.95, jar: 1.13, rock: (o) => o.r * 1.35 };
  const climbs = [...boxes, ...circles].filter((o) => TOPS[o.kind]);
  for (const o of climbs) o.top = typeof TOPS[o.kind] === 'function' ? TOPS[o.kind](o) : TOPS[o.kind];
  const over = (o, x, z, g) => (o.r ? Math.hypot(x - o.x, z - o.z) < o.r + g : Math.abs(x - o.x) < o.w / 2 + g && Math.abs(z - o.z) < o.d / 2 + g);
  /** Độ cao mặt đứng dưới chân người đang ở độ cao y (0 là mặt đất). g = phần châm chước ngoài mép. */
  function floorAt(x, z, y, g = 0.12) { let t = 0; for (const o of climbs) if (o.top > t && o.top <= y + 0.1 && over(o, x, z, g)) t = o.top; return t; }
  /** Mặt cao nhất trong khoảng g quanh một điểm. */
  const topNear = (x, z, g) => floorAt(x, z, Infinity, g);

  /** Chỗ leo lên được ngay trước mặt (hướng a) của người đứng ở (x, y, z): {x, y, z} hoặc null. */
  function climbAt(x, y, z, a, reach, ahead) {
    const fx = -Math.sin(a), fz = -Math.cos(a);
    for (let d = 0.3; d <= ahead; d += 0.1) {
      const px = x + fx * d, pz = z + fz * d;
      for (const o of climbs) {
        if (o.top < y + 0.35 || o.top > y + reach || !over(o, px, pz, 0)) continue;
        // lùi vào trong mép một chút cho đứng vững
        let q;
        if (o.r) { const R = Math.max(0, o.r - 0.3), l = Math.hypot(px - o.x, pz - o.z) || 1, k = Math.min(1, R / l); q = [o.x + (px - o.x) * k, o.z + (pz - o.z) * k]; } else {
          const w = Math.max(0, o.w / 2 - 0.25), e = Math.max(0, o.d / 2 - 0.25); q = [Math.max(o.x - w, Math.min(o.x + w, px)), Math.max(o.z - e, Math.min(o.z + e, pz))];
        }
        const s = collide(q[0], q[1], 0.3, o.top);
        if (Math.hypot(s[0] - q[0], s[1] - q[1]) < 0.02) return { x: q[0], y: o.top, z: q[1] };
      }
    }
    return null;
  }
  /** Chỗ đặt chân gần nhất dưới đất khi trượt khỏi vật đang đứng ở (x, y, z). */
  function slipSpot(x, y, z) {
    const o = climbs.find((q) => Math.abs(q.top - y) < 0.1 && over(q, x, z, 0.15)), a0 = o ? Math.atan2(z - o.z, x - o.x) : 0;
    for (let d = 0.4; d < 5; d += 0.2) for (let i = 0; i < 16; i++) {
      const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, s = collide(px, pz, 0.36, 0);
      if (px > X0 && px < X1 && pz > Z0 && pz < Z1 && Math.hypot(s[0] - px, s[1] - pz) < 0.01 && sees({ x, y: y + 0.3, z }, { x: px, y: y + 0.3, z: pz })) return { x: px, y: 0, z: pz };
    }
    return { x, y: 0, z };
  }
  /** Tư thế lúc leo, k từ 0 tới 1: kéo người lên trước rồi mới bước vào. c = {x0,y0,z0,x1,y1,z1}. */
  function climbPose(c, k) {
    if (c.y1 < c.y0) { const f = Math.min(1, k / 0.5), g = Math.max(0, (k - 0.5) / 0.5); return { x: c.x0 + (c.x1 - c.x0) * f, y: c.y0 + (c.y1 - c.y0) * g * g, z: c.z0 + (c.z1 - c.z0) * f }; } // trượt xuống: ra khỏi mép rồi mới rơi
    const u = Math.min(1, k / 0.7), f = Math.max(0, (k - 0.6) / 0.4), e = u * u * (3 - 2 * u);
    return { x: c.x0 + (c.x1 - c.x0) * f, y: c.y0 + (c.y1 - c.y0) * e, z: c.z0 + (c.z1 - c.z0) * f };
  }

  /** Đẩy hình tròn bán kính r ra khỏi mọi vật cản. y = độ cao của chân: vật thấp hơn thì đi qua bên trên. Trả về [x, z]. */
  function collide(x, z, r, y = 0) {
    for (let k = 0; k < 3; k++) {
      let hit = false;
      for (const b of boxes) {
        if (b.top <= y + 0.1) continue;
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
        if (c.top <= y + 0.1) continue;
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
  function slide(x0, z0, x1, z1, r, y = 0) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2));
    let x = x0, z = z0; const dx = (x1 - x0) / n, dz = (z1 - z0) / n;
    for (let i = 0; i < n; i++) [x, z] = collide(x + dx, z + dz, r, y);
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
  const CELL = 0.5, N = (X1 - X0) / CELL, NZ = (Z1 - Z0) / CELL, PAD = 0.4;
  const free = new Uint8Array(N * NZ), wet = new Uint8Array(N * NZ), WET = 1 / 0.7; // lội nước lâu hơn nên máy cân nhắc đi vòng bờ
  const wx = (i) => X0 + (i + 0.5) * CELL, wz = (j) => Z0 + (j + 0.5) * CELL;
  const ix = (v) => Math.max(0, Math.min(N - 1, Math.floor((v - X0) / CELL))), iz = (v) => Math.max(0, Math.min(NZ - 1, Math.floor((v - Z0) / CELL)));
  for (let j = 0; j < NZ; j++) for (let i = 0; i < N; i++) {
    const [x, z] = [wx(i), wz(j)];
    let ok = 1;
    for (const b of boxes) if (Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2)) < PAD) { ok = 0; break; }
    if (ok) for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + PAD) { ok = 0; break; }
    free[j * N + i] = ok; wet[j * N + i] = inPond(x, z) ? 1 : 0;
  }
  function nearestFree(x, z) {
    const ci = ix(x), cj = iz(z);
    let best = -1, bd = Infinity;
    for (let r = 0; r < 12; r++) {
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= N || j >= NZ || Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || !free[j * N + i]) continue;
        const d = Math.hypot(wx(i) - x, wz(j) - z);
        if (d < bd) { bd = d; best = j * N + i; }
      }
      if (best >= 0) return best;
    }
    return best;
  }
  function clearLine(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2) || 1;
    for (let k = 0; k <= n; k++) if (!free[iz(z0 + (z1 - z0) * k / n) * N + ix(x0 + (x1 - x0) * k / n)]) return false;
    return true;
  }
  const G = new Float32Array(N * NZ), FROM = new Int32Array(N * NZ);
  /** Đường đi [{x,z},...] từ (x0,z0) tới (x1,z1), hoặc null nếu không tới được. */
  /** Đoạn thẳng giữa hai điểm trên bờ không được cắt ngang ao. */
  function dryLine(a, b) {
    if (inPond(a.x, a.z) || inPond(b.x, b.z)) return true;
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
    for (let i = 1; i < n; i++) if (inPond(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  }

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
        if (a < 0 || b < 0 || a >= N || b >= NZ || !free[b * N + a]) continue;
        if (di && dj && (!free[j * N + a] || !free[b * N + i])) continue;
        const n = b * N + a, g = G[k] + (di && dj ? 1.414 : 1) * (wet[n] ? WET : 1);
        if (g < G[n]) { G[n] = g; FROM[n] = k; push([g + H(n), n]); }
      }
    }
    if (!found) return null;
    const pts = [];
    for (let k = e; k >= 0; k = FROM[k]) pts.push({ x: wx(k % N), z: wz((k / N) | 0) });
    pts.reverse();
    // kéo thẳng những đoạn không vướng
    const out = [pts[0]]; let a = 0;
    while (a < pts.length - 1) {
      let b = Math.min(pts.length - 1, a + 40);
      while (b > a + 1 && !(clearLine(pts[a].x, pts[a].z, pts[b].x, pts[b].z) && dryLine(pts[a], pts[b]))) b--;
      out.push(pts[b]); a = b;
    }
    return out;
  }

  const MAP = { X0, X1, Z0, Z1, trailDist, boxes, circles, houses, lockers, spawns, pois, lampSpots, climbs, floorAt, topNear, climbAt, climbPose, slipSpot, collide, slide, sees, path, nearestFree, indoors, ponds, inPond, pads, padAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = MAP;
  else root.DB_MAP = MAP;
})(typeof window !== 'undefined' ? window : this);
