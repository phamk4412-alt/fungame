// ĐUỔI BẮT — dựng làng quê ban đêm bằng khối low-poly. Vật cản lấy từ map.js nên thấy gì là va đúng cái đó.
import * as THREE from '../lachan/vendor/three.module.min.js';

const MAP = window.DB_MAPS.lang;
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Gom nhiều khối tô màu thành một lưới duy nhất để vẽ nhanh. */
export class Builder {
  constructor() { this.pos = []; this.col = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, jitter = 0.05) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
    const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Color(), base = new THREE.Color(color);
    for (let i = 0; i < p.count; i += 3) {
      const k = 1 + (rnd() - 0.5) * 2 * jitter;
      c.copy(base).multiplyScalar(k);
      for (let j = 0; j < 3; j++) { v.fromBufferAttribute(p, i + j).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.col.push(c.r, c.g, c.b); }
    }
    return this;
  }
  box(w, h, d, color, x, y, z, rx, ry, rz, j) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz, j); }
  cyl(r0, r1, h, n, color, x, y, z, rx, ry, rz, j) { return this.add(new THREE.CylinderGeometry(r0, r1, h, n), color, x, y, z, rx, ry, rz, j); }
  quad(a, b, c, d, color, j = 0.05) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    return this.add(g, color, 0, 0, 0, 0, 0, 0, j);
  }
  tri(a, b, c, color, j) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
    return this.add(g, color, 0, 0, 0, 0, 0, 0, j);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
export const solidMat = () => new THREE.MeshLambertMaterial({ vertexColors: true });

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export const GLOW = glowTex();
export function glow(color, size, opacity = 0.7) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(size);
  return s;
}

const COL = {
  lime: '#a8946a', limeDark: '#7d6c4c', wood: '#5b3a24', woodDark: '#3c271a', tile: '#8a3f2b', tileDark: '#6b2f22',
  brick: '#7f4a35', moss: '#4a5a34', straw: '#b08a3e', strawDark: '#8d6b2c', leaf: '#3f6a35', leafDark: '#2b4c2a', bamboo: '#5f7a3a',
  trunk: '#4c3d2e', stone: '#6d716c', red: '#8f2f22', gold: '#c2963c', clay: '#7a4a30',
};

/** Mái dốc hai bên, đầu hồi xoè, có hàng ngói nhô. */
function gable(b, x, z, w, d, y, rise, over, curl = 0) {
  const x0 = x - w / 2 - over, x1 = x + w / 2 + over, z0 = z - d / 2 - over, z1 = z + d / 2 + over, top = y + rise, n = 6, m = Math.round(w / 0.8);
  const ye = (u, s) => y - 0.25 + curl * Math.pow(Math.abs(u * 2 - 1), 4) * s;
  for (const side of [0, 1]) for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    const u0 = i / m, u1 = (i + 1) / m, v0 = j / n, v1 = (j + 1) / n;
    const P = (u, v) => { const zz = side ? z1 + (z - z1) * v : z0 + (z - z0) * v; const sag = -0.35 * Math.sin(v * Math.PI) * (curl ? 1 : 0.35); return [x0 + (x1 - x0) * u, ye(u, 1 - v) + (top - ye(u, 1 - v)) * v + sag, zz]; };
    const col = (i + j) % 3 ? COL.tile : COL.tileDark;
    if (side) b.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), col, 0.16); else b.quad(P(u1, v0), P(u0, v0), P(u0, v1), P(u1, v1), col, 0.16);
  }
  b.box(w + over * 2 + 0.2, 0.22, 0.3, COL.tileDark, x, top + 0.04, z);
}

function buildHouse(b, roof, h) {
  const { x, z, w, d, front, side, h: H } = h, x0 = x - w / 2, x1 = x + w / 2, fz = front === 's' ? z + d / 2 : z - d / 2, s = front === 's' ? 1 : -1;
  const lintel = (cx, gw, y0) => b.box(gw, H - y0, 0.3, COL.lime, cx, (H + y0) / 2, fz);
  lintel(x, 2.2, 2.2); lintel(x - w * 0.32, 1.4, 2.05); lintel(x + w * 0.32, 1.4, 2.05);
  const sx = side === 'e' ? x1 : x0;
  b.box(0.3, H - 2.15, 1.6, COL.lime, sx, (H + 2.15) / 2, z);
  // khung gỗ cửa, song cửa sổ
  for (const dx of [-1.1, 1.1]) b.box(0.14, 2.2, 0.36, COL.wood, x + dx, 1.1, fz);
  b.box(2.4, 0.14, 0.36, COL.wood, x, 2.25, fz);
  for (const c of [-0.32, 0.32]) { for (let i = -2; i <= 2; i++) b.box(0.05, 1.05, 0.05, COL.woodDark, x + w * c + i * 0.27, 1.52, fz); }
  for (const dz of [-0.8, 0.8]) b.box(0.36, 2.15, 0.12, COL.wood, sx, 1.07, z + dz);
  // hồi nhà
  for (const xx of [x0 + 0.1, x1 - 0.1]) { b.tri([xx, H, z - d / 2], [xx, H, z + d / 2], [xx, H + 1.9, z], COL.limeDark); b.tri([xx, H, z + d / 2], [xx, H, z - d / 2], [xx, H + 1.9, z], COL.limeDark); }
  gable(roof, x, z, w, d, H, 2, 0.55);
  b.box(w, 0.16, 0.16, COL.woodDark, x, H, z);
  b.box(w + 0.8, 0.08, 1.3, COL.brick, x, 0.03, fz + s * 0.75);
  // phên cửa dựa cạnh
  b.box(0.9, 1.9, 0.07, COL.wood, x + 1.65, 0.95, fz + s * 0.22, 0, 0, 0.03);
}

function buildDinh(b, roof) {
  const y = 3.2;
  b.box(17.4, 0.1, 10.4, COL.brick, 0, 0.04, -20.1);
  gable(roof, 0, -20, 16, 9.4, y, 3.6, 1.2, 1.3);
  b.box(16, 0.3, 0.3, COL.woodDark, 0, y - 0.05, -15.6); b.box(16, 0.25, 0.25, COL.woodDark, 0, y, -20);
  for (const xx of [-7.95, 7.95]) { b.tri([xx, y, -24.5], [xx, y, -15.6], [xx, y + 3.4, -20], COL.woodDark); b.tri([xx, y, -15.6], [xx, y, -24.5], [xx, y + 3.4, -20], COL.woodDark); }
  for (const s of [-1, 1]) b.box(0.3, y - 2.2, 1.8, COL.red, s * 8, (y + 2.2) / 2, -19);
  // rồng nóc cách điệu: hai đầu đao cong
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(0.5, 0.18, 0.22, COL.gold, s * (8.6 + i * 0.32), y + 3.75 + i * i * 0.07, -20, 0, 0, s * (0.2 + i * 0.18));
  b.box(3, 0.7, 0.1, COL.red, 0, y - 0.55, -15.5); b.box(2.7, 0.45, 0.12, COL.gold, 0, y - 0.55, -15.47);
}

