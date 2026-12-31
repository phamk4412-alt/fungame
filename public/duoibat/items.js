// ĐUỔI BẮT — hình vật phẩm: biểu tượng trong thanh kho đồ, mô hình nằm trên map và hiệu ứng khi dùng.
import * as THREE from '../lachan/vendor/three.module.min.js';
import { Builder, solidMat, glow, GLOW } from './world.js';

const svg = (s) => `<svg viewBox="0 0 48 48" aria-hidden="true">${s}</svg>`;
/** Tên, cách dùng và biểu tượng của từng món. */
export const ITEMS = {
  saw: { name: 'Máy cưa', use: '', svg: svg('<path d="M20 19 42 5l3 4-21 17z" fill="#9aa3a8"/><path d="m21 17 22-14M25 27l21-15" stroke="#5c1712" stroke-width="2" stroke-dasharray="2.5 2"/><path d="M5 28 18 18l9 11-13 11z" fill="#e2601f"/><path d="M9 25 5 17l10-6 5 6M6 31l-3 9 9 3 3-4" fill="none" stroke="#d8d2c0" stroke-width="3" stroke-linejoin="round"/>') },
  bang: { name: 'Băng gạc', use: 'đứng yên 6 giây để lành một nhát', svg: svg('<path d="M20 12h22v24H20z" fill="#cfc7b2"/><ellipse cx="20" cy="24" rx="9" ry="12" fill="#efe8d6"/><ellipse cx="20" cy="24" rx="3" ry="4.5" fill="#8a8373"/><path d="M31 18v12M25.5 24h11" stroke="#b3261a" stroke-width="4.5"/>') },
  nuoc: { name: 'Nước tăng lực', use: 'chạy nhanh hơn 15% trong 10 giây', svg: svg('<path d="M15 9h18l2 4v26l-2 4H15l-2-4V13z" fill="#2f6f9f"/><path d="M15 9h18l2 4H13zM13 39h22l-2 4H15z" fill="#aeb8bc"/><path d="m27 15-9 12h6l-3 10 9-13h-6z" fill="#f2cf6a"/>') },
  phao: { name: 'Pháo', use: 'ném ra xa để đánh lạc hướng', svg: svg('<path d="M6 17h9v22H6zM19.5 17h9v22h-9zM33 17h9v22h-9z" fill="#b3261a"/><path d="M6 21h9M6 35h9M19.5 21h9M19.5 35h9M33 21h9M33 35h9" stroke="#f2cf6a" stroke-width="2.5"/><path d="M10.5 17c0-6 13.5-3 13.5-9M24 17V8M37.5 17c0-6-13.5-3-13.5-9" fill="none" stroke="#d8d2c0" stroke-width="2"/><circle cx="24" cy="6" r="3.5" fill="#ff8a35"/>') },
  thep: { name: 'Dây thép gai', use: 'đứng trước lối hẹp để căng bẫy', svg: svg('<g fill="none" stroke="#aeb8bc" stroke-width="3"><ellipse cx="24" cy="25" rx="17" ry="14"/><ellipse cx="24" cy="25" rx="11" ry="8.5"/></g><path d="m5 15 7 6m0-7-6 8M36 9l3 8m3-6-9 3M37 34l7 4m-1-6-4 8M9 34l3 7m-6-1 8-4M22 7l3 8m2-7-6 5M22 35l4 8m1-7-6 6" stroke="#d8d2c0" stroke-width="2"/>') },
  tro: { name: 'Tro', use: 'ném vào mặt sát nhân, mù 3 giây', svg: svg('<path d="M12 20c-9 14-4 23 12 23s21-9 12-23z" fill="#8a6f4a"/><path d="M12 20h24l4-7-8 2-4-6-5 5-6-5-2 6-7-2z" fill="#a98a5e"/><path d="M13 20h22" stroke="#5a452b" stroke-width="3"/><path d="M17 31h3M24 35h3M28 28h3M22 27h2" stroke="#d6d6d0" stroke-width="3" stroke-linecap="round"/>') },
};

