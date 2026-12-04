// ĐÈN KHUYA — nhân vật dựng bằng Blender (tools/cadem-blender): tải GLB có xương, rồi cho xương
// bám theo các khớp của Actor (actors.js) để mọi dáng đi/ngồi/bò/bám trần có sẵn vẫn dùng được.
import * as THREE from '../lachan/vendor/three.module.min.js';
import { GLTFLoader } from '../lachan/vendor/three-addons/GLTFLoader.js';
import { clone as cloneSkinned } from '../lachan/vendor/three-addons/SkeletonUtils.js';
import { MeshoptDecoder } from '../lachan/vendor/three-addons/meshopt_decoder.module.js';

/** Các nhân vật đã có mô hình GLB trong ./models/. */
export const MODELS = ['hai', 'vy', 'bay', 'khoa', 'wom', 'crawler', 'shade', 'man'];
const cache = {};
const loaded = {};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** Tải (một lần) mô hình của nhân vật id; trả về Promise<scene|null>. */
export function loadModel(id) {
  if (!MODELS.includes(id) || window.CADEM_NO_MODELS) return null;
  if (!cache[id]) {
    cache[id] = new Promise((res) => loader.load(new URL(`./models/${id}.glb`, import.meta.url).href, (g) => { loaded[id] = g.scene; res(g.scene); }, undefined, (e) => { console.warn('Không tải được mô hình', id, e); res(null); }));
  }
  return cache[id];
}
/** Đợi mọi mô hình đang tải xong (dùng khi chụp ảnh / xuất phim). */
export const modelsReady = () => Promise.all(Object.values(cache));

// tên xương trong GLB → khớp của Actor
const MAP = [
  ['hips', 'hip'], ['spine', 'torso'], ['neck', 'neck'], ['head', 'head'],
  ['thigh_R', 'legs', 0], ['shin_R', 'knees', 0], ['thigh_L', 'legs', 1], ['shin_L', 'knees', 1],
  ['upperarm_R', 'arms', 0], ['forearm_R', 'elbows', 0], ['upperarm_L', 'arms', 1], ['forearm_L', 'elbows', 1],
];
// nét mặt → trọng số shape key
const FACES = {
  normal: {}, smile: { smile: 1 }, sad: { sad: 1 }, pale: { sad: 0.35 }, black: { smile: 0.35, grin: 0.25 },
  hollow: { open: 0.45 }, grin: { grin: 1, open: 0.25 }, blank: {}, scream: { grin: 0.7, open: 1 },
};
const Q = THREE.Quaternion;

/** Quaternion của khớp j so với gốc nhân vật, tính từ quaternion cục bộ (q0 = tư thế nghỉ). */
function chainQ(j, root, rest) {
  const q = new Q();
  for (let o = j; o && o !== root; o = o.parent) q.premultiply(rest ? (o.userData.q0 || o.quaternion) : o.quaternion);
  return q;
}

export class Rig {
  constructor(actor, scene) {
    this.a = actor;
    const root = this.root = cloneSkinned(scene);
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = actor.shadow; o.receiveShadow = false;
      o.layers.mask = actor.group.layers.mask;
    });
    this.look = faceSetup(root);
    actor.group.add(root);
    root.updateMatrixWorld(true);
    const g = actor.group;
    const gInv = g.getWorldQuaternion(new Q()).invert();
    const rootQ = (o) => gInv.clone().multiply(o.getWorldQuaternion(new Q()));
    this.list = [];
    const byName = {};
    for (const [bn, key, i] of MAP) {
      const bone = root.getObjectByName(bn);
      const joint = i === undefined ? actor[key] : actor[key][i];
      if (!bone || !joint) continue;
      const e = { bone, joint, A: rootQ(bone), G0inv: chainQ(joint, g, true).invert(), B: new Q() };
      e.parent = byName[bone.parent && bone.parent.name] || null;
      e.Pstatic = e.parent ? null : rootQ(bone.parent);
      byName[bn] = e;
      this.list.push(e);
    }
    const hips = byName.hips;
    if (hips) {
      this.hipBone = hips.bone; this.hipP0 = hips.bone.position.clone();
      const wp = hips.bone.getWorldPosition(new THREE.Vector3()); g.worldToLocal(wp);
      this.hipRatio = (wp.y + 0.06) / actor.hipBase;
      this.hipInv = hips.Pstatic.clone().invert();
      this.hipScale = 1 / hips.bone.parent.getWorldScale(new THREE.Vector3()).x;
    }
    // ẩn hình khối cũ
    g.traverse((o) => { if (o.isMesh && !this.owns(o)) o.visible = false; });
    this.sync();
  }
  owns(o) { for (let p = o; p; p = p.parent) if (p === this.root) return true; return false; }
  /** Chép tư thế các khớp Actor sang xương. */
  sync() {
    const g = this.a.group, tmp = new Q();
    for (const e of this.list) {
      const G = chainQ(e.joint, g, false);
      e.B.copy(G).multiply(e.G0inv).multiply(e.A);
      tmp.copy(e.parent ? e.parent.B : e.Pstatic).invert();
      e.bone.quaternion.copy(tmp.multiply(e.B));
    }
    if (this.hipBone) {
      const d = this.a.hip.position.clone(); d.y -= this.a.hipBase; d.multiplyScalar(this.hipRatio * this.hipScale);
      d.applyQuaternion(this.hipInv);
      this.hipBone.position.copy(this.hipP0).add(d);
    }
  }
  /** Đổi nét mặt: shape key + mắt (đen bóng / hốc đen) + da tái. */
  face(kind) { applyFace(this.look, kind); }
}

