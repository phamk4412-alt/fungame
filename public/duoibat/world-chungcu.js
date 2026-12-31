// ĐUỔI BẮT — dựng hình bản đồ "Chung cư". Vật cản, sàn, cầu thang lấy từ chungcu.js nên thấy gì là va đúng cái đó.
import * as THREE from '../lachan/vendor/three.module.min.js';
import { Builder, solidMat, glow, buildSky, buildHides } from './world.js';

const MAP = window.DB_MAPS.chungcu, H = MAP.storey, { BX, BZ } = MAP;
let seed = 29;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (list) => list[(rnd() * list.length) | 0];
const C = {
  ochre: '#a08a52', ochreDark: '#7c6a40', cream: '#a3a08c', green: '#54766a', ceil: '#84857b', concrete: '#74766f', concreteDark: '#55574f', tileA: '#7d6552', tileB: '#6c5646', roof: '#5f5a50', wood: '#5b3a24', woodDark: '#38261a',
  steel: '#8f999f', iron: '#2c3134', rust: '#6d3f28', cloth: ['#a34a3c', '#3f6480', '#b59b52', '#a9a598', '#5f7f5a', '#7c5a86'], leaf: '#3f6a35', leafDark: '#2b4c2a', trunk: '#4c3d2e',
};

function sign(text, w, h, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, c.width - 20, c.height - 20);
  let s = c.height * 0.62; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; do { g.font = `800 ${s}px "Be Vietnam Pro", sans-serif`; s -= 4; } while (g.measureText(text).width > c.width - 60);
  g.fillText(text, c.width / 2, c.height / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
}

function leaves(b, x, y, z, r, color) { const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, 0.65, 1); b.add(g, color, x, y, z, rnd(), rnd() * 6, 0, 0.18); }

/** Sàn lát gạch: từng ô một màu hơi khác nhau. */
function tiles(b, x0, x1, z0, z1, y, a, c, s = 1) {
  for (let x = x0; x < x1 - 1e-6; x += s) for (let z = z0; z < z1 - 1e-6; z += s) { const X = Math.min(x1, x + s), Z = Math.min(z1, z + s); b.quad([x, y, z], [x, y, Z], [X, y, Z], [X, y, z], (Math.round(x / s) + Math.round(z / s)) % 2 ? a : c, 0.09); }
}

