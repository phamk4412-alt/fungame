// Cơ Trưởng — mô hình máy bay chở khách dựng bằng mã (Three.js).
import * as THREE from 'three';

/** Họa tiết thân máy bay: sơn hãng, cửa sổ, cửa ra vào. */
function liveryTexture(color, len) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  const col = '#' + new THREE.Color(color).getHexString();
  // u (ngang canvas) chạy quanh thân: 0 = đáy, 0.25 = phải, 0.5 = nóc, 0.75 = trái
  g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 512, 1024);
  g.fillStyle = '#c9d0d6'; g.fillRect(0, 0, 70, 1024); g.fillRect(442, 0, 70, 1024);
  // Sọc hãng chạy dọc thân hai bên, dưới cửa sổ
  for (const side of [0.25, 0.75]) {
    const x = side * 512;
    const dir = side < 0.5 ? -1 : 1;
    g.fillStyle = col;
    g.fillRect(x + dir * 22 - (dir < 0 ? 26 : 0), 0, 26, 1024);
    g.fillStyle = '#f2b632';
    g.fillRect(x + dir * 50 - (dir < 0 ? 6 : 0), 0, 6, 1024);
    // Cửa sổ khách
    g.fillStyle = '#1b2633';
    const win = Math.round(len * 1.6);
    for (let i = 0; i < win; i++) {
      const v = 190 + i * (700 / win);
      g.beginPath(); g.ellipse(x, v, 5, 7, 0, 0, Math.PI * 2); g.fill();
    }
    // Cửa ra vào
    g.strokeStyle = '#8a96a0'; g.lineWidth = 2;
    for (const v of [150, 900]) { g.strokeRect(x - 9, v, 18, 34); }
  }
  // Kính buồng lái ở mũi (v nhỏ là mũi)
  g.fillStyle = '#0d1620';
  for (const side of [0.32, 0.68]) g.fillRect(side * 512 - 34, 52, 68, 22);
  g.fillRect(256 - 30, 50, 60, 22);
  // Đuôi sơn màu hãng
  g.fillStyle = col; g.fillRect(0, 960, 512, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // hàng trên canvas = mũi
  tex.anisotropy = 4;
  return tex;
}

