// ĐUỔI BẮT — nhân vật low-poly, sát nhân đeo mặt nạ giấy bồi, máy cưa.
import * as THREE from '../lachan/vendor/three.module.min.js';
import { Builder, solidMat, glow } from './world.js';

const mat = solidMat();
const XRAY = [new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, fog: false }), new THREE.MeshBasicMaterial({ color: '#ff2a18', transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, fog: false })];
const part = (fn, x, y, z) => { const b = new Builder(); fn(b); const m = b.mesh(mat); m.position.set(x, y, z); m.castShadow = false; return m; };

/** Máy cưa: thân cam, lam thép, xích. Lưỡi chỉ về -z. */
export function makeSaw() {
  const g = new THREE.Group();
  g.add(part((b) => {
    b.box(0.2, 0.2, 0.34, '#c9501c', 0, 0, 0).box(0.21, 0.07, 0.2, '#2a2a2c', 0, 0.12, 0.02).box(0.05, 0.05, 0.3, '#222', 0, 0.02, 0.3).box(0.05, 0.16, 0.05, '#222', 0, -0.02, 0.44).box(0.05, 0.05, 0.28, '#222', 0, -0.09, 0.3);
    b.box(0.3, 0.035, 0.035, '#222', 0, 0.22, -0.08).box(0.035, 0.2, 0.035, '#222', -0.14, 0.13, -0.08).box(0.035, 0.2, 0.035, '#222', 0.14, 0.13, -0.08).cyl(0.05, 0.05, 0.08, 8, '#555', 0.13, 0, 0.05, 0, 0, 1.57);
  }, 0, 0, 0));
  const bar = part((b) => {
    b.box(0.025, 0.12, 0.78, '#8d9398', 0, 0, -0.55).cyl(0.06, 0.06, 0.025, 10, '#8d9398', 0, 0, -0.94, 0, 0, 1.57);
    for (let i = 0; i < 15; i++) for (const s of [-1, 1]) b.box(0.035, 0.03, 0.03, i % 3 ? '#1c1c1e' : '#5c1712', 0, s * 0.07, -0.2 - i * 0.052);
    b.box(0.035, 0.12, 0.03, '#1c1c1e', 0, 0, -1.0);
  }, 0, 0, 0);
  g.add(bar); g.userData.bar = bar;
  return g;
}

function maskMesh() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#e8dcc2'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(190,60,40,.55)'; for (const x of [62, 194]) { g.beginPath(); g.arc(x, 150, 27, 0, 7); g.fill(); }
  g.fillStyle = '#120c0a'; for (const x of [84, 172]) { g.beginPath(); g.ellipse(x, 106, 21, 13, 0, 0, 7); g.fill(); }
  g.strokeStyle = '#120c0a'; g.lineWidth = 9; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 24, 76); g.quadraticCurveTo(128 + s * 52, 52, 128 + s * 76, 82); g.stroke(); }
  g.fillStyle = '#8c1c14'; g.beginPath(); g.moveTo(58, 172); g.quadraticCurveTo(128, 246, 198, 172); g.quadraticCurveTo(128, 200, 58, 172); g.fill();
  g.fillStyle = '#efe6cf'; for (let i = 0; i < 7; i++) g.fillRect(84 + i * 13, 187 + Math.sin(i / 6 * 3.14) * 10, 9, 10);
  g.fillStyle = 'rgba(110,15,10,.8)'; for (let i = 0; i < 26; i++) g.fillRect(Math.random() * 256, 170 + Math.random() * 86, 3 + Math.random() * 6, 5 + Math.random() * 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(0.2, 8, 6, Math.PI * 0.05, Math.PI * 0.9, Math.PI * 0.12, Math.PI * 0.76); // nửa trước, hướng +z
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.16, flatShading: true }));
  m.scale.set(0.95, 1.15, 0.8); m.rotation.y = Math.PI;
  return m;
}

function labelSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 56; const g = c.getContext('2d');
  g.font = '700 30px "Be Vietnam Pro", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(5,8,12,.85)';
  g.strokeText(text, 128, 28); g.fillStyle = color; g.fillText(text, 128, 28);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: true })); s.scale.set(1.5, 0.33, 1);
  return s;
}

