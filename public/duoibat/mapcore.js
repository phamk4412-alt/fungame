// ĐUỔI BẮT — phần chung của mọi bản đồ: va chạm, leo trèo, tầm nhìn, tìm đường. Mỗi bản đồ chỉ khai báo vật cản rồi gọi makeMap.
// Dùng chung cho máy chủ (require) và trình duyệt (thẻ script). x sang đông, z xuống nam, y lên trên, góc 0 nhìn về -z.
(function (root) {
  'use strict';
  const HEAD = 1.7; // chiều cao cần trống phía trên bàn chân
  const CELL = 0.5, PAD = 0.4, WET = 1 / 0.7; // lội nước lâu hơn nên máy cân nhắc đi vòng bờ

  /**
   * def: { id, name, X0, X1, Z0, Z1, boxes, circles, lockers, spawns, pois, lampSpots, tops, ... }
   *   boxes {x,z,w,d,h,kind,y0?}, circles {x,z,r,h,kind,y0?}: y0 là chân, h là chiều cao tính từ chân.
   *   tops {kind: độ cao mặt đứng so với chân}: loại nào có trong bảng thì leo lên được.
   *   clear [kind]: loại chắn đường nhưng nhìn xuyên qua được (song sắt, lan can).
   * Nhà nhiều tầng khai báo thêm:
   *   storey (cao mỗi tầng), levels (số tầng kể cả sân thượng), slabs {x,z,w,d,y} (sàn),
   *   ramps {x0,x1,z0,z1,y0,y1,dir,level} (cầu thang dọc trục x; dir = 1 nếu lên về phía x tăng).
   */
  function makeMap(def) {
    const { X0, X1, Z0, Z1, boxes, circles, tops, ponds = [], pads = [], slabs = [], ramps = [], levels = 1, clear = [] } = def;
    const tall = levels > 1;
    const climbs = [...boxes, ...circles].filter((o) => tops[o.kind]);
    for (const o of [...boxes, ...circles]) { o.y0 = o.y0 || 0; o.hi = o.y0 + o.h; o.stop = tall ? o.hi : Infinity; }
    for (const o of climbs) o.stop = o.top = o.y0 + (typeof tops[o.kind] === 'function' ? tops[o.kind](o) : tops[o.kind]);

    // Chia vật cản vào ô 4 m để khỏi phải xét cả bản đồ mỗi lần va chạm
    const BK = 4, BN = Math.ceil((X1 - X0) / BK) + 4, BM = Math.ceil((Z1 - Z0) / BK) + 4, NONE = { b: [], c: [], t: [] };
    const bucket = Array.from({ length: BN * BM }, () => ({ b: [], c: [], t: [] }));
    const bi = (x) => Math.floor((x - X0) / BK) + 2, bj = (z) => Math.floor((z - Z0) / BK) + 2;
    const near = (x, z) => { const i = bi(x), j = bj(z); return i < 0 || j < 0 || i >= BN || j >= BM ? NONE : bucket[j * BN + i]; };
    const file = (o, key) => { const w = (o.r || o.w / 2) + 1.2, d = (o.r || o.d / 2) + 1.2; for (let j = Math.max(0, bj(o.z - d)); j <= Math.min(BM - 1, bj(o.z + d)); j++) for (let i = Math.max(0, bi(o.x - w)); i <= Math.min(BN - 1, bi(o.x + w)); i++) bucket[j * BN + i][key].push(o); };
    boxes.forEach((o) => file(o, 'b')); circles.forEach((o) => file(o, 'c')); climbs.forEach((o) => file(o, 't'));

    const inPond = (x, z) => ponds.some((o) => Math.hypot(x - o.x, z - o.z) < o.r);
    /** Số thứ tự lá sen dưới chân, -1 nếu không có. grace = phần châm chước ngoài mép lá. */
    const padAt = (x, z, grace) => pads.findIndex((o) => Math.hypot(x - o.x, z - o.z) < o.r + grace);
    /** Khoảng cách để so gần xa: khác tầng thì tính xa thêm vì phải đi vòng cầu thang. */
    const dist = (a, b) => (tall ? Math.hypot(a.x - b.x, a.z - b.z, 3 * ((a.y || 0) - (b.y || 0))) : Math.hypot(a.x - b.x, a.z - b.z));

    // ---------- Sàn, cầu thang, vật leo được ----------
    const over = (o, x, z, g) => (o.r ? Math.hypot(x - o.x, z - o.z) < o.r + g : Math.abs(x - o.x) < o.w / 2 + g && Math.abs(z - o.z) < o.d / 2 + g);
    const onSlab = (s, x, z) => Math.abs(x - s.x) <= s.w / 2 && Math.abs(z - s.z) <= s.d / 2;
    const onRamp = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
    const rampY = (r, x) => r.y0 + (r.y1 - r.y0) * (r.dir > 0 ? (x - r.x0) / (r.x1 - r.x0) : (r.x1 - x) / (r.x1 - r.x0));
    /** Mặt sàn, cầu thang hay mặt đất ngay dưới người đang ở độ cao y, không tính đồ vật. */
    function baseAt(x, z, y) {
      let t = 0;
      for (const s of slabs) if (s.y > t && s.y <= y + 0.35 && onSlab(s, x, z)) t = s.y;
      for (const r of ramps) if (onRamp(r, x, z)) { const h = rampY(r, x); if (h > t && h <= y + 0.6) t = h; }
      return t;
    }
    /** Độ cao mặt đứng dưới chân người đang ở độ cao y (0 là mặt đất). g = phần châm chước ngoài mép. */
    function floorAt(x, z, y, g = 0.12) {
      let t = baseAt(x, z, y);
      for (const o of near(x, z).t) if (o.top > t && o.top <= y + 0.1 && over(o, x, z, g)) t = o.top;
      return t;
    }
    /** Chỗ đứng cao nhất mà người đang ở độ cao y có thể leo tới quanh (x, z). */
    function topNear(x, z, g, y, reach) {
      let t = baseAt(x, z, y);
      for (const o of near(x, z).t) if (o.top > t && o.top <= y + reach && o.y0 <= y + 1 && over(o, x, z, g)) t = o.top;
      return t;
    }
    /** Mặt dưới của trần ngay trên đầu người đứng ở độ cao y. */
    function ceilAt(x, z, y) {
      let t = Infinity;
      for (const s of slabs) if (s.y - 0.2 > y + 1 && s.y - 0.2 < t && onSlab(s, x, z)) t = s.y - 0.2;
      for (const r of ramps) if (onRamp(r, x, z)) { const h = rampY(r, x) - 0.25; if (h > y + 1 && h < t) t = h; }
      return t;
    }

    /** Chỗ leo lên được ngay trước mặt (hướng a) của người đứng ở (x, y, z): {x, y, z} hoặc null. */
    function climbAt(x, y, z, a, reach, ahead) {
      const fx = -Math.sin(a), fz = -Math.cos(a);
      for (let d = 0.3; d <= ahead; d += 0.1) {
        const px = x + fx * d, pz = z + fz * d;
        for (const o of near(px, pz).t) {
          if (o.top < y + 0.35 || o.top > y + reach || o.y0 > y + 1 || !over(o, px, pz, 0)) continue;
          // lùi vào trong mép một chút cho đứng vững
          let q;
          if (o.r) { const R = Math.max(0, o.r - 0.3), l = Math.hypot(px - o.x, pz - o.z) || 1, k = Math.min(1, R / l); q = [o.x + (px - o.x) * k, o.z + (pz - o.z) * k]; } else {
            const w = Math.max(0, o.w / 2 - 0.25), e = Math.max(0, o.d / 2 - 0.25); q = [Math.max(o.x - w, Math.min(o.x + w, px)), Math.max(o.z - e, Math.min(o.z + e, pz))];
          }
          const s = collide(q[0], q[1], 0.3, o.top), up = o.top + 0.3;
          if (Math.hypot(s[0] - q[0], s[1] - q[1]) > 0.02 || o.top + HEAD > ceilAt(q[0], q[1], o.top - 0.5)) continue;
          if (!sees({ x, y: up, z }, { x: q[0], y: up, z: q[1] })) continue; // vật ở bên kia tường
          return { x: q[0], y: o.top, z: q[1] };
        }
      }
      return null;
    }
    /** Chỗ đặt chân gần nhất trên sàn khi trượt khỏi vật đang đứng ở (x, y, z). */
    function slipSpot(x, y, z) {
      const o = near(x, z).t.find((q) => Math.abs(q.top - y) < 0.1 && over(q, x, z, 0.15)), a0 = o ? Math.atan2(z - o.z, x - o.x) : 0;
      for (let d = 0.4; d < 5; d += 0.2) for (let i = 0; i < 16; i++) {
        const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, f = baseAt(px, pz, y), s = collide(px, pz, 0.36, f);
        if (px > X0 && px < X1 && pz > Z0 && pz < Z1 && Math.hypot(s[0] - px, s[1] - pz) < 0.01 && sees({ x, y: y + 0.3, z }, { x: px, y: y + 0.3, z: pz })) return { x: px, y: f, z: pz };
      }
      return { x, y: baseAt(x, z, y), z };
    }
    /** Tư thế lúc leo, k từ 0 tới 1: kéo người lên trước rồi mới bước vào. c = {x0,y0,z0,x1,y1,z1}. */
    function climbPose(c, k) {
      if (c.y1 < c.y0) { const f = Math.min(1, k / 0.5), g = Math.max(0, (k - 0.5) / 0.5); return { x: c.x0 + (c.x1 - c.x0) * f, y: c.y0 + (c.y1 - c.y0) * g * g, z: c.z0 + (c.z1 - c.z0) * f }; } // trượt xuống: ra khỏi mép rồi mới rơi
      const u = Math.min(1, k / 0.7), f = Math.max(0, (k - 0.6) / 0.4), e = u * u * (3 - 2 * u);
      return { x: c.x0 + (c.x1 - c.x0) * f, y: c.y0 + (c.y1 - c.y0) * e, z: c.z0 + (c.z1 - c.z0) * f };
    }

    // ---------- Va chạm ----------
    /** Đẩy hình tròn bán kính r ra khỏi mọi vật cản. y = độ cao của chân: vật thấp hơn thì đi qua bên trên, vật trên đầu thì đi qua bên dưới. Trả về [x, z]. */
    function collide(x, z, r, y = 0) {
      for (let k = 0; k < 3; k++) {
        let hit = false;
        const n = near(x, z);
        for (const b of n.b) {
          if (b.stop <= y + 0.1 || b.y0 >= y + HEAD) continue;
          const cx = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, x)), cz = Math.max(b.z - b.d / 2, Math.min(b.z + b.d / 2, z));
          const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          hit = true;
          if (d2 > 1e-9) { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; continue; }
          // tâm nằm trong hộp: đẩy ra cạnh gần nhất
          const l = x - (b.x - b.w / 2), rr = b.x + b.w / 2 - x, u = z - (b.z - b.d / 2), dn = b.z + b.d / 2 - z, m = Math.min(l, rr, u, dn);
          if (m === l) x = b.x - b.w / 2 - r; else if (m === rr) x = b.x + b.w / 2 + r; else if (m === u) z = b.z - b.d / 2 - r; else z = b.z + b.d / 2 + r;
        }
        for (const c of n.c) {
          if (c.stop <= y + 0.1 || c.y0 >= y + HEAD) continue;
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

    // ---------- Dây bẫy ----------
    /** Bề mặt đầu tiên mà tia ngang ở độ cao y gặp từ (x, z) theo hướng đơn vị (dx, dz), xa tối đa max: {t, f}; f = 1 là mặt đối diện thẳng với tia. null nếu trống. */
    function surface(x, z, dx, dz, y, max) {
      let t = max + 1e-6, f = 0;
      const seen = near(x, z), far = near(x + dx * max * 0.6, z + dz * max * 0.6), at = (o) => o.y0 < y - 0.05 && o.hi > y + 0.05;
      for (const n of far === seen ? [seen] : [seen, far]) {
        for (const b of n.b) {
          if (!at(b)) continue;
          const u = Math.abs(dx) < 1e-9 ? (Math.abs(x - b.x) < b.w / 2 ? -Infinity : Infinity) : (b.x - Math.sign(dx) * b.w / 2 - x) / dx, u1 = Math.abs(dx) < 1e-9 ? Infinity : u + b.w / Math.abs(dx);
          const v = Math.abs(dz) < 1e-9 ? (Math.abs(z - b.z) < b.d / 2 ? -Infinity : Infinity) : (b.z - Math.sign(dz) * b.d / 2 - z) / dz, v1 = Math.abs(dz) < 1e-9 ? Infinity : v + b.d / Math.abs(dz);
          const i = Math.max(u, v), o = Math.min(u1, v1); if (i > o || o < 0 || i > t) continue;
          if (i < 0) return { t: 0, f: 0 }; // điểm xuất phát nằm trong vật
          t = i; f = Math.abs(u > v ? dx : dz);
        }
        for (const c of n.c) {
          if (!at(c)) continue;
          const px = c.x - x, pz = c.z - z, m = px * dx + pz * dz, h = c.r * c.r - (px * px + pz * pz - m * m); if (h < 0 || m < 0) continue;
          const i = m - Math.sqrt(h); if (i > t) continue; if (i < 0) return { t: 0, f: 0 };
          t = i; f = Math.sqrt(h) / c.r;
        }
      }
      return f ? { t, f } : null;
    }
    /**
     * Chỗ căng dây ngay trước mặt (hướng a) người đứng ở (x, y, z): hai bề mặt đối diện nhau, cách nhau từ T.min tới T.gap mét,
     * dây ngang ở độ cao T.height so với sàn. Trả về {x0, z0, x1, z1, y} hoặc null.
     */
    function wireSpan(x, y, z, a, T) {
      const fx = -Math.sin(a), fz = -Math.cos(a); let best = null, bs = Infinity;
      for (let d = 0; d <= T.reach + 1e-6; d += 0.1) {
        const px = x + fx * d, pz = z + fz * d, by = baseAt(px, pz, y), h = by + T.height, q = collide(px, pz, 0.05, by);
        if (Math.abs(by - y) > 1 || Math.hypot(q[0] - px, q[1] - pz) > 1e-6) break; // phía sau vật cản thì không với tới
        if (inPond(px, pz)) continue;
        for (let i = -4; i <= 4; i++) {
          const w = a + i * Math.PI / 12, dx = Math.cos(w), dz = -Math.sin(w), l = surface(px, pz, -dx, -dz, h, T.gap); if (!l || l.f < 0.85) continue;
          const r = surface(px, pz, dx, dz, h, T.gap); if (!r || r.f < 0.85) continue;
          const L = l.t + r.t, s = L + Math.abs(i) * 0.5 + Math.abs(d - 1.2) * 0.3; if (L > T.gap || L < T.min || s >= bs) continue;
          const x0 = px - dx * l.t, z0 = pz - dz * l.t, x1 = px + dx * r.t, z1 = pz + dz * r.t;
          if ([0.05, 0.95].some((k) => Math.abs(baseAt(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, by) - by) > 0.15)) continue; // hai đầu phải cùng một mặt sàn
          best = { x0, z0, x1, z1, y: h }; bs = s;
        }
      }
      return best;
    }
    /** Người đi từ a tới b ({x, y, z}, y là độ cao bàn chân) có vướng dây w không. Nhảy đủ cao thì qua được. */
    function crosses(w, a, b) {
      const ux = w.x1 - w.x0, uz = w.z1 - w.z0, side = (p) => ux * (p.z - w.z0) - uz * (p.x - w.x0), s0 = side(a), s1 = side(b);
      if (s0 > 0 === s1 > 0) return false;
      const k = s0 / (s0 - s1), x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, y = a.y + (b.y - a.y) * k, t = ((x - w.x0) * ux + (z - w.z0) * uz) / (ux * ux + uz * uz);
      return t >= 0 && t <= 1 && y < w.y - 0.1 && y > w.y - HEAD;
    }

    // ---------- Tầm nhìn ----------
    const shades = [...boxes.filter((o) => !clear.includes(o.kind)), ...slabs.map((s) => ({ x: s.x, z: s.z, w: s.w, d: s.d, y0: s.y - 0.2, hi: s.y }))].map((o) => [o.x - o.w / 2, o.x + o.w / 2, o.z - o.d / 2, o.z + o.d / 2, o.y0, o.hi]);
    /** Có nhìn thấy nhau không: tia từ a tới b ({x,y,z} là vị trí mắt), vật thấp hơn hay cao hơn tia thì không che. */
    function sees(a, b) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const lx = Math.min(a.x, b.x), hx = Math.max(a.x, b.x), ly = Math.min(a.y, b.y), hy = Math.max(a.y, b.y), lz = Math.min(a.z, b.z), hz = Math.max(a.z, b.z);
      for (const o of shades) {
        if (o[0] > hx || o[1] < lx || o[2] > hz || o[3] < lz || o[5] < ly || o[4] > hy) continue;
        let t0 = 0, t1 = 1;
        if (Math.abs(dx) > 1e-9) { const u = (o[0] - a.x) / dx, v = (o[1] - a.x) / dx; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (Math.abs(dz) > 1e-9) { const u = (o[2] - a.z) / dz, v = (o[3] - a.z) / dz; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (t0 >= t1) continue;
        const p = a.y + dy * t0, q = a.y + dy * t1;
        if (Math.min(p, q) < o[5] && Math.max(p, q) > o[4]) return false;
      }
      const len2 = dx * dx + dz * dz || 1e-9;
      for (const c of circles) {
        if (c.hi < ly || c.y0 > hy) continue;
        const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2)), y = a.y + dy * t;
        if (y < c.hi && y > c.y0 - 0.01 && Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < c.r) return false;
      }
      return true;
    }

    // ---------- Tìm đường (A* trên lưới 0,5 m, mỗi tầng một lớp) ----------
    const N = (X1 - X0) / CELL, NZ = (Z1 - Z0) / CELL, SZ = N * NZ;
    const has = new Uint8Array(SZ * levels), free = new Uint8Array(SZ * levels), wet = new Uint8Array(SZ), Y = new Float32Array(SZ * levels);
    const wx = (i) => X0 + (i + 0.5) * CELL, wz = (j) => Z0 + (j + 0.5) * CELL;
    const ix = (v) => Math.max(0, Math.min(N - 1, Math.floor((v - X0) / CELL))), iz = (v) => Math.max(0, Math.min(NZ - 1, Math.floor((v - Z0) / CELL)));
    for (let l = 0; l < levels; l++) for (let j = 0; j < NZ; j++) for (let i = 0; i < N; i++) {
      const x = wx(i), z = wz(j), k = l * SZ + j * N + i, r = ramps.find((q) => q.level === l && onRamp(q, x, z));
      if (!r && l && !slabs.some((s) => Math.abs(s.y - l * def.storey) < 0.01 && onSlab(s, x, z))) continue;
      const y = r ? rampY(r, x) : l * (def.storey || 0); let ok = 1; has[k] = 1; Y[k] = y;
      const inWay = (o) => !tall || (o.hi > y + 0.15 && o.y0 < y + HEAD), n = near(x, z);
      for (const b of n.b) if (inWay(b) && Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2)) < PAD) { ok = 0; break; }
      if (ok) for (const c of n.c) if (inWay(c) && Math.hypot(x - c.x, z - c.z) < c.r + PAD) { ok = 0; break; }
      free[k] = ok; if (!l) wet[k] = inPond(x, z) ? 1 : 0;
    }
    /** Lớp lưới ngay dưới chân người ở độ cao y tại ô c, hoặc -1. */
    function levelAt(c, y) { if (!tall) return 0; for (let l = levels - 1; l >= 0; l--) if (has[l * SZ + c] && Y[l * SZ + c] <= y + 0.6) return l; return -1; }
    function nearestFree(x, z, y = 0) {
      const ci = ix(x), cj = iz(z);
      let best = -1, bd = Infinity;
      for (let r = 0; r < 12; r++) {
        for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
          if (i < 0 || j < 0 || i >= N || j >= NZ || Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
          const l = levelAt(j * N + i, y), k = l * SZ + j * N + i;
          if (l < 0 || !free[k] || (r > 1 && y - Y[k] > 2.9)) continue;
          const d = Math.hypot(wx(i) - x, wz(j) - z);
          if (d < bd) { bd = d; best = k; }
        }
        if (best >= 0) return best;
      }
      return best;
    }
    /** Ô kế bên (cột c) bước sang được từ độ cao y: cùng tầng, hoặc qua đầu cầu thang. */
    function step(l, c, y) {
      if (!tall) return free[c] ? c : -1;
      for (const m of [l, l + 1, l - 1]) { const k = m * SZ + c; if (m >= 0 && m < levels && free[k] && Math.abs(Y[k] - y) < 0.45) return k; }
      return -1;
    }
    /** Đi thẳng từ a tới b không vướng gì, không cắt ngang ao (trừ khi một đầu ở dưới ao). */
    function clearLine(a, b) {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2) || 1; let k = a.k;
      for (let q = 0; q <= n; q++) { k = step((k / SZ) | 0, iz(a.z + (b.z - a.z) * q / n) * N + ix(a.x + (b.x - a.x) * q / n), Y[k]); if (k < 0) return false; }
      if (k !== b.k) return false;
      if (!ponds.length || inPond(a.x, a.z) || inPond(b.x, b.z)) return true;
      const m = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
      for (let i = 1; i < m; i++) if (inPond(a.x + (b.x - a.x) * i / m, a.z + (b.z - a.z) * i / m)) return false;
      return true;
    }

    const G = new Float32Array(SZ * levels), FROM = new Int32Array(SZ * levels);
    /** Đường đi [{x,z,y},...] từ (x0,z0) ở độ cao y0 tới (x1,z1) ở độ cao y1, hoặc null nếu không tới được. */
    function path(x0, z0, x1, z1, y0 = 0, y1 = 0) {
      const s = nearestFree(x0, z0, y0), e = nearestFree(x1, z1, y1);
      if (s < 0 || e < 0) return null;
      G.fill(Infinity); FROM.fill(-1);
      const ei = e % SZ % N, ej = (e % SZ / N) | 0, ey = Y[e];
      const H = (k) => { const c = k % SZ, a = Math.abs(c % N - ei), b = Math.abs(((c / N) | 0) - ej), h = Math.max(a, b) + 0.414 * Math.min(a, b); return tall ? Math.max(h, Math.abs(Y[k] - ey) * 4.6) : h; };
      const heap = [[H(s), s]]; G[s] = 0;
      const push = (n) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
      let found = false;
      while (heap.length) {
        const [f, k] = pop();
        if (k === e) { found = true; break; }
        if (f > G[k] + H(k) + 1e-3) continue;
        const l = (k / SZ) | 0, i = k % SZ % N, j = (k % SZ / N) | 0, y = Y[k];
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= N || b >= NZ) continue;
          const n = step(l, b * N + a, y);
          if (n < 0 || (di && dj && (step(l, j * N + a, y) < 0 || step(l, b * N + i, y) < 0))) continue;
          const g = G[k] + (di && dj ? 1.414 : 1) * (wet[n % SZ] && n < SZ ? WET : 1);
          if (g < G[n]) { G[n] = g; FROM[n] = k; push([g + H(n), n]); }
        }
      }
      if (!found) return null;
      const pts = [];
      for (let k = e; k >= 0; k = FROM[k]) pts.push({ x: wx(k % SZ % N), z: wz((k % SZ / N) | 0), y: Y[k], k });
      pts.reverse();
      // kéo thẳng những đoạn không vướng
      const out = [pts[0]]; let a = 0;
      while (a < pts.length - 1) {
        let b = Math.min(pts.length - 1, a + 40);
        while (b > a + 1 && !clearLine(pts[a], pts[b])) b--;
        out.push(pts[b]); a = b;
      }
      return out;
    }

    return { ...def, tall, ponds, pads, slabs, ramps, levels, climbs, dist, baseAt, floorAt, topNear, ceilAt, rampY, climbAt, climbPose, slipSpot, collide, slide, sees, wireSpan, crosses, path, nearestFree, inPond, padAt };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = makeMap;
  else root.DB_MAKE_MAP = makeMap;
})(typeof window !== 'undefined' ? window : this);