/** Hình của từng loại đồ vật; (x, y, z) là tâm đáy, w × d × h đúng bằng khối va chạm. */
const PROPS = {
  sofa(b, x, y, z, w, d) { const c = pick(['#6b3b34', '#3f5560', '#5e5a3c']), lz = d > w, s = lz ? Math.sign(x - 0) || 1 : 1; b.box(w, 0.4, d, c, x, y + 0.25, z).box(lz ? 0.22 : w, 0.45, lz ? d : 0.22, c, lz ? x + s * (w / 2 - 0.11) : x, y + 0.55, lz ? z : z + (d / 2 - 0.11)); for (const t of [-1, 1]) b.box(lz ? w : 0.16, 0.2, lz ? 0.16 : d, c, lz ? x : x + t * (w / 2 - 0.08), y + 0.52, lz ? z + t * (d / 2 - 0.08) : z); },
  low(b, x, y, z, w, d) { b.box(w, 0.06, d, C.wood, x, y + 0.42, z).box(w * 0.8, 0.36, d * 0.8, C.woodDark, x, y + 0.2, z).cyl(0.06, 0.05, 0.12, 6, '#a9a598', x, y + 0.51, z); },
  tv(b, x, y, z, w, d) { b.box(w, 0.58, d, C.woodDark, x, y + 0.29, z); const lz = d > w; b.box(lz ? 0.4 : 0.7, 0.5, lz ? 0.7 : 0.4, '#1b1d20', x, y + 0.85, z); b.box(lz ? 0.42 : 0.56, 0.36, lz ? 0.56 : 0.42, '#36464c', x, y + 0.87, z); },
  bed(b, x, y, z, w, d, h) { const lz = d > w, c = pick(C.cloth); b.box(w, 0.3, d, C.wood, x, y + 0.15, z).box(w - 0.1, h - 0.32, d - 0.1, '#8d8878', x, y + 0.3 + (h - 0.32) / 2, z).box(lz ? w - 0.06 : w * 0.6, 0.05, lz ? d * 0.6 : d - 0.06, c, lz ? x : x + w * 0.18, y + h, lz ? z + d * 0.18 : z).box(lz ? w * 0.6 : 0.4, 0.12, lz ? 0.4 : d * 0.6, '#b9b4a2', lz ? x : x - w * 0.36, y + h + 0.05, lz ? z - d * 0.36 : z); },
  shelf(b, x, y, z, w, d, h) { const lz = d > w, n = 4; for (const s of [-1, 1]) b.box(lz ? w : 0.06, h, lz ? 0.06 : d, C.woodDark, lz ? x : x + s * (w / 2 - 0.03), y + h / 2, lz ? z + s * (d / 2 - 0.03) : z); b.box(lz ? 0.04 : w, h, lz ? d : 0.04, C.wood, x, y + h / 2, z); for (let i = 0; i <= n; i++) { b.box(w, 0.04, d, C.wood, x, y + 0.04 + i * (h - 0.06) / n, z); if (i < n) for (let k = 0; k < 5; k++) { const t = (k + 0.5) / 5 - 0.5, hh = 0.14 + rnd() * 0.16; b.box(lz ? w * 0.75 : 0.18, hh, lz ? 0.18 : d * 0.75, pick(C.cloth), lz ? x : x + t * (w - 0.2), y + 0.07 + i * (h - 0.06) / n + hh / 2, lz ? z + t * (d - 0.2) : z); } } },
  counter(b, x, y, z, w, d, h) { b.box(w, h - 0.06, d, '#6d6f68', x, y + h / 2 - 0.03, z).box(w + 0.06, 0.06, d + 0.06, '#3e4446', x, y + h - 0.03, z); const lz = d > w; b.box(0.3, 0.16, 0.3, C.steel, lz ? x : x + w * 0.25, y + h + 0.08, lz ? z + d * 0.25 : z).cyl(0.13, 0.1, 0.14, 8, '#2a2c2e', lz ? x : x - w * 0.25, y + h + 0.07, lz ? z - d * 0.25 : z); },
  fridge(b, x, y, z, w, d, h) { b.box(w, h, d, '#a5aaa6', x, y + h / 2, z).box(w + 0.02, 0.02, d + 0.02, '#5a5f5e', x, y + h * 0.68, z).box(0.03, 0.4, d + 0.08, '#4d5150', x + w * 0.35, y + h * 0.45, z); },
  dinner(b, x, y, z, w, d, h) { b.box(w, 0.06, d, '#7d5a38', x, y + h - 0.03, z); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.07, h, 0.07, C.woodDark, x + s * (w / 2 - 0.08), y + h / 2, z + t * (d / 2 - 0.08)); b.cyl(0.14, 0.09, 0.08, 8, '#b7b2a0', x - w * 0.2, y + h + 0.04, z).cyl(0.05, 0.05, 0.22, 6, '#3f6480', x + w * 0.2, y + h + 0.11, z); },
  desk(b, x, y, z, w, d, h) { b.box(w, 0.06, d, C.wood, x, y + h - 0.03, z).box(w * 0.92, h - 0.06, d * 0.3, C.woodDark, x, y + h / 2 - 0.03, z).box(0.3, 0.05, 0.22, '#a9a598', x, y + h + 0.03, z, 0, 0.4); },
  washer(b, x, y, z, w, d, h) { b.box(w, h, d, '#9da2a0', x, y + h / 2, z); for (const s of [-1, 1]) { b.cyl(0.27, 0.27, 0.03, 12, '#20272b', x, y + h * 0.48, z + s * (d / 2 + 0.01), 1.57); b.cyl(0.27, 0.27, 0.03, 12, '#20272b', x + s * (w / 2 + 0.01), y + h * 0.48, z, 0, 0, 1.57); } b.box(w * 0.9, 0.05, d * 0.9, '#6c7270', x, y + h, z); },
  altar(b, x, y, z, w, d, h) { b.box(w, h, d, '#6f241b', x, y + h / 2, z).box(w + 0.08, 0.06, d + 0.08, '#b08a3e', x, y + h, z).cyl(0.1, 0.07, 0.16, 7, '#b08a3e', x, y + h + 0.1, z).box(0.36, 0.46, 0.04, '#2a1d16', x, y + h + 0.3, z).box(0.28, 0.36, 0.05, '#8b8878', x, y + h + 0.3, z); for (const s of [-1, 1]) b.cyl(0.03, 0.04, 0.3, 5, '#a3271d', x + s * w * 0.35, y + h + 0.17, z); },
  mat(b, x, y, z, w, d, h) { b.box(w, 0.08, d, C.wood, x, y + h - 0.04, z).box(w * 0.94, 0.03, d * 0.94, '#8a7a42', x, y + h + 0.01, z).box(w * 0.9, h - 0.08, d * 0.86, C.woodDark, x, y + h / 2 - 0.04, z); },
  crate(b, x, y, z, w, d, h) { const c = pick(['#7a5f3d', '#6d5536', '#80694a']); b.box(w, h, d, c, x, y + h / 2, z, 0, 0, 0, 0.1); for (const s of [-1, 1]) { b.box(w + 0.03, 0.08, d + 0.03, '#4f3c26', x, y + (s > 0 ? h - 0.05 : 0.06), z); b.box(0.09, h, d + 0.04, '#4f3c26', x + s * (w / 2 - 0.05), y + h / 2, z); } },
  rubble(b, x, y, z, w, d, h) { for (let i = 0; i < 14; i++) b.box(0.25 + rnd() * 0.35, 0.16 + rnd() * 0.2, 0.2 + rnd() * 0.3, pick([C.concrete, '#7f4a35', C.concreteDark]), x + (rnd() - 0.5) * (w - 0.4), y + 0.1 + rnd() * (h - 0.25), z + (rnd() - 0.5) * (d - 0.3), rnd(), rnd() * 3, rnd()); b.box(w * 0.8, 0.1, d * 0.8, C.concrete, x, y + h - 0.06, z, 0, 0.1); },
  mail(b, x, y, z, w, d, h) { b.box(w, h, d, '#4f5f63', x, y + h / 2, z); for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) b.box(0.03, 0.2, 0.3, '#39484c', x + w / 2 + 0.01, y + 0.35 + i * 0.34, z - d / 2 + 0.24 + k * 0.38); },
  pillar(b, x, y, z, w, d, h) { b.box(w, h, d, C.cream, x, y + h / 2, z).box(w + 0.04, 1.25, d + 0.04, C.green, x, y + 0.62, z); },
  moto(b, x, y, z, w, d) { const c = pick(['#8c2c22', '#2d4b66', '#25282b', '#6d7072', '#7a6a2c']); for (const s of [-1, 1]) b.cyl(0.29, 0.29, 0.1, 12, '#141618', x, y + 0.29, z + s * d * 0.34, 0, 0, 1.57); b.box(0.26, 0.34, 0.85, c, x, y + 0.55, z + 0.1).box(0.24, 0.12, 0.75, '#17191b', x, y + 0.8, z + 0.18).box(0.34, 0.5, 0.12, c, x, y + 0.68, z - 0.5, 0.25).box(w, 0.05, 0.05, '#2c3134', x, y + 1, z - 0.48).box(0.16, 0.14, 0.12, '#c9c3a4', x, y + 0.95, z - 0.56); },
  cabinet(b, x, y, z, w, d, h) { b.box(w, h, d, '#6b7467', x, y + h / 2, z); for (let k = 0; k < 4; k++) { b.box(0.04, h * 0.85, d / 4 - 0.08, '#56604f', x - w / 2 - 0.01, y + h / 2, z - d / 2 + (k + 0.5) * d / 4); b.box(0.05, 0.05, 0.05, k % 2 ? '#c23a22' : '#4a9a4a', x - w / 2 - 0.04, y + h * 0.8, z - d / 2 + (k + 0.5) * d / 4); } b.box(0.05, 0.3, 0.3, '#c7a52c', x - w / 2 - 0.03, y + h * 0.55, z); },
  machine(b, x, y, z, w, d, h) { b.box(w, h * 0.85, d, '#4c5a4a', x, y + h * 0.42, z).box(w * 0.5, h * 0.2, d * 0.8, C.iron, x - w * 0.2, y + h * 0.9, z).cyl(0.07, 0.07, 0.6, 6, C.rust, x + w * 0.35, y + h, z); for (let i = 0; i < 6; i++) b.box(w * 0.5, 0.03, d + 0.03, '#2b332a', x + w * 0.15, y + 0.25 + i * 0.1, z); },
  plant(b, x, y, z) { b.cyl(0.3, 0.22, 0.45, 8, '#7a4a30', x, y + 0.22, z); for (let i = 0; i < 7; i++) { const a = i * 0.9; leaves(b, x + Math.cos(a) * 0.22, y + 0.8 + rnd() * 0.6, z + Math.sin(a) * 0.22, 0.24, i % 2 ? C.leaf : C.leafDark); } },
  tank(b, x, y, z, r) { b.cyl(r - 0.07, r - 0.07, 1.9, 16, C.steel, x, y + 1.25, z); for (const t of [0.45, 0.9, 1.35, 1.8]) b.cyl(r - 0.03, r - 0.03, 0.07, 16, '#a9b3b8', x, y + t, z); b.cyl(0.35, r - 0.1, 0.3, 16, '#7c868c', x, y + 2.33, z); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; b.box(0.12, 0.4, 0.12, '#4c4f50', x + Math.cos(a) * 0.8, y + 0.2, z + Math.sin(a) * 0.8); } },
  sheet(b, x, y, z, w, d, h) { for (const s of [-1, 1]) b.cyl(0.04, 0.05, 2, 5, C.iron, x + s * (w / 2 + 0.05), y + 1, z); b.box(w + 0.1, 0.02, 0.02, '#a9a598', x, y + 1.8, z); const n = Math.round(w / 1.15); for (let i = 0; i < n; i++) { const cw = w / n, L = 1.45 + rnd() * 0.2; b.box(cw - 0.03, L, 0.05, pick(C.cloth), x - w / 2 + (i + 0.5) * cw, y + 1.8 - L / 2, z + (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.06); } },
  ac(b, x, y, z, w, d, h) { b.box(w, h - 0.15, d, '#9c9f99', x, y + h / 2 + 0.05, z).cyl(0.34, 0.34, 0.03, 12, '#33393b', x, y + h, z); for (const s of [-1, 1]) { b.cyl(0.32, 0.32, 0.03, 12, '#33393b', x, y + h / 2, z + s * d / 2, 1.57); b.box(0.1, 0.16, d, C.iron, x + s * w * 0.4, y + 0.07, z); } },
  solar(b, x, y, z, w, d, h) { b.box(w, 0.06, d, '#1d2c4a', x, y + h - 0.05, z, 0.12); for (let i = -2; i <= 2; i++) b.box(0.03, 0.07, d, C.steel, x + i * w / 5, y + h - 0.045, z, 0.12); b.box(w * 0.9, h - 0.2, 0.08, C.iron, x, y + h / 2 - 0.1, z); for (const s of [-1, 1]) b.box(0.08, h - 0.12, d * 0.8, C.iron, x + s * w * 0.4, y + h / 2 - 0.06, z); },
  planter(b, x, y, z, w, d, h) { b.box(w, h - 0.05, d, C.concrete, x, y + h / 2 - 0.02, z).box(w - 0.2, 0.06, d - 0.2, '#3a2c20', x, y + h - 0.03, z); const n = Math.round(w / 0.7); for (let i = 0; i < n; i++) leaves(b, x - w / 2 + (i + 0.5) * w / n, y + h + 0.12, z + (rnd() - 0.5) * d * 0.4, 0.3 + rnd() * 0.12, i % 2 ? C.leaf : C.leafDark); },
  car(b, x, y, z, w, d) { const lx = w > d, L = Math.max(w, d), D = Math.min(w, d), c = pick(['#6e7376', '#7c2a22', '#2f4456']), P = (l, h, t, col, a, yy, s = 0) => b.box(lx ? l : t, h, lx ? t : l, col, x + (lx ? a : s), y + yy, z + (lx ? s : a)); P(L, 0.55, D, c, 0, 0.6); P(L * 0.55, 0.5, D * 0.88, '#1c2529', -L * 0.04, 1.08); P(L * 0.5, 0.07, D * 0.86, c, -L * 0.04, 1.36); for (const s of [-1, 1]) { P(0.06, 0.16, 0.35, '#c9c3a4', L / 2, 0.66, s * D * 0.32); P(0.06, 0.14, 0.35, '#7a1d14', -L / 2, 0.66, s * D * 0.32); for (const t of [-1, 1]) b.cyl(0.32, 0.32, 0.22, 10, '#121416', x + (lx ? t * L * 0.31 : s * D * 0.45), y + 0.32, z + (lx ? s * D * 0.45 : t * L * 0.31), lx ? 1.57 : 0, 0, lx ? 0 : 1.57); } },
  fountain(b, x, y, z, w, d, h) { b.box(w, h, d, C.concrete, x, y + h / 2, z).box(w - 0.4, 0.04, d - 0.4, '#16252c', x, y + h, z).cyl(0.16, 0.24, 1, 8, C.concrete, x, y + h + 0.3, z).cyl(0.55, 0.2, 0.2, 10, C.concrete, x, y + h + 0.85, z); },
  bench(b, x, y, z, w, d, h) { b.box(w, 0.1, d, C.concrete, x, y + h - 0.05, z); for (const s of [-1, 1]) b.box(0.2, h, d * 0.8, C.concreteDark, x + s * w * 0.36, y + h / 2, z); },
  booth(b, x, y, z, w, d, h) { b.box(w, 1.1, d, '#3f6480', x, y + 0.55, z).box(w - 0.1, 1.1, d - 0.1, '#1b2428', x, y + 1.6, z).box(w + 0.5, 0.14, d + 0.5, '#8f2f22', x, y + h - 0.05, z); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.12, 1.2, 0.12, '#a9a598', x + s * (w / 2 - 0.06), y + 1.65, z + t * (d / 2 - 0.06)); },
  slide(b, x, y, z, w, d, h) { b.box(w * 0.8, h, 0.9, '#b59b2f', x, y + h / 2, z - d / 2 + 0.45); const L = Math.hypot(d - 0.9, h); b.box(w * 0.8, 0.08, L, '#a33a2c', x, y + h / 2, z + 0.45, Math.atan2(h, d - 0.9)); for (const s of [-1, 1]) b.box(0.06, 0.25, L, '#7c2a22', x + s * w * 0.4, y + h / 2 + 0.1, z + 0.45, Math.atan2(h, d - 0.9)); },
  seesaw(b, x, y, z, w, d, h) { b.box(w, 0.08, 0.3, '#a33a2c', x, y + h - 0.06, z, 0, 0, 0.1).cyl(0.12, 0.2, h, 6, C.iron, x, y + h / 2 - 0.05, z); },
  sand(b, x, y, z, w, d, h) { b.box(w, h, d, C.concrete, x, y + h / 2 - 0.02, z).box(w - 0.3, 0.05, d - 0.3, '#8d7c55', x, y + h - 0.02, z); },
  lowwall(b, x, y, z, w, d, h) { b.box(w, h, d, '#7f4a35', x, y + h / 2, z, 0, 0, 0, 0.14).box(w + 0.12, 0.1, d + 0.12, C.concrete, x, y + h, z); },
  yardwall(b, x, y, z, w, d, h) { b.box(w, h, d, C.concrete, x, y + h / 2, z, 0, 0, 0, 0.1).box(w + 0.1, 0.12, d + 0.1, C.concreteDark, x, y + h, z).box(w + 0.02, 0.5, d + 0.02, '#4a5a34', x, y + 0.25, z); },
  tires(b, x, y, z, w, d, h) { for (let i = 0; i < 3; i++) for (let k = 0; k < 4 - (i % 2); k++) b.cyl(0.42, 0.42, 0.25, 12, '#181a1c', x - w / 2 + 0.45 + i * (w - 0.9) / 2, y + 0.14 + k * 0.26, z, 0, k, 0); },
  post(b, x, y, z, w, d, h) { b.box(w, h, d, C.ochre, x, y + h / 2, z).box(w + 0.2, 0.2, d + 0.2, C.ochreDark, x, y + h, z); },
  tree(b, x, y, z, r, d, h) { b.cyl(0.2, r, h * 0.6, 7, C.trunk, x, y + h * 0.3, z, 0, 0, 0, 0.15); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.5 + Math.sqrt(i) * 0.55; leaves(b, x + Math.cos(a) * q, y + h * 0.72 + rnd() * 1.4 - q * 0.3, z + Math.sin(a) * q, 1.05 + rnd() * 0.5, i % 2 ? C.leaf : C.leafDark); } },
  pole(b, x, y, z, r, d, h) { b.cyl(0.06, 0.1, h, 6, C.iron, x, y + h / 2, z).box(0.5, 0.08, 0.2, C.iron, x, y + h, z); },
};