/** Một nhân vật. Mặt hướng -z khi góc quay bằng 0, giống camera. */
export class Actor {
  constructor(name, color) {
    const g = this.g = new THREE.Group(); g.rotation.order = 'YXZ';
    const skin = '#c79468', pant = '#2b2a30';
    this.body = new THREE.Group(); g.add(this.body);
    this.torso = part((b) => { b.cyl(0.2, 0.26, 0.62, 7, color, 0, 0.3, 0, 0, 0, 0, 0.07).cyl(0.08, 0.1, 0.12, 6, skin, 0, 0.66, 0).box(0.03, 0.55, 0.02, '#1d1a18', 0, 0.3, -0.235); }, 0, 0.82, 0);
    this.head = new THREE.Group(); this.head.position.set(0, 1.62, 0);
    this.head.add(part((b) => { b.add(new THREE.IcosahedronGeometry(0.19, 1), skin, 0, 0, 0).box(0.05, 0.03, 0.02, '#15100e', -0.07, 0.02, -0.175).box(0.05, 0.03, 0.02, '#15100e', 0.07, 0.02, -0.175).box(0.04, 0.07, 0.04, skin, 0, -0.03, -0.19); b.add(new THREE.SphereGeometry(0.205, 8, 5, 0, 6.29, 0, 1.45), '#18130f', 0, 0.03, 0.025, 0.25); }, 0, 0, 0));
    const limb = (len, r, c1, c2, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); p.add(part((b) => { b.cyl(r, r * 0.85, len * 0.62, 6, c1, 0, -len * 0.31, 0).cyl(r * 0.8, r * 0.68, len * 0.42, 6, c2, 0, -len * 0.8, 0); if (len > 0.75) b.box(r * 1.7, 0.08, 0.26, '#1b1715', 0, -len - 0.01, -0.05); }, 0, 0, 0)); return p; };
    this.legs = [limb(0.82, 0.105, pant, pant, -0.12, 0.86), limb(0.82, 0.105, pant, pant, 0.12, 0.86)];
    this.arms = [limb(0.62, 0.07, color, skin, -0.28, 1.4), limb(0.62, 0.07, color, skin, 0.28, 1.4)];
    this.body.add(this.torso, this.head, ...this.legs, ...this.arms);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.4, 14), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.07; g.add(sh); this.shadow = sh;
    this.label = labelSprite(name, '#e9dfc7'); this.label.position.y = 2.15; g.add(this.label);
    this.phase = 0; this.killer = false; this.swing = 0; this.dead = 0; this.crouch = 0;
  }
  setKiller(on) {
    if (on === this.killer) return; this.killer = on;
    if (on && !this.kit) {
      this.kit = new THREE.Group(); const m = maskMesh(); m.position.set(0, -0.01, -0.045); this.kit.add(m); this.head.add(this.kit);
      this.eyes = [-0.075, 0.075].map((x) => { const e = glow('#ff3a1c', 0.12, 0.95); e.position.set(x, 0.04, -0.22); this.kit.add(e); return e; });
      this.apron = part((b) => { b.box(0.4, 0.75, 0.03, '#4a4436', 0, -0.02, -0.26).box(0.16, 0.2, 0.035, '#5c1712', 0.06, 0.05, -0.262).box(0.09, 0.3, 0.035, '#5c1712', -0.1, -0.15, -0.262); }, 0, 1.05, 0); this.body.add(this.apron);
      this.saw = makeSaw(); this.saw.position.set(0.1, 1.08, -0.42); this.saw.scale.setScalar(1.15); this.body.add(this.saw);
    }
    if (this.kit) this.kit.visible = this.apron.visible = this.saw.visible = on;
    this.label.visible = !on;
  }
  /** Lộ diện cuối trận: cả người sáng lên, nhìn xuyên tường. Người trốn màu vàng, sát nhân màu đỏ. */
  setReveal(on) {
    if (on && !this.xray) {
      const list = []; this.body.traverse((o) => { if (o.isMesh) list.push(o); });
      this.xray = list.map((o) => { const m = new THREE.Mesh(o.geometry, XRAY[0]); m.renderOrder = 5; o.add(m); return m; });
      this.halo = glow('#ffd35a', 2.6, 0.55); this.halo.material.depthTest = false; this.halo.material.fog = false; this.halo.position.y = 1; this.g.add(this.halo);
    }
    if (this.xray) { for (const m of this.xray) { m.visible = on; m.material = XRAY[this.killer ? 1 : 0]; } this.halo.visible = on; this.halo.material.color.set(this.killer ? '#ff2a18' : '#ffd35a'); }
  }
  /** speed: tốc độ mặt đất hiện tại, act: đang mở tủ. */
  update(dt, speed, pitch, crouch, act, t) {
    if (this.dead) { this.dead = Math.min(1, this.dead + dt * 1.8); const k = 1 - (1 - this.dead) ** 3; this.body.rotation.x = 1.5 * k; this.body.position.y = 0.14 * k; this.label.visible = false; return; }
    this.phase += dt * (2.2 + speed * 1.75); this.crouch += ((crouch ? 1 : 0) - this.crouch) * Math.min(1, dt * 10);
    const a = Math.min(1, speed / 4.5) * 0.95, s = Math.sin(this.phase), c = this.crouch;
    this.legs[0].rotation.x = s * a + c * 0.9; this.legs[1].rotation.x = -s * a + c * 0.9;
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.05 * a - c * 0.42; this.body.rotation.x = -a * 0.13 - c * 0.25;
    this.head.rotation.x = Math.max(-0.7, Math.min(0.7, pitch)) + c * 0.25;
    this.swing = Math.max(0, this.swing - dt * 2.2);
    if (this.killer) {
      const w = Math.sin(this.swing * Math.PI);
      this.arms[0].rotation.set(1.15 + w * 0.5, 0, 0.5); this.arms[1].rotation.set(1.05 + w * 0.5, 0, -0.35);
      this.saw.rotation.set(0.12 + w * 0.5 + Math.sin(t * 70) * 0.012, w * 1.1 - 0.15, w * 0.8); this.saw.position.y = 1.08 + w * 0.25 + Math.sin(t * 90) * 0.004;
    } else if (act === 3) { this.body.rotation.x = -0.6; this.arms[0].rotation.set(2, 0, -0.5); this.arms[1].rotation.set(1.8, 0, 0.5); this.legs[0].rotation.x = -0.5; } else if (act === 2) { this.arms[0].rotation.set(2.7 + s * 0.25, 0, -0.1); this.arms[1].rotation.set(2.7 - s * 0.25, 0, 0.1); } else { this.arms[0].rotation.set(act ? 1.5 : -s * a * 1.1 + a * 0.3, 0, -0.08); this.arms[1].rotation.set(act ? 1.5 : s * a * 1.1 + a * 0.3, 0, 0.08); }
  }
  dispose(scene) { scene.remove(this.g); this.g.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); this.label.material.map.dispose(); }
}