/** Hình học cánh vát: nửa sải s, dây cung gốc rc, ngọn tc, góc xuôi sw (m lùi ở ngọn), dày t, nhị diện dh (m nâng ở ngọn). */
function wingGeom(s, rc, tc, sw, t, dh) {
  const v = [
    [0, 0, -rc * 0.35], [0, 0, rc * 0.65], [s, dh, sw - tc * 0.35], [s, dh, sw + tc * 0.65],
  ];
  const pos = [];
  const top = (p, k) => [p[0], p[1] + t * k * 0.5, p[2]];
  const quads = [];
  const T = v.map((p, i) => top(p, i < 2 ? 1 : 0.4)), B = v.map((p, i) => top(p, i < 2 ? -1 : -0.4));
  quads.push([T[0], T[2], T[3], T[1]]); // trên
  quads.push([B[0], B[1], B[3], B[2]]); // dưới
  quads.push([T[0], B[0], B[2], T[2]]); // mép trước
  quads.push([T[1], T[3], B[3], B[1]]); // mép sau
  quads.push([T[2], B[2], B[3], T[3]]); // ngọn
  for (const q of quads) pos.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Dựng máy bay. m = PLANES[x].model. Mũi hướng -z, gốc toạ độ ở mặt đất dưới càng chính.
 * Trả về { group, update(sim, dt, night) }.
 */
export function buildAirliner(m) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const L = m.len, R = m.radius;
  const gearH = R * 1.25 + (m.highWing ? 0.6 : 0.9);
  body.position.y = gearH;

  const white = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, metalness: 0.25, roughness: 0.45 });
  const grey = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.5, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20262c, metalness: 0.3, roughness: 0.6 });
  const livery = new THREE.MeshStandardMaterial({ color: m.color, metalness: 0.2, roughness: 0.5 });

  // Thân: profile tròn xoay dọc trục z
  const prof = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let r;
    if (t < 0.12) r = R * Math.sqrt(1 - Math.pow(1 - t / 0.12, 2)) * 0.98 + 0.02;
    else if (t < 0.72) r = R;
    else r = R * (1 - Math.pow((t - 0.72) / 0.28, 1.5) * 0.93);
    prof.push(new THREE.Vector2(Math.max(0.02, r), t * L));
  }
  const lathe = new THREE.LatheGeometry(prof, 32);
  lathe.rotateX(Math.PI / 2); // trục y -> +z, đường nối (u=0) nằm dưới bụng
  lathe.translate(0, 0, -L * 0.5); // mũi ở -z
  const fus = new THREE.Mesh(lathe, new THREE.MeshStandardMaterial({ map: liveryTexture(m.color, L), metalness: 0.25, roughness: 0.42 }));
  // Đuôi vểnh lên
  const pa = lathe.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const z = pa.getZ(i);
    const t = (z + L * 0.5) / L; // 0 mũi .. 1 đuôi
    if (t > 0.7) pa.setY(i, pa.getY(i) + Math.pow((t - 0.7) / 0.3, 1.8) * R * 0.75);
  }
  lathe.computeVertexNormals();
  fus.castShadow = true;
  body.add(fus);

  // Cánh
  const span = m.span / 2;
  const rc = L * (m.jet ? 0.2 : 0.1), tc = rc * (m.jet ? 0.3 : 0.6);
  const sweep = m.jet ? span * 0.42 : span * 0.03;
  const wy = m.highWing ? R * 0.92 : -R * 0.55;
  const wz = m.jet ? -L * 0.04 : -L * 0.06;
  const dh = m.jet ? span * 0.09 : 0;
  const wings = [];
  for (const side of [1, -1]) {
    const geo = wingGeom(span, rc, tc, sweep, rc * 0.12, dh);
    if (side < 0) { geo.scale(-1, 1, 1); geo.computeVertexNormals(); }
    const w = new THREE.Mesh(geo, white);
    w.position.set(0, wy, wz);
    w.castShadow = true;
    body.add(w);
    wings.push(w);
    // Đèn hành trình
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: side > 0 ? 0x30ff60 : 0xff3030 }));
    nav.position.set(side * span, wy + dh, wz + sweep);
    body.add(nav);
    // Cánh nhỏ đầu cánh (phản lực)
    if (m.jet && !m.plainTips) {
      const wl = new THREE.Mesh(wingGeom(R * 1.2, tc * 0.9, tc * 0.4, tc * 0.5, tc * 0.08, 0), livery);
      wl.rotation.z = side * Math.PI / 2 * 0.92;
      if (side < 0) wl.scale.x = -1;
      wl.position.set(side * span, wy + dh, wz + sweep - tc * 0.1);
      body.add(wl);
    }
  }
  // Cánh tà (xoay xuống theo vị trí)
  const flaps = [];
  for (const side of [1, -1]) {
    const fw = span * 0.55, fc = rc * 0.28;
    const g = new THREE.BoxGeometry(fw, rc * 0.04, fc);
    g.translate(side * (R + fw / 2), 0, fc / 2);
    const f = new THREE.Mesh(g, grey);
    f.position.set(0, wy - rc * 0.03, wz + rc * 0.62 + sweep * ((R + fw / 2) / span) * 0.55);
    body.add(f);
    flaps.push(f);
  }

  // Đuôi đứng
  const fin = new THREE.Mesh(wingGeom(R * 3.0, L * 0.16, L * 0.07, L * 0.11, L * 0.012, 0), livery);
  fin.rotation.z = Math.PI / 2;
  fin.position.set(0, R * 0.7, L * 0.33);
  fin.castShadow = true;
  body.add(fin);
  // Đuôi ngang
  for (const side of [1, -1]) {
    const geo = wingGeom(span * 0.36, L * 0.1, L * 0.045, L * 0.06, L * 0.008, m.highWing ? 0 : span * 0.03);
    if (side < 0) { geo.scale(-1, 1, 1); geo.computeVertexNormals(); }
    const st = new THREE.Mesh(geo, white);
    const tTail = m.highWing || m.rear; // động cơ gắn đuôi thì đuôi ngang đặt trên cao
    st.position.set(0, tTail ? R * 0.7 + R * 2.9 : R * 0.55, tTail ? L * 0.43 : L * 0.36);
    body.add(st);
  }

  // Động cơ
  const props = [];
  // Vị trí ngang, xếp từ trái sang phải cho khớp thứ tự động cơ của sim
  const engX0 = m.rear ? R * 1.62 : m.jet ? span * 0.34 : R + span * 0.18;
  for (const x of m.engines === 4 ? [-span * 0.68, -span * 0.38, span * 0.38, span * 0.68] : [-engX0, engX0]) {
    const engX = Math.abs(x);
    const zOff = wz + sweep * (engX / span) * 0.9;
    if (m.jet) {
      const er = R * 0.55, el = L * 0.12;
      const nac = new THREE.Mesh(new THREE.CylinderGeometry(er, er * 0.82, el, 22, 1, true), grey);
      nac.rotation.x = Math.PI / 2;
      const ey = m.rear ? R * 0.35 : wy - er * 1.15 + dh * (engX / span), ez = m.rear ? L * 0.27 : zOff - el * 0.6;
      nac.position.set(x, ey, ez);
      nac.castShadow = true;
      body.add(nac);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(er * 0.96, er * 0.08, 8, 22), white);
      lip.position.set(0, el / 2, 0); lip.rotation.x = Math.PI / 2;
      nac.add(lip);
      const fan = new THREE.Mesh(new THREE.CircleGeometry(er * 0.92, 22), dark);
      fan.position.set(0, el / 2 - 0.3, 0); fan.rotation.x = -Math.PI / 2;
      nac.add(fan);
      const spin = new THREE.Mesh(new THREE.ConeGeometry(er * 0.25, er * 0.5, 12), new THREE.MeshStandardMaterial({ color: 0xdfe4e8, metalness: 0.7, roughness: 0.3 }));
      spin.position.set(0, el / 2 - 0.1, 0);
      nac.add(spin);
      const blades = new THREE.Mesh(new THREE.BoxGeometry(er * 1.7, 0.08, er * 0.14), dark);
      blades.position.set(0, el / 2 - 0.35, 0);
      nac.add(blades);
      props.push(blades);
      const pylon = new THREE.Mesh(m.rear ? new THREE.BoxGeometry(R, 0.35, el * 0.7) : new THREE.BoxGeometry(0.4, er * 0.9, el * 0.8), white);
      if (m.rear) pylon.position.set(Math.sign(x) * R * 1.1, ey, ez);
      else pylon.position.set(x, wy - er * 0.35 + dh * (engX / span), zOff - el * 0.3);
      body.add(pylon);
    } else {
      const nac = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.35, R * 0.28, L * 0.2, 14), white);
      nac.rotation.x = Math.PI / 2;
      nac.position.set(x, wy - R * 0.25, zOff - L * 0.02);
      body.add(nac);
      const hub = new THREE.Group();
      hub.position.set(x, wy - R * 0.25, zOff - L * 0.12 - 0.3);
      body.add(hub);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(R * 0.2, R * 0.5, 12), dark);
      cone.rotation.x = -Math.PI / 2;
      hub.add(cone);
      const bl = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, R * 1.45, 0.05), dark);
        b.position.y = R * 0.72; const piv = new THREE.Group(); piv.add(b); piv.rotation.z = i * Math.PI / 3; bl.add(piv);
      }
      hub.add(bl);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R * 1.45, 28), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
      hub.add(disc);
      props.push(bl);
      bl.userData.disc = disc;
    }
  }

  // Càng
  const gear = new THREE.Group();
  body.add(gear);
  const tyre = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 });
  const wheel = (x, z, n) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, gearH, 8), grey);
    leg.position.set(x, -gearH / 2, z);
    gear.add(leg);
    for (let i = 0; i < n; i++) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55 + R * 0.08, 0.55 + R * 0.08, 0.4, 14), tyre);
      w.rotation.z = Math.PI / 2;
      w.position.set(x + (i - (n - 1) / 2) * 0.55, -gearH + 0.55 + R * 0.08, z);
      gear.add(w);
    }
  };
  wheel(0, -L * 0.36, 2);
  for (const s of [1, -1]) wheel(s * (m.highWing ? R * 1.05 : span * 0.18), m.jet ? L * 0.06 : 0, m.jet && L > 50 ? 4 : 2);

  // Đèn chớp + đèn hạ cánh
  const strobeMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const strobes = [];
  for (const side of [1, -1]) {
    const s = new THREE.Sprite(strobeMat.clone());
    s.scale.setScalar(8); s.position.set(side * span, wy + dh, wz + sweep);
    body.add(s); strobes.push(s);
  }
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2020, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  beacon.scale.setScalar(6); beacon.position.set(0, R + 0.3, 0); body.add(beacon);
  const landLight = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff2d0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  landLight.scale.setScalar(10); landLight.position.set(0, -R * 0.4, -L * 0.36); body.add(landLight);
  const spot = new THREE.SpotLight(0xfff0d0, 0, 900, 0.28, 0.6, 1.2);
  spot.position.set(0, -R * 0.2, -L * 0.4);
  spot.target.position.set(0, -60, -L * 0.4 - 400);
  body.add(spot); body.add(spot.target);

  // Khoảng nóc bị mất (chuyến AQ243): mặt trong tối của khoang, chỉ dựng khi cần
  let roof = null;
  const setRoofOpen = (on) => {
    if (on && !roof) {
      roof = new THREE.Group(); body.add(roof);
      const len = 5.5, z0 = -L * 0.5 + L * 0.16 + len / 2;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.015, R * 1.015, len, 24, 1, true, -Math.PI * 0.45, Math.PI * 0.9), new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 1, side: THREE.DoubleSide }));
      hole.rotation.x = -Math.PI / 2; hole.rotation.order = 'XYZ'; hole.position.z = z0; roof.add(hole);
      const rim = new THREE.MeshStandardMaterial({ color: 0xaeb4ba, metalness: 0.6, roughness: 0.5 });
      for (const e of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, 0.07, 6, 24, Math.PI * 0.9), rim); t.rotation.z = Math.PI * 0.05; t.position.z = z0 + e * len / 2; roof.add(t); }
    }
    if (roof) roof.visible = on;
  };

  let tAcc = 0;
  return {
    setRoofOpen,
    group, gearH, cockpit: new THREE.Vector3(0, gearH + R * 0.35, -L * 0.43),
    tail: L,
    update(sim, dt, night, sys) {
      tAcc += dt;
      gear.visible = sim.gear > 0.05;
      gear.scale.y = Math.max(0.05, sim.gear);
      gear.position.y = (1 - sim.gear) * gearH * 0.5;
      for (const f of flaps) f.rotation.x = sim.flap * 0.11;
      const n = sim.engines.map((e, i) => (e.failed ? 0 : sys ? Math.max(e.off ? 0 : e.n, sys.eng[i].n2 * 0.25) : Math.max(e.n, 0.15 * (sim.fuel > 0 ? 1 : 0))));
      props.forEach((p, i) => {
        const sp = n[i] || 0;
        p.rotation[m.jet ? 'y' : 'z'] += dt * (6 + sp * 70);
        if (p.userData.disc) p.userData.disc.material.opacity = Math.min(0.35, sp * 0.4);
      });
      const blink = (tAcc % 1.2) < 0.06;
      const sw = sys ? sys.sw : null;
      strobes.forEach((s) => { s.visible = blink && (!sw || sw.strobe); });
      beacon.visible = (tAcc % 1.0) < 0.12 && (!sw || (sw.beacon && sys.power));
      const lights = sw ? sw.land || sw.taxi : sim.gear > 0.5 || sim.onGround;
      landLight.visible = lights;
      landLight.material.opacity = night ? 1 : 0.18;
      spot.intensity = night && lights ? 120000 : 0;
    },
  };
}

let glowTex = null;
/** Hoạ tiết đốm sáng mềm dùng chung. */
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