function leafBlob(b, x, y, z, r, color) { const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) * 0.62, p.getZ(i)); b.add(g, color, x, y, z, rnd(), rnd() * 6, 0, 0.18); }

function buildBanyan(b) {
  b.cyl(1.0, 1.6, 6, 9, COL.trunk, 0, 3, 0, 0, 0, 0, 0.15);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.2; b.cyl(0.16, 0.55, 2.4, 5, COL.trunk, Math.cos(a) * 1.25, 0.9, Math.sin(a) * 1.25, Math.sin(a) * 0.35, 0, -Math.cos(a) * -0.35, 0.15); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; b.cyl(0.22, 0.5, 4.4, 6, COL.trunk, Math.cos(a) * 1.7, 6.4, Math.sin(a) * 1.7, Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95, 0.15); }
  for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 1.2 + Math.sqrt(i) * 1.15; leafBlob(b, Math.cos(a) * r, 8.4 + rnd() * 2.2 - r * 0.22, Math.sin(a) * r, 1.6 + rnd() * 0.9, rnd() < 0.5 ? COL.leaf : COL.leafDark); }
  for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, r = 2 + rnd() * 3.4, h = 1.2 + rnd() * 2.6; b.cyl(0.02, 0.035, h, 3, COL.trunk, Math.cos(a) * r, 7.6 - h / 2, Math.sin(a) * r); }
  // khăn đỏ và bát hương dưới gốc
  b.cyl(1.52, 1.58, 0.35, 9, COL.red, 0, 1.7, 0); b.box(0.9, 0.5, 0.5, COL.stone, 0, 0.25, 1.85); b.cyl(0.14, 0.1, 0.2, 7, COL.gold, 0, 0.6, 1.85);
}

function groundColor(x, z) {
  if (x > 34) {
    if (MAP.trailDist(x, z) < 0.95 + Math.sin(x * 1.3 + z) * 0.25) return '#4b3f2f';
    const k = Math.sin(x * 0.5 + 2) + Math.cos(z * 0.6 + x * 0.2); return k > 0.7 ? '#334a2a' : k > -0.4 ? '#2c3a24' : '#3a3324';
  }
  const r = Math.hypot(x, z);
  if (r < 8.6 || (Math.abs(x) < 9 && z < -10 && z > -15)) return (Math.floor(x) + Math.floor(z)) % 2 ? '#5d4a3b' : '#54443a';
  const pond = Math.min(Math.hypot(x - 8, z - 22) - 4, Math.hypot(x - 12, z - 22) - 5, Math.hypot(x - 16, z - 22) - 4);
  if (pond < 0.9) return '#3a3a2a';
  const seg = (x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t); };
  const path = Math.min(seg(-28, -1.4, 28, -4), seg(0, 0, 1.5, 30), seg(-16, -11, -10, -4), seg(16, -12, 10, -4), seg(-17, 9, -8, 3), seg(17, 9, 8, 4), seg(-22, 14.5, 2, 15.5), seg(2, 15.5, 27, 15.5), seg(-10, -26, 26, -26));
  return path < 1.1 + Math.sin(x * 1.7 + z) * 0.25 ? '#5a4c38' : (Math.sin(x * 0.6) + Math.cos(z * 0.7) > 0.5 ? '#33462a' : '#2c3e27');
}
const isGrass = (x, z) => groundColor(x, z).match(/^#(33|2c|3a33)/) !== null;

export function buildSky(scene) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ float h = clamp(p.y,0.,1.); vec3 c = mix(vec3(.030,.052,.080), vec3(.008,.014,.034), pow(h,.55)); gl_FragColor = vec4(c,1.); }',
  }));
  scene.add(dome);
  const pts = [];
  for (let i = 0; i < 420; i++) { const a = rnd() * 6.28, y = 0.12 + rnd() * 0.88, r = Math.sqrt(1 - y * y); pts.push(Math.cos(a) * r * 140, y * 140, Math.sin(a) * r * 140); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#b9c6d8', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.6 })));
  const dir = V(-0.5, 0.62, 0.45).normalize();
  const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(7, 2), new THREE.MeshBasicMaterial({ color: '#efe6c6', fog: false })); moon.position.copy(dir).multiplyScalar(135); scene.add(moon);
  const halo = glow('#8fa6bd', 62, 0.35); halo.position.copy(dir).multiplyScalar(134); scene.add(halo);
  return { dome, moonDir: dir };
}

/** Chia một lưới rải nhiều bản sao thành từng ô vuông 26 m, để ô nào sau lưng thì khỏi vẽ. */
function tile(scene, im) {
  const cells = new Map(), m = new THREE.Matrix4();
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); const k = Math.floor(m.elements[12] / 26) + ',' + Math.floor(m.elements[14] / 26); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(m.clone()); }
  for (const list of cells.values()) {
    const c = new THREE.InstancedMesh(im.geometry, im.material, list.length); list.forEach((q, i) => c.setMatrixAt(i, q));
    c.castShadow = im.castShadow; c.receiveShadow = im.receiveShadow; c.computeBoundingSphere(); scene.add(c);
  }
  im.dispose();
}