/** Vách trong nhà: chân tường sơn xanh, phía trên quét vôi. */
function plaster(b, o) { b.box(o.w, o.h - Math.min(o.h, 1.25), o.d, C.cream, o.x, o.y0 + 1.25 + (o.h - 1.25) / 2, o.z, 0, 0, 0, 0.05).box(o.w + 0.02, 1.25, o.d + 0.02, C.green, o.x, o.y0 + 0.625, o.z, 0, 0, 0, 0.05); }

/** Mặt ngoài toà nhà quét vôi vàng, dán thêm vào tường ngoài. */
function facade(b, o, h, y0) {
  if (o.w > o.d && Math.abs(Math.abs(o.z) - BZ) < 0.05) b.box(o.w, h, 0.05, C.ochre, o.x, y0 + h / 2, o.z + Math.sign(o.z) * 0.125, 0, 0, 0, 0.09);
  if (o.d > o.w && Math.abs(Math.abs(o.x) - BX) < 0.05) b.box(0.05, h, o.d + 0.3, C.ochre, o.x + Math.sign(o.x) * 0.125, y0 + h / 2, o.z, 0, 0, 0, 0.09);
}

/** Dựng toàn cảnh vào một nhóm riêng (root). Trả về cùng dạng với buildVillage trong world.js. */
export function buildApartment() {
  const root = new THREE.Group(), fog = new THREE.FogExp2('#151d27', 0.02), mat = solidMat();
  const { dome, moonDir } = buildSky(root);
  root.add(new THREE.HemisphereLight('#8599b4', '#4b443c', 1.75));
  const moon = new THREE.DirectionalLight('#b9d0ea', 2.5); moon.position.copy(moonDir).multiplyScalar(70); moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05; Object.assign(moon.shadow.camera, { left: -44, right: 44, top: 40, bottom: -40, near: 2, far: 140 }); root.add(moon, moon.target);

  const shell = new Builder(), yard = new Builder(), inner = [0, 1, 2, 3].map(() => new Builder()); // inner[l]: đồ đạc và vách trong của tầng l, chỉ vẽ khi nhìn thấy được
  const levelOf = (o) => Math.min(3, Math.round(o.y0 / H)), inside = (o) => Math.abs(o.x) < BX + 0.2 && Math.abs(o.z) < BZ + 1.7;

  for (const o of [...MAP.boxes, ...MAP.circles]) {
    const { x, z, w, d, r, h, kind, y0 } = o, l = levelOf(o), house = inside(o), b = house ? inner[l] : yard;
    if (kind === 'edge' || kind === 'hide') continue;
    if (kind === 'wall' || kind === 'sill' || kind === 'bars') {
      const outer = Math.abs(Math.abs(z) - BZ) < 0.05 || Math.abs(Math.abs(x) - BX) < 0.05 || Math.abs(x) > 16.3, t = outer ? shell : inner[l];
      if (h > 1.3) plaster(t, o); else t.box(w, h, d, C.green, x, y0 + h / 2, z).box(w > d ? w : w + 0.16, 0.05, w > d ? d + 0.16 : d, C.concrete, x, y0 + h, z);
      facade(shell, o, h, y0);
    } else if (kind === 'under') shell.box(w, h, d, C.concreteDark, x, y0 + h / 2, z);
    else if (kind === 'hut') shell.box(w, h, d, C.concrete, x, y0 + h / 2, z, 0, 0, 0, 0.08);
    else if (kind === 'parapet') { shell.box(w, h, d, C.ochreDark, x, y0 + h / 2, z, 0, 0, 0, 0.08).box(w > d ? w : 0.34, 0.08, w > d ? 0.34 : d, C.concrete, x, y0 + h, z); }
    else if (kind === 'rail' || kind === 'balcony' || kind === 'cage') {
      const lx = w > d, L = Math.max(w, d), n = Math.round(L / (kind === 'cage' ? 0.22 : 0.2));
      for (let i = 0; i <= n; i++) { const t = (i / n - 0.5) * L; shell.box(0.03, h, 0.03, C.iron, x + (lx ? t : 0), y0 + h / 2, z + (lx ? 0 : t)); }
      for (const y of kind === 'cage' ? [0.05, 1, 2, h] : [0.1, h]) shell.box(lx ? L : 0.07, 0.06, lx ? 0.07 : L, kind === 'cage' ? C.iron : C.rust, x, y0 + y, z);
    } else if (PROPS[kind]) PROPS[kind](b, x, y0, z, r || w, d, h);
    else b.box(w || r * 2, h, d || r * 2, C.concrete, x, y0 + h / 2, z);
  }
  // cửa sổ, cửa ra vào: phần tường phía trên, khung và song sắt
  for (const o of MAP.decor) {
    const lx = o.axis === 'x', x = lx ? o.c : o.fixed, z = lx ? o.fixed : o.c, top = 2.2, l = Math.round(o.y0 / H), outer = lx ? Math.abs(Math.abs(o.fixed) - BZ) < 0.05 : Math.abs(o.fixed) > 16.3, t = outer || Math.abs(x) > 16.3 ? shell : inner[l];
    const B = (len, h, th, c, a, y, off = 0) => t.box(lx ? len : th, h, lx ? th : len, c, x + (lx ? a : off), o.y0 + y, z + (lx ? off : a));
    B(o.w, 3 - top, 0.2, C.cream, 0, (3 + top) / 2); facade(shell, lx ? { x, z, w: o.w, d: 0.1 } : { x, z, w: 0.1, d: o.w }, 3 - top, o.y0 + top);
    for (const s of [-1, 1]) B(0.08, top - o.sill, 0.26, C.woodDark, s * (o.w / 2 - 0.04), (top + o.sill) / 2); B(o.w, 0.08, 0.26, C.woodDark, 0, top - 0.04);
    if (o.bars) { const n = Math.round(o.w / 0.16); for (let i = 1; i < n; i++) B(0.03, top - o.sill, 0.03, C.iron, (i / n - 0.5) * o.w, (top + o.sill) / 2); }
    else if (!o.sill && o.w < 1.6 && Math.abs(x) < 16.3) B(0.95, 2.1, 0.05, pick(['#4d6a72', '#6b4227', '#5d6b48']), o.w / 2 + 0.52, 1.05, (lx ? Math.sign(o.fixed) || 1 : 1) * 0.15); // cánh cửa mở áp vào tường
  }
  // ống nước dọc trần, giấy dán và vết ố trên tường hành lang
  for (let l = 0; l < 3; l++) {
    const y = l * H, t = inner[l]; for (const z of [-0.95, 0.98]) t.cyl(0.05, 0.05, 33, 6, C.rust, 0, y + 2.85, z, 0, 0, 1.57); t.box(33, 0.03, 0.05, '#23272a', 0, y + 2.7, -1.07);
    for (let i = 0; i < 46; i++) {
      const s = rnd() < 0.5 ? 1 : -1, x = -16 + rnd() * 32, k = rnd(), w = k < 0.4 ? 0.3 + rnd() * 0.2 : 0.2 + rnd() * 0.5, h = k < 0.4 ? 0.4 : 0.3 + rnd() * 1.1, yy = k < 0.4 ? 1.5 + rnd() * 0.3 : 2.7 - h / 2, z = s * 1.096;
      if (MAP.collide(x - w / 2, z, 0.02, y)[1] === z || MAP.collide(x + w / 2, z, 0.02, y)[1] === z) continue; // chỗ này là cửa
      t.box(w, h, 0.012, k < 0.4 ? pick(['#b7b2a0', '#8f4a3a', '#4f6b7c', '#a8924a']) : '#7f7c69', x, y + yy, z);
    }
  }
  // sàn, trần
  for (const s of MAP.slabs) {
    shell.box(s.w, 0.19, s.d, s.roof ? C.concreteDark : C.ceil, s.x, s.y - 0.105, s.z, 0, 0, 0, 0.03);
    const roof = s.y > 3 * H - 0.1; tiles(shell, s.x - s.w / 2, s.x + s.w / 2, s.z - s.d / 2, s.z + s.d / 2, s.y, roof ? C.roof : C.tileA, roof ? '#67625a' : C.tileB, roof ? 2 : 1);
  }
  for (const l of [1, 2, 3]) for (const s of [1, -1]) { shell.box(BX * 2 + 0.3, 0.22, 0.12, C.ochreDark, 0, l * H - 0.1, s * (BZ + 0.16)); shell.box(0.12, 0.22, BZ * 2 + 0.4, C.ochreDark, s * (BX + 0.16), l * H - 0.1, 0); }
  // bậc thang
  for (const r of MAP.ramps) for (let i = 0; i < 16; i++) { const k = (i + 0.5) / 16, x = r.dir > 0 ? r.x0 + k * 5 : r.x1 - k * 5; shell.box(5 / 16 + 0.01, 0.4, r.z1 - r.z0, i % 2 ? '#80827a' : '#75776f', x, r.y0 + (i + 0.6) * H / 16 - 0.2, (r.z0 + r.z1) / 2, 0, 0, 0, 0.04); }

  // mặt đất: trong nhà lát gạch, sân xi măng nứt, mép tường có cỏ
  tiles(shell, -BX, BX, -BZ, BZ, 0.02, C.tileA, C.tileB, 1);
  const gb = new Builder(), S = 1.4;
  for (let x = -40; x < 40; x += S) for (let z = -32; z < 34; z += S) {
    const edge = Math.min(x + 32, 32 - x, z + 22, 24 - z), lane = Math.abs(x) < 3 && z > 8, back = z < -8, c = edge < 1.6 ? pick(['#33462a', '#2c3e27', '#3a3a2a']) : lane ? '#4a4c4b' : back ? pick(['#40413d', '#474842']) : pick(['#565750', '#5d5e56', '#51524b']);
    gb.quad([x, 0, z], [x, 0, z + S], [x + S, 0, z + S], [x + S, 0, z], c, 0.08);
  }
  const ground = gb.mesh(mat); ground.castShadow = false; root.add(ground);

  // tường rào quanh khu, cổng sắt
  const { X0, X1, Z0, Z1 } = MAP;
  const fence = (x, z, w, d) => { yard.box(w, 2.7, d, C.concrete, x, 1.35, z, 0, 0, 0, 0.08).box(w + 0.15, 0.12, d + 0.15, C.concreteDark, x, 2.72, z); const lx = w > d, n = Math.round(Math.max(w, d) / 1.6); for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * Math.max(w, d); yard.box(0.35, 2.7, 0.35, C.concreteDark, x + (lx ? t : 0), 1.35, z + (lx ? 0 : t)); } };
  fence(0, Z0 - 0.1, X1 - X0, 0.2); fence(X0 - 0.1, 1, 0.2, Z1 - Z0); fence(X1 + 0.1, 1, 0.2, Z1 - Z0); fence(-18, Z1 + 0.1, 28, 0.2); fence(18, Z1 + 0.1, 28, 0.2);
  for (let i = -18; i <= 18; i++) yard.box(0.06, 2.5, 0.06, C.iron, i * 0.17, 1.3, 23.4); for (const y of [0.3, 1.3, 2.4]) yard.box(6, 0.08, 0.08, C.iron, 0, y, 23.4);
  // nhà cửa xa xa bên ngoài, vài ô cửa còn sáng
  const far = new Builder(), lit = new Builder();
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * 6.283 + rnd() * 0.1, q = 52 + rnd() * 22, x = Math.cos(a) * q, z = Math.sin(a) * q, h = 6 + rnd() * 15, w = 7 + rnd() * 6; far.box(w, h, w, pick(['#1c232b', '#20262c', '#191f27']), x, h / 2, z, 0, -a, 0, 0.05);
    for (let k = 0; k < 5; k++) if (rnd() < 0.55) { const u = (rnd() - 0.5) * w * 0.7, y = 1.5 + rnd() * (h - 2.5), n = q - w / 2 - 0.1; lit.box(0.05, 1, 0.8, pick(['#6b5530', '#5c4a2c', '#40545c']), Math.cos(a) * n - Math.sin(a) * u, y, Math.sin(a) * n + Math.cos(a) * u, 0, -a); }
  }
  const fm = far.mesh(mat); fm.castShadow = false; root.add(fm); const lm = lit.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); lm.castShadow = lm.receiveShadow = false; root.add(lm);
  // dây điện, ống nước, cục nóng trên mặt nhà
  for (const x of [-19, -4.2, 4.2, 19]) yard.cyl(0.07, 0.07, 9.6, 6, C.rust, x, 4.8, -BZ - 0.22);
  for (let i = 0; i < 12; i++) yard.box(0.8, 0.55, 0.35, '#8f928c', -15 + i * 2.7, 3.4 + (i % 2) * H + 0.5, -BZ - 0.35);

  root.add(shell.mesh(mat), yard.mesh(mat));
  const floors = inner.map((b) => { const m = b.mesh(mat); root.add(m); return m; });
  const put = (m, x, y, z, a = 0) => { m.position.set(x, y, z); m.rotation.y = a; root.add(m); };
  put(sign('CHUNG CƯ HOÀ BÌNH', 5.2, 0.9, '#6f241b', '#e6cf8d'), 0, 2.72, BZ + 0.2); put(sign('TẠP HOÁ', 3.2, 0.62, '#2d4b66', '#e8e0c4'), -12.5, 2.62, BZ + 0.2); put(sign('GIẶT SẤY', 2.4, 0.6, '#3a5e4c', '#e8e0c4'), 12.5, 2.62, BZ + 0.2); put(sign('NHÀ XE', 2.6, 0.6, '#3b3d3c', '#d9a32b'), 0, 2.62, -BZ - 0.2, Math.PI);
  for (let l = 0; l < 3; l++) for (const s of [1, -1]) put(sign('TẦNG ' + (l + 1), 1, 0.42, '#3a5e4c', '#e8e0c4'), s * 20.5, l * H + 2.35, s * -1.08, s > 0 ? 0 : Math.PI);

  // đèn: tuýp hành lang, bóng phòng, đèn đường. Chỉ 3 đèn thật, đặt ở 3 bóng gần người xem nhất và cùng tầng
  const KIND = { tube: ['#cfe3d4', 8, 1.6], bulb: ['#ffc37a', 6, 1.2], room: ['#ffb066', 6.5, 1.2], street: ['#ffce8a', 13, 2], pole: ['#ffce8a', 10, 1.8] };
  const bulb = new Builder(), lamps = [];
  MAP.lampSpots.forEach(([x, y, z, kind], i) => {
    if (kind === 'room' && i % 3 === 0) return; // vài phòng cháy bóng, để tối
    const [color, power, size] = KIND[kind], g = glow(color, size, 0.6); g.position.set(x, y - 0.08, z); root.add(g);
    if (kind === 'tube') bulb.box(1.3, 0.06, 0.1, '#e6f2e8', x, y, z); else bulb.cyl(0.08, 0.08, 0.14, 7, '#ffe2b0', x, y, z);
    lamps.push({ at: V(x, y - 0.2, z), g, power, color: new THREE.Color(color), ph: i * 1.7, bad: kind === 'tube' && i % 4 === 1, d: 0, f: 1 });
  });
  const bm = bulb.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); bm.castShadow = bm.receiveShadow = false; root.add(bm);
  const lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#fff', 0, 11, 1.7); root.add(l); return l; });

  const lockers = buildHides(root, mat, MAP.lockers);
  return {
    root, fog, lockers, moon,
    menu(cam, t, touch) { const a = 0.25 + Math.sin(t * 0.07) * 0.16; cam.position.set(Math.sin(a) * 20, 2.4, Math.cos(a) * 20); cam.lookAt(0, 5.2, 0); cam.rotateY(touch ? 0 : 0.3); },
    openLocker(i) { lockers[i].openT = 0.75; },
    sinkPad() {},
    highlight(on, t) { for (const k of lockers) { k.out.visible = k.halo.visible = on; k.halo.material.opacity = 0.2 + 0.1 * Math.sin(t * 2.6 + k.g.position.x); } },
    update(t, dt, cam) {
      const p = cam.position, home = Math.abs(p.x) < BX && Math.abs(p.z) < BZ && p.y < 3 * H; dome.position.copy(p);
      floors.forEach((m, l) => { m.visible = !home || (p.y > l * H - 1.4 && p.y < l * H + H + 1.6); }); // đứng trong nhà thì tầng khác bị sàn che hết
      for (const o of lamps) { const q = Math.sin(t * 13 + o.ph) + Math.sin(t * 31 + o.ph * 3); o.f = o.bad ? (q > 1.1 ? 0.12 : 0.95) : 1; o.g.material.opacity = 0.6 * o.f; o.d = Math.hypot(o.at.x - p.x, o.at.z - p.z, (o.at.y - 1 - p.y) * 4); }
      lamps.sort((a, b) => a.d - b.d); lights.forEach((l, i) => { const o = lamps[i]; l.position.copy(o.at); l.color.copy(o.color); l.intensity = o.power * o.f * Math.max(0, Math.min(1, (lamps[3].d - o.d) / 3)); });
      for (const k of lockers) { k.openT = Math.max(0, k.openT - dt); const w = k.openT > 0 ? 1.5 : 0; for (const d of k.doors) d.rotation.y += (d.userData.s * w - d.rotation.y) * Math.min(1, dt * 12); k.shell.rotation.z = k.doors.length ? 0 : Math.sin(t * 38) * 0.015 * k.openT; }
    },
  };
}
