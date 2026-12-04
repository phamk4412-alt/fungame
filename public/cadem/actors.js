// ĐÈN KHUYA — người và ma dựng bằng hình khối mềm: thân tiện (lathe), khớp gối/khuỷu, tóc nhiều lớp,
// mặt vẽ chi tiết (mắt có tròng, mí, mi; môi; nếp nhăn). Ma có dáng riêng: tay dài, cử động giật cục,
// tóc che mặt, bò trên trần.
import * as THREE from '../lachan/vendor/three.module.min.js';
import { Rig, loadModel } from './rig.js';

const D = window.CADEM_DATA;
const PI = Math.PI;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };

/** Kiểu dáng từng nhân vật (chiều cao, tóc, quần áo, ma hay người). */
export const STYLE = {
  hai: { h: 1.74, hair: 'short', top: 'jacket', pants: '#2a2d33' },
  bay: { h: 1.62, hair: 'bald', glasses: true, top: 'shirt', pants: '#3b342c', old: true, belly: 1.15 },
  vy: { h: 1.58, hair: 'pony', top: 'uniform', pants: '#22252b', female: true },
  ba: { h: 1.48, hair: 'bun', top: 'aobaba', pants: '#2c2236', old: true, female: true, bent: 0.18 },
  man: { h: 1.92, hair: 'hood', top: 'raincoat', pants: '#3d3818', ghost: 'tall', face: 'blank' },
  child: { h: 1.12, hair: 'wet', top: 'tshirt', pants: '#1e2a3a', ghost: 'child', face: 'sad' },
  na: { h: 1.15, hair: 'bob', top: 'pajama', pants: '#e58fb1', female: true },
  khoa: { h: 1.76, hair: 'short', top: 'uniform', pants: '#22252b', ghost: 'pale', face: 'pale' },
  sv: { h: 1.7, hair: 'messy', top: 'hoodie', pants: '#3b4f72' },
  taxi: { h: 1.72, hair: 'cap', top: 'jacket', pants: '#2b2b2b' },
  pin: { h: 1.7, hair: 'hood', top: 'raincoat', pants: '#2b2b2b' },
  nurse: { h: 1.6, hair: 'bun', top: 'scrubs', pants: '#7fb7c9', female: true },
  wom: { h: 1.72, hair: 'curtain', top: 'gown', pants: '#d9d6cc', ghost: 'woman', female: true, face: 'hollow' },
  crawler: { h: 1.9, hair: 'none', top: 'skin', pants: '#6f6d66', ghost: 'crawler', face: 'grin' },
  shade: { h: 1.8, hair: 'none', top: 'skin', pants: '#050505', ghost: 'shade', face: 'blank' },
};

// ---------- Kết cấu ----------
function skinOf(id) {
  const c = D.characters[id] || D.characters.voice;
  const st = STYLE[id] || {};
  if (st.ghost === 'woman' || st.ghost === 'crawler') return '#a7aba4';
  if (st.ghost === 'pale') return '#b6b9b2';
  if (st.ghost === 'child') return '#b9b2a8';
  if (st.ghost === 'shade') return '#060606';
  return c.skin;
}

