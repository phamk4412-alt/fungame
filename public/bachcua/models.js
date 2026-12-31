// Mô hình xe máy và người lái dựng bằng khối hình học: bánh căm, phuộc, bình xăng, ống xả, người lái ôm cua.
import * as THREE from 'three';

const DEG = Math.PI / 180;

function mat(color, rough = 0.5, metal = 0.1, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
}

function mesh(geo, m, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  if (parent) parent.add(o);
  return o;
}

/** Bánh xe: lốp, vành, đĩa phanh, căm. Trục quay là trục X. */
function wheel(r, w, rim, sport) {
  const g = new THREE.Group();
  const tire = mesh(new THREE.TorusGeometry(r - w * 0.5, w * 0.5, 12, 36), mat(0x111111, 0.85, 0), 0, 0, 0, g);
  tire.rotation.y = Math.PI / 2;
  const rimM = mat(rim, 0.3, 0.8);
  const ring = mesh(new THREE.TorusGeometry(r - w * 0.95, 0.018, 6, 36), rimM, 0, 0, 0, g);
  ring.rotation.y = Math.PI / 2;
  const hub = mesh(new THREE.CylinderGeometry(0.05, 0.05, w * 1.4, 12), mat(0x888888, 0.3, 0.9), 0, 0, 0, g);
  hub.rotation.z = Math.PI / 2;
  const n = sport ? 5 : 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const sp = mesh(new THREE.BoxGeometry(sport ? 0.03 : 0.008, r - w, sport ? 0.035 : 0.008), rimM, 0, 0, 0, g);
    sp.position.set(0, Math.cos(a) * (r - w) * 0.5, Math.sin(a) * (r - w) * 0.5);
    sp.rotation.x = -a;
  }
  const disc = mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.01, 24), mat(0xb8b8b8, 0.25, 0.9), w * 0.45, 0, 0, g);
  disc.rotation.z = Math.PI / 2;
  return g;
}

/** Tay chân người lái: một khối bo tròn giữa hai khớp. */
function limb(len, r, m) {
  const g = new THREE.Group();
  const c = mesh(new THREE.CapsuleGeometry(r, len, 4, 8), m, 0, -len / 2, 0, g);
  c.castShadow = true;
  return g;
}

/**
 * Dựng xe máy và người lái theo thông số xe.
 * Gốc toạ độ ở điểm tiếp đất, xe hướng +Z. Trả về { root, update(bike, dt) }.
 */