const mat = solidMat();
const BUILD = {
  bang: (b) => b.cyl(0.13, 0.13, 0.2, 10, '#efe8d6', 0, 0, 0, 0, 0, 1.57).box(0.205, 0.05, 0.02, '#b3261a', 0, 0, 0.13).box(0.06, 0.16, 0.02, '#b3261a', 0, 0, 0.13),
  nuoc: (b) => b.cyl(0.08, 0.08, 0.26, 10, '#2f7fb8', 0, 0, 0).cyl(0.07, 0.08, 0.03, 10, '#c4cccf', 0, 0.145, 0).box(0.05, 0.14, 0.02, '#f2cf6a', 0, 0, 0.08),
  phao: (b) => { for (let i = 0; i < 5; i++) b.cyl(0.035, 0.035, 0.2, 6, '#c22f20', -0.16 + i * 0.08, 0, 0).cyl(0.037, 0.037, 0.03, 6, '#f2cf6a', -0.16 + i * 0.08, 0.06, 0); b.box(0.36, 0.015, 0.015, '#d8d2c0', 0, 0.12, 0); },
  thep: (b) => { for (let k = 0; k < 3; k++) { b.add(new THREE.TorusGeometry(0.17 - k * 0.012, 0.012, 4, 14), '#8b9498', 0, 0, (k - 1) * 0.035, 0, 0, k); for (let i = 0; i < 7; i++) { const a = i * 0.9 + k * 0.3; b.box(0.07, 0.01, 0.01, '#b9c1c4', Math.cos(a) * 0.17, Math.sin(a) * 0.17, (k - 1) * 0.035, 0, 0, a + 0.8); } } },
  tro: (b) => b.cyl(0.1, 0.15, 0.2, 7, '#8a6f4a', 0, 0, 0).cyl(0.13, 0.06, 0.08, 7, '#a98a5e', 0, 0.13, 0).cyl(0.105, 0.105, 0.03, 7, '#5a452b', 0, 0.09, 0),
};
const TINT = { thep: '#ff4a2a', bang: '#ffd9cf', nuoc: '#7cc4ff', phao: '#ff7a5a', tro: '#d8d2c0' };

/** Luồng khói đỏ của kỹ năng dò tìm: tuôn từ trước mặt sát nhân về hướng người gần nhất. */
export class ScentTrail {
  constructor(scene) {
    this.k = 0; this.a = 0; this.d = 30; this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g);
    this.far = new THREE.Color('#a8625a'); this.near = new THREE.Color('#7a0000');
    this.puffs = Array.from({ length: 70 }, (_, i) => {
      // depthTest tắt: đứng sát tường vẫn thấy hướng khói
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, transparent: true, depthWrite: false, depthTest: false, fog: false }));
      s.userData = { u: i / 70, w: Math.random() * 6.28, h: Math.random() }; this.g.add(s); return s;
    });
  }
  /** on: đang có mục tiêu; a, d: hướng và khoảng cách; range: bán kính dò. Càng gần khói càng đậm. */
  update(dt, t, on, x, z, a, d, range, y = 0) {
    if (on && this.k < 0.02) { this.a = a; this.d = d; }
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 5); this.g.visible = this.k > 0.02; if (!this.g.visible) return;
    if (on) { const e = Math.min(1, dt * 8); this.a += Math.atan2(Math.sin(a - this.a), Math.cos(a - this.a)) * e; this.d += (d - this.d) * e; }
    const near = Math.max(0, Math.min(1, 1 - this.d / range)), len = Math.max(0.6, Math.min(14, this.d) - 1.6), fx = -Math.sin(this.a), fz = -Math.cos(this.a);
    for (const s of this.puffs) {
      const q = s.userData, u = (q.u + t * 0.22) % 1, r = 1.6 + u * len, side = Math.sin(t * 1.7 + q.w + u * 5) * 0.28;
      s.position.set(x + fx * r + fz * side, 0.3 + q.h * 0.35 + u * 0.45 + Math.sin(t * 2 + q.w) * 0.1, z + fz * r - fx * side); s.position.y += y;
      s.scale.setScalar(0.5 + u * 0.7 + near * 0.25); s.material.rotation = q.w + t * 0.5;
      s.material.color.lerpColors(this.far, this.near, near); s.material.opacity = this.k * Math.sin(Math.min(1, u * 1.15) * Math.PI) * (0.16 + near * near * 0.6);
    }
  }
}