/** Mặt nhân vật trên mặt cầu: tâm mặt ở u = 0.25 (hướng +z của đầu). */
export function faceTex(id, kind) {
  const c = D.characters[id] || D.characters.voice;
  const st = STYLE[id] || {};
  const skin = skinOf(id);
  return canvasTex(1024, 512, (g, w, h) => {
    // nền da + đổ bóng hai bên má
    g.fillStyle = skin; g.fillRect(0, 0, w, h);
    const cx = 256, ey = 250;
    const sh = g.createRadialGradient(cx, 260, 40, cx, 260, 260);
    sh.addColorStop(0, 'rgba(255,240,230,0.10)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(40,20,10,0.35)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    // gáy tối hơn
    g.fillStyle = 'rgba(30,15,10,0.18)'; g.fillRect(560, 0, 464, h);
    paintHair(g, st.hair, c.hair, kind);
    if (kind === 'blank') {
      const gr = g.createRadialGradient(cx, 270, 10, cx, 270, 150);
      gr.addColorStop(0, '#000'); gr.addColorStop(0.7, 'rgba(0,0,0,0.92)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // nụ cười trắng quá rộng trong bóng tối
      g.strokeStyle = 'rgba(235,235,225,0.9)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(cx - 70, 300); g.quadraticCurveTo(cx, 350, cx + 70, 300); g.stroke();
      for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(cx + i * 10, 318 + Math.abs(i) * -2.5); g.lineTo(cx + i * 10, 330 - Math.abs(i) * 2.2); g.stroke(); }
      return;
    }
    const ghosty = kind === 'black' || kind === 'hollow' || kind === 'grin';
    // mắt
    for (const s of [-1, 1]) {
      const ex = cx + s * 46;
      if (kind === 'hollow') {
        const hg = g.createRadialGradient(ex, ey, 2, ex, ey, 34);
        hg.addColorStop(0, '#000'); hg.addColorStop(0.65, '#050404'); hg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = hg; g.beginPath(); g.ellipse(ex, ey, 30, 36, 0, 0, 7); g.fill();
        // vệt chảy xuống má
        g.strokeStyle = 'rgba(10,0,0,0.75)'; g.lineWidth = 5; g.beginPath(); g.moveTo(ex + s * 4, ey + 20); g.bezierCurveTo(ex + s * 6, ey + 60, ex - s * 2, ey + 80, ex + s * 3, ey + 120); g.stroke();
        continue;
      }
      // hốc mắt
      g.fillStyle = 'rgba(60,30,20,0.18)'; g.beginPath(); g.ellipse(ex, ey - 2, 32, 20, 0, 0, 7); g.fill();
      // tròng trắng (hình hạnh nhân)
      g.save();
      g.beginPath(); g.moveTo(ex - 26, ey); g.quadraticCurveTo(ex, ey - 19, ex + 26, ey + s * -1); g.quadraticCurveTo(ex, ey + 14, ex - 26, ey); g.closePath();
      g.fillStyle = kind === 'black' ? '#030303' : ghosty ? '#d8dcd2' : '#f4efe8'; g.fill(); g.clip();
      if (kind !== 'black') {
        const ir = g.createRadialGradient(ex, ey - 1, 2, ex, ey - 1, 12);
        const iris = kind === 'grin' ? '#c9c2a2' : st.ghost ? '#545a5a' : '#3a2416';
        ir.addColorStop(0, '#0c0806'); ir.addColorStop(0.45, iris); ir.addColorStop(1, shade(iris, 0.5));
        g.fillStyle = ir; g.beginPath(); g.arc(ex, ey - 1, kind === 'grin' ? 5 : 12, 0, 7); g.fill();
        g.fillStyle = '#000'; g.beginPath(); g.arc(ex, ey - 1, kind === 'grin' ? 2 : 5, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(ex + 4, ey - 6, 3, 0, 7); g.fill();
      }
      g.restore();
      // mí trên + mi
      g.strokeStyle = '#1a100c'; g.lineWidth = 4.5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(ex - 27, ey + 1); g.quadraticCurveTo(ex, ey - 21, ex + 27, ey - 1); g.stroke();
      if (st.female) for (let i = 0; i < 4; i++) { const x = ex + s * (12 + i * 5); g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, ey - 13 + i * 2.5); g.lineTo(x + s * 6, ey - 19 + i * 3); g.stroke(); }
      g.strokeStyle = 'rgba(60,30,20,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(ex - 22, ey + 6); g.quadraticCurveTo(ex, ey + 14, ex + 22, ey + 5); g.stroke();
      // lông mày
      const browC = /e9e6e0|d8d4cc/.test(c.hair) ? '#9c968c' : '#22160f';
      g.strokeStyle = browC; g.lineWidth = st.female ? 5 : 8;
      const tilt = kind === 'sad' ? -s * 7 : kind === 'grin' ? s * 9 : 0;
      g.beginPath(); g.moveTo(ex - s * 26, ey - 30 + tilt); g.quadraticCurveTo(ex, ey - 42, ex + s * 28, ey - 32 - tilt); g.stroke();
      if (kind === 'pale' || st.ghost === 'pale') { g.fillStyle = 'rgba(40,40,60,0.28)'; g.beginPath(); g.ellipse(ex, ey + 18, 24, 9, 0, 0, 7); g.fill(); }
    }
    // mũi
    g.fillStyle = 'rgba(80,40,25,0.22)'; g.beginPath(); g.moveTo(cx - 4, ey + 10); g.quadraticCurveTo(cx - 14, ey + 52, cx - 16, ey + 62); g.lineTo(cx - 6, ey + 64); g.fill();
    g.fillStyle = 'rgba(60,25,15,0.45)'; g.beginPath(); g.ellipse(cx - 10, ey + 66, 6, 3.5, 0.3, 0, 7); g.ellipse(cx + 10, ey + 66, 6, 3.5, -0.3, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(cx - 2, ey + 14, 5, 40);
    // miệng
    const my = ey + 100;
    if (kind === 'grin') {
      g.fillStyle = '#120606'; g.beginPath(); g.moveTo(cx - 92, my - 22); g.quadraticCurveTo(cx, my + 70, cx + 92, my - 22); g.quadraticCurveTo(cx, my + 18, cx - 92, my - 22); g.fill();
      g.fillStyle = '#d8d0b8';
      for (let i = -8; i <= 8; i++) { const x = cx + i * 10; const y0 = my - 8 + Math.abs(i) * -1.8; g.beginPath(); g.moveTo(x - 4, y0); g.lineTo(x + 4, y0); g.lineTo(x, y0 + 14 - Math.abs(i) * 0.6); g.fill(); }
    } else {
      const lip = st.female ? '#b4565a' : shade(skin, 0.68);
      g.fillStyle = lip;
      const wdt = kind === 'smile' ? 34 : 28;
      g.beginPath(); g.moveTo(cx - wdt, my); g.quadraticCurveTo(cx - 10, my - 9, cx, my - 5); g.quadraticCurveTo(cx + 10, my - 9, cx + wdt, my);
      g.quadraticCurveTo(cx, my + (kind === 'smile' ? 10 : 3), cx - wdt, my); g.fill();
      g.beginPath(); g.moveTo(cx - wdt + 3, my + 1); g.quadraticCurveTo(cx, my + (kind === 'sad' ? 8 : 16), cx + wdt - 3, my + 1); g.quadraticCurveTo(cx, my + 4, cx - wdt + 3, my + 1); g.fillStyle = shade(lip, 1.12); g.fill();
      g.strokeStyle = 'rgba(40,10,10,0.6)'; g.lineWidth = 2.5; g.beginPath();
      if (kind === 'smile') { g.moveTo(cx - wdt, my - 1); g.quadraticCurveTo(cx, my + 9, cx + wdt, my - 1); }
      else if (kind === 'sad') { g.moveTo(cx - wdt, my + 4); g.quadraticCurveTo(cx, my - 3, cx + wdt, my + 4); }
      else { g.moveTo(cx - wdt, my); g.lineTo(cx + wdt, my); }
      g.stroke();
    }
    // má hồng / nếp nhăn / vết bẩn
    if (!st.ghost) { g.fillStyle = 'rgba(210,90,80,0.10)'; g.beginPath(); g.arc(cx - 66, ey + 56, 24, 0, 7); g.arc(cx + 66, ey + 56, 24, 0, 7); g.fill(); }
    if (st.old) {
      g.strokeStyle = 'rgba(70,40,25,0.35)'; g.lineWidth = 2;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 30, ey + 70); g.quadraticCurveTo(cx + s * 44, ey + 96, cx + s * 40, ey + 118); g.stroke(); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx + s * 72, ey - 8 + i * 8); g.lineTo(cx + s * 86, ey - 12 + i * 10); g.stroke(); } }
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - 40, ey - 62 - i * 10); g.quadraticCurveTo(cx, ey - 70 - i * 10, cx + 40, ey - 62 - i * 10); g.stroke(); }
    }
    if (st.ghost) {
      g.strokeStyle = 'rgba(40,50,60,0.25)'; g.lineWidth = 2;
      for (let i = 0; i < 14; i++) { const x = 100 + rnd() * 320, y = 140 + rnd() * 260; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 40, y + rnd() * 50); g.stroke(); }
    }
  });
}