/** Rừng: ba dáng cây lớn, vẽ gộp. Vị trí lấy từ map.js. */
function buildForest(scene, mat, solid) {
  const trees = MAP.circles.filter((c) => c.kind === 'tree'), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  for (let v = 0; v < 3; v++) {
    const b = new Builder(), H = [9, 11, 8][v], bark = ['#40352a', '#4a3f33', '#383126'][v];
    b.cyl(0.55, 1, H, 7, bark, 0, H / 2, 0, 0, 0, 0, 0.16);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + v; b.cyl(0.08, 0.45, 1.5, 4, bark, Math.cos(a) * 0.85, 0.45, Math.sin(a) * 0.85, Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5, 0.16); }
    const n = [6, 5, 7][v];
    for (let i = 0; i < n; i++) { const a = i * 2.4 + v, d = i ? 2.2 + rnd() * 1.6 : 0; leafBlob(b, Math.cos(a) * d, H - 0.6 + rnd() * 2 - d * 0.35, Math.sin(a) * d, 2 + rnd() * 1.1, [COL.leafDark, COL.leaf, '#24432a', '#35552c'][(i + v) % 4]); }
    for (let i = 0; i < 5; i++) { const a = rnd() * 6.28, d = 1.2 + rnd() * 1.8, L = 1.5 + rnd() * 3; b.cyl(0.03, 0.03, L, 3, COL.moss, Math.cos(a) * d, H - 1.2 - L / 2, Math.sin(a) * d); }
    const list = trees.filter((_, i) => i % 3 === v), im = new THREE.InstancedMesh(b.mesh(solid).geometry, solid, list.length);
    list.forEach((c, i) => { const s = 0.85 + (c.r - 0.3) * 0.9; q.setFromAxisAngle(up, c.x * 7 + c.z); im.setMatrixAt(i, m4.compose(V(c.x, 0, c.z), q, V(c.r * 1.15 + (s - c.r) * 0, s, c.r * 1.15))); });
    // tán phải rộng hơn gốc: thân co theo bán kính va chạm, tán giữ nguyên cỡ
    im.geometry = im.geometry.clone(); const p = im.geometry.attributes.position, y0 = H - 4.6;
    for (let i = 0; i < p.count; i++) { const k = p.getY(i) > y0 ? 1.75 : 1; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    im.geometry.computeVertexNormals(); im.castShadow = true; im.receiveShadow = true; tile(scene, im);
  }
  // dương xỉ, lá khô
  const f = new Builder(); for (let i = 0; i < 7; i++) { const a = i * 0.9, c = Math.cos(a), s = Math.sin(a); f.tri([c * 0.05, 0.05, s * 0.05], [c * 0.4 - s * 0.12, 0.42, s * 0.4 + c * 0.12], [c * 0.85, 0.16, s * 0.85], i % 2 ? '#3d6a36' : '#2f5530', 0.15); f.tri([c * 0.05, 0.05, s * 0.05], [c * 0.85, 0.16, s * 0.85], [c * 0.4 + s * 0.12, 0.42, s * 0.4 - c * 0.12], '#35602f', 0.15); }
  const N = 160, fi = new THREE.InstancedMesh(f.mesh(mat).geometry, mat, N); let c = 0;
  for (let i = 0; i < N * 4 && c < N; i++) { const x = 35 + rnd() * 60, z = (rnd() - 0.5) * 62; if (MAP.trailDist(x, z) < 1.2 || MAP.houses.some((h) => Math.abs(x - h.x) < h.w / 2 + 0.8 && Math.abs(z - h.z) < h.d / 2 + 0.8) || MAP.lockers.some((l) => Math.hypot(x - l.sx, z - l.sz) < 1.1)) continue; const s = 0.7 + rnd() * 0.9; q.setFromAxisAngle(up, rnd() * 6); fi.setMatrixAt(c++, m4.compose(V(x, 0, z), q, V(s, s, s))); }
  fi.count = c; fi.receiveShadow = true; tile(scene, fi);
}

/** Hình khối từng loại chỗ nấp, cửa quay về +z. */
function hideShape(kind, b, holes = true) {
  const hole = (w, h, z, tilt = 0) => { if (!holes) return; b.cyl(w, w * 1.05, 0.06, 9, '#090605', 0, h, z, 1.57 + tilt, 0, 0, 0); };
  if (kind === 'rom') { b.cyl(1.25, 1.55, 1.9, 10, COL.straw, 0, 0.95, 0, 0, 0, 0, 0.16); b.add(new THREE.ConeGeometry(1.6, 1.7, 10), COL.strawDark, 0, 2.7, 0, 0, 0.3, 0, 0.16); hole(0.58, 0.72, 1.43, -0.15); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; b.box(0.05, 0.4, 0.05, COL.strawDark, Math.cos(a) * 0.6, 0.72 + Math.sin(a) * 0.6, 1.5, 0.3, 0, a); } }
  if (kind === 'goc') { b.cyl(0.8, 1.15, 6, 9, '#4a3b2c', 0, 3, 0, 0, 0, 0, 0.18); for (let i = 0; i < 6; i++) { const a = i + 0.5; b.cyl(0.12, 0.5, 1.7, 5, '#4a3b2c', Math.cos(a) * 1.05, 0.5, Math.sin(a) * 1.05, Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5, 0.18); } b.cyl(0.1, 0.3, 2.2, 5, '#4a3b2c', 0.9, 5.2, 0, 0, 0, -0.9); b.cyl(0.08, 0.26, 1.8, 5, '#4a3b2c', -0.7, 5.6, 0.2, 0, 0, 0.8); hole(0.52, 0.95, 1.08, -0.06); hole(0.36, 1.45, 1.04, -0.06); leafBlob(b, 0, 6, 0, 0.8, COL.moss); }
  if (kind === 'bui') { for (let i = 0; i < 9; i++) { const a = i * 0.72, d = i < 8 ? 0.72 : 0; leafBlob(b, Math.cos(a) * d, 0.7 + (i % 3) * 0.32, Math.sin(a) * d - 0.1, 0.72, i % 2 ? COL.leaf : COL.leafDark); } hole(0.48, 0.62, 1.32, -0.1); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; b.tri([Math.cos(a) * 0.4, 0.62 + Math.sin(a) * 0.4, 1.38], [Math.cos(a + 0.4) * 0.8, 0.62 + Math.sin(a + 0.4) * 0.8, 1.3], [Math.cos(a - 0.4) * 0.8, 0.62 + Math.sin(a - 0.4) * 0.8, 1.3], COL.leaf, 0.2); } }
  if (kind === 'thung') { b.box(1.7, 0.95, 1.1, '#2f5c45', 0, 0.62, 0, 0, 0, 0, 0.1).box(1.78, 0.08, 1.18, '#244838', 0, 1.1, 0); for (const s of [-1, 1]) { b.box(0.84, 0.07, 1.16, '#1f3d30', s * 0.43, 1.3, -0.12, -0.24); b.box(0.1, 0.8, 0.06, '#244838', s * 0.6, 0.6, 0.56); b.cyl(0.11, 0.11, 0.1, 8, '#15181a', s * 0.7, 0.11, 0.35, 0, 0, 1.57); b.cyl(0.11, 0.11, 0.1, 8, '#15181a', s * 0.7, 0.11, -0.35, 0, 0, 1.57); } if (holes) b.box(1.5, 0.13, 0.05, '#060706', 0, 1.2, 0.56); }
  if (kind === 'bon') { b.cyl(1.08, 1.08, 1.9, 16, '#8f999f', 0, 1.25, 0, 0, 0, 0, 0.05); for (const y of [0.45, 0.9, 1.35, 1.8]) b.cyl(1.12, 1.12, 0.07, 16, '#a9b3b8', 0, y, 0); b.cyl(0.35, 1.05, 0.3, 16, '#7c868c', 0, 2.33, 0); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; b.box(0.12, 0.4, 0.12, '#4c4f50', Math.cos(a) * 0.8, 0.2, Math.sin(a) * 0.8); } if (holes) { b.box(0.85, 1.15, 0.06, '#060706', 0, 1.15, 1.07); b.box(0.85, 0.06, 0.6, '#7c868c', 0, 0.55, 1.35, 0.3); } }
  if (kind === 'hang') { const R = (r, x, y, z, c) => b.add(new THREE.DodecahedronGeometry(r, 0), c, x, y, z, x + 1, z * 2, y, 0.14); R(1.35, 0, 1.0, -0.45, COL.stone); R(0.85, -1.05, 0.6, 0.45, '#5f655f'); R(0.85, 1.05, 0.62, 0.4, '#666b64'); R(0.8, 0, 1.95, 0.35, '#5f655f'); b.box(1.5, 1.5, 0.3, '#2c2f2c', 0, 0.75, 0.75); hole(0.62, 0.78, 0.95); leafBlob(b, 0.2, 2.5, 0, 0.6, COL.moss); }
}

