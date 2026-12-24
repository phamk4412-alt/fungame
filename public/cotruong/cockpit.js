// Cơ Trưởng — buồng lái 3D nhìn từ ghế cơ trưởng.
// Bảng đồng hồ có màn hình PFD/ND/ECAM thật (vẽ bằng Canvas), FCU lái tự động trên tấm che nắng,
// bảng trần (điện, APU, bơm dầu, đèn, biển báo), bệ cần ga (cần ga, phanh khí, cánh tà, ENG MASTER,
// phanh đỗ), cần càng và cần lái. Bấm, gạt, xoay, kéo được bằng chuột hoặc chạm.
// Buồng lái vẽ trong lượt thứ hai (scene riêng, near nhỏ) nên không bị địa hình xuyên qua.
import * as THREE from 'three';
import { drawPFD, drawND } from './hud.js';
import { UNITS } from './data.js';

const DEG = Math.PI / 180;
const FLAP_NAMES = ['0', '1', '2', '3', 'FULL'];

function canvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { c, g: c.getContext('2d'), t };
}

/** Hộp nối hai điểm a→b (khung kính, thanh dầm). */
function beam(a, b, w, d, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const dir = B.clone().sub(A); const len = dir.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** Tứ giác phẳng qua 4 điểm (theo thứ tự trái-dưới, phải-dưới, phải-trên, trái-trên). */
function quad(p, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

function rainTexture() {
  const { c, g, t } = canvasTex(512, 512);
  g.clearRect(0, 0, 512, 512);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 420; i++) {
    const x = r() * 512, y = r() * 512, rad = 1.5 + r() * r() * 7;
    const gr = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.6, 'rgba(190,205,220,0.35)'); gr.addColorStop(1, 'rgba(120,135,150,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rad * 0.8, rad, 0, 0, Math.PI * 2); g.fill();
    if (r() < 0.25) { g.strokeStyle = 'rgba(220,230,240,0.25)'; g.lineWidth = rad * 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 10 + r() * 30); g.stroke(); }
  }
  void c;
  return t;
}

function ringTexture() {
  const { g, t } = canvasTex(128, 128);
  g.strokeStyle = 'rgba(255,214,74,1)'; g.lineWidth = 9;
  g.shadowColor = '#ffd54a'; g.shadowBlur = 14;
  g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.stroke();
  return t;
}

/**
 * Buồng lái. spec: thông số máy bay (PLANES[x]); sys: Systems; flight: Flight;
 * act: { key(k), ctl, state, sound } — các hành động của game.
 */