const hairTex = (col) => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    const x = rnd() * w, l = 30 + rnd() * 90;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.25)'; g.lineWidth = 1 + rnd() * 1.5;
    g.beginPath(); g.moveTo(x, rnd() * h); g.lineTo(x + (rnd() - 0.5) * 8, rnd() * h + l); g.stroke();
  }
});
const clothTex = (col, kind) => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  if (kind === 'stain') for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${40 + rnd() * 40},${30},${20},${0.15 + rnd() * 0.2})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 8 + rnd() * 30, 6 + rnd() * 40, rnd() * 3, 0, 7); g.fill(); }
  if (kind === 'plaid') { g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 6; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(w, x); g.stroke(); } }
});

/** Vẽ tóc lên kết cấu đầu: chân tóc trên trán, xuống mang tai, phủ gáy. */
function paintHair(g, style, col, kind) {
  if (['bald', 'hood', 'cap', 'none', undefined].includes(style)) {
    if (style === 'bald') { g.fillStyle = col; for (const x of [0, 512]) { g.globalAlpha = 0.8; g.fillRect(x - 60, 200, 120, 90); } g.globalAlpha = 1; g.fillRect(560, 180, 400, 120); }
    return;
  }
  const back = style === 'bob' ? 380 : style === 'curtain' ? 512 : style === 'pony' || style === 'bun' ? 300 : 320;
  const side = style === 'bob' ? 360 : style === 'curtain' ? 512 : style === 'pony' ? 250 : 240;
  const fore = style === 'curtain' ? 512 : style === 'messy' ? 150 : style === 'wet' ? 175 : 140;
  const line = (x) => {
    let dx = Math.abs(x - 256); if (dx > 512) dx = 1024 - dx;
    if (dx < 90) return fore + (dx / 90) ** 2 * 18 + (style === 'messy' ? Math.sin(x * 0.3) * 10 : 0);
    if (dx < 200) return fore + 18 + ((dx - 90) / 110) * (side - fore - 18);
    return side + ((dx - 200) / 312) * (back - side);
  };
  g.fillStyle = col;
  for (let x = 0; x < 1024; x += 2) g.fillRect(x, 0, 2, line(x));
  // sợi tóc: chỉ vẽ bên trong vùng tóc, chải về sau từ chân tóc
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 1024, lim = line(x), y = Math.random() * lim;
    const l = Math.min(20 + Math.random() * 40, lim - y);
    if (l < 4) continue;
    g.strokeStyle = Math.random() < 0.45 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.28)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 6, y + l); g.stroke();
  }
  // viền chân tóc mềm
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 3; g.beginPath();
  for (let x = 0; x <= 1024; x += 4) { const y = line(x); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  g.stroke();
}