const WIRE_GLOW = new THREE.MeshBasicMaterial({ color: '#ff3a1c', transparent: true, opacity: 0.45, depthWrite: false, fog: false });
/** Dây bẫy đang căng trên map. Ai cũng thấy sợi thép mảnh; riêng sát nhân thấy thêm vệt đỏ để nhớ chỗ. */
export class TrapView {
  constructor(scene) {
    this.scene = scene; this.on = new Map(); this.list = [];
    // chỗ sẽ căng nếu bấm bây giờ: vệt dây và hai vạch đứng ở hai bề mặt, để nhìn thẳng cũng thấy
    this.ghost = new THREE.Group(); this.ghost.visible = false; scene.add(this.ghost);
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.025, 0.025), WIRE_GLOW); this.posts = [-1, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.5, 0.03), WIRE_GLOW)); this.ghost.add(this.bar, ...this.posts);
  }
  lay(m, w) { m.position.set((w.x0 + w.x1) / 2, w.y, (w.z0 + w.z1) / 2); m.rotation.y = Math.atan2(w.z0 - w.z1, w.x1 - w.x0); }
  sync(list) {
    this.list = list; const ids = new Set(list.map((w) => w.id));
    for (const id of [...this.on.keys()]) if (!ids.has(id)) this.cut(id);
    for (const w of list) if (!this.on.has(w.id)) {
      const L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), b = new Builder(), g = new THREE.Group();
      for (const s of [-1, 1]) b.cyl(0.007, 0.007, L, 4, '#8b9498', 0, s * 0.007, 0, 0, 0, Math.PI / 2).cyl(0.025, 0.025, 0.05, 6, '#4a4f52', s * (L / 2 - 0.02), 0, 0, 0, 0, Math.PI / 2);
      for (let x = -L / 2 + 0.1; x < L / 2 - 0.05; x += 0.13) b.box(0.012, 0.075, 0.008, '#aab3b6', x, 0, 0, 0.6, 0, 0.5).box(0.012, 0.075, 0.008, '#aab3b6', x + 0.01, 0, 0, -0.8, 0, -0.5);
      const glowLine = new THREE.Mesh(new THREE.BoxGeometry(L, 0.03, 0.03), WIRE_GLOW); g.add(b.mesh(mat), glowLine); g.userData.glow = glowLine; this.lay(g, w); this.scene.add(g); this.on.set(w.id, g);
    }
  }
  cut(id) { const g = this.on.get(id); if (!g) return; this.scene.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.on.delete(id); this.list = this.list.filter((w) => w.id !== id); }
  /** killer: mình là sát nhân; span: chỗ căng được ngay lúc này, hoặc null. */
  update(killer, span, t) {
    for (const g of this.on.values()) g.userData.glow.visible = killer;
    this.ghost.visible = !!span; if (!span) return;
    this.lay(this.ghost, span); const L = this.bar.scale.x = Math.hypot(span.x1 - span.x0, span.z1 - span.z0); this.posts.forEach((q, i) => q.position.set((i ? 1 : -1) * (L / 2 - 0.12), 0.25, 0)); WIRE_GLOW.opacity = 0.4 + 0.15 * Math.sin(t * 6);
  }
}

/** Vật phẩm nằm trên map và mọi hiệu ứng dùng đồ. */
export class ItemView {
  constructor(scene) { this.scene = scene; this.on = new Map(); this.fx = []; this.geo = {}; }