/** Mười chỗ nấp, mỗi chỗ có viền sáng; chỗ mình đang nấp thì ẩn đi để nhìn ra ngoài. */
export function buildHides(scene, mat, list) {
  const line = new THREE.MeshBasicMaterial({ color: '#ffb52e', side: THREE.BackSide, fog: false, toneMapped: false });
  return list.map((l) => {
    const g = new THREE.Group(); g.position.set(l.x, l.y, l.z); g.rotation.y = Math.atan2(l.dx, l.dz); // mặt trước +z
    const doors = [], b = new Builder(); let shell, out;
    if (l.kind === 'tu') {
      const tint = ['#6b4227', '#5d4632', '#6f3a2a', '#4d4a38'][l.i % 4];
      b.box(1.1, 0.12, 0.8, COL.woodDark, 0, 0.06, 0).box(1.2, 0.1, 0.88, COL.woodDark, 0, 2.08, 0).box(1.1, 2, 0.06, COL.woodDark, 0, 1.05, -0.37);
      for (const s of [-1, 1]) b.box(0.06, 2, 0.8, tint, s * 0.52, 1.05, 0);
      for (const s of [-1, 1]) {
        const d = new Builder(), cx = -s * 0.25;
        d.box(0.49, 1.9, 0.05, tint, cx, 0, 0);
        for (let i = 0; i < 5; i++) d.box(0.36, 0.035, 0.03, '#17100b', cx, 0.42 + i * 0.09, 0.02);
        d.box(0.36, 0.7, 0.03, COL.woodDark, cx, -0.4, 0.022).cyl(0.025, 0.025, 0.05, 6, COL.gold, -s * 0.44, 0, 0.05, 1.57);
        const m = d.mesh(mat); m.position.set(s * 0.5, 1.06, 0.38); g.add(m); m.userData.s = s; doors.push(m);
      }
      shell = b.mesh(mat); out = new THREE.Mesh(new THREE.BoxGeometry(1.27, 2.2, 0.94), line); out.position.y = 1.08;
    } else {
      hideShape(l.kind, b); shell = b.mesh(mat);
      const o = new Builder(); hideShape(l.kind, o, false); const geo = o.mesh(mat).geometry, h = { rom: 1.5, goc: 3, bui: 0.9, hang: 1.2, thung: 0.7, bon: 1.25 }[l.kind]; geo.translate(0, -h, 0);
      out = new THREE.Mesh(geo, line); out.position.y = h; const k = { rom: 1.06, goc: 1.1, bui: 1.08, hang: 1.07, thung: 1.08, bon: 1.07 }[l.kind]; out.scale.set(k, l.kind === 'goc' ? 1.02 : k, k);
    }
    const halo = glow('#ffd36a', 3.2, 0.3); halo.position.set(0, 1.1, 0.7); g.add(shell, out, halo); scene.add(g);
    return { g, doors, out, halo, shell, openT: 0 };
  });
}