// thân tiện: bán kính theo chiều cao (x = bán kính, y = độ cao)
function lathe(pts, segs = 24) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  return g;
}
const cap = (r, len, rs = 12) => new THREE.CapsuleGeometry(r, len, 6, rs);

/** Một nhân vật: group + các khớp để đi, giơ tay, ngồi, nằm, bò. */
export class Actor {
  constructor(id) {
    const c = D.characters[id] || D.characters.voice;
    const st = this.st = STYLE[id] || { h: 1.7, hair: 'short', top: 'tshirt', pants: '#2a2a2a' };
    this.id = id;
    const ghost = st.ghost;
    const k = st.h / 1.7;
    const limb = ghost === 'tall' || ghost === 'crawler' ? 1.3 : ghost === 'woman' ? 1.12 : 1;
    const thin = ghost === 'crawler' ? 0.6 : ghost === 'woman' ? 0.82 : ghost === 'tall' ? 0.85 : st.female ? 0.9 : 1;
    const g = this.group = new THREE.Group();
    const skinCol = skinOf(id);
    const mat = (col, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.78 }, o));
    const skin = mat(skinCol, { roughness: 0.55 });
    if (ghost === 'woman' || ghost === 'crawler' || ghost === 'pale') { skin.emissive = new THREE.Color(ghost === 'crawler' ? '#2e3834' : '#1a2420'); skin.emissiveIntensity = ghost === 'crawler' ? 0.9 : 0.5; }
    const topCol = st.top === 'skin' ? skinCol : st.top === 'gown' ? '#dcd8cc' : c.shirt;
    const top = mat(topCol, { map: clothTex(topCol, st.top === 'gown' || ghost === 'child' ? 'stain' : st.top === 'shirt' ? 'plaid' : '') });
    if (st.top === 'raincoat') { top.roughness = 0.22; top.metalness = 0.05; }
    if (st.top === 'skin') top.map = null;
    const pants = mat(st.pants);
    const hairM = mat(c.hair, { map: hairTex(c.hair), roughness: 0.65 });
    const shoeM = mat(ghost === 'woman' || ghost === 'crawler' ? skinCol : '#17171a', { roughness: 0.5 });
    this.mats = [skin, top, pants, hairM];
    this.k = k; this.limb = limb;

    // ---- hông + chân ----
    const legLen = 0.44 * k * limb;
    const hipH = legLen * 2 + 0.06 * k;
    this.hipBase = hipH;
    const hip = this.hip = new THREE.Group(); hip.position.y = hipH; g.add(hip);
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.16 * k * thin, 16, 10), pants); pelvis.scale.set(1.08, 0.75, 0.75); hip.add(pelvis);
    this.legs = []; this.knees = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(s * 0.085 * k * thin, -0.02, 0); hip.add(p);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * k * thin, 0.06 * k * thin, legLen, 14), pants); thigh.position.y = -legLen / 2; p.add(thigh);
      const knee = new THREE.Group(); knee.position.y = -legLen; p.add(knee); knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.06 * k * thin, 10, 8), pants));
      const shin = new THREE.Mesh(cap(0.056 * k * thin, legLen - 0.08 * k), ghost === 'woman' || ghost === 'crawler' ? skin : pants); shin.position.y = -legLen / 2; knee.add(shin);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.07 * k, 12, 8), shoeM); foot.scale.set(0.85, 0.55, 1.9); foot.position.set(0, -legLen + 0.01, 0.06 * k); knee.add(foot);
      this.legs.push(p); this.knees.push(knee);
    }
    // ---- thân ----
    const torso = this.torso = new THREE.Group(); hip.add(torso);
    const tw = 0.165 * k * thin, bel = st.belly || 1;
    const prof = st.female
      ? [[0.001, 0], [tw * 0.95, 0.02], [tw * 0.82, 0.14 * k], [tw * 0.98, 0.3 * k], [tw * 1.02, 0.4 * k], [tw * 0.98, 0.49 * k], [tw * 0.7, 0.545 * k], [tw * 0.3, 0.568 * k], [0.001, 0.57 * k]]
      : [[0.001, 0], [tw, 0.02], [tw * 0.95 * bel, 0.14 * k], [tw * 1.08 * bel, 0.28 * k], [tw * 1.16, 0.42 * k], [tw * 1.12, 0.5 * k], [tw * 0.75, 0.555 * k], [tw * 0.32, 0.585 * k], [0.001, 0.59 * k]];
    const body = new THREE.Mesh(lathe(prof), top); body.scale.z = 0.66; torso.add(body);
    this.body = body;
    if (st.bent) torso.rotation.x = st.bent;
    if (ghost === 'tall') torso.rotation.x = 0.12;
    // váy / áo dài / áo mưa phủ xuống
    if (st.top === 'gown' || st.top === 'raincoat' || st.top === 'aobaba') {
      const len = st.top === 'gown' ? hipH - 0.04 : st.top === 'raincoat' ? hipH * 0.72 : 0.3 * k;
      const flare = st.top === 'gown' ? 1.7 : 1.35;
      const skirt = new THREE.Mesh(lathe([[tw * 0.98, 0.02], [tw * 1.08, -len * 0.4], [tw * flare, -len], [tw * flare * 0.98, -len - 0.01]], 22), top);
      skirt.material = top.clone(); skirt.material.side = THREE.DoubleSide; skirt.scale.z = 0.78; torso.add(skirt);
      this.skirt = skirt;
    }
    if (st.top === 'uniform') {
      const apron = new THREE.Mesh(new THREE.PlaneGeometry(tw * 1.5, 0.48 * k), mat('#eef2ee', { side: THREE.DoubleSide }));
      apron.position.set(0, 0.2 * k, tw * 0.69); torso.add(apron);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.03), mat('#f2c230', { emissive: '#4a3a00' }));
      tag.position.set(0.06 * k, 0.4 * k, tw * 0.72); torso.add(tag);
    }
    if (st.top === 'jacket' || st.top === 'shirt' || st.top === 'scrubs') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075 * k, 0.018 * k, 6, 18, PI * 1.3), top);
      collar.rotation.set(PI / 2, 0, -PI * 0.15 + PI); collar.position.set(0, 0.565 * k, 0.012); torso.add(collar);
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.42 * k, 0.01), mat(shade(topCol, 0.6)));
      zip.position.set(0, 0.3 * k, tw * 0.7); torso.add(zip);
    }
    if (st.top === 'hoodie') {
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.11 * k, 0.045 * k, 8, 18), top); hood.rotation.x = PI / 2.3; hood.position.set(0, 0.58 * k, -0.06); torso.add(hood);
      const pocket = new THREE.Mesh(new THREE.PlaneGeometry(tw * 1.2, 0.1 * k), mat(shade(topCol, 0.8))); pocket.position.set(0, 0.12 * k, tw * 0.67); torso.add(pocket);
    }
    if (ghost === 'crawler') {
      // xương sườn lộ ra
      for (let i = 0; i < 5; i++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(tw * 0.95, 0.008, 4, 18, PI), skin); rib.rotation.set(0, 0, 0); rib.position.set(0, 0.2 * k + i * 0.055 * k, tw * 0.05); rib.scale.z = 0.7; torso.add(rib); }
    }
    // ---- tay ----
    const armLen = 0.27 * k * limb;
    this.arms = []; this.elbows = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(s * tw * 1.04, 0.49 * k, 0); torso.add(p);
            const up = new THREE.Mesh(cap(0.052 * k * thin, armLen - 0.06 * k), st.top === 'tshirt' || st.top === 'scrubs' ? top : top); up.position.y = -armLen / 2; p.add(up);
      const el = new THREE.Group(); el.position.y = -armLen; p.add(el);
      const short = st.top === 'tshirt' || st.top === 'scrubs' || ghost === 'crawler' || ghost === 'woman';
      const fore = new THREE.Mesh(cap(0.042 * k * thin, armLen - 0.08 * k), short ? skin : top); fore.position.y = -armLen / 2; el.add(fore);
      const hand = new THREE.Group(); hand.position.y = -armLen - 0.02; el.add(hand);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.045 * k, 10, 8), skin); palm.scale.set(0.55, 1.1, 0.9); hand.add(palm);
      const nf = ghost === 'crawler' || ghost === 'woman' ? 6 : 4;
      for (let f = 0; f < nf; f++) {
        const fl = (ghost ? 0.09 : 0.045) * k;
        const fg = new THREE.Mesh(cap(0.008 * k, fl, 5), skin);
        fg.position.set(0, -0.045 * k - fl / 2, (f - (nf - 1) / 2) * 0.014 * k); hand.add(fg);
      }
      p.rotation.z = s * (ghost === 'woman' ? 0.04 : 0.1); p.userData.z0 = p.rotation.z;
      this.arms.push(p); this.elbows.push(el);
    }
    // ---- cổ + đầu ----
    const neck = this.neck = new THREE.Group(); neck.position.y = 0.57 * k; torso.add(neck);
    const nl = ghost === 'woman' || ghost === 'tall' ? 0.13 * k : 0.05 * k;
    const neckM = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * k * thin, 0.064 * k * thin, nl + 0.04 * k, 12), st.top === 'raincoat' ? top : skin); neckM.position.y = nl / 2; neck.add(neckM);
    this.faceKinds = {};
    this.defaultFace = st.face || 'normal';
    this.headMat = new THREE.MeshStandardMaterial({ map: this.face(this.defaultFace), roughness: 0.55 });
    const hk = Math.max(k, 0.86);
    const hr = 0.112 * hk * (st.female ? 0.96 : 1);
    const hg = new THREE.SphereGeometry(hr, 36, 26);
    { // cằm thon + gò má
      const p = hg.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const y = v.y / hr;
        if (y < 0) { const t = -y; v.x *= 1 - 0.2 * t * t; v.z *= 1 - 0.1 * t; v.y *= 1 + 0.06 * t; }
        if (v.z > 0 && Math.abs(y) < 0.3) v.z *= 1.03;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      hg.computeVertexNormals();
    }
    const head = this.head = new THREE.Mesh(hg, this.headMat);
    head.scale.set(0.93, 1.02, 1.0); head.position.y = nl + hr * 0.7; neck.add(head);
    const noseM = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.1, 10, 8), mat(skinCol, { roughness: 0.5 }));
    noseM.scale.set(0.8, 1.2, 0.9); noseM.position.set(0, -hr * 0.2, hr * 0.97); head.add(noseM);
    if (st.face !== 'blank') for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.22, 10, 8), skin); ear.scale.set(0.4, 1, 0.75); ear.position.set(s * hr * 0.98, -hr * 0.05, -hr * 0.05); head.add(ear); }
    this.addHair(head, hr, st, hairM, top, mat);
    if (st.glasses) {
      const gm = mat('#1d1d1d', { metalness: 0.5, roughness: 0.3 });
      for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.27, hr * 0.035, 6, 20), gm); ring.position.set(s * hr * 0.36, hr * 0.08, hr * 1.0); head.add(ring); const lens = new THREE.Mesh(new THREE.CircleGeometry(hr * 0.26, 18), mat('#9fb6c8', { transparent: true, opacity: 0.25, metalness: 0.4, roughness: 0.05 })); lens.position.copy(ring.position); head.add(lens); }
      const br = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.2, hr * 0.03, hr * 0.03), gm); br.position.set(0, hr * 0.1, hr * 1.02); head.add(br);
    }
    // mắt phát sáng cho người áo mưa và thứ bò trên trần
    if (ghost === 'tall' || ghost === 'crawler' || ghost === 'shade') {
      this.eyes = [];
      for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.06, 8, 6), new THREE.MeshBasicMaterial({ color: ghost === 'tall' ? '#ffffff' : ghost === 'shade' ? '#ff4a3a' : '#ffe9a8' })); e.position.set(s * hr * 0.4, hr * 0.12, hr * 0.97); head.add(e); this.eyes.push(e); }
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    this.path = null; this.speed = 1.25; this.phase = rnd() * 10; this.pose = 'stand'; this.wave = 0; this.reach = 0; this.headTurn = 0;
    this.headTilt = ghost === 'woman' ? 0.35 : ghost === 'child' ? 0.15 : 0;
    this.shadow = true;
    this.jerk = ghost === 'woman' || ghost === 'crawler' || ghost === 'tall';
    // tư thế nghỉ của các khớp (để chép sang xương mô hình Blender)
    for (const j of [this.hip, this.torso, this.neck, this.head, ...this.legs, ...this.knees, ...this.arms, ...this.elbows]) j.userData.q0 = j.quaternion.clone();
    this.face0 = this.defaultFace;
    const m = loadModel(id);
    if (m) m.then((sc) => { if (sc) { this.rig = new Rig(this, sc); this.rig.face(this.face0); } });
  }

  addHair(head, hr, st, hairM, top, mat) {
    const add = (geo, x, y, z, sx = 1, sy = 1, sz = 1, m = hairM) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); head.add(o); return o; };
    const capG = (r, a = 0.5) => new THREE.SphereGeometry(r, 28, 14, 0, PI * 2, 0, PI * a);
    const H = st.hair;
    if (['short', 'messy', 'pony', 'bob', 'bun', 'wet', 'curtain'].includes(H)) {
      // phần tóc có độ dày (vẽ tóc chính nằm trên kết cấu đầu)
      const c1 = add(capG(hr * 1.045, 0.44), 0, hr * 0.02, -hr * 0.05, 1, 1, 1.03);
      c1.rotation.x = -0.42;
    }
    if (H === 'short' || H === 'wet') {
      if (H === 'wet') for (let i = 0; i < 9; i++) { const st2 = add(new THREE.ConeGeometry(hr * 0.06, hr * 0.5, 5), (i - 4) * hr * 0.2, hr * 0.15, hr * 0.85, 1, 1, 1); st2.rotation.x = PI; }
    }
    if (H === 'messy') for (let i = 0; i < 10; i++) { const s = add(new THREE.ConeGeometry(hr * 0.16, hr * 0.5, 6), Math.cos(i * 2.1) * hr * 0.6, hr * 0.9, Math.sin(i * 1.7) * hr * 0.5 - hr * 0.1); s.rotation.set(Math.sin(i) * 0.8, 0, Math.cos(i * 1.3) * 0.8); }
    if (H === 'bob') { const b = add(new THREE.CylinderGeometry(hr * 1.1, hr * 1.18, hr * 1.1, 24, 1, true, PI * 0.2, PI * 1.6), 0, -hr * 0.2, -hr * 0.05); b.material = hairM.clone(); b.material.side = THREE.DoubleSide; }
    if (H === 'pony') {
      add(new THREE.SphereGeometry(hr * 0.2, 10, 8), 0, hr * 0.35, -hr * 1.0);
      const p = add(cap(hr * 0.17, hr * 1.6, 8), 0, -hr * 0.6, -hr * 1.2); p.rotation.x = 0.35;
      for (const s of [-1, 1]) add(cap(hr * 0.12, hr * 0.7, 8), s * hr * 0.85, -hr * 0.25, hr * 0.2);
    }
    if (H === 'bun') { add(new THREE.SphereGeometry(hr * 0.42, 14, 10), 0, hr * 0.55, -hr * 0.85); add(new THREE.TorusGeometry(hr * 0.3, hr * 0.06, 6, 14), 0, hr * 0.6, -hr * 0.78, 1, 1, 1, new THREE.MeshStandardMaterial({ color: '#6b2a2a' })); }
    if (H === 'bald') { const b = add(new THREE.TorusGeometry(hr * 0.9, hr * 0.2, 8, 24, PI * 1.15), 0, -hr * 0.05, -hr * 0.05, 1, 1, 0.9); b.rotation.set(PI / 2, 0, PI * 0.93); }
    if (H === 'cap') {
      const cm = new THREE.MeshStandardMaterial({ color: '#1f5c2f', roughness: 0.7 });
      add(capG(hr * 1.09, 0.5), 0, hr * 0.08, 0, 1, 0.95, 1.05, cm);
      const bill = add(new THREE.CylinderGeometry(hr * 0.85, hr * 0.85, hr * 0.06, 20, 1, false, -PI / 2, PI), 0, hr * 0.2, hr * 0.55, 1, 1, 1, cm); bill.rotation.x = 0.12;
    }
    if (H === 'hood') {
      const hood = add(new THREE.SphereGeometry(hr * 1.45, 26, 18, 0, PI * 2, 0, PI * 0.68), 0, hr * 0.05, -hr * 0.2, 1, 1.15, 1.15, top);
      hood.rotation.x = -0.25;
      const rim = add(new THREE.TorusGeometry(hr * 1.1, hr * 0.12, 8, 26), 0, -hr * 0.05, hr * 0.72, 0.95, 1.18, 1, top);
      rim.rotation.x = -0.1;
    }
    if (H === 'curtain') {
      // tóc đen rất dài phủ kín mặt (cô gái tóc dài)
      const strands = this.strands = [];
      const m = new THREE.MeshStandardMaterial({ color: '#050505', roughness: 0.5, side: THREE.DoubleSide, map: hairM.map });
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * PI * 2;
        const len = hr * (7 + rnd() * 3.5);
        const sg = new THREE.PlaneGeometry(hr * 0.42, len, 1, 6);
        sg.translate(0, -len / 2, 0);
        const s = new THREE.Mesh(sg, m);
        s.position.set(Math.sin(a) * hr * 0.95, hr * 0.6, Math.cos(a) * hr * 0.98);
        s.rotation.y = a; s.rotation.x = Math.cos(a) > 0 ? -0.05 : 0.08;
        head.add(s); strands.push(s);
      }
    }
  }

  face(kind) {
    if (!this.faceKinds[kind]) this.faceKinds[kind] = faceTex(this.id, kind);
    return this.faceKinds[kind];
  }
  setFace(kind) {
    if (kind === 'normal' && this.defaultFace !== 'normal' && this.st.ghost) kind = this.defaultFace;
    this.face0 = kind;
    if (this.rig) return this.rig.face(kind);
    this.headMat.map = this.face(kind); this.headMat.needsUpdate = true;
  }
  setShadow(on) { this.shadow = on; this.group.traverse((o) => { if (o.isMesh) o.castShadow = on; }); }
  setOpacity(a) {
    this.group.traverse((o) => { if (o.isMesh) { o.material.transparent = a < 1; o.material.opacity = a; o.material.depthWrite = a > 0.5; } });
    this.group.visible = a > 0.01;
  }
  place(p, rotY = 0) { this.group.position.set(p.x, p.y || 0, p.z); this.group.rotation.y = rotY; this.path = null; }
  /** Đi theo các điểm; xong thì gọi cb. */
  walk(points, cb, speed) { this.path = points.map((p) => p.clone ? p.clone() : new THREE.Vector3(p.x, 0, p.z)); this.onArrive = cb; if (speed) this.speed = speed; }
  faceTo(p) { const d = new THREE.Vector3().subVectors(p, this.group.position); this.group.rotation.y = Math.atan2(d.x, d.z); }

  /** Dáng đứng/đi/ngồi/bò ở pha hiện tại. */
  animate(dt, moving, t) {
    this.phase += dt * (moving ? 7.2 : 1.6);
    let ph = this.phase;
    if (this.jerk) ph = Math.floor(ph * 2.2) / 2.2;   // ma cử động giật cục
    const s = Math.sin(ph), c2 = Math.cos(ph);
    const amp = moving ? 0.5 : 0;
    const k = this.k;
    for (const l of this.legs) l.rotation.z = 0;
    for (const a of this.arms) a.rotation.z = a.userData.z0;
    // chân: đùi + gối
    this.legs[0].rotation.x = s * amp; this.legs[1].rotation.x = -s * amp;
    this.knees[0].rotation.x = moving ? Math.max(0, -s) * amp * 1.4 + 0.05 : 0.02;
    this.knees[1].rotation.x = moving ? Math.max(0, s) * amp * 1.4 + 0.05 : 0.02;
    // tay: vai + khuỷu
    const hang = this.st.ghost === 'woman' ? 0 : 0.12;
    this.arms[0].rotation.x = -s * amp * 0.7 - this.reach * 1.35;
    this.arms[1].rotation.x = s * amp * 0.7 - this.wave * (2.5 + 0.25 * Math.sin(t * 8)) - this.reach * 0.2;
    this.elbows[0].rotation.x = -(hang + (moving ? 0.25 + Math.max(0, s) * 0.3 : 0) + this.reach * 0.2);
    this.elbows[1].rotation.x = -(hang + (moving ? 0.25 + Math.max(0, -s) * 0.3 : 0) + this.wave * 0.6);
    this.hip.position.y = this.hipBase + (moving ? Math.abs(c2) * 0.025 * k : 0);
    // thở
    const br = 1 + Math.sin(t * 1.7 + this.phase) * 0.012;
    this.body.scale.set(br, 1, 0.66 * br);
    this.neck.rotation.y = this.headTurn;
    this.neck.rotation.z = this.headTilt + (this.jerk && Math.sin(t * 3.1) > 0.97 ? 0.4 : 0);
    if (this.strands) this.strands.forEach((st, i) => { st.rotation.z = Math.sin(t * 0.8 + i) * 0.04; });
    if (this.pose === 'sit') {
      this.legs.forEach((l) => (l.rotation.x = -1.5)); this.knees.forEach((kn) => (kn.rotation.x = 1.5));
      this.hip.position.y = 0.46 * k;
    }
    if (this.pose === 'crawl') {
      // bò bốn chân: thân nằm ngang, tay chân chống xuống
      this.hip.rotation.x = PI / 2 * 0.95;
      this.hip.position.y = 0.42 * k;
      const w = Math.sin(ph * 1.2) * (moving ? 0.5 : 0.08);
      this.legs[0].rotation.x = -PI / 2 + 0.6 + w; this.legs[1].rotation.x = -PI / 2 + 0.6 - w;
      this.knees.forEach((kn) => (kn.rotation.x = 1.6));
      this.arms[0].rotation.x = -PI / 2 - 0.9 - w; this.arms[1].rotation.x = -PI / 2 - 0.9 + w;
      this.elbows.forEach((e) => (e.rotation.x = 0.9));
      this.neck.rotation.x = -1.2; this.neck.rotation.z = Math.sin(t * 2) * 0.3;
    } else if (this.pose === 'ceiling') {
      // bám ngược trên trần (nhóm được lật 180°): tay chân dang rộng, gập sai chiều
      this.hip.rotation.x = PI / 2; this.hip.position.y = 0.22 * k;
      const w = Math.sin(t * 5) * 0.08;
      this.legs[0].rotation.set(-PI / 2 + 0.3, 0, -0.9 + w); this.legs[1].rotation.set(-PI / 2 + 0.3, 0, 0.9 - w);
      this.knees.forEach((kn) => (kn.rotation.x = -1.9));
      this.arms[0].rotation.set(-PI / 2 - 0.6, 0, -0.9 - w); this.arms[1].rotation.set(-PI / 2 - 0.6, 0, 0.9 + w);
      this.elbows.forEach((e) => (e.rotation.x = 1.4));
      this.neck.rotation.x = -1.6; this.neck.rotation.z = PI * 0.5 + Math.sin(t * 1.3) * 0.2;
    } else { this.hip.rotation.x = 0; this.neck.rotation.x = 0; }
    if (this.rig) this.rig.sync();
  }
  update(dt, t) {
    let moving = false;
    if (this.path && this.path.length) {
      const p = this.group.position, tgt = this.path[0];
      const d = new THREE.Vector3(tgt.x - p.x, 0, tgt.z - p.z);
      const len = d.length();
      if (len < 0.05) {
        this.path.shift();
        if (!this.path.length) { this.path = null; const cb = this.onArrive; this.onArrive = null; if (cb) cb(); }
      } else {
        moving = true;
        const step = Math.min(len, this.speed * dt);
        p.addScaledVector(d.normalize(), step);
        const want = Math.atan2(d.x, d.z);
        let dr = want - this.group.rotation.y; while (dr > PI) dr -= 2 * PI; while (dr < -PI) dr += 2 * PI;
        this.group.rotation.y += dr * Math.min(1, dt * 8);
      }
    }
    this.animate(dt, moving, t);
  }
}