  /** Đồng bộ với danh sách máy chủ gửi. */
  sync(list) {
    const ids = new Set(list.map((i) => i.id));
    for (const [id, g] of this.on) if (!ids.has(id)) { this.scene.remove(g); this.on.delete(id); }
    for (const it of list) if (!this.on.has(it.id)) {
      if (!this.geo[it.kind]) { const b = new Builder(); BUILD[it.kind](b); this.geo[it.kind] = b.mesh(mat).geometry; }
      const g = new THREE.Group(), m = new THREE.Mesh(this.geo[it.kind], mat), h = glow(TINT[it.kind], 1.1, 0.42);
      m.scale.setScalar(1.35); g.add(m, h); g.position.set(it.x, (it.y || 0) + 0.45, it.z); g.userData.m = m; this.scene.add(g); this.on.set(it.id, g);
    }
  }

  puff(color, size, life, x, y, z, vx, vy, vz, grow = 0, additive = true) {
    const s = additive ? glow(color, size, 0.95) : new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: 0.8, depthWrite: false }));
    s.scale.setScalar(size); s.position.set(x, y, z); this.scene.add(s); this.fx.push({ s, t: 0, life, vx, vy, vz, grow, size, o: s.material.opacity });
    return s;
  }
  /** Nắm tro bay theo hướng a. */
  ash(x, y, z, a) {
    for (let i = 0; i < 26; i++) { const b = a + (Math.random() - 0.5) * 0.9, v = 3 + Math.random() * 5; this.puff('#a9a69e', 0.35, 0.9 + Math.random() * 0.6, x - Math.sin(a) * 0.4, y - 0.15, z - Math.cos(a) * 0.4, -Math.sin(b) * v, 0.4 + Math.random() * 1.2, -Math.cos(b) * v, 2.4, false); }
  }
  /** Bánh pháo bay từ tay tới chỗ rơi. */
  throwBang(e) { const T = 0.8, s = this.puff('#ff8a35', 0.5, T, e.x0, (e.y0 || 0) + 1.4, e.z0, (e.x - e.x0) / T, 4, (e.z - e.z0) / T); const f = this.fx[this.fx.length - 1]; f.g = 13; f.y0 = Math.min(e.y0 || 0, e.y || 0); return s; }
  /** Pháo nổ lách tách trong sec giây. */
  boom(x, z, sec, y = 0) { this.fx.push({ x, y, z, t: 0, life: sec, next: 0 }); }

  update(dt, t) {
    for (const g of this.on.values()) { g.userData.m.rotation.y = t * 1.3; g.userData.m.position.y = Math.sin(t * 2 + g.position.x) * 0.05; }
    for (const f of this.fx.slice()) {
      f.t += dt;
      if (!f.s) { if (f.t > f.next) { f.next = f.t + 0.05; const a = Math.random() * 6.28, r = Math.random() * 0.7; this.puff(Math.random() < 0.5 ? '#ffd27a' : '#ff6a32', 0.6 + Math.random() * 1.6, 0.13, f.x + Math.cos(a) * r, f.y + 0.2 + Math.random() * 0.7, f.z + Math.sin(a) * r, 0, 1, 0); if (Math.random() < 0.35) this.puff('#6d6f72', 0.8, 1.6, f.x, f.y + 0.5, f.z, Math.cos(a) * 0.5, 0.7, Math.sin(a) * 0.5, 1.4, false); } continue; }
      if (f.g) f.vy -= f.g * dt; f.s.position.x += f.vx * dt; f.s.position.y = Math.max((f.y0 || 0) + 0.1, f.s.position.y + f.vy * dt); f.s.position.z += f.vz * dt;
      if (f.grow) { f.s.scale.setScalar(f.size + f.grow * f.t); f.vx *= 1 - dt * 3; f.vz *= 1 - dt * 3; f.s.material.opacity = f.o * Math.max(0, 1 - f.t / f.life); }
    }
    this.fx = this.fx.filter((f) => { if (f.t < f.life) return true; if (f.s) { this.scene.remove(f.s); f.s.material.dispose(); } return false; });
  }
  /** Đặt mỗi loại vật liệu hiệu ứng một cái vào nhóm g để dịch shader trước. */
  warm(g) { g.add(glow('#fff', 1, 0.95), new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, transparent: true, opacity: 0.8, depthWrite: false }))); }
  clear() { this.sync([]); for (const f of this.fx) if (f.s) this.scene.remove(f.s); this.fx = []; }
}