/** Chuẩn bị đổi nét mặt cho một bản sao mô hình (vật liệu riêng). */
function faceSetup(root) {
  const L = {};
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.frustumCulled = false;
    if (o.morphTargetDictionary && o.morphTargetDictionary.smile !== undefined) L.head = o;
    if (/eye/i.test(o.material.name)) L.eyes = o;
  });
  L.eyeMat0 = L.eyes && L.eyes.material.clone();
  L.skinCol = L.head && L.head.material.color.clone();
  return L;
}
function applyFace(L, kind) {
  const b = L.head;
  if (b) {
    const w = FACES[kind] || {};
    for (const [n, i] of Object.entries(b.morphTargetDictionary)) b.morphTargetInfluences[i] = w[n] || 0;
    b.material.color.copy(L.skinCol);
    if (kind === 'pale') b.material.color.multiply(new THREE.Color(0.78, 0.84, 0.9));
  }
  if (L.eyes) {
    const m = L.eyes.material, m0 = L.eyeMat0;
    m.map = m0.map; m.color.copy(m0.color); m.roughness = m0.roughness; m.emissive.copy(m0.emissive); m.emissiveMap = m0.emissiveMap; m.emissiveIntensity = m0.emissiveIntensity;
    const glow = m0.emissive.r + m0.emissive.g + m0.emissive.b > 0.1;
    if (kind === 'black' || kind === 'hollow' || (kind === 'scream' && !glow)) {
      m.map = null; m.emissiveMap = null; m.emissive.setRGB(0, 0, 0);
      m.color.setRGB(0.004, 0.004, 0.004);
      m.roughness = kind === 'black' ? 0.05 : 1;
    }
    m.needsUpdate = true;
  }
}

// ---------- chân dung khung thoại chụp từ mô hình 3D ----------
const shots = {};
/** Ảnh chân dung (canvas 256×256) của nhân vật id với nét mặt mood; null nếu chưa có mô hình. */
export function portrait(id, mood, renderer) {
  const key = id + ':' + mood;
  if (shots[key]) return shots[key];
  const src = loaded[id];
  if (!src) { loadModel(id); return null; }
  const T = THREE, S = 256;
  const sc = new T.Scene();
  sc.background = new T.Color('#10151a');
  const root = cloneSkinned(src); sc.add(root);
  const L = faceSetup(root); applyFace(L, mood);
  root.updateMatrixWorld(true);
  const hb = root.getObjectByName('head');
  const c = hb.getWorldPosition(new T.Vector3()); c.y += 0.075; c.z += 0.01;
  sc.add(new T.HemisphereLight('#c9d4e0', '#20160f', 1.1));
  const kl = new T.DirectionalLight('#fff1dc', 2.6); kl.position.set(c.x - 0.6, c.y + 0.5, c.z + 1.2); kl.target.position.copy(c); sc.add(kl, kl.target);
  const rim = new T.DirectionalLight('#7fb0ff', 1.6); rim.position.set(c.x + 0.8, c.y + 0.3, c.z - 0.8); rim.target.position.copy(c); sc.add(rim, rim.target);
  const cam = new T.PerspectiveCamera(24, 1, 0.05, 10); cam.position.set(c.x + 0.08, c.y + 0.005, c.z + 0.78); cam.lookAt(c.x, c.y - 0.02, c.z);
  const rt = new T.WebGLRenderTarget(S, S, { samples: 4 }); rt.texture.colorSpace = T.SRGBColorSpace;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(prev);
  const px = new Uint8Array(S * S * 4); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); const im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  g.putImageData(im, 0, 0);
  rt.dispose();
  return (shots[key] = cv);
}