/** Dựng toàn cảnh vào một nhóm riêng (root) để đổi bản đồ được. Trả về các phần cần cập nhật mỗi khung hình. */
export function buildVillage() {
  const scene = new THREE.Group(), fog = new THREE.FogExp2('#16212e', 0.021);
  const { dome, moonDir } = buildSky(scene);
  scene.add(new THREE.HemisphereLight('#86a3c4', '#4a4230', 1.9));
  const moon = new THREE.DirectionalLight('#b9d0ea', 2.5);
  moon.position.copy(moonDir).multiplyScalar(95); moon.castShadow = true;
  const sz = 1024; moon.shadow.mapSize.set(sz, sz); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05;
  moon.position.x += 32; moon.target.position.set(32, 0, 0); scene.add(moon.target);
  Object.assign(moon.shadow.camera, { left: -84, right: 84, top: 62, bottom: -62, near: 2, far: 190 });
  scene.add(moon);

  const mat = solidMat(), roofMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const b = new Builder(), roof = new Builder(), leaf = new Builder();

  // nền
  const gb = new Builder(), S = 1.25, E = 40;
  for (let x = -E; x < E + 64; x += S) for (let z = -E; z < E; z += S) {
    const y = (a, c) => (a < -33 || a > 97 || Math.abs(c) > 33 ? 0.25 * Math.sin(a * 1.3) * Math.cos(c) : 0);
    const c1 = groundColor(x + S * 0.3, z + S * 0.6), c2 = groundColor(x + S * 0.7, z + S * 0.3);
    gb.tri([x, y(x, z), z], [x, y(x, z + S), z + S], [x + S, y(x + S, z + S), z + S], c1, 0.09);
    gb.tri([x, y(x, z), z], [x + S, y(x + S, z + S), z + S], [x + S, y(x + S, z), z], c2, 0.09);
  }
  const ground = gb.mesh(mat); ground.castShadow = false; scene.add(ground);

  for (const o of MAP.boxes) {
    const { x, z, w, d, h, kind } = o;
    const B = (color, j) => b.box(w, h, d, color, x, h / 2, z, 0, 0, 0, j);
    if (kind === 'house') { B(COL.lime, 0.07); b.box(w + 0.03, 0.45, d + 0.03, COL.limeDark, x, 0.22, z); }
    else if (kind === 'dinh') { B(COL.red, 0.08); b.box(w + 0.05, 0.5, d + 0.05, COL.stone, x, 0.25, z); }
    else if (kind === 'barn') { const n = Math.ceil(Math.max(w, d) / 0.35); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5; b.box(w > d ? 0.3 : 0.1, h - rnd() * 0.2, w > d ? 0.1 : 0.3, i % 2 ? COL.wood : COL.trunk, x + (w > d ? t * w : 0), h / 2, z + (w > d ? 0 : t * d)); } }
    else if (kind === 'low') {
      B(COL.brick, 0.12); b.box(w + 0.12, 0.1, d + 0.12, COL.moss, x, h, z);
      const n = Math.floor(Math.max(w, d) / 0.9);
      for (let i = 0; i < n; i++) { const t = (i + rnd()) / n - 0.5; b.box(w > d ? 0.4 : 0.32, 0.14, w > d ? 0.32 : 0.4, rnd() < 0.5 ? '#94573d' : '#69392a', x + (w > d ? t * w : 0), 0.2 + rnd() * 1.05, z + (w > d ? 0 : t * d)); }
    }
    else if (kind === 'altar') { B(COL.red); b.box(w + 0.1, 0.07, d + 0.1, COL.gold, x, h, z); b.cyl(0.13, 0.09, 0.22, 7, COL.gold, x, h + 0.14, z); for (const s of [-1, 1]) b.cyl(0.04, 0.06, 0.4, 5, '#b9ab86', x + s * w * 0.35, h + 0.22, z); }
    else if (kind === 'bed') { b.box(w, 0.12, d, COL.wood, x, h, z); b.box(w - 0.15, 0.04, d - 0.15, '#a88f55', x, h + 0.08, z); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.12, h, 0.12, COL.woodDark, x + s * (w / 2 - 0.1), h / 2, z + t * (d / 2 - 0.1)); b.box(0.5, 0.12, 0.28, '#8b98a0', x - w / 2 + 0.4, h + 0.15, z); }
    else if (kind === 'screen') { B(COL.wood); for (let i = -1; i <= 1; i++) b.box(0.85, 1.5, d + 0.06, i ? COL.red : COL.gold, x + i * 0.95, 1.15, z); }
    else if (kind === 'table') { b.box(w, 0.08, d, COL.wood, x, h, z); for (const s of [-1, 1]) b.box(0.1, h, d * 0.8, COL.woodDark, x + s * w * 0.42, h / 2, z); b.cyl(0.22, 0.12, 0.1, 8, '#b9ab86', x - 0.3, h + 0.09, z); leafBlob(b, x - 0.3, h + 0.25, z, 0.17, '#97a044'); b.cyl(0.07, 0.06, 0.16, 6, '#5b7f9b', x + 0.4, h + 0.12, z); }
    else if (kind === 'bench') { b.box(w, 0.08, d * 0.6, COL.wood, x, h, z); for (const s of [-1, 1]) b.box(0.08, h, d * 0.5, COL.woodDark, x + s * w * 0.4, h / 2, z); }
    else if (kind === 'fence') { const lx = w > d, L = Math.max(w, d), n = Math.ceil(L / 0.28); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5; b.cyl(0.035, 0.04, h + rnd() * 0.25, 4, i % 3 ? COL.bamboo : '#8a8650', x + (lx ? t * w : 0), h / 2, z + (lx ? 0 : t * d), (rnd() - 0.5) * 0.12, 0, (rnd() - 0.5) * 0.12); } for (const y of [0.35, 0.95]) b.box(lx ? w : 0.06, 0.06, lx ? 0.06 : d, '#8a8650', x, y, z); }
    else if (kind === 'cart') { b.box(w, 0.1, d * 0.7, COL.wood, x, 0.75, z); for (const s of [-1, 1]) { b.box(w * 0.8, 0.3, 0.06, COL.woodDark, x, 0.95, z + s * d * 0.33); b.cyl(0.6, 0.6, 0.1, 12, COL.woodDark, x - 0.2, 0.6, z + s * d * 0.44, 1.57); b.box(1.6, 0.08, 0.08, COL.wood, x + w * 0.65, 0.62, z + s * d * 0.22, 0, 0, -0.14); } b.add(new THREE.IcosahedronGeometry(0.62, 1), COL.strawDark, x - 0.3, 0.6, z, 0, 0, 0, 0.15); b.box(w * 0.8, 0.12, d * 0.6, COL.straw, x, 1.08, z, 0, 0, 0, 0.12); }
    else if (kind === 'wood') { for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - (j > 2 ? 1 : 0); i++) b.cyl(0.14, 0.15, w, 6, (i + j) % 2 ? COL.wood : COL.trunk, x + (rnd() - 0.5) * 0.15, 0.16 + j * 0.28, z - d * 0.36 + i * 0.25 + (j > 2 ? 0.12 : 0), 0, 0, 1.57); }
    else if (kind === 'bricks') { for (let j = 0; j < 7; j++) b.box(w - j * 0.05 - (j > 4 ? 0.5 : 0), 0.14, d - j * 0.04, j % 2 ? COL.brick : '#94573d', x + (j > 4 ? 0.2 : 0), 0.08 + j * 0.155, z, 0, (rnd() - 0.5) * 0.06); }
    else if (kind === 'coop') { b.box(w, 0.9, d, COL.wood, x, 0.75, z); b.box(w * 0.7, 0.5, d + 0.04, '#17100b', x, 0.75, z); for (let i = -3; i <= 3; i++) b.box(0.05, 0.5, d + 0.08, COL.bamboo, x + i * 0.2, 0.75, z); b.box(w + 0.3, 0.12, d + 0.4, COL.strawDark, x, 1.32, z, 0.1); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.1, 0.4, 0.1, COL.woodDark, x + s * w * 0.42, 0.2, z + t * d * 0.4); }
    else if (kind === 'log') { const lx = w > d, L = Math.max(w, d); b.cyl(0.42, 0.5, L, 8, '#43372a', x, 0.45, z, lx ? 0 : 1.57, 0, lx ? 1.57 : 0, 0.18); for (let i = 0; i < 4; i++) { const t = (rnd() - 0.5) * L * 0.8; b.box(lx ? 0.9 : 0.5, 0.08, lx ? 0.5 : 0.9, COL.moss, x + (lx ? t : 0), 0.9, z + (lx ? 0 : t)); } b.cyl(0.07, 0.12, 1.1, 5, '#43372a', x + (lx ? L * 0.2 : 0.2), 1.1, z + (lx ? 0.1 : L * 0.2), 0.5, 0, 0.4); }
    else if (kind === 'ruinwall') { B(COL.stone, 0.14); b.box(w * 0.4, 0.4, d, COL.stone, x - w * 0.25, h + 0.2, z); b.box(w * 0.6, 0.08, d + 0.05, COL.moss, x + 0.4, h, z); }
    else if (kind === 'gate') { B(COL.lime); b.box(w + 0.3, 0.3, d + 0.3, COL.brick, x, h, z); b.box(w + 0.1, 0.5, d + 0.1, COL.stone, x, 0.25, z); }
    else if (kind === 'shrine') { B(COL.limeDark); b.box(1, 1.2, 0.1, '#1a1210', x, 1, z + d / 2 + 0.01); gable(roof, x, z, w, d, h, 0.9, 0.3, 0.5); b.cyl(0.05, 0.05, 0.3, 4, COL.red, x, 0.6, z + d / 2 + 0.15); }
    else if (kind === 'buffalo') {
      const c = '#3b3a3d'; b.box(1.0, 0.9, 1.9, c, x, 0.95, z, 0, 0, 0, 0.1); b.box(0.55, 0.55, 0.7, c, x, 1.15, z - 1.2, 0.25); for (const s of [-1, 1]) { b.cyl(0.02, 0.09, 0.75, 5, '#22201f', x + s * 0.45, 1.5, z - 1.05, 0.3, 0, -s * 1.15); for (const t of [-0.7, 0.7]) b.box(0.24, 0.6, 0.26, c, x + s * 0.32, 0.3, z + t); }
    }
  }
  // cổng làng đóng kín
  b.box(4, 3.3, 0.2, COL.woodDark, 0, 1.65, 31.5); for (let i = -3; i <= 3; i++) b.box(0.08, 3.3, 0.26, COL.wood, i * 0.6, 1.65, 31.45);
  b.box(6.6, 0.9, 1.1, COL.lime, 0, 4.4, 31.3); gable(roof, 0, 31.3, 6, 1.4, 5, 1, 0.5, 0.6);

  for (const h of MAP.houses) buildHouse(b, roof, h);
  buildDinh(b, roof); buildBanyan(b);
  // mái chuồng trâu
  roof.quad([24.6, 2.3, 1.7], [31.2, 2.3, 1.7], [31.2, 3.2, -5.3], [24.6, 3.2, -5.3], COL.strawDark, 0.1); b.box(5.2, 0.1, 0.1, COL.trunk, 28, 2.4, 0.9); for (const z of [-4.5, 1]) b.cyl(0.08, 0.09, 2.6, 5, COL.trunk, 25.4, 1.3, z);

  const banana = (x, z) => { for (let k = 0; k < 3; k++) { const a = k * 2.1 + x, px = x + Math.cos(a) * 0.35, pz = z + Math.sin(a) * 0.35, h = 1.9 + rnd() * 0.9; b.cyl(0.11, 0.17, h, 6, '#7d7a45', px, h / 2, pz); for (let i = 0; i < 6; i++) { const q = i / 6 * 6.28 + k, L1 = 1.25, dx = Math.cos(q), dz = Math.sin(q), n = [-dz * 0.27, dx * 0.27]; const p0 = [px, h, pz], m1 = [px + dx * L1 * 0.55, h + 0.5, pz + dz * L1 * 0.55], e = [px + dx * L1 * 1.25, h - 0.25, pz + dz * L1 * 1.25]; leaf.tri(p0, [m1[0] + n[0], m1[1], m1[2] + n[1]], [m1[0] - n[0], m1[1], m1[2] - n[1]], COL.leaf, 0.2); leaf.tri(e, [m1[0] - n[0], m1[1], m1[2] - n[1]], [m1[0] + n[0], m1[1], m1[2] + n[1]], COL.leaf, 0.2); } } };
  for (const c of MAP.circles) {
    const { x, z, r, h, kind } = c;
    if (kind === 'root') b.cyl(0.12, r, 7, 5, COL.trunk, x, 3.5, z, 0, 0, 0, 0.12);
    else if (kind === 'well') { b.cyl(r, r + 0.05, h, 12, COL.stone, x, h / 2, z, 0, 0, 0, 0.14); b.cyl(r - 0.22, r - 0.22, 0.03, 12, '#070a0d', x, h + 0.005, z); b.cyl(1.9, 2, 0.08, 12, COL.brick, x, 0.03, z); for (const s of [-1, 1]) b.cyl(0.06, 0.08, 2.2, 5, COL.trunk, x + s * 1.2, 1.1, z); b.cyl(0.05, 0.05, 2.6, 5, COL.trunk, x, 2.15, z, 0, 0, 1.57); b.cyl(0.18, 0.13, 0.28, 8, COL.wood, x + 0.7, h + 0.14, z); }
    else if (kind === 'column') { b.cyl(r, r, h, 9, COL.red, x, h / 2, z); b.cyl(r + 0.12, r + 0.16, 0.25, 9, COL.stone, x, 0.12, z); }
    else if (kind === 'drum') { b.cyl(0.62, 0.62, 1.2, 12, COL.red, x, 1, z, 0, 0, 1.57); for (const s of [-1, 1]) b.cyl(0.6, 0.6, 0.04, 12, '#b9a77c', x + s * 0.62, 1, z, 0, 0, 1.57); b.box(1.1, 0.4, 0.9, COL.woodDark, x, 0.2, z); }
    else if (kind === 'straw') { b.cyl(1.25, 1.55, 1.9, 10, COL.straw, x, 0.95, z, 0, 0, 0, 0.16); b.add(new THREE.ConeGeometry(1.55, 1.7, 10), COL.strawDark, x, 2.7, z, 0, 0.3, 0, 0.16); b.cyl(0.05, 0.05, 1, 4, COL.trunk, x, 3.7, z); for (let i = 0; i < 16; i++) b.box(0.03, 0.03, 0.7, COL.straw, x + (rnd() - 0.5) * 4, 0.04, z + (rnd() - 0.5) * 4, 0, rnd() * 6); }
    else if (kind === 'banana') banana(x, z);
    else if (kind === 'areca') { b.cyl(0.11, 0.17, h, 6, '#77725f', x, h / 2, z, 0, 0, 0, 0.12); for (let i = 0; i < 9; i++) { const q = i / 9 * 6.28, dx = Math.cos(q), dz = Math.sin(q); const p = [x, h, z], m = [x + dx, h + 0.55, z + dz], e = [x + dx * 2, h - 0.35, z + dz * 2]; leaf.tri(p, [m[0] - dz * 0.22, m[1], m[2] + dx * 0.22], [m[0] + dz * 0.22, m[1], m[2] - dx * 0.22], COL.leafDark, 0.2); leaf.tri(e, [m[0] + dz * 0.22, m[1], m[2] - dx * 0.22], [m[0] - dz * 0.22, m[1], m[2] + dx * 0.22], COL.leafDark, 0.2); } }
    else if (kind === 'rock') { for (let i = 0; i < 3; i++) { const a = i * 2.2 + x, q = i ? 0.55 : 1; b.add(new THREE.DodecahedronGeometry(r * (i ? 0.62 : 0.98), 0), i % 2 ? '#5f655f' : COL.stone, x + (i ? Math.cos(a) * r * 0.45 : 0), h * 0.42 * q, z + (i ? Math.sin(a) * r * 0.45 : 0), a, a * 2, 0, 0.14); } b.cyl(r * 0.8, r * 1.02, r * 0.85, 8, Math.round(x) % 2 ? '#5f655f' : COL.stone, x, r * 1.35 - r * 0.425, z, 0, x, 0, 0.12); b.cyl(r * 0.5, r * 0.55, 0.05, 8, COL.moss, x - r * 0.15, r * 1.35, z + r * 0.1, 0, z, 0, 0.12); }
    else if (kind === 'mound') { b.add(new THREE.ConeGeometry(r, h, 7), '#6b4a30', x, h / 2, z, 0, x, 0, 0.16); b.add(new THREE.ConeGeometry(r * 0.5, h * 0.7, 6), '#5d4029', x + r * 0.45, h * 0.3, z + 0.2, 0, 1, 0, 0.16); }
    else if (kind === 'ruin') { b.cyl(r * 0.8, r, h, 8, COL.stone, x, h / 2, z, 0, 0, 0, 0.16); b.cyl(r + 0.1, r + 0.1, 0.3, 8, '#5f655f', x, h * 0.86, z); b.cyl(r * 0.82, r * 0.9, 0.25, 8, COL.moss, x, h, z); }
    else if (kind === 'shrub') { leafBlob(leaf, x, 0.6, z, r, COL.leafDark); leafBlob(leaf, x + 0.3, 0.95, z - 0.2, r * 0.65, COL.leaf); }
    else if (kind === 'jar') { b.cyl(0.34, 0.5, 0.45, 10, COL.clay, x, 0.85, z); b.cyl(0.5, 0.32, 0.65, 10, COL.clay, x, 0.32, z); b.cyl(0.4, 0.4, 0.05, 10, COL.wood, x, 1.1, z); }
  }
  // bụi râm bụt, đá, bó củi rải rác cho đỡ trống
  for (let i = 0; i < 80; i++) { const a = rnd() * 6.28, r = 31.3; const edge = rnd() < 0.3; const x = edge ? (rnd() < 0.5 ? -r : 95.3) : 32 + (rnd() - 0.5) * 126, z = edge ? (rnd() - 0.5) * 62 : (rnd() < 0.5 ? -r : r); if (Math.abs(x) < 4 && z > 0) continue; leafBlob(leaf, x, 0.35, z, 0.6 + rnd() * 0.5, a < 3 ? COL.leafDark : COL.leaf); }

  scene.add(b.mesh(mat)); scene.add(roof.mesh(roofMat));
  const lm = leaf.mesh(roofMat); scene.add(lm);

  // luỹ tre quanh làng
  const culm = new Builder(); for (let i = 0; i < 5; i++) culm.cyl(0.05, 0.06, 1.75, 5, i % 2 ? COL.bamboo : '#6d8842', 0, 0.9 + i * 1.8, 0);
  for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, y = 3.5 + rnd() * 6; culm.tri([0, y, 0], [Math.cos(a) * 1.3, y + 0.3, Math.sin(a) * 1.3], [Math.cos(a + 0.4) * 1.1, y - 0.2, Math.sin(a + 0.4) * 1.1], rnd() < 0.5 ? COL.leaf : COL.leafDark, 0.2); }
  const n = 520, culmGeo = culm.mesh(roofMat).geometry, bam = new THREE.InstancedMesh(culmGeo, roofMat, n), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const side = i % 6, o = 32.35 + rnd() * 2.6, t = side < 4 ? 32 + (rnd() - 0.5) * 134 : (rnd() - 0.5) * 70; // 4 phần cạnh dài, 2 phần hai đầu
    let x = side < 4 ? t : side === 4 ? 64 + o : -o, z = side < 2 ? o : side < 4 ? -o : t;
    if (side < 2 && Math.abs(x) < 3.6) x += x < 0 ? -4 : 4;
    eu.set((rnd() - 0.5) * 0.24, rnd() * 6, (rnd() - 0.5) * 0.24); q4.setFromEuler(eu); const s = 0.8 + rnd() * 0.45;
    bam.setMatrixAt(i, m4.compose(V(x, 0, z), q4, V(s, s, s)));
  }
  bam.castShadow = false; tile(scene, bam);

  buildForest(scene, roofMat, mat);

  // cỏ
  const tuft = new Builder(); for (let i = 0; i < 4; i++) { const a = i * 1.6; tuft.tri([Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09], [-Math.sin(a) * 0.07, 0, Math.cos(a) * 0.07], [Math.cos(a) * 0.2, 0.34, Math.sin(a) * 0.2], i % 2 ? '#4a6a38' : '#3b5a30', 0.1); }
  const ng = 900, gi = new THREE.InstancedMesh(tuft.mesh(roofMat).geometry, roofMat, ng); let c = 0;
  for (let i = 0; i < ng * 4 && c < ng; i++) { const x = 32 + (rnd() - 0.5) * 128, z = (rnd() - 0.5) * 64; if (!isGrass(x, z) || (Math.abs(x) < 8.8 && z < -14.6 && z > -25)) continue; const p = MAP.collide(x, z, 0.1); if (Math.hypot(p[0] - x, p[1] - z) > 0.01 || MAP.houses.some((h) => Math.abs(x - h.x) < h.w / 2 && Math.abs(z - h.z) < h.d / 2)) continue; const s = 0.6 + rnd() * 0.9; q4.setFromEuler(eu.set(0, rnd() * 6, 0)); gi.setMatrixAt(c++, m4.compose(V(x, 0, z), q4, V(s, s, s))); }
  gi.count = c; gi.receiveShadow = true; tile(scene, gi);

  // nền nhà lát gạch tối
  const fl = new Builder(); for (const h of MAP.houses) fl.box(h.w - 0.2, 0.04, h.d - 0.2, '#4e382c', h.x, 0.02, h.z, 0, 0, 0, 0.12); fl.box(5.2, 0.05, 5.4, '#4d4226', 28, 0.02, -1.8); const fm = fl.mesh(mat); fm.castShadow = false; scene.add(fm);

  // ao sen
  const wmat = new THREE.MeshPhongMaterial({ color: '#0e2230', specular: '#9db4c8', shininess: 60, flatShading: true });
  MAP.ponds.forEach((o, i) => { const w = new THREE.Mesh(new THREE.CircleGeometry(o.r, 26), wmat); w.rotation.x = -Math.PI / 2; w.position.set(o.x, 0.03 + i * 0.002, o.z); scene.add(w); });
  const lotus = new Builder(); // hoa sen lẻ, không có lá để khỏi nhầm với lá nhảy được
  for (const [x, z] of [[7.6, 24.6], [9.6, 18.9], [14.9, 24.3], [16.8, 19.6], [13.2, 18.6]]) { lotus.cyl(0.015, 0.015, 0.5, 3, COL.leaf, x, 0.22, z); lotus.add(new THREE.IcosahedronGeometry(0.15, 0), '#c98a9c', x, 0.52, z); }
  const pads = MAP.pads.map((o, i) => {
    const b = new Builder(), cut = i * 2.1; b.add(new THREE.CylinderGeometry(o.r, o.r * 0.9, 0.06, 14, 1, false, cut, 5.85), i % 2 ? '#5c9458' : '#4c8450', 0, 0, 0, 0, 0, 0, 0.08);
    for (let k = 0; k < 5; k++) { const a = cut + 0.6 + k * 1.1; b.box(0.03, 0.012, o.r * 0.8, '#7fb26c', Math.sin(a) * o.r * 0.45, 0.034, Math.cos(a) * o.r * 0.45, 0, a, 0); }
    const m = b.mesh(mat); m.castShadow = false; m.position.set(o.x, 0.08, o.z); scene.add(m); return m;
  });
  scene.add(lotus.mesh(mat));

  // đèn dầu trong nhà
  const lamps = MAP.lampSpots.map(([x, y, z], i) => {
    const at = V(x, y - 0.25, z), g = glow('#ff9440', 1.5, 0.8); g.position.copy(at); scene.add(g);
    const h = new Builder(); h.cyl(0.09, 0.12, 0.2, 7, '#ffd08a', 0, 0, 0).cyl(0.16, 0.05, 0.08, 7, COL.woodDark, 0, 0.15, 0).cyl(0.01, 0.01, 0.6, 3, COL.woodDark, 0, 0.45, 0);
    const m = h.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); m.castShadow = m.receiveShadow = false; m.position.copy(at); scene.add(m);
    return { at, g, ph: i * 1.7, d: 0 };
  });
  // Mỗi đèn thật làm mọi điểm ảnh phải tính thêm một lần, nên chỉ có 3 đèn, luôn đặt ở 3 nhà gần người xem nhất
  const lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#ff9a48', 0, 11, 1.7); scene.add(l); return l; });
  // đom đóm
  const fp = []; for (let i = 0; i < 130; i++) fp.push(32 + (rnd() - 0.5) * 124, 0.5 + rnd() * 1.6, (rnd() - 0.5) * 60);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  const flies = new THREE.Points(fg, new THREE.PointsMaterial({ map: GLOW, color: '#c8e87a', size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(flies);

  const lockers = buildHides(scene, mat, MAP.lockers);
  return {
    root: scene, fog, lockers, moon,
    /** Góc máy quay sau màn hình chờ. */
    menu(cam, t, touch) { const a = -0.12 + Math.sin(t * 0.08) * 0.2; cam.position.set(Math.sin(a) * 13, 2.6, Math.cos(a) * 13); cam.lookAt(0, 3.2, -4); cam.rotateY(touch ? 0 : 0.32); },
    openLocker(i) { lockers[i].openT = 0.75; },
    /** Lá sen thứ i lún xuống: k từ 0 (nổi) tới 1 (chìm). */
    sinkPad(i, k) { pads[i].position.y = 0.08 - k * 0.13; pads[i].rotation.z = k * 0.12; },
    /** Viền sáng quanh chỗ nấp: người trốn thấy, sát nhân không. */
    highlight(on, t) { for (const k of lockers) { k.out.visible = k.halo.visible = on; k.halo.material.opacity = 0.2 + 0.1 * Math.sin(t * 2.6 + k.g.position.x); } },
    update(t, dt, cam) {
      dome.position.copy(cam.position);
      for (const o of lamps) { o.f = 1 + Math.sin(t * 9 + o.ph) * 0.05 + Math.sin(t * 23 + o.ph) * 0.05; o.g.material.opacity = 0.7 * o.f; o.d = Math.hypot(o.at.x - cam.position.x, o.at.z - cam.position.z); }
      lamps.sort((a, b) => a.d - b.d); // nhà thứ 3 sắp bị nhà thứ 4 thay thì đèn tối dần, không tắt phụt
      lights.forEach((l, i) => { const o = lamps[i]; l.position.copy(o.at); l.intensity = 9 * o.f * Math.max(0, Math.min(1, (lamps[3].d - o.d) / 4)); });
      flies.position.set(Math.sin(t * 0.3) * 0.8, Math.sin(t * 0.7) * 0.25, Math.cos(t * 0.23) * 0.8); flies.material.opacity = 0.55 + 0.35 * Math.sin(t * 1.7);
      for (const k of lockers) { k.openT = Math.max(0, k.openT - dt); const w = k.openT > 0 ? 1.5 : 0; for (const d of k.doors) d.rotation.y += (d.userData.s * w - d.rotation.y) * Math.min(1, dt * 12); k.shell.rotation.z = k.doors.length ? 0 : Math.sin(t * 38) * 0.02 * k.openT; }
    },
  };
}