export function buildBike(spec, opts = {}) {
  const ghost = !!opts.ghost;
  const root = new THREE.Group();        // vị trí + hướng
  const pitch = new THREE.Group();       // dốc lên xuống
  const roll = new THREE.Group();        // nghiêng
  root.add(pitch); pitch.add(roll);
  const sport = spec.id !== 'so';
  const big = spec.id === 'pkl';
  const R = big ? 0.32 : sport ? 0.3 : 0.29;
  const wb = big ? 1.42 : sport ? 1.3 : 1.22;
  const paint = mat(spec.color, 0.28, 0.35, { envMapIntensity: 1 });
  const paint2 = mat(spec.color2, 0.4, 0.2);
  const black = mat(0x151515, 0.6, 0.2);
  const chrome = mat(0xdddddd, 0.15, 1);
  const seatM = mat(spec.seat, 0.9, 0);

  const rear = wheel(R, big ? 0.19 : 0.12, big ? 0x222222 : 0x999999, sport);
  rear.position.set(0, R, -wb / 2);
  roll.add(rear);
  // cụm tay lái: phuộc nghiêng 24°, bánh trước chạm đất đúng chỗ
  const rake = 24 * DEG, H = sport ? 0.66 : 0.6, L = H / Math.cos(rake);
  const steer = new THREE.Group();
  steer.position.set(0, R + H, wb / 2 - H * Math.tan(rake));
  steer.rotation.x = -rake;
  roll.add(steer);
  const front = wheel(R, big ? 0.13 : 0.1, big ? 0x222222 : 0x999999, sport);
  front.position.set(0, -L, 0);
  steer.add(front);
  for (const sx of [-0.09, 0.09]) {
    mesh(new THREE.CylinderGeometry(0.024, 0.028, L * 0.92, 8), big ? mat(0xc8a040, 0.3, 0.9) : chrome, sx, -L * 0.48, 0, steer);
  }
  mesh(new THREE.BoxGeometry(0.22, 0.05, 0.08), black, 0, 0.0, 0, steer);
  const bar = mesh(new THREE.CylinderGeometry(0.014, 0.014, sport ? 0.5 : 0.64, 8), black, 0, sport ? -0.02 : 0.1, -0.04, steer);
  bar.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8), black, sx * (sport ? 0.25 : 0.32), sport ? -0.02 : 0.1, -0.04, steer).rotation.z = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.12, 0.03, 0.42), paint, 0, -L + R + 0.07, 0.02, steer);
  // đèn pha
  const lampM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: opts.lamp ?? 1.2 });
  mesh(new THREE.SphereGeometry(0.075, 16, 10), lampM, 0, sport ? -0.12 : 0.0, sport ? 0.2 : 0.16, steer).scale.set(1, 0.8, 0.5);

  // thân xe
  if (sport) {
    const tank = mesh(new THREE.SphereGeometry(0.2, 18, 12), paint, 0, R + 0.6, 0.08, roll);
    tank.scale.set(1.05, 0.72, 1.5);
    // yếm trước bo tròn ôm đầu xe
    const fair = mesh(new THREE.SphereGeometry(0.24, 18, 12), paint, 0, R + 0.5, wb / 2 - 0.3, roll);
    fair.scale.set(0.95, 1.05, 1.25);
    const nose = mesh(new THREE.SphereGeometry(0.16, 16, 10), paint2, 0, R + 0.42, wb / 2 - 0.12, roll);
    nose.scale.set(1, 0.7, 1.1);
    const side = mesh(new THREE.BoxGeometry(0.3, 0.26, 0.5), paint, 0, R + 0.3, 0.12, roll);
    side.rotation.x = 0.25;
    mesh(new THREE.BoxGeometry(0.22, 0.24, 0.34), mat(0x2a2a2a, 0.5, 0.7), 0, R + 0.16, -0.02, roll);
    const screen = mesh(new THREE.BoxGeometry(0.26, 0.16, 0.01), new THREE.MeshStandardMaterial({ color: 0x1a2633, transparent: true, opacity: 0.7, roughness: 0.05, metalness: 0.5 }), 0, R + 0.74, wb / 2 - 0.3, roll);
    screen.rotation.x = -0.75;
    const tail = mesh(new THREE.SphereGeometry(0.15, 14, 10), paint, 0, R + 0.62, -wb / 2 + 0.22, roll);
    tail.scale.set(0.9, 0.6, 2.0);
    mesh(new THREE.BoxGeometry(0.24, 0.07, 0.4), seatM, 0, R + 0.62, -0.24, roll);
    const ex = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.42, 12), big ? mat(0x333333, 0.2, 1) : chrome, -0.16, R + 0.3, -0.42, roll);
    ex.rotation.x = Math.PI / 2 - 0.4;
    for (const sx of [-0.11, 0.11]) {
      const sw = mesh(new THREE.BoxGeometry(0.04, 0.06, wb / 2), black, sx, R + 0.06, -wb / 4, roll);
      sw.rotation.x = -0.08;
    }
    // giảm xóc sau
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8), mat(0xffaa00, 0.4, 0.6), 0, R + 0.25, -0.2, roll).rotation.x = 0.5;
  } else {
    // xe số: khung ống, yếm, mặt nạ, yên dài
    const shield = mesh(new THREE.BoxGeometry(0.34, 0.5, 0.12), paint, 0, R + 0.34, wb / 2 - 0.36, roll);
    shield.rotation.x = -0.35;
    const frame = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8), paint2, 0, R + 0.32, 0.05, roll);
    frame.rotation.x = Math.PI / 2 + 0.5;
    const body = mesh(new THREE.SphereGeometry(0.22, 16, 10), paint, 0, R + 0.4, -0.38, roll);
    body.scale.set(0.95, 0.75, 1.7);
    mesh(new THREE.BoxGeometry(0.26, 0.08, 0.62), seatM, 0, R + 0.55, -0.32, roll);
    mesh(new THREE.BoxGeometry(0.24, 0.24, 0.3), mat(0x444444, 0.5, 0.6), 0, R + 0.08, 0.0, roll);
    const ex = mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.6, 10), chrome, -0.14, R + 0.06, -0.38, roll);
    ex.rotation.x = Math.PI / 2 - 0.1;
    const head = mesh(new THREE.BoxGeometry(0.3, 0.14, 0.22), paint, 0, 0.13, 0.05, steer);
    head.rotation.x = 0.2;
    mesh(new THREE.BoxGeometry(0.05, 0.05, wb / 2), black, 0.1, R, -wb / 4, roll);
  }
  // đèn hậu
  mesh(new THREE.BoxGeometry(0.1, 0.04, 0.03), new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1100, emissiveIntensity: 1.5 }), 0, R + (sport ? 0.6 : 0.5), -wb / 2 - (sport ? 0.16 : 0.08), roll);
  // gác chân
  for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), chrome, sx * 0.2, R + 0.05, -0.12, roll).rotation.z = Math.PI / 2;

  // ---------- người lái ----------
  const suit = mat(opts.suit ?? (sport ? spec.color : 0x2a3a52), 0.7, 0.05);
  const suit2 = mat(0x161616, 0.8, 0.05);
  const glove = mat(0x0c0c0c, 0.7, 0);
  const rider = new THREE.Group();
  rider.position.set(0, R + (sport ? 0.6 : 0.6), sport ? -0.2 : -0.3);
  roll.add(rider);
  const hip = new THREE.Group(); rider.add(hip);
  const torso = new THREE.Group(); hip.add(torso);
  const lean = sport ? 0.85 : 0.35; // cúi người về trước
  torso.rotation.x = lean;
  mesh(new THREE.CapsuleGeometry(0.16, 0.36, 4, 10), suit, 0, 0.3, 0, torso).scale.set(1.15, 1, 0.8);
  // gù lưng (bướu khí động)
  if (sport) mesh(new THREE.SphereGeometry(0.1, 10, 8), suit2, 0, 0.42, -0.13, torso).scale.set(1, 1.4, 0.8);
  const neck = new THREE.Group(); neck.position.set(0, 0.62, 0.02); torso.add(neck);
  const helmM = mat(opts.helmet ?? 0xf5f5f5, 0.2, 0.3);
  const helmet = mesh(new THREE.SphereGeometry(0.15, 20, 14), helmM, 0, 0.1, 0.02, neck);
  helmet.scale.set(1, 1.02, 1.12);
  const visor = mesh(new THREE.SphereGeometry(0.152, 18, 10, -1.1, 2.2, 1.0, 0.75), new THREE.MeshStandardMaterial({ color: 0x0a0a12, roughness: 0.05, metalness: 0.9 }), 0, 0.1, 0.03, neck);
  visor.scale.set(1.02, 1.02, 1.14);
  visor.rotation.y = 0;
  // sọc mũ
  mesh(new THREE.TorusGeometry(0.152, 0.012, 6, 24, Math.PI), mat(spec.color, 0.3, 0.3), 0, 0.1, 0.02, neck).rotation.set(0, Math.PI / 2, Math.PI / 2);
  neck.rotation.x = -lean * 0.8;

  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(side * 0.2, 0.5, 0.02); torso.add(sh);
    const up = limb(0.26, 0.055, suit); sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.32; up.add(el);
    const lo = limb(0.24, 0.048, suit); el.add(lo);
    mesh(new THREE.SphereGeometry(0.05, 8, 6), glove, 0, -0.3, 0, lo);
    arms.push({ side, sh, up, el, lo });
    const hp = new THREE.Group(); hp.position.set(side * 0.13, 0, 0); hip.add(hp);
    const th = limb(0.36, 0.075, suit); hp.add(th);
    const kn = new THREE.Group(); kn.position.y = -0.42; th.add(kn);
    // miếng trượt gối
    const slider = mesh(new THREE.BoxGeometry(0.06, 0.1, 0.1), mat(0xdddddd, 0.4, 0.1), side * 0.06, 0, 0.04, kn);
    const sn = limb(0.34, 0.06, suit2); kn.add(sn);
    const boot = mesh(new THREE.BoxGeometry(0.09, 0.08, 0.22), glove, 0, -0.42, 0.06, sn);
    legs.push({ side, hp, th, kn, sn, slider, boot });
  }

  // tư thế gốc
  const pose = (hang, kneeOut, steerA, crouch) => {
    // hang: -1..1 mức ôm vào trong (+ là ôm sang phải = -X)
    hip.position.x = -hang * 0.2;
    hip.rotation.z = hang * 0.15;
    torso.rotation.z = hang * 0.22;
    torso.rotation.x = lean + crouch * 0.1;
    neck.rotation.z = -hang * 0.28;
    for (const a of arms) {
      // vươn tay ra trước tới tay lái
      a.sh.rotation.set(-1.05 - lean * 0.35 + crouch * 0.1, 0, a.side * -0.15 + hang * 0.1);
      a.el.rotation.x = -0.5 + lean * 0.2;
    }
    for (const l of legs) {
      const inner = Math.sign(hang) === -l.side * 1 ? 0 : 1; // ở đây hang>0 nghĩa ôm phải: chân phải (-X) là chân trong
      const isInner = (hang > 0 && l.side < 0) || (hang < 0 && l.side > 0);
      const out = isInner ? kneeOut : 0;
      l.th.rotation.set(-1.25 - (sport ? 0.25 : 0), 0, l.side * (0.18 + out * 0.75));
      l.kn.rotation.x = sport ? 2.15 : 1.7;
      l.sn.rotation.z = -l.side * out * 0.4;
      void inner;
    }
    steer.rotation.y = steerA;
  };
  pose(0, 0, 0, 0);

  if (ghost) {
    root.traverse((o) => {
      if (o.isMesh) {
        o.material = new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.28, depthWrite: false });
        o.castShadow = false;
      }
    });
  }

  let spin = 0, hangS = 0, kneeS = 0;
  return {
    root, roll, rider, steer, front, rear, legs, helmet: neck,
    wheelR: R, wb,
    /** Đặt vị trí, hướng, nghiêng và tư thế người lái từ trạng thái xe. */
    update(b, dt) {
      root.position.set(b.x, b.y, b.z);
      root.rotation.y = b.h;
      const crashed = b.state === 'crash';
      pitch.rotation.x = -Math.atan(b.grade ?? 0);
      roll.rotation.z = b.phi;
      spin += (b.v / R) * dt;
      rear.rotation.x = spin; front.rotation.x = spin;
      const want = crashed ? 0 : Math.max(-1, Math.min(1, b.phi / (40 * DEG)));
      hangS += (want - hangS) * Math.min(1, dt * 6);
      const kw = crashed ? 0 : Math.max(0, Math.min(1, (Math.abs(b.phi) / DEG - 20) / 18));
      kneeS += (kw - kneeS) * Math.min(1, dt * 6);
      const steerA = crashed ? 0.4 : Math.max(-0.35, Math.min(0.35, (b.yawRate || 0) * 0.04 + (b.v < 6 ? -b.phi * 0.6 : 0)));
      pose(hangS, kneeS, steerA, b.brakeIn || 0);
      rider.position.x = 0;
      rider.visible = true;
    },
    /** Toạ độ thế giới của gối trong (để phun tia lửa khi chạm gối). */
    kneeWorld(b, out) {
      const l = b.phi > 0 ? legs[0] : legs[1];
      return l.slider.getWorldPosition(out);
    },
  };
}