export class Cockpit {
  constructor(spec, sys, flight, act, night) {
    this.spec = spec; this.sys = sys; this.flight = flight; this.act = act; this.night = night;
    this.jet = spec.model.jet;
    this.k = spec.model.len < 30 ? 0.92 : spec.model.len > 60 ? 1.08 : 1;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 1, 0.02, 30);
    this.root = new THREE.Group(); this.root.scale.setScalar(this.k);
    this.scene.add(this.root);
    this.eye = new THREE.Vector3(-0.52, 0, 0).multiplyScalar(this.k);
    this.pickables = [];
    this.controls = {};
    this.anim = []; // hàm cập nhật hình mỗi khung
    this.screens = [];
    this.reverse = false;
    this.fcuTouched = false;
    this.fcu = { ias: 250, hdg: 0, alt: 10000 / UNITS.FT };
    this.warnAck = '';
    this.ndRange = 18000;
    this.tScreen = 0;
    this._raycaster = new THREE.Raycaster();
    this._mats();
    this._lights();
    this._shell();
    this._panel();
    this._glareshield();
    this._pedestal();
    this._overhead();
    this._sticks();
    this._windows();
    this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.ring.renderOrder = 10; this.ring.visible = false;
    this.scene.add(this.ring);
  }

  _mats() {
    const S = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    this.M = {
      wall: S(0x9aa3ab, 0.9), wallDark: S(0x6d767f, 0.9), panel: S(0x5e6872, 0.75), dark: S(0x30363c, 0.65),
      glare: S(0x34393f, 0.95), bezel: S(0x121417, 0.5), metal: S(0xa6aeb5, 0.35, 0.6), knob: S(0x202327, 0.45),
      seat: S(0x3b4a5e, 0.85), seatSide: S(0x2a323d, 0.8), floor: S(0x454b52, 0.95), frame: S(0x7b848c, 0.7),
      handle: S(0xd8dde2, 0.4), black: S(0x0b0c0e, 0.6),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
    };
  }

  _lights() {
    this.hemi = new THREE.HemisphereLight(0xcfe4ff, 0x4a4438, 0.8);
    this.sun = new THREE.DirectionalLight(0xfff1dc, 1.2);
    this.flood = new THREE.PointLight(0xffd9a8, 0, 3.2, 1.6); this.flood.position.set(0, 0.25, -0.45);
    this.dome = new THREE.PointLight(0xfff2dc, 0, 4, 1.4); this.dome.position.set(0, 0.62, 0.15);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.flood, this.dome);
  }

  /** Vỏ buồng lái: sàn, vách, trần, khung kính, vách sau, ghế. */
  _shell() {
    const R = this.root, M = this.M;
    const box = (w, h, d, x, y, z, m, rx = 0, rz = 0) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); R.add(o); return o;
    };
    box(2.9, 0.05, 2.4, 0, -1.17, -0.05, M.floor);
    for (const sd of [-1, 1]) {
      box(0.06, 1.0, 2.1, sd * 1.36, -0.68, -0.15, M.wall, 0, sd * 0.06); // vách dưới cửa sổ
      box(0.06, 0.4, 0.55, sd * 1.33, 0.1, 0.62, M.wall); // vách kín phía sau cửa sổ
      const up = box(0.06, 0.4, 2.0, sd * 1.19, 0.5, -0.05, M.wall, 0, sd * 0.9); void up; // vách xiên lên trần
      box(0.42, 0.12, 1.0, sd * 1.12, -0.63, -0.25, M.panel); // bệ bên (tay vịn, cần lái)
      box(0.06, 0.06, 0.32, sd * 1.12, -0.55, 0.1, M.seatSide); // tay vịn
    }
    box(2.4, 0.05, 1.75, 0, 0.74, 0.02, M.wallDark); // trần
    box(2.5, 0.05, 0.42, 0, 0.58, -0.68, M.wall, -0.75); // trần dốc trước
    box(2.8, 1.95, 0.06, 0, -0.25, 0.9, M.wall); // vách sau
    box(0.7, 1.55, 0.02, 0.35, -0.4, 0.865, M.wallDark); // cửa ra khoang khách
    box(0.04, 0.12, 0.05, 0.1, -0.45, 0.84, M.metal);
    // Khung kính
    const fr = M.frame, t = 0.05;
    const segs = [];
    for (const sd of [-1, 1]) {
      segs.push([[sd * 0.8, -0.17, -1.02], [sd * 0.74, 0.42, -0.84]]); // trụ kính trước bên
      segs.push([[sd * 1.3, -0.2, -0.62], [sd * 1.24, 0.36, -0.56]]); // trụ cửa sổ hông 1
      segs.push([[sd * 1.33, -0.2, -0.05], [sd * 1.31, 0.32, -0.05]]);
      segs.push([[sd * 1.33, -0.2, 0.36], [sd * 1.31, 0.32, 0.36]]);
      segs.push([[sd * 0.74, 0.42, -0.84], [sd * 1.24, 0.36, -0.56]]); // khung trên
      segs.push([[sd * 1.24, 0.36, -0.56], [sd * 1.31, 0.32, -0.05]]);
      segs.push([[sd * 1.31, 0.32, -0.05], [sd * 1.31, 0.32, 0.38]]);
      segs.push([[sd * 0.8, -0.17, -1.02], [sd * 1.3, -0.2, -0.62]]); // bậu cửa
      segs.push([[sd * 1.3, -0.2, -0.62], [sd * 1.33, -0.2, 0.38]]);
    }
    segs.push([[0, -0.17, -1.07], [0, 0.42, -0.87]]); // trụ giữa
    segs.push([[-0.78, 0.43, -0.85], [0.78, 0.43, -0.85]]);
    for (const [a, b] of segs) R.add(beam(a, b, t, t * 1.4, fr));
    // Ghế
    const seat = (x, z) => {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const add = (w, h, d, px, py, pz, m, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); o.rotation.x = rx; g.add(o); };
      add(0.52, 0.12, 0.5, 0, -0.72, 0.05, M.seat);
      add(0.5, 0.75, 0.12, 0, -0.3, 0.33, M.seat, -0.12);
      add(0.3, 0.2, 0.1, 0, 0.16, 0.38, M.seat, -0.12);
      add(0.08, 0.05, 0.42, -0.3, -0.52, 0.05, M.seatSide); add(0.08, 0.05, 0.42, 0.3, -0.52, 0.05, M.seatSide);
      add(0.12, 0.45, 0.12, 0, -0.98, 0.05, M.metal);
      R.add(g);
    };
    seat(-0.52, 0.18); seat(0.52, 0.18);
  }

  /** Thêm một điều khiển bấm được. */
  _ctl(id, meshes, def) {
    const c = { id, meshes: [], ...def };
    for (const m of meshes) { m.userData.ctl = id; this.pickables.push(m); c.meshes.push(m); }
    this.controls[id] = c;
    return c;
  }

  _hitBox(parent, w, h, d, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.M.hit);
    m.position.set(x, y, z); parent.add(m); return m;
  }

  /** Màn hình canvas đặt trên một mặt phẳng. */
  _screen(parent, w, h, x, y, z, cw, ch, draw) {
    const { c, g, t } = canvasTex(cw, ch);
    const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
    const bez = new THREE.Mesh(new THREE.BoxGeometry(w + 0.035, h + 0.035, 0.02), this.M.bezel);
    bez.position.set(x, y, z); parent.add(bez);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z + 0.0105); parent.add(m);
    const sc = { c, g, t, mat, draw, w: cw, h: ch, mesh: m };
    this.screens.push(sc);
    return sc;
  }

  /** Bảng đồng hồ chính: PFD, ND, ECAM, cần càng, đồng hồ dự phòng. */
  _panel() {
    const M = this.M, P = new THREE.Group();
    P.position.set(0, -0.47, -0.9); P.rotation.x = -0.18;
    this.root.add(P);
    const main = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.46, 0.04), M.panel); P.add(main);
    const low = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, 0.04), M.panel); low.position.set(0, -0.41, 0); P.add(low);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.3, 0.3), M.dark); knee.position.set(0, -0.36, -0.17); P.add(knee);
    const z = 0.02;
    const pfd = (g, W, H) => drawPFD(g, W, H, this.flight);
    const nd = (g, W, H) => drawND(g, W, H, this.flight, this.ndRange);
    const scPFD = this._screen(P, 0.34, 0.3, -1.0, 0.0, z, 380, 336, pfd);
    const scND = this._screen(P, 0.32, 0.32, -0.6, 0.0, z, 320, 320, nd);
    // Màn hình phía cơ phó dùng chung texture
    const share = (src, x, w, h) => {
      const bez = new THREE.Mesh(new THREE.BoxGeometry(w + 0.035, h + 0.035, 0.02), M.bezel); bez.position.set(x, 0, z); P.add(bez);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), src.mat); m.position.set(x, 0, z + 0.0105); P.add(m);
    };
    share(scND, 0.6, 0.32, 0.32); share(scPFD, 1.0, 0.34, 0.3);
    this._screen(P, 0.32, 0.3, 0, 0.03, z, 360, 336, (g, W, H) => this._drawEWD(g, W, H));
    this._screen(P, 0.3, 0.27, 0, -0.41, z, 340, 306, (g, W, H) => this._drawSD(g, W, H));
    this._screen(P, 0.12, 0.12, -0.31, 0.06, z, 160, 160, (g, W, H) => this._drawISIS(g, W, H));
    this.isis = this.screens[this.screens.length - 1]; // đồng hồ dự phòng, còn sáng khi máy bay mất điện
    // Nhãn
    const lab = canvasTex(2048, 350);
    { const g = lab.g; g.fillStyle = '#5e6872'; g.fillRect(0, 0, 2048, 350); g.fillStyle = '#eef3f7'; g.font = '600 14px sans-serif'; g.textAlign = 'center';
      const X = (x) => 1024 + x * 2048 / 2.7, Y = (y) => 175 - y * 350 / 0.46;
      g.fillText('LDG GEAR', X(0.3), Y(0.2)); g.fillText('ISIS', X(-0.31), Y(-0.025));
      g.fillText('UP', X(0.375), Y(0.06)); g.fillText('DN', X(0.375), Y(-0.08));
      g.fillText('CAPT PFD', X(-1.0), Y(-0.19)); g.fillText('ND', X(-0.6), Y(-0.19)); g.fillText('F/O ND', X(0.6), Y(-0.19)); g.fillText('F/O PFD', X(1.0), Y(-0.19)); g.fillText('E/WD', X(0), Y(-0.15)); }
    const labM = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.46), new THREE.MeshStandardMaterial({ map: lab.t, roughness: 0.8, emissive: 0xffffff, emissiveMap: lab.t, emissiveIntensity: 0 }));
    labM.position.z = 0.0205; P.add(labM);
    this.labelMats = [labM.material];
    // Đèn càng 3 ô
    const gl = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.02, 0.008), new THREE.MeshBasicMaterial({ color: 0x111111, toneMapped: false }));
      m.position.set(0.3 + (i - 1) * 0.032, 0.17 - (i === 1 ? 0.025 : 0), z + 0.004); P.add(m); gl.push(m);
    }
    // Cần càng
    const gear = new THREE.Group(); gear.position.set(0.335, 0.0, z); P.add(gear);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.006), M.black); gear.add(slot);
    const arm = new THREE.Group(); gear.add(arm);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.07), M.metal); rod.position.z = 0.035; arm.add(rod);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 18), M.handle); wheel.rotation.x = Math.PI / 2; wheel.rotation.z = Math.PI / 2; wheel.position.z = 0.075; arm.add(wheel);
    const hit = this._hitBox(gear, 0.07, 0.2, 0.1, 0, 0, 0.05);
    this._ctl('gear', [hit], {
      label: () => `CẦN CÀNG: ${this.flight.sim.gearDown ? 'THẢ (DOWN)' : 'THU (UP)'} — bấm để ${this.flight.sim.gearDown ? 'thu' : 'thả'} (G)`,
      click: () => this.act.key('g'),
    });
    let gy = this.flight.sim.gearDown ? -0.06 : 0.06;
    this.anim.push((dt) => {
      const s = this.flight.sim;
      gy += ((s.gearDown ? -0.06 : 0.06) - gy) * Math.min(1, dt * 10);
      arm.position.y = gy;
      const pw = this.sys.power;
      for (const m of gl) m.material.color.setHex(!pw ? 0x111111 : s.gear > 0.98 ? 0x22ff55 : s.gear > 0.02 ? 0xff3322 : 0x111111);
    });
  }

  /** Tấm che nắng: FCU lái tự động, bảng EFIS, đèn MASTER WARN/CAUT. */
  _glareshield() {
    const M = this.M, R = this.root;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 0.36), M.glare); top.position.set(0, -0.19, -0.98); R.add(top);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.05), M.glare); lip.position.set(0, -0.245, -0.81); R.add(lip);
    const F = new THREE.Group(); F.position.set(0, -0.245, -0.784); R.add(F);
    const bg = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.105, 0.012), M.panel); F.add(bg);
    // Màn hình FCU
    this.fcuScreen = this._screen(F, 0.98, 0.034, 0, 0.026, 0.0, 1024, 36, (g, W, H) => this._drawFCU(g, W, H));
    this.fcuScreen.mesh.position.z = 0.0065;
    F.children.filter((o) => o.geometry && o.geometry.parameters && o.geometry.parameters.depth === 0.02).forEach((o) => { o.scale.z = 0.3; });
    // Nhãn FCU
    const lab = canvasTex(1024, 72);
    { const g = lab.g; g.fillStyle = '#5e6872'; g.fillRect(0, 0, 1024, 72); g.fillStyle = '#e8eef3'; g.font = '600 13px sans-serif'; g.textAlign = 'center';
      const X = (x) => 512 + x * 1024 / 0.98;
      g.fillText('◂ SPD ▸', X(-0.38) - 46, 54); g.fillText('◂ HDG ▸', X(-0.17) - 46, 54); g.fillText('◂ ALT ▸', X(0.2) - 46, 54);
      g.fillText('LOC/APPR', X(-0.065), 66); g.fillText('AP1', X(0.04), 18 + 4); g.fillText('A/THR', X(0.04), 66); }
    const labM = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.069), new THREE.MeshStandardMaterial({ map: lab.t, roughness: 0.8, emissive: 0xffffff, emissiveMap: lab.t, emissiveIntensity: 0 }));
    labM.position.set(0, -0.016, 0.0062); F.add(labM); this.labelMats.push(labM.material);
    // Núm xoay
    const knob = (id, x, name, step, fmt) => {
      const g = new THREE.Group(); g.position.set(x, -0.022, 0.006); F.add(g);
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.026, 20), M.knob); k.rotation.x = Math.PI / 2; k.position.z = 0.013; g.add(k);
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.012, 0.002), M.handle); mark.position.set(0, 0.009, 0.0265); g.add(mark);
      const hit = this._hitBox(g, 0.05, 0.045, 0.04, 0, 0, 0.015);
      const turn = (d) => { step(d); this.fcuTouched = true; g.rotation.z -= d * 0.35; this._click(); };
      this._ctl(id, [hit], {
        label: () => `Núm ${name}: ${fmt()} — bấm nửa trái/phải hoặc lăn chuột để chỉnh`,
        click: (e, p) => turn(p && p.x < 0 ? -1 : 1), wheel: (d) => turn(d), knob: true, obj: g,
      });
    };
    const ap = this.flight.sim.ap;
    const setF = (k, v) => { this.fcu[k] = v; if (this.flight.sim.ap.on) ap[k] = v; };
    knob('fcuSpd', -0.38, 'SPD (tốc độ)', (d) => setF('ias', Math.max(120, Math.min(this.spec.vmo, this.fcu.ias + d * 5))), () => Math.round(this.fcu.ias) + ' kt');
    knob('fcuHdg', -0.17, 'HDG (hướng)', (d) => setF('hdg', this.fcu.hdg + d * 5 * DEG), () => String(Math.round(((this.fcu.hdg / DEG) % 360 + 360) % 360)).padStart(3, '0') + '°');
    knob('fcuAlt', 0.2, 'ALT (độ cao)', (d) => setF('alt', Math.max(300, this.fcu.alt + d * 500 / UNITS.FT)), () => Math.round(this.fcu.alt * UNITS.FT / 100) * 100 + ' ft');
    // Nút bấm FCU có vạch đèn xanh
    const btn = (id, x, y, name, on, act) => {
      const g = new THREE.Group(); g.position.set(x, y, 0.006); F.add(g);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.012), M.knob); b.position.z = 0.006; g.add(b);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.002), new THREE.MeshBasicMaterial({ color: 0x0a1a0a, toneMapped: false }));
      lamp.position.set(0, 0.002, 0.0125); g.add(lamp);
      const hit = this._hitBox(g, 0.055, 0.026, 0.03, 0, 0, 0.01);
      this._ctl(id, [hit], { label: () => `${name}: ${on() ? 'BẬT' : 'TẮT'}`, click: () => { act(); this._click(); } });
      this.anim.push(() => { lamp.material.color.setHex(on() && this.sys.power ? 0x33ff66 : 0x0a1a0a); b.position.z = 0.006; });
    };
    btn('ap1', 0.04, 0.0, 'AP1 — lái tự động (Z)', () => this.flight.sim.ap.on, () => this._apToggle());
    btn('athr', 0.04, -0.034, 'A/THR — ga tự động', () => this.flight.sim.ap.on && this.flight.sim.ap.at, () => {
      const s = this.flight.sim;
      if (!s.ap.on) { this.flight.say('A/THR chỉ dùng khi bật AP1.', 'warn', 2); return; }
      s.ap.at = !s.ap.at;
      if (s.ap.at) { s.ap.thrI = undefined; s.ap.thr = this.act.ctl.throttle; }
      this.flight.say(s.ap.at ? 'Ga tự động: BẬT' : 'Ga tự động: TẮT — tự đẩy cần ga', 'info', 2);
    });
    btn('appr', -0.065, -0.012, 'LOC/APPR — bay thẳng tới điểm tiếp cận (J)', () => this.flight.sim.ap.on && this._apprOn, () => { this.act.key('j'); this._apprOn = this.flight.sim.ap.on; });
    // Bảng EFIS hai bên: núm phạm vi bản đồ
    for (const sd of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(sd * 0.72, -0.245, -0.784); R.add(g);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.012), M.panel); g.add(b);
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 18), M.knob); k.rotation.x = Math.PI / 2; k.position.set(0.06, -0.01, 0.017); g.add(k);
      const k2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 18), M.knob); k2.rotation.x = Math.PI / 2; k2.position.set(-0.06, -0.01, 0.017); g.add(k2);
      const hit = this._hitBox(g, 0.05, 0.05, 0.04, 0.06, -0.01, 0.017);
      const ranges = [8000, 18000, 30000];
      this._ctl('ndRange' + (sd > 0 ? 'R' : 'L'), [hit], {
        label: () => `Phạm vi bản đồ ND: ${Math.round(this.ndRange / 1852)} hải lý — bấm để đổi`,
        click: (e, p) => { const i = ranges.indexOf(this.ndRange); this.ndRange = ranges[(i + (p && p.x < -0.06 ? 2 : 1)) % 3]; k.rotation.y += 0.6; this._click(); },
        wheel: (d) => { const i = Math.max(0, Math.min(2, ranges.indexOf(this.ndRange) + d)); this.ndRange = ranges[i]; this._click(); },
      });
      // MASTER WARN / CAUT
      const mw = new THREE.Group(); mw.position.set(sd * 1.17, -0.245, -0.784); R.add(mw);
      const mk = (y, col) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.016), new THREE.MeshBasicMaterial({ color: 0x220000, toneMapped: false })); m.position.set(0, y, 0.008); mw.add(m); m.userData.col = col; return m; };
      const w1 = mk(0.022, 0xff2a1a), w2 = mk(-0.022, 0xffb020);
      const hit2 = this._hitBox(mw, 0.07, 0.09, 0.04, 0, 0, 0.01);
      this._ctl('master' + (sd > 0 ? 'R' : 'L') + 'w', [hit2], {
        label: () => 'MASTER WARN / CAUT — sáng khi có cảnh báo, bấm để xác nhận',
        click: () => { this.warnAck = this._warnKey; this._click(); },
      });
      this.anim.push((dt, t) => {
        const blink = Math.sin(t * 9) > -0.3;
        const ack = this.warnAck === this._warnKey;
        w1.material.color.setHex(this._warnRed && !ack && blink ? 0xff2a1a : 0x2a0806);
        w2.material.color.setHex(this._warnAmber && !ack ? 0xffb020 : 0x2a1a04);
      });
    }
  }

  _apToggle() {
    const s = this.flight.sim;
    const was = s.ap.on;
    const keep = this.fcuTouched && !s.ap.on ? { ...this.fcu } : null;
    this.act.key('z');
    if (s.ap.on) {
      if (keep) { s.ap.ias = keep.ias; s.ap.hdg = keep.hdg; s.ap.alt = keep.alt; this.flight.say(`Lái tự động theo FCU: ${Math.round(keep.alt * UNITS.FT)} ft, hướng ${Math.round(((keep.hdg / DEG) + 360) % 360)}°, ${keep.ias} kt`, 'good', 3); }
    } else if (was) { this.fcuTouched = false; this._apprOn = false; }
  }

  /** Bệ cần ga giữa hai ghế. */
  _pedestal() {
    const M = this.M, R = this.root;
    const P = new THREE.Group(); P.position.set(0, -0.66, -0.02); R.add(P);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 1.0), M.panel); body.position.y = -0.26; P.add(body);
    // Mặt bệ có nhãn
    const lab = canvasTex(320, 600);
    const LX = (x) => 160 + x * 320 / 0.62, LZ = (z) => 300 + z * 600 / 1.0;
    { const g = lab.g; g.fillStyle = '#56606a'; g.fillRect(0, 0, 320, 600);
      g.strokeStyle = '#59626b'; g.lineWidth = 2;
      for (const y of [LZ(-0.18), LZ(0.0), LZ(0.17)]) { g.beginPath(); g.moveTo(8, y); g.lineTo(312, y); g.stroke(); }
      g.fillStyle = '#e8eef3'; g.textAlign = 'center'; g.font = '600 13px sans-serif';
      g.fillText('SPEED BRAKE', LX(-0.22), LZ(-0.47)); g.fillText('FLAPS', LX(0.22), LZ(-0.47));
      g.fillText('RET', LX(-0.22), LZ(-0.4)); g.fillText('FULL', LX(-0.22), LZ(-0.22));
      FLAP_NAMES.forEach((n, i) => { g.textAlign = 'left'; g.fillText(n, LX(0.26), LZ(-0.39 + i * 0.045)); });
      g.textAlign = 'center';
      g.fillText('THRUST', LX(0), LZ(-0.2));
      g.fillText('ENG 1', LX(-0.08), LZ(-0.155)); g.fillText('ENG 2', LX(0.08), LZ(-0.155));
      g.fillText('MASTER', LX(-0.08), LZ(-0.02)); g.fillText('MASTER', LX(0.08), LZ(-0.02));
      g.font = '600 11px sans-serif'; g.fillText('MODE', LX(0), LZ(-0.155)); g.fillText('NORM  IGN', LX(0), LZ(-0.03));
      g.font = '600 13px sans-serif'; g.fillText('PA', LX(-0.18), LZ(0.03)); g.fillText('PARK BRK', LX(0.17), LZ(0.03)); g.fillText('ON', LX(0.24), LZ(0.13)); g.fillText('OFF', LX(0.1), LZ(0.13));
      // Bảng radio (trang trí)
      for (const [x, z, a, b] of [[-0.15, 0.24, '121.900', '118.250'], [0.15, 0.24, '119.100', '124.350'], [-0.15, 0.4, 'VHF 1', 'XPDR 2000'], [0.15, 0.4, 'VHF 2', 'TCAS TA/RA']]) {
        g.fillStyle = '#1b1f23'; g.fillRect(LX(x) - 60, LZ(z) - 22, 120, 44);
        g.fillStyle = '#ffb547'; g.font = '700 15px monospace'; g.fillText(a, LX(x) - 2, LZ(z) - 3); g.fillStyle = '#9fe3ff'; g.font = '600 12px monospace'; g.fillText(b, LX(x) - 2, LZ(z) + 15);
      }
    }
    const topM = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.0), new THREE.MeshStandardMaterial({ map: lab.t, roughness: 0.8, emissive: 0xffffff, emissiveMap: lab.t, emissiveIntensity: 0 }));
    topM.rotation.x = -Math.PI / 2; topM.position.y = 0.001; P.add(topM); this.labelMats.push(topM.material);
    // Hộp cần ga
    const quadrant = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.32), M.dark); quadrant.position.set(0, 0.035, -0.4); P.add(quadrant);
    const levers = [];
    for (const sd of [-1, 1]) {
      const pv = new THREE.Group(); pv.position.set(sd * 0.05, 0.05, -0.4); P.add(pv);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.2, 0.02), M.metal); arm.position.y = 0.1; pv.add(arm);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.045), this.jet ? M.black : M.handle); h.position.y = 0.205; pv.add(h);
      levers.push(pv);
    }
    const thrHit = levers.map((pv) => this._hitBox(pv, 0.07, 0.11, 0.06, 0, 0.18, 0));
    this._ctl('thr', thrHit, {
      label: () => `CẦN GA: ${Math.round(this.act.ctl.throttle * 100)}%${this.reverse ? ' · ĐẢO CHIỀU' : ''} — kéo lên/xuống (R/F, lăn chuột)`,
      drag: (dx, dy) => {
        const c = this.act.ctl, s = this.flight.sim;
        if (s.ap.on && s.ap.at) { s.ap.at = false; this.flight.say('Ga tự động ngắt vì bạn cầm cần ga.', 'warn', 2); }
        if (this.reverse) { if (dy < 0) this._revAcc = (this._revAcc || 0) + dy; if (this._revAcc < -30) { this.reverse = false; this._revAcc = 0; } return; }
        c.throttle = Math.max(0, Math.min(1, c.throttle - dy / 260));
        if (c.throttle <= 0 && dy > 0 && s.onGround) { this._revAcc = (this._revAcc || 0) + dy; if (this._revAcc > 40) { this.reverse = true; this._revAcc = 0; this.flight.say('Đảo chiều lực đẩy', 'info', 1.5); } } else if (dy < 0) this._revAcc = 0;
      },
      wheel: (d) => { const c = this.act.ctl; this.reverse = false; c.throttle = Math.max(0, Math.min(1, c.throttle + d * 0.05)); },
    });
    this.anim.push(() => {
      const thr = this.act.ctl.throttle;
      const a = this.reverse ? 0.62 : 0.42 - thr * 0.84;
      for (const l of levers) l.rotation.x += (a - l.rotation.x) * 0.35;
      if (!this.flight.sim.onGround) this.reverse = false;
    });
    // Cần phanh khí
    const sb = new THREE.Group(); sb.position.set(-0.22, 0.01, -0.38); P.add(sb);
    const sbArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.012), M.metal); sbArm.position.y = 0.045; sb.add(sbArm);
    const sbH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.025), M.handle); sbH.position.y = 0.09; sb.add(sbH);
    this._ctl('spoiler', [this._hitBox(P, 0.09, 0.12, 0.24, -0.22, 0.06, -0.33)], {
      label: () => `CẦN PHANH KHÍ (SPEED BRAKE): ${this.act.ctl.spoiler ? 'BẬT' : 'THU'} — bấm để đổi (L)`,
      click: () => this.act.key('l'),
    });
    this.anim.push(() => { sb.position.z += ((this.act.ctl.spoiler ? -0.2 : -0.38) - sb.position.z) * 0.3; });
    // Cần cánh tà
    const fl = new THREE.Group(); fl.position.set(0.22, 0.01, -0.38); P.add(fl);
    const flArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.012), M.metal); flArm.position.y = 0.045; fl.add(flArm);
    const flH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.026, 0.03), M.handle); flH.position.y = 0.092; fl.add(flH);
    let flDrag = 0;
    this._ctl('flaps', [this._hitBox(P, 0.09, 0.12, 0.26, 0.22, 0.06, -0.3)], {
      label: () => `CẦN CÁNH TÀ: ${FLAP_NAMES[this.act.ctl.flaps]} — bấm: thả thêm (C) · chuột phải: thu (X) · kéo hoặc lăn chuột`,
      click: (e) => this.act.key(e && e.button === 2 ? 'x' : 'c'),
      drag: (dx, dy) => { flDrag += dy; if (flDrag > 28) { flDrag = 0; this.act.key('c'); } else if (flDrag < -28) { flDrag = 0; this.act.key('x'); } },
      wheel: (d) => this.act.key(d > 0 ? 'x' : 'c'),
    });
    this.anim.push(() => { fl.position.z += ((-0.38 + this.act.ctl.flaps * 0.045) - fl.position.z) * 0.3; });
    // ENG MASTER (gạt), ENG MODE (núm xoay)
    for (const i of [0, 1]) {
      const g = new THREE.Group(); g.position.set(i ? 0.08 : -0.08, 0.0, -0.09); P.add(g);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.07), M.dark); base.position.y = 0.006; g.add(base);
      const lev = new THREE.Group(); g.add(lev);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 10), M.metal); st.position.y = 0.025; lev.add(st);
      const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 14), M.handle); kn.position.y = 0.05; lev.add(kn);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.012), new THREE.MeshBasicMaterial({ color: 0x1a0d00, toneMapped: false })); lamp.position.set(0, 0.0125, -0.05); g.add(lamp);
      this._ctl('master' + i, [this._hitBox(g, 0.06, 0.08, 0.09, 0, 0.03, 0)], {
        label: () => { const e = this.sys.eng[i]; return `ENG MASTER ${i + 1}: ${this.sys.sw.master[i] ? 'ON' : 'OFF'} · động cơ ${e.state === 'run' ? 'đang chạy' : e.state === 'starting' ? 'đang khởi động' : e.state === 'wait' ? 'chờ đủ điều kiện' : 'tắt'} — bấm để gạt`; },
        click: () => { this.sys.toggle('master' + i); this._click(); },
      });
      this.anim.push(() => {
        lev.rotation.x += ((this.sys.sw.master[i] ? -0.5 : 0.5) - lev.rotation.x) * 0.4;
        const e = this.sys.eng[i];
        lamp.material.color.setHex(e.state === 'wait' || this.flight.sim.engines[i].failed ? 0xff9a10 : e.state === 'starting' ? 0x55ff77 : 0x1a0d00);
      });
    }
    const mode = new THREE.Group(); mode.position.set(0, 0.0, -0.09); P.add(mode);
    const mk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.02, 18), M.knob); mk.position.y = 0.01; mode.add(mk);
    const mp = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.03), M.handle); mp.position.set(0, 0.022, -0.008); mode.add(mp);
    this._ctl('mode', [this._hitBox(mode, 0.05, 0.05, 0.05, 0, 0.015, 0)], {
      label: () => `ENG MODE: ${this.sys.sw.mode === 'ign' ? 'IGN/START' : 'NORM'} — bấm để xoay`,
      click: () => { this.sys.toggle('mode'); this._click(); },
    });
    this.anim.push(() => { mode.rotation.y += ((this.sys.sw.mode === 'ign' ? -0.8 : 0.8) - mode.rotation.y) * 0.4; });
    // PA, PARK BRK
    const pa = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.035), M.knob); pa.position.set(-0.18, 0.009, 0.07); P.add(pa);
    const paLamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.002, 0.012), new THREE.MeshBasicMaterial({ color: 0x0a1a0a, toneMapped: false })); paLamp.position.set(-0.18, 0.019, 0.07); P.add(paLamp);
    this._ctl('pa', [this._hitBox(P, 0.07, 0.04, 0.05, -0.18, 0.01, 0.07)], {
      label: () => 'PA: phát thanh cho hành khách (K) — trấn an khi có sự cố',
      click: () => { this.act.key('k'); this._paT = 1.2; },
    });
    this._paT = 0;
    this.anim.push((dt) => { this._paT -= dt; paLamp.material.color.setHex(this._paT > 0 ? 0x44ff77 : 0x0a1a0a); });
    const pk = new THREE.Group(); pk.position.set(0.17, 0, 0.1); P.add(pk);
    const pkb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 20), M.dark); pkb.position.y = 0.006; pk.add(pkb);
    const pkh = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.022), new THREE.MeshStandardMaterial({ color: 0xc23b2a, roughness: 0.5 })); pkh.position.y = 0.025; pk.add(pkh);
    this._ctl('park', [this._hitBox(pk, 0.09, 0.05, 0.07, 0, 0.02, 0)], {
      label: () => `PHANH ĐỖ (PARK BRK): ${this.sys.sw.park ? 'ĐANG KÉO' : 'NHẢ'} — bấm để đổi`,
      click: () => { this.sys.toggle('park'); this._click(); this.flight.say(this.sys.sw.park ? 'Phanh đỗ: KÉO' : 'Phanh đỗ: NHẢ', 'info', 1.5); },
    });
    this.anim.push(() => { pk.rotation.y += ((this.sys.sw.park ? -Math.PI / 2 : 0) - pk.rotation.y) * 0.35; });
  }

  /** Bảng trần trên đầu: đèn ngoài, biển báo, APU, bơm dầu, ắc quy, gạt mưa. */
  _overhead() {
    const M = this.M, R = this.root;
    const O = new THREE.Group(); O.position.set(0, 0.5, -0.3); O.rotation.x = 1.1; R.add(O);
    const W = 0.92, H = 0.86;
    const body = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, H + 0.04, 0.06), M.panel); body.position.z = -0.03; O.add(body);
    const lab = canvasTex(920, 860);
    const X = (x) => 460 + x * 1000, Y = (y) => 430 - y * 1000;
    const g = lab.g;
    g.fillStyle = '#5e6872'; g.fillRect(0, 0, 920, 860);
    // Ô trang trí (hệ thống khác)
    g.strokeStyle = '#59626b'; g.lineWidth = 3;
    const area = (x0, y0, x1, y1, name) => { g.strokeRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)); g.fillStyle = '#e8eef3'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText(name, (X(x0) + X(x1)) / 2, Y(y1) + 22); };
    area(-0.44, -0.42, 0.0, -0.24, 'EXT LT');
    area(0.02, -0.42, 0.2, -0.24, 'SIGNS');
    area(0.22, -0.42, 0.44, -0.24, 'INT LT');
    area(-0.44, -0.2, -0.06, -0.02, 'APU');
    area(0.12, -0.2, 0.44, -0.02, 'WIPER');
    area(-0.44, 0.02, 0.44, 0.2, 'FUEL');
    area(-0.44, 0.24, 0.44, 0.42, 'ELEC');
    // Ô hệ thống tự động (vẽ)
    g.font = '600 13px sans-serif';
    const fake = (x, y, t) => { g.fillStyle = '#23282d'; g.fillRect(X(x) - 18, Y(y) - 14, 36, 28); g.fillStyle = '#6f7a85'; g.fillText(t, X(x), Y(y) + 30); };
    fake(-0.06, -0.11, 'APU BLEED'); fake(0.36, 0.11, 'X FEED'); fake(-0.36, 0.11, 'CTR TK');
    fake(0.3, 0.33, 'GEN 1'); fake(0.4, 0.33, 'GEN 2'); fake(-0.36, 0.33, 'EXT PWR');
    O.userData.labelX = X; O.userData.labelY = Y;
    lab.t.needsUpdate = true;
    const labMat = new THREE.MeshStandardMaterial({ map: lab.t, roughness: 0.8, emissive: 0xffffff, emissiveMap: lab.t, emissiveIntensity: 0 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), labMat); face.position.z = 0.0005; O.add(face);
    this.labelMats.push(labMat);
    const text = (x, y, t, size = 13) => { g.fillStyle = '#e8eef3'; g.font = `600 ${size}px sans-serif`; g.textAlign = 'center'; g.fillText(t, X(x), Y(y)); lab.t.needsUpdate = true; };

    // Công tắc gạt (đèn ngoài, biển báo)
    const toggle = (id, x, y, name, get, set, tip) => {
      const gr = new THREE.Group(); gr.position.set(x, y, 0); O.add(gr);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12), M.metal); base.rotation.x = Math.PI / 2; base.position.z = 0.003; gr.add(base);
      const lev = new THREE.Group(); lev.position.z = 0.004; gr.add(lev);
      const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.005, 0.026, 8), M.handle); bat.position.y = 0.013; lev.add(bat);
      lev.rotation.x = Math.PI / 2;
      text(x, y + 0.033, name);
      text(x, y - 0.042, 'ON  OFF'.replace('ON  OFF', 'ON ▴ ▾ OFF'), 10);
      this._ctl(id, [this._hitBox(gr, 0.045, 0.06, 0.04, 0, 0, 0.012)], {
        label: () => `${tip}: ${get() ? 'BẬT' : 'TẮT'} — bấm để gạt`,
        click: () => { set(); this._click(); },
      });
      this.anim.push(() => { const a = Math.PI / 2 + (get() ? -0.6 : 0.6); lev.rotation.x += (a - lev.rotation.x) * 0.45; });
    };
    const sw = this.sys.sw;
    const tg = (id) => () => this.sys.toggle(id);
    toggle('strobe', -0.38, -0.34, 'STROBE', () => sw.strobe, tg('strobe'), 'Đèn chớp STROBE');
    toggle('beacon', -0.29, -0.34, 'BEACON', () => sw.beacon, tg('beacon'), 'Đèn đỏ BEACON (báo nổ máy)');
    toggle('nav', -0.2, -0.34, 'NAV', () => sw.nav, tg('nav'), 'Đèn hàng hải NAV');
    toggle('land', -0.11, -0.34, 'LAND', () => sw.land, tg('land'), 'Đèn hạ cánh LAND');
    toggle('taxi', -0.035, -0.34, 'TAXI', () => sw.taxi, tg('taxi'), 'Đèn lăn TAXI');
    toggle('belt', 0.07, -0.34, 'SEAT BELTS', () => this.flight.belt, () => this.act.key('b'), 'Biển THẮT DÂY AN TOÀN (B)');
    toggle('noSmoke', 0.155, -0.34, 'NO SMOKE', () => sw.noSmoke, tg('noSmoke'), 'Biển CẤM HÚT THUỐC');
    toggle('dome', 0.28, -0.34, 'DOME', () => sw.dome, tg('dome'), 'Đèn trần buồng lái');
    toggle('wiper', 0.2, -0.13, 'WIPER', () => sw.wiper, tg('wiper'), 'Gạt mưa kính trước');
    // Núm độ sáng bảng
    {
      const gr = new THREE.Group(); gr.position.set(0.38, -0.34, 0); O.add(gr);
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 16), M.knob); k.rotation.x = Math.PI / 2; k.position.z = 0.01; gr.add(k);
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.012, 0.002), M.handle); mk.position.set(0, 0.008, 0.021); gr.add(mk);
      text(0.38, -0.3, 'INTEG LT');
      this._ctl('integ', [this._hitBox(gr, 0.045, 0.045, 0.04, 0, 0, 0.012)], {
        label: () => `Độ sáng đèn bảng: ${Math.round(sw.integ * 100)}% — bấm để đổi`,
        click: () => { this.sys.toggle('integ'); this._click(); },
        wheel: (d) => { sw.integ = Math.max(0.1, Math.min(1, sw.integ + d * 0.1)); },
      });
      this.anim.push(() => { gr.rotation.z = -(sw.integ - 0.5) * 3.5; });
    }
    // Nút bấm có chữ sáng (kiểu Airbus)
    const push = (id, x, y, name, top, bottom, act, tip) => {
      const gr = new THREE.Group(); gr.position.set(x, y, 0); O.add(gr);
      const lg = canvasTex(96, 80);
      const mats = [M.knob, M.knob, M.knob, M.knob, new THREE.MeshBasicMaterial({ map: lg.t, toneMapped: false }), M.knob];
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 0.016), mats); b.position.z = 0.008; gr.add(b);
      text(x, y + 0.04, name);
      this._ctl(id, [this._hitBox(gr, 0.055, 0.048, 0.03, 0, 0, 0.01)], {
        label: () => `${tip}: ${bottom()[0] || top()[0] || 'TẮT'} — bấm`,
        click: () => { act(); this._click(); b.position.z = 0.002; },
      });
      let last = '';
      this.anim.push(() => {
        b.position.z += (0.008 - b.position.z) * 0.3;
        const pw = this.sys.power, a = pw ? top() : ['', ''], c = pw ? bottom() : ['', ''];
        const key = a.join() + c.join() + pw;
        if (key === last) return; last = key;
        const g2 = lg.g; g2.fillStyle = '#0d0f11'; g2.fillRect(0, 0, 96, 80);
        g2.strokeStyle = '#2a2e33'; g2.lineWidth = 3; g2.strokeRect(2, 2, 92, 76);
        g2.textAlign = 'center'; g2.font = 'bold 22px sans-serif';
        if (a[0]) { g2.fillStyle = a[1]; g2.shadowColor = a[1]; g2.shadowBlur = 8; g2.fillText(a[0], 48, 32); }
        if (c[0]) { g2.fillStyle = c[1]; g2.shadowColor = c[1]; g2.shadowBlur = 8; g2.fillText(c[0], 48, 66); }
        g2.shadowBlur = 0;
        lg.t.needsUpdate = true;
      });
    };
    const WHITE = '#f4f8fb', BLUE = '#5fd0ff', GREEN = '#4dff7c', AMBER = '#ffb020';
    const ys = this.sys;
    push('apuMaster', -0.36, -0.12, 'MASTER SW', () => (ys.apuN > 0.02 && !ys.apuAvail && sw.apuMaster ? ['', ''] : ['', '']), () => (sw.apuMaster ? ['ON', BLUE] : ['', '']), () => this.sys.toggle('apuMaster'), 'APU MASTER');
    push('apuStart', -0.22, -0.12, 'START', () => (ys.apuAvail ? ['AVAIL', GREEN] : ['', '']), () => (sw.apuStart && !ys.apuAvail ? ['ON', BLUE] : ['', '']), () => this.sys.toggle('apuStart'), 'APU START');
    push('pump0', -0.12, 0.09, 'L TK PUMP 1', () => ['', ''], () => (sw.pump[0] ? ['', ''] : ['OFF', WHITE]), () => this.sys.toggle('pump0'), 'Bơm dầu trái');
    push('pump1', 0.12, 0.09, 'R TK PUMP 2', () => ['', ''], () => (sw.pump[1] ? ['', ''] : ['OFF', WHITE]), () => this.sys.toggle('pump1'), 'Bơm dầu phải');
    const bat = (i) => () => (sw['bat' + i] ? ['', ''] : ['OFF', WHITE]);
    const batTop = () => ['', ''];
    // Ắc quy luôn có chữ (không cần điện)
    const batPush = (id, x, i) => {
      push(id, x, 0.31, 'BAT ' + i, batTop, bat(i), () => this.sys.toggle(id), 'Ắc quy BAT ' + i);
    };
    batPush('bat1', -0.1, 1); batPush('bat2', 0.06, 2);
    text(0.0, 0.03, 'ENG 1 FEED          ENG 2 FEED', 11);
  }

  /** Cần lái: sidestick (phản lực) hoặc vô lăng (cánh quạt). Kéo bằng chuột để lái. */
  _sticks() {
    const M = this.M, R = this.root;
    const sticks = [];
    if (this.jet) {
      for (const sd of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(sd * 1.1, -0.57, -0.42); R.add(g);
        const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.03, 14), M.black); boot.position.y = 0.015; g.add(boot);
        const piv = new THREE.Group(); g.add(piv);
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.08, 10), M.black); sh.position.y = 0.05; piv.add(sh);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.05), M.dark); grip.position.set(0, 0.13, 0.01); grip.rotation.x = -0.2; piv.add(grip);
        const trig = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), new THREE.MeshStandardMaterial({ color: 0xc23b2a })); trig.position.set(sd * -0.02, 0.17, -0.01); piv.add(trig);
        sticks.push({ piv, cap: sd < 0 });
        if (sd < 0) this._ctl('stick', [this._hitBox(g, 0.09, 0.24, 0.1, 0, 0.11, 0)], { label: () => 'CẦN LÁI (sidestick): giữ chuột và kéo để lái — hoặc W/A/S/D', stick: true });
      }
    } else {
      for (const sd of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(sd * 0.52, -0.55, -0.55); R.add(g);
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.05), M.dark); col.position.set(0, -0.3, -0.05); col.rotation.x = 0.25; g.add(col);
        const piv = new THREE.Group(); g.add(piv);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12), M.black); hub.rotation.x = Math.PI / 2; piv.add(hub);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03), M.dark); piv.add(bar);
        for (const s2 of [-1, 1]) { const horn = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.035), M.black); horn.position.set(s2 * 0.15, 0.045, 0); piv.add(horn); }
        sticks.push({ piv, yoke: true });
        if (sd < 0) this._ctl('stick', [this._hitBox(g, 0.34, 0.16, 0.12, 0, 0.02, 0)], { label: () => 'VÔ LĂNG: giữ chuột và kéo để lái — hoặc W/A/S/D', stick: true });
      }
    }
    this.anim.push(() => {
      const c = this.act.ctl;
      for (const s of sticks) {
        if (s.yoke) { s.piv.rotation.z = -c.roll * 0.7; s.piv.position.z = c.pitch * 0.07; }
        else if (s.cap) { s.piv.rotation.x = c.pitch * 0.32; s.piv.rotation.z = -c.roll * 0.32; }
      }
    });
  }

  /** Kính trước có giọt mưa và cần gạt. */
  _windows() {
    const R = this.root;
    this.rainMat = new THREE.MeshBasicMaterial({ map: rainTexture(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const panes = [
      [[-0.8, -0.17, -1.02], [0, -0.17, -1.07], [0, 0.42, -0.87], [-0.74, 0.42, -0.84]],
      [[0, -0.17, -1.07], [0.8, -0.17, -1.02], [0.74, 0.42, -0.84], [0, 0.42, -0.87]],
    ];
    this.wipers = [];
    this.ashMat = new THREE.MeshBasicMaterial({ color: 0xa39a88, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); // kính bị tro núi lửa mài mờ
    for (const p of panes) {
      const m = quad(p, this.rainMat); m.renderOrder = 2; R.add(m);
      const a0 = quad(p, this.ashMat); a0.renderOrder = 1; R.add(a0);
      const a = new THREE.Vector3(...p[0]), b = new THREE.Vector3(...p[1]), d = new THREE.Vector3(...p[3]);
      const u = b.clone().sub(a).normalize(), v = d.clone().sub(a).normalize(), n = u.clone().cross(v).normalize();
      const base = new THREE.Group();
      base.matrixAutoUpdate = false;
      const piv = a.clone().lerp(b, 0.62).addScaledVector(n, 0.012).addScaledVector(v, 0.02);
      base.matrix.makeBasis(u, v, n).setPosition(piv);
      R.add(base);
      const arm = new THREE.Group(); base.add(arm);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.012), this.M.black); blade.position.x = -0.24; arm.add(blade);
      this.wipers.push(arm);
    }
  }

  _click() { if (this.act.sound && this.act.sound.click) this.act.sound.click(); }

  /** Tìm điều khiển dưới con trỏ (toạ độ NDC). Trả về { c, p } hoặc null. */
  pick(nx, ny) {
    this._raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
    const hits = this._raycaster.intersectObjects(this.pickables, false);
    if (!hits.length) return null;
    const h = hits[0], c = this.controls[h.object.userData.ctl];
    if (!c) return null;
    return { c, p: (c.obj || h.object.parent).worldToLocal(h.point.clone()) };
  }

  /** Vị trí (cục bộ buồng lái) của điều khiển, để đặt vòng nhắc. */
  _ctlPos(id) {
    const c = this.controls[id]; if (!c) return null;
    return c.meshes[0].getWorldPosition(new THREE.Vector3());
  }

  /** Điều khiển cần nhấn tiếp theo trong danh sách khởi động. */
  _nextCtl() {
    const st = this.sys.nextStep; if (!st || !this.sys.cold) return null;
    const sw = this.sys.sw;
    switch (st.id) {
      case 'bat': return sw.bat1 ? 'bat2' : 'bat1';
      case 'beacon': return 'beacon';
      case 'pump': return sw.pump[0] ? 'pump1' : 'pump0';
      case 'apu': return sw.apuMaster ? (sw.apuStart ? null : 'apuStart') : 'apuMaster';
      case 'mode': return 'mode';
      case 'eng1': return 'master0';
      case 'eng2': return 'master1';
      case 'lights': return sw.strobe ? 'land' : 'strobe';
      case 'park': return 'park';
      default: return null;
    }
  }

  /** Cập nhật hình. env: { sunLocal: Vector3, night, light, rain, warnRed, warnAmber, warnKey, t } */
  update(dt, env) {
    const t = env.t;
    this._warnList = env.warnList || []; this._warnRed = env.warnRed; this._warnAmber = env.warnAmber; this._warnKey = env.warnKey;
    // FCU theo trạng thái hiện tại khi chưa chỉnh tay
    const s = this.flight.sim;
    if (s.ap.on) { this.fcu.ias = s.ap.ias; this.fcu.hdg = s.ap.hdg; this.fcu.alt = s.ap.alt; }
    else if (!this.fcuTouched) { this.fcu.ias = Math.max(120, Math.round(s.ias / 5) * 5); this.fcu.hdg = Math.round(s.psi / DEG) * DEG; this.fcu.alt = Math.max(300 / UNITS.FT, Math.round(s.pos[1] * UNITS.FT / 100) * 100 / UNITS.FT); }
    for (const f of this.anim) f(dt, t);
    // Đèn
    const sw = this.sys.sw, pw = this.sys.power;
    const day = env.night ? 0 : env.light;
    this.hemi.intensity = env.night ? 0.15 : 1.1 + 0.9 * day;
    this.hemi.color.setHex(env.night ? 0x46598a : 0xd8e8ff);
    this.sun.position.copy(env.sunLocal).multiplyScalar(5);
    this.sun.intensity = env.night ? 0.08 : (0.6 + 1.2 * Math.max(0, -env.sunLocal.z * 0.7 + Math.abs(env.sunLocal.x) * 0.5)) * day;
    const integ = pw ? sw.integ : 0;
    this.flood.intensity = integ * (env.night ? 1.6 : 0.4);
    this.dome.intensity = sw.dome && pw ? (env.night ? 2.2 : 1.2) : 0;
    for (const m of this.labelMats) m.emissiveIntensity = integ * (env.night ? 0.55 : 0.08);
    // Mưa trên kính
    const wip = sw.wiper ? Math.sin(this.sys.wiperPhase * Math.PI) : 0;
    for (const w of this.wipers) w.rotation.z = sw.wiper ? -(0.1 + Math.abs(wip) * 2.6) : -0.1;
    const target = env.rain ? (sw.wiper ? 0.18 + 0.12 * (1 - Math.abs(wip)) : 0.85) : 0;
    this.rainMat.opacity += (target - this.rainMat.opacity) * Math.min(1, dt * (sw.wiper ? 6 : 0.5));
    this.rainMat.visible = this.rainMat.opacity > 0.01;
    this.ashMat.opacity = env.haze || 0; this.ashMat.color.setHex(env.night ? 0x2b2a28 : 0xa39a88); this.ashMat.visible = this.ashMat.opacity > 0.01;
    // Màn hình (~15 lần/giây)
    this.tScreen += dt;
    if (this.tScreen > 0.066) {
      this.tScreen = 0;
      for (const sc of this.screens) {
        if (!pw || (env.dark && sc !== this.isis)) { if (!sc.off) { sc.g.fillStyle = '#050607'; sc.g.fillRect(0, 0, sc.w, sc.h); sc.t.needsUpdate = true; sc.off = true; } continue; }
        sc.off = false;
        sc.draw(sc.g, sc.w, sc.h);
        sc.t.needsUpdate = true;
      }
    }
    // Vòng nhắc nút tiếp theo
    const nid = this._nextCtl();
    if (nid) {
      const p = this._ctlPos(nid);
      this.ring.position.copy(p);
      this.ring.scale.setScalar(0.085 * this.k * (1 + 0.15 * Math.sin(t * 6)));
      this.ring.visible = true;
    } else this.ring.visible = false;
  }

  /** Vẽ buồng lái sau cảnh chính. camera: máy quay thế giới; q: hướng máy bay. */
  render(renderer, camera, q) {
    const c = this.camera;
    c.quaternion.copy(q).invert().multiply(camera.quaternion);
    c.position.copy(this.eye);
    if (c.fov !== camera.fov || c.aspect !== camera.aspect) { c.fov = camera.fov; c.aspect = camera.aspect; c.updateProjectionMatrix(); }
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, c);
    renderer.autoClear = ac;
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
    });
  }

  // ---------- Vẽ các màn hình ----------
  _drawFCU(g, W, H) {
    const s = this.flight.sim, f = this.fcu;
    g.fillStyle = '#07090a'; g.fillRect(0, 0, W, H);
    g.font = 'bold 26px monospace'; g.textBaseline = 'middle'; g.fillStyle = '#ffb547'; g.textAlign = 'center';
    const X = (x) => W / 2 + x * W / 0.98;
    const hd = String(Math.round(((f.hdg / DEG) % 360 + 360) % 360)).padStart(3, '0');
    g.font = '600 12px sans-serif'; g.fillStyle = '#e8eef3';
    g.fillText('SPD', X(-0.38) - 62, H / 2); g.fillText('HDG', X(-0.17) - 62, H / 2); g.fillText('ALT', X(0.2) - 72, H / 2); g.fillText('V/S', X(0.38) - 58, H / 2);
    g.font = 'bold 26px monospace'; g.fillStyle = '#ffb547';
    g.fillText(String(Math.round(f.ias)), X(-0.38), H / 2 + 1);
    g.fillText(hd, X(-0.17), H / 2 + 1);
    g.fillText(String(Math.round(f.alt * UNITS.FT / 100) * 100).padStart(5, '0'), X(0.2), H / 2 + 1);
    const vs = Math.round(s.fpm / 100) * 100;
    g.fillText((vs >= 0 ? '+' : '−') + String(Math.abs(vs)).padStart(4, '0'), X(0.38), H / 2 + 1);
    g.font = 'bold 14px sans-serif'; g.fillStyle = s.ap.on ? '#4dff7c' : '#333';
    g.fillText('AP1', X(0.04), H / 2); g.fillStyle = s.ap.on && s.ap.at ? '#4dff7c' : '#333'; g.fillText('A/THR', X(-0.065), H / 2);
  }

  _drawEWD(g, W, H) {
    const s = this.flight.sim, sys = this.sys, sp = this.spec;
    g.fillStyle = '#050708'; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // Đồng hồ N1 (hoặc TQ với máy cánh quạt)
    s.engines.forEach((e, i) => {
      const four = s.engines.length > 2, cx = W * (four ? 0.14 + i * 0.24 : 0.27 + i * 0.36), cy = 78, r = four ? 32 : 50;
      const st = sys.eng[i];
      const v = st.state === 'run' ? 19 + 81 * e.n : st.n2 * 28;
      g.lineWidth = 4; g.strokeStyle = '#2a2f35';
      g.beginPath(); g.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
      g.strokeStyle = e.failed ? '#ffb020' : '#f4f8fb'; g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
      g.strokeStyle = '#ff3d3d'; g.beginPath(); g.arc(cx, cy, r, Math.PI * 2.08, Math.PI * 2.2); g.stroke();
      const a = Math.PI * 0.8 + Math.PI * 1.4 * Math.min(1.1, v / 100);
      g.strokeStyle = '#4dff7c'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95); g.stroke();
      const ta = Math.PI * 0.8 + Math.PI * 1.4 * (19 + 81 * this.act.ctl.throttle) / 100;
      g.fillStyle = '#5fd0ff'; g.beginPath(); g.arc(cx + Math.cos(ta) * (r + 6), cy + Math.sin(ta) * (r + 6), 3.5, 0, 7); g.fill();
      g.fillStyle = e.failed ? '#ffb020' : '#4dff7c'; g.font = 'bold 22px monospace';
      g.fillText(e.failed ? 'FAIL' : v.toFixed(1), cx, cy + 28);
      g.fillStyle = '#9fb0bf'; g.font = '600 12px sans-serif'; g.fillText(this.jet ? 'N1 %' : 'TQ %', cx, cy + 46);
      // EGT
      const egt = st.state === 'off' ? Math.round(20 + st.n2 * 300) : Math.round(380 + 420 * (st.state === 'run' ? e.n : st.n2));
      g.fillStyle = '#4dff7c'; g.font = 'bold 15px monospace'; g.fillText(egt + '°', cx, cy + 66);
    });
    g.fillStyle = '#9fb0bf'; g.font = '600 11px sans-serif'; g.fillText('EGT °C', W / 2, 144);
    // Nhiên liệu, cánh tà
    g.textAlign = 'left'; g.font = '600 13px sans-serif'; g.fillStyle = '#9fb0bf';
    g.fillText('FOB', 12, 176); g.fillStyle = '#4dff7c'; g.font = 'bold 16px monospace'; g.fillText(Math.round(s.fuel).toLocaleString('en-US') + ' KG', 48, 176);
    g.fillStyle = '#9fb0bf'; g.font = '600 13px sans-serif'; g.fillText('FLAP', W - 120, 176);
    g.fillStyle = '#4dff7c'; g.font = 'bold 16px monospace';
    const fl = Math.round(s.flap * 4) / 4;
    g.fillText(Math.abs(fl - Math.round(fl)) < 0.05 ? FLAP_NAMES[Math.round(fl)] : '…' + FLAP_NAMES[this.act.ctl.flaps], W - 76, 176);
    // Dòng nhắc
    g.strokeStyle = '#2a2f35'; g.lineWidth = 1; g.beginPath(); g.moveTo(8, 188); g.lineTo(W - 8, 188); g.stroke();
    const memo = sys.memo(this.flight, this.act.ctl);
    const warn = (this._warnList || []);
    const lines = [...warn.map(([t, c]) => [t, c === 'red' ? '#ff3d3d' : '#ffb020']), ...memo.map(([t, c]) => [t, c === 'red' ? '#ff3d3d' : c === 'amber' ? '#ffb020' : '#4dff7c'])];
    g.font = 'bold 14px monospace';
    lines.slice(0, 8).forEach(([t, c], i) => { g.fillStyle = c; g.fillText(t, i < 4 ? 12 : W / 2 + 6, 208 + (i % 4) * 22); });
    void sp;
  }

  _drawSD(g, W, H) {
    const s = this.flight.sim, sys = this.sys;
    g.fillStyle = '#050708'; g.fillRect(0, 0, W, H);
    const apuPage = !sys.allRunning || (sys.apuN > 0.02);
    g.textAlign = 'center'; g.fillStyle = '#f4f8fb'; g.font = 'bold 15px sans-serif';
    g.fillText(apuPage && !sys.allRunning ? 'ENGINE START' : 'ENGINE', W / 2, 20);
    g.strokeStyle = '#f4f8fb'; g.lineWidth = 1; g.beginPath(); g.moveTo(W / 2 - 50, 25); g.lineTo(W / 2 + 50, 25); g.stroke();
    // N2 cột
    sys.eng.forEach((e, i) => {
      const x = W * (sys.eng.length > 2 ? [0.1, 0.27, 0.73, 0.9][i] : 0.2 + i * 0.6), y0 = 40, h = 120;
      g.strokeStyle = '#2a2f35'; g.lineWidth = 2; g.strokeRect(x - 16, y0, 32, h);
      const v = Math.min(1, e.n2 / 1.0);
      g.fillStyle = e.state === 'run' ? '#4dff7c' : e.state === 'starting' ? '#5fd0ff' : '#555';
      g.fillRect(x - 14, y0 + h - v * h + 2, 28, Math.max(0, v * h - 4));
      g.fillStyle = '#4dff7c'; g.font = 'bold 15px monospace'; g.fillText((e.n2 * 100).toFixed(1), x, y0 + h + 20);
      g.fillStyle = e.state === 'run' ? '#4dff7c' : e.state === 'starting' ? '#5fd0ff' : e.state === 'wait' ? '#ffb020' : '#9fb0bf';
      g.font = 'bold 12px sans-serif'; g.fillText(e.state === 'run' ? 'RUN' : e.state === 'starting' ? 'START' : e.state === 'wait' ? 'WAIT' : 'OFF', x, y0 + h + 38);
    });
    g.fillStyle = '#9fb0bf'; g.font = '600 12px sans-serif'; g.fillText('N2 %', W / 2, 100);
    // APU
    g.fillStyle = '#9fb0bf'; g.fillText('APU N', W / 2, 140);
    g.fillStyle = sys.apuAvail ? '#4dff7c' : sys.apuN > 0.01 ? '#5fd0ff' : '#555'; g.font = 'bold 16px monospace';
    g.fillText(Math.round(sys.apuN * 100) + '%', W / 2, 160);
    if (sys.apuAvail) { g.fillStyle = '#4dff7c'; g.font = 'bold 13px sans-serif'; g.fillText('AVAIL', W / 2, 178); }
    // Dưới
    g.strokeStyle = '#2a2f35'; g.beginPath(); g.moveTo(8, H - 70); g.lineTo(W - 8, H - 70); g.stroke();
    g.textAlign = 'left'; g.font = '600 12px sans-serif'; g.fillStyle = '#9fb0bf';
    const kv = (x, y, k, v, col = '#4dff7c') => { g.fillStyle = '#9fb0bf'; g.font = '600 12px sans-serif'; g.fillText(k, x, y); g.fillStyle = col; g.font = 'bold 13px monospace'; g.fillText(v, x + 44, y); };
    kv(10, H - 48, 'GW', Math.round(s.mass / 100) / 10 + ' T');
    kv(10, H - 26, 'FU', Math.round(s.fuel0 - s.fuel) + ' KG');
    kv(W / 2 + 6, H - 48, 'BAT', this.sys.sw.bat1 || this.sys.sw.bat2 ? '28 V' : '0 V');
    kv(W / 2 + 6, H - 26, 'HYD', s.hydraulic ? '3000' : 'LO', s.hydraulic ? '#4dff7c' : '#ffb020');
  }

  _drawISIS(g, W, H) {
    const s = this.flight.sim;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(30, 20, W - 60, H - 40); g.clip();
    g.translate(W / 2, H / 2); g.rotate(-s.phi);
    const off = s.theta / DEG * 2.5;
    g.fillStyle = '#2f7fd6'; g.fillRect(-150, -300 + off, 300, 300);
    g.fillStyle = '#8a5a2b'; g.fillRect(-150, off, 300, 300);
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-150, off); g.lineTo(150, off); g.stroke();
    g.restore();
    g.strokeStyle = '#ffd54a'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 - 25, H / 2); g.lineTo(W / 2 - 8, H / 2); g.moveTo(W / 2 + 8, H / 2); g.lineTo(W / 2 + 25, H / 2); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 15px monospace'; g.textAlign = 'center';
    g.fillText(String(Math.round(s.ias)), 16, H / 2 + 5);
    g.save(); g.translate(W - 14, H / 2 + 5); g.font = 'bold 12px monospace'; g.fillText(String(Math.round(s.pos[1] * UNITS.FT / 10) * 10), 0, 0); g.restore();
  }
}
