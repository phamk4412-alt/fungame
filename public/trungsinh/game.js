// Trùng Sinh: 30 Giây — phần hình ảnh và điều khiển trên trình duyệt.
// Server (trungsinh/server.js) giữ zombie, máu, đồ đạc; client tự đi và vẽ chung cư 3D low-poly nhìn chéo.
import * as THREE from 'three';

// ---------- hằng số khớp với server ----------
const T = { FLOOR: 0, WALL: 1, DOOR: 2, UP: 3, DOWN: 4, SOLID: 5, PAD: 6, WINDOW: 7, HOLE: 8, LINK: 9 };
// tầng của bản đồ (server gửi trong map.levels): toà A, toà B, cống ngầm
const LV = (f) => (S.map && S.map.levels && S.map.levels[f]) || { b: 'A', n: f, name: 'Tầng ' + (f + 1), short: 'T' + (f + 1) };
const isRoofF = (f) => !!LV(f).roof;
const isSewer = (f) => !!LV(f).sewer;
const roomName = (r) => (typeof r === 'number' && r >= 1000 ? 'B' + (r - 1000) : String(r));
const linksOpen = () => S.day >= 2 && S.phase !== 'lobby' && S.phase !== 'prologue';
const portalAt = (f, x, y) => S.map && S.map.portals && S.map.portals.find((p) => p.f === f && p.x === x && p.y === y);
const SPEED = 3.2, RUN = 4.6, SNEAK = 1.7, RADIUS = 0.3, INTERACT = 1.6, ALLY = 2.5, WALL_H = 2.4;
const ITEMS = {
  mi: { icon: '🍜', name: 'Mì gói' }, hop: { icon: '🥫', name: 'Đồ hộp' }, nuoc: { icon: '💧', name: 'Chai nước' },
  bang: { icon: '🩹', name: 'Băng gạc' }, van: { icon: '🪵', name: 'Ván gỗ' },
  ong: { icon: '🔩', name: 'Ống nước' }, chai: { icon: '🍾', name: 'Chai rỗng' }, vai: { icon: '🧣', name: 'Mảnh vải' }, bom: { icon: '🔥', name: 'Bom xăng' },
  phao: { icon: '🧨', name: 'Pháo nổ' }, dan: { icon: '🔸', name: 'Hộp đạn' }, ten: { icon: '➶', name: 'Bó tên nỏ' },
};
// độ xịn (màu ô khi lục ra): 1 thường, 2 khá, 3 hiếm, 4 quý
const RARITY = { vai: 1, mi: 1, nuoc: 1, chai: 1, chao: 1, hop: 2, van: 2, ong: 2, bang: 2, dao: 2, bua: 2, phao: 2, ten: 2, dan: 3, bom: 3, gay: 3, xa: 3, giao: 3, matau: 3,
  riu: 4, katana: 4, cua: 4, no: 4, sungluc: 4, sungsan: 4 };
const RECIPES = { giao: { name: 'Giáo tự chế', need: ['ong', 'dao'] }, bom: { name: 'Bom xăng', need: ['chai', 'vai'] }, bang: { name: 'Băng gạc tạm', need: ['vai', 'nuoc'] },
  ten: { name: 'Bó tên nỏ', need: ['ong'] }, phao: { name: 'Pháo nổ', need: ['chai', 'ong'] } };
const MEMS = { ket: 'Mật mã két sắt: mở két không phải cạy.', dudoan: 'Biết trước sự kiện của đêm tới.', phanboi: 'Biết ai là kẻ hung hăng, dễ phản bội.', kho: 'Nhớ thêm 2 chỗ cất đồ quý.', thuoc: 'Nhớ tủ thuốc nhà mình: bắt đầu với băng gạc và đồ hộp.' };
const iconOf = (k) => (ITEMS[k] ? ITEMS[k].icon : (WEAPONS[k] || ['?'])[0]);
const nameOf = (k) => (ITEMS[k] ? ITEMS[k].name : (WEAPONS[k] || ['', k])[1]);
// [biểu tượng, tên, loại đạn nếu bắn xa]
const WEAPONS = { tay: ['✊', 'Tay không'], chao: ['🍳', 'Chảo gang'], dao: ['🔪', 'Dao bếp'], bua: ['🔨', 'Búa đinh'], gay: ['🏏', 'Gậy bóng chày'],
  giao: ['🔱', 'Giáo tự chế'], xa: ['🔧', 'Xà beng'], matau: ['🗡️', 'Mã tấu'], riu: ['🪓', 'Rìu cứu hoả'], katana: ['⚔️', 'Kiếm katana'], cua: ['🪚', 'Cưa máy'],
  no: ['🏹', 'Nỏ', 'ten'], sungluc: ['🔫', 'Súng lục', 'dan'], sungsan: ['💥', 'Súng săn', 'dan'] };
const KIND = { stash: 'hộp đồ giấu', fridge: 'tủ lạnh', cabinet: 'tủ bếp', wardrobe: 'tủ quần áo', desk: 'bàn làm việc', toolbox: 'thùng đồ nghề', safe: 'két sắt', airdrop: 'thùng tiếp tế', pile: 'đống đồ' };
const COLORS = ['#3fa7ff', '#ff5d8f', '#ffd23f', '#5ce17b', '#b07cff', '#ff8a3d'];
const BOT_COLORS = ['#8d6e63', '#78909c', '#9e9d24', '#6d4c41', '#5c6bc0', '#26a69a', '#ad1457'];
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- trạng thái ----------
const S = {
  ws: null, id: null, room: '', host: null, map: null, phase: 'lobby', day: 0, left: 0, seats: 0,
  surv: new Map(), zomb: new Map(), me: null, priv: { inv: [], hunger: 100, hint: '' },
  floor: 0, sendT: 0, zoom: 14, mouse: new THREE.Vector2(), keys: new Set(), aim: 0,
  shake: 0, lastHp: 100, flick: 1, phaseT: 0, introShown: false, joined: false,
  aimX: 0, aimY: 0, spec: null, deadAt: 0, hintAt: 0, hintUp: false, memFace: false, hover: null, search: null, craftOpen: false, stamina: 100, mode: 1, ev: null, fires: [], mem: JSON.parse(localStorage.getItem('ts.mem') || '[]'), gained: null,
};
const me = { f: 0, x: 2.5, y: 7.5, a: 0, onStair: false, alive: false, moving: false };
window.__ts = { S, me, toScreen: (x, y) => { const v = new THREE.Vector3(x, 0.9, y).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; } };

// ---------- renderer / cảnh ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d1016');
scene.fog = new THREE.Fog('#0d1016', 30, 70);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
const CAM_OFF = new THREE.Vector3(11, 17, 14);
const camTarget = new THREE.Vector3(13, 0, 7.5);

const hemi = new THREE.HemisphereLight('#cfe3ff', '#3a2f28', 0.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const flashlight = new THREE.SpotLight('#fff2cf', 0, 13, 0.55, 0.45, 1.3);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(512, 512);
scene.add(flashlight, flashlight.target);
const meGlow = new THREE.PointLight('#ffd9a0', 0, 5, 1.6);
scene.add(meGlow);

// ---------- vật liệu ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}
const woodTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `rgba(90,60,30,${0.08 + (i % 2) * 0.06})`; g.fillRect(0, i * 32, w, 32);
    g.fillStyle = 'rgba(40,20,10,.35)'; g.fillRect(0, i * 32, w, 2); g.fillRect(((i * 53) % 128), i * 32, 2, 32);
  }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(60,30,10,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 40, 1); }
});
const tileTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); g.strokeRect(64, 64, 64, 64); g.strokeRect(64, 0, 64, 64); g.strokeRect(0, 64, 64, 64);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
});
const concreteTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.09})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  g.strokeStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.moveTo(0, 90); g.lineTo(50, 80); g.lineTo(128, 96); g.stroke();
});
const wallTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
});
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
const mats = {
  wood: M('#ffffff', { map: woodTex }), tile: M('#ffffff', { map: tileTex, roughness: 0.6 }), concrete: M('#ffffff', { map: concreteTex }),
  wall: M('#e8e0d2', { map: wallTex }), wallTop: M('#1d1b1f'), wallTrim: M('#6e655a'),
  door: M('#7a4a2a'), frame: M('#4a3020'), plank: M('#a57a4a'), white: M('#eeeeea', { roughness: 0.4 }), steel: M('#9aa3ad', { metalness: 0.6, roughness: 0.35 }),
  dark: M('#25262b'), fabric: M('#8c3b3b'), blanket: M('#3a5a8c'), pillow: M('#f4f1ea'), sofa: M('#4f6b5a'), pot: M('#8b5a3c'), leaf: M('#3f8a4a'),
  red: M('#c43a2a'), glass: M('#9ed0ff', { emissive: '#3a6d99', emissiveIntensity: 0.25, transparent: true, opacity: 0.55, roughness: 0.1 }),
  lamp: M('#fff7e0', { emissive: '#ffe4a8', emissiveIntensity: 2 }), pad: M('#3b3d42', { map: concreteTex }), yellow: M('#f2c230'),
  blood: new THREE.MeshBasicMaterial({ color: '#5a0606', transparent: true, opacity: 0.8, depthWrite: false }),
  rust: M('#6a4a32', { metalness: 0.5, roughness: 0.6 }), iron: M('#2e3034', { metalness: 0.7, roughness: 0.45 }),
};
const sewerWater = new THREE.MeshStandardMaterial({ color: '#2f4a3a', emissive: '#1c3a22', emissiveIntensity: 0.4, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.85 });

// ---------- dựng tầng ----------
const floorGroup = new THREE.Group();
scene.add(floorGroup);
const world = new THREE.Group(); // thành phố bên dưới
scene.add(world);
let wallInst = null, wallData = [], cLights = [], cMeshes = new Map(), doorMeshes = new Map(), pileMeshes = new Map(), heli = null;
const box = (w, h, d, mat, x = 0, y = 0, z = 0, cast = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true;
  return m;
};
const cyl = (rt, rb, h, mat, seg = 10) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.castShadow = true; m.receiveShadow = true; return m; };
const tileAt = (f, x, y) => {
  const map = S.map;
  if (!map || f < 0 || f >= map.FLOORS || x < 0 || y < 0 || x >= map.W || y >= map.H) return T.WALL;
  return map.tiles[f][y * map.W + x];
};
function aptAt(f, x, y) {
  return S.map.apts.find((a) => a.f === f && x >= a.x0 && x <= a.x1 && y >= a.ya && y <= a.yb);
}
function textSprite(text, color = '#fff', size = 34, bg = 'rgba(0,0,0,.55)') {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `700 ${size}px system-ui,sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 24;
  c.width = w; c.height = size + 16;
  g.font = `700 ${size}px system-ui,sans-serif`;
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, size + 16, 10); g.fill(); }
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 12, (size + 16) / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(w / 110, (size + 16) / 110, 1);
  sp.renderOrder = 10;
  return sp;
}

function buildFloor(f) {
  for (const o of [...floorGroup.children]) floorGroup.remove(o);
  cLights = []; cMeshes = new Map(); doorMeshes = new Map(); pileMeshes = new Map(); heli = null;
  const map = S.map;
  const { W, H } = map;
  // sàn: gỗ trong căn hộ, gạch hành lang, bê tông sân thượng
  const groups = { wood: [], tile: [], concrete: [], pad: [], sewer: [] };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tileAt(f, x, y);
    if (t === T.WALL || t === T.WINDOW) continue;
    const a = aptAt(f, x, y);
    const k = isSewer(f) ? 'sewer' : isRoofF(f) ? (t === T.PAD ? 'pad' : 'concrete') : a ? 'wood' : 'tile';
    groups[k].push([x, y, a]);
  }
  const aptTint = ['#c89a6a', '#b07d52', '#d8b48a', '#a3714a', '#c4a27c', '#9b6b45'];
  for (const [k, list] of Object.entries(groups)) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1), mats[k], list.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    list.forEach(([x, y, a], i) => {
      m4.makeTranslation(x + 0.5, -0.06, y + 0.5); im.setMatrixAt(i, m4);
      if (k === 'wood') col.set(aptTint[(a.room % 10) % aptTint.length]).offsetHSL(0, 0, (((x * 7 + y * 3) % 5) - 2) * 0.012);
      else if (k === 'tile') col.set((x + y) % 2 ? '#8e98a3' : '#a3acb5');
      else if (k === 'pad') col.set('#55585e');
      else if (k === 'sewer') col.set(y >= 6 && y <= 8 && x > 0 && x < W - 1 ? '#3c4a3e' : '#4a4d48').offsetHSL(0, 0, (((x * 5 + y * 3) % 4) - 1.5) * 0.015);
      else col.set('#9a958c');
      im.setColorAt(i, col);
    });
    im.receiveShadow = true;
    floorGroup.add(im);
  }
  // tường (cắt thấp khi che người chơi), cửa sổ
  wallData = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tileAt(f, x, y);
    if (t !== T.WALL && t !== T.WINDOW) continue;
    wallData.push({ x, y, win: t === T.WINDOW, outer: x === 0 || y === 0 || x === W - 1 || y === H - 1 });
  }
  const roofH = isRoofF(f) ? 1.1 : WALL_H;
  const wallMats = [mats.wall, mats.wall, mats.wallTop, mats.wall, mats.wall, mats.wall];
  wallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallMats, wallData.length);
  wallInst.castShadow = true; wallInst.receiveShadow = true;
  wallInst.userData.h = roofH;
  const wc = new THREE.Color();
  wallData.forEach((w, i) => {
    wc.set(isSewer(f) ? '#5a5048' : LV(f).b === 'B' ? (w.outer ? '#c7cfd6' : '#e3e8ec') : w.outer ? '#d9d0c1' : '#efe6d6').offsetHSL(0, 0, ((w.x * 13 + w.y * 7) % 3) * 0.01);
    if (w.win) wc.set('#cfc6b6');
    wallInst.setColorAt(i, wc);
  });
  floorGroup.add(wallInst);
  // kính cửa sổ (sáng ban ngày, tối ban đêm)
  const wins = wallData.filter((w) => w.win);
  if (wins.length && !isRoofF(f)) {
    const gi = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 1.1, 0.8), mats.glass, wins.length);
    const m4 = new THREE.Matrix4();
    wins.forEach((w, i) => { m4.makeTranslation(w.x + 0.5, 1.45, w.y + 0.5); gi.setMatrixAt(i, m4); });
    gi.userData.wins = wins;
    floorGroup.add(gi);
    wallInst.userData.glass = gi;
  }
  // cửa căn hộ
  for (const d of map.doors.filter((d) => d.f === f)) {
    const g = new THREE.Group();
    g.position.set(d.x + 0.5, 0, d.y + 0.5);
    g.add(box(0.12, 2.2, 0.3, mats.frame, -0.5, 1.1, 0), box(0.12, 2.2, 0.3, mats.frame, 0.5, 1.1, 0), box(1.1, 0.3, 0.3, mats.frame, 0, 2.3, 0));
    const out = d.y < 7 ? 1 : -1; // phía hành lang
    const leaf = new THREE.Group();
    leaf.add(box(0.9, 2.05, 0.06, mats.door, 0.45, 1.03, 0));
    leaf.add(box(0.7, 0.7, 0.02, mats.frame, 0.45, 1.45, 0.035 * out), box(0.7, 0.6, 0.02, mats.frame, 0.45, 0.55, 0.035 * out));
    const knob = box(0.06, 0.06, 0.12, mats.steel, 0.8, 1.0, 0); leaf.add(knob);
    const hinge = new THREE.Group(); hinge.position.set(-0.45, 0, 0); hinge.add(leaf); hinge.rotation.y = out * 1.25;
    g.add(hinge);
    // cánh cửa vỡ nằm dưới sàn
    const wreck = new THREE.Group();
    { const a = box(0.5, 0.06, 1.0, mats.door, -0.15, 0.04, out * 0.55, false); a.rotation.y = 0.4; const b = box(0.35, 0.05, 0.7, mats.door, 0.3, 0.035, out * 0.9, false); b.rotation.y = -0.7; wreck.add(a, b);
      for (let i = 0; i < 6; i++) { const c = box(0.05, 0.03, 0.18, mats.plank, (Math.random() - 0.5) * 0.9, 0.02, out * (0.3 + Math.random() * 0.8), false); c.rotation.y = Math.random() * 3; wreck.add(c); } }
    wreck.visible = false; g.add(wreck);
    const bar = new THREE.Group();
    for (let i = 0; i < 4; i++) { const p = box(1.15, 0.16, 0.07, mats.plank, 0, 0.45 + (i % 2) * 0.9 + (i >> 1) * 0.35, out * 0.08); p.rotation.z = (i % 2 ? -1 : 1) * 0.22; p.visible = false; bar.add(p); }
    g.add(bar);
    const label = textSprite(roomName(d.room), '#ffe9c4', 30, 'rgba(40,24,12,.8)');
    label.position.set(0, 2.75, out * 0.2); label.scale.multiplyScalar(0.8);
    g.add(label);
    // khoá + thanh độ bền khi cửa đóng
    const lock = new THREE.Group(); lock.position.set(0, 3.25, out * 0.2); lock.visible = false; g.add(lock);
    const hpBg = box(1.0, 0.09, 0.02, new THREE.MeshBasicMaterial({ color: '#111' }), 0, 2.48, out * 0.2, false);
    const hpFg = box(1.0, 0.07, 0.03, new THREE.MeshBasicMaterial({ color: '#5fe08a' }), 0, 2.48, out * 0.2, false);
    hpBg.visible = hpFg.visible = false; g.add(hpBg, hpFg);
    floorGroup.add(g);
    const dm = { g, bar, hinge, wreck, lock, hpBg, hpFg, d, out, rot: hinge.rotation.y, lockKey: '' };
    doorMeshes.set(d.id, dm);
    updateDoorMesh(dm);
  }
  // cổng: cầu thang, nắp cống, thang dưới cống, cầu tạm, ván qua cửa sổ
  for (const p of (map.portals || []).filter((q) => q.f === f)) floorGroup.add(portalMesh(p, f));
  // đồ đạc
  for (const fu of map.furniture.filter((q) => q.f === f)) floorGroup.add(furnitureMesh(fu));
  for (const c of map.containers.filter((q) => q.f === f)) {
    const m = containerMesh(c);
    floorGroup.add(m);
    cMeshes.set(c.id, m);
    updateContainer(c);
  }
  for (const p of map.piles.filter((q) => q.f === f)) addPileMesh(p);
  // đèn trần hành lang
  if (isSewer(f)) {
    // cống: đèn vàng đục, nước chảy giữa đường cống, ống nước dọc tường
    for (const x of [4.5, 12.5, 21.5]) {
      const l = new THREE.PointLight('#c9d77a', 3, 8, 1.6); l.position.set(x, 2.2, 7.5);
      const fix = box(0.3, 0.2, 0.3, mats.lamp, x, 2.3, 6.1, false);
      floorGroup.add(l, fix); cLights.push({ l, fix, seed: Math.random() * 100 });
    }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(W - 2, 1.1), sewerWater);
    water.rotation.x = -Math.PI / 2; water.position.set(W / 2, 0.015, 7.5); floorGroup.add(water);
    for (const y of [6.08, 8.92]) { const pipe = cyl(0.12, 0.12, W - 2, mats.rust, 8); pipe.rotation.z = Math.PI / 2; pipe.position.set(W / 2, 1.7, y); floorGroup.add(pipe); }
    for (const [x, y] of [[8, 6], [17, 8]]) { const v = cyl(0.25, 0.25, 0.5, mats.rust, 10); v.rotation.x = Math.PI / 2; v.position.set(x + 0.5, 0.6, y + (y < 7 ? 0.1 : 0.9)); floorGroup.add(v); }
  } else if (!isRoofF(f)) {
    for (const x of [6.5, 13.5, 20.5]) {
      const l = new THREE.PointLight('#ffe2b0', 6, 9, 1.6);
      l.position.set(x, 2.35, 7.5);
      const fix = box(0.7, 0.06, 0.18, mats.lamp, x, 2.5, 7.5, false);
      floorGroup.add(l, fix);
      cLights.push({ l, fix, seed: Math.random() * 100 });
    }
    for (const a of map.apts.filter((q) => q.f === f)) {
      const lamp = box(0.35, 0.05, 0.35, mats.lamp, (a.x0 + a.x1 + 1) / 2, 2.55, (a.ya + a.yb + 1) / 2, false);
      floorGroup.add(lamp);
    }
  } else if (f === map.ROOF) {
    // sân thượng: chữ H, đèn viền bãi đáp
    const h = box(0.35, 0.02, 3, mats.yellow, 16.6, 0.01, 7.5, false), h2 = box(0.35, 0.02, 3, mats.yellow, 19.4, 0.01, 7.5, false), h3 = box(2.8, 0.02, 0.35, mats.yellow, 18, 0.01, 7.5, false);
    floorGroup.add(h, h2, h3);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const b = box(0.12, 0.1, 0.12, M('#ff3b2f', { emissive: '#ff3b2f', emissiveIntensity: 2 }), 18 + Math.cos(a) * 2.9, 0.05, 7.5 + Math.sin(a) * 2.4, false);
      b.userData.blink = i; floorGroup.add(b);
    }
    // lan can
    for (let x = 0; x < W; x++) for (const y of [0, H - 1]) floorGroup.add(box(1, 0.08, 0.08, mats.steel, x + 0.5, 1.15, y + 0.5));
    // nhà thang
    const st = box(2, 2.6, 3, mats.wall, 1.5, 1.3, 8.0); floorGroup.add(st);
    heli = makeHeli(); heli.position.set(18, 0, 7.5); heli.visible = false; floorGroup.add(heli);
  } else {
    for (let x = 0; x < W; x++) for (const y of [0, H - 1]) floorGroup.add(box(1, 0.08, 0.08, mats.steel, x + 0.5, 1.15, y + 0.5));
    floorGroup.add(box(1.4, 2.6, 1.6, mats.wall, 1.5, 1.3, 9.4));
  }
  buildCity(f);
  S.builtFloor = f;
  S.builtVer = S.mapVer;
}

// ---------- cửa: đóng thì chỉ chủ cửa và liên minh của chủ đi qua ----------
const DOORCFG = { closeHp: 60, plankHp: 110 };
const lockSprites = {};
function lockSprite(kind) {
  if (!lockSprites[kind]) {
    const [t, c, bg] = kind === 'mine' ? ['🔒 CỬA CỦA BẠN', '#c9ffd8', 'rgba(10,60,30,.85)'] : kind === 'ally' ? ['🔒 ĐỒNG MINH', '#c9ffd8', 'rgba(10,60,30,.85)'] : ['🔒 ĐÃ KHOÁ', '#ffd0c8', 'rgba(90,10,6,.85)'];
    lockSprites[kind] = textSprite(t, c, 26, bg);
  }
  return lockSprites[kind].clone();
}
const doorSt = (id) => (S.doorSt && S.doorSt.get(id)) || { closed: 0, owner: null, hp: 0, planks: 0, broken: 0 };
/** Mình có đi qua được cửa này không (giống luật trên server). */
function canPassLocal(st) {
  if (!st.closed) return true;
  if (st.owner === S.id) return true;
  const o = S.surv.get(st.owner);
  return !!(o && o.al && o.tm && S.me && o.tm === S.me.tm);
}
function doorAtTile(f, x, y) {
  return S.map && S.map.doors.find((d) => d.f === f && d.x === x && d.y === y);
}
function updateDoorMesh(dm) {
  const st = doorSt(dm.d.id);
  dm.wreck.visible = !!st.broken && !st.closed;
  dm.hinge.visible = !(st.broken && !st.closed);
  dm.bar.children.forEach((p, i) => { p.visible = i < st.planks * 2; });
  const key = st.closed ? (st.owner === S.id ? 'mine' : canPassLocal(st) ? 'ally' : 'lock') : '';
  if (key !== dm.lockKey) { dm.lock.clear(); if (key) { const sp = lockSprite(key); sp.scale.multiplyScalar(0.7); dm.lock.add(sp); } dm.lockKey = key; }
  dm.lock.visible = !!key;
  const max = DOORCFG.closeHp + st.planks * DOORCFG.plankHp;
  const k = clamp(st.hp / max, 0, 1);
  dm.hpBg.visible = dm.hpFg.visible = !!st.closed;
  dm.hpFg.scale.x = Math.max(0.01, k); dm.hpFg.position.x = -(1 - k) / 2;
  dm.hpFg.material.color.set(k > 0.6 ? '#5fe08a' : k > 0.3 ? '#ffc04a' : '#ff4b36');
}
function syncDoors(list) {
  const next = new Map();
  for (const [id, closed, owner, hp, planks, broken] of list || []) next.set(id, { closed, owner, hp, planks, broken });
  S.doorSt = next;
  for (const d of S.map ? S.map.doors : []) { const st = doorSt(d.id); d.closed = st.closed; d.owner = st.owner; }
  for (const dm of doorMeshes.values()) updateDoorMesh(dm);
}
function animDoors(dt) {
  for (const dm of doorMeshes.values()) {
    const st = doorSt(dm.d.id);
    // cửa đóng: hé ra khi chủ cửa hoặc đồng minh đang bước qua
    let target = dm.out * 1.25;
    if (st.closed) {
      const o = S.surv.get(st.owner);
      const passing = [...S.surv.values()].some((e) => e.al && !e.bd && e.f === S.floor && Math.abs(e.x - dm.d.x - 0.5) < 0.75 && Math.abs(e.y - dm.d.y - 0.5) < 0.75
        && (e.id === st.owner || (o && o.tm && e.tm === o.tm)));
      target = passing ? dm.out * 0.9 : 0;
    }
    dm.rot += (target - dm.rot) * Math.min(1, dt * 10);
    dm.hinge.rotation.y = dm.rot;
    if (dm.lock.visible) dm.lock.position.y = 3.25 + Math.sin(performance.now() / 300 + dm.d.id) * 0.04;
  }
}

/** Hình cho cổng nối tầng: cầu thang lên/xuống, nắp cống, thang leo dưới cống, cầu tạm, ván qua cửa sổ. */
function portalMesh(p, f) {
  const g = new THREE.Group();
  g.position.set(p.x + 0.5, 0, p.y + 0.5);
  const tag = (text, c, bg, y = 1.9) => { const t = textSprite(text, c, 26, bg); t.position.set(0, y, 0); t.scale.multiplyScalar(0.8); g.add(t); return t; };
  const t = tileAt(f, p.x, p.y);
  const toName = LV(p.to.f).name;
  if (p.kind === 'stairs' && t === T.UP) {
    g.position.z -= 0.5;
    for (let i = 0; i < 5; i++) g.add(box(0.95, 0.18 * (i + 1), 0.2, mats.concrete, 0, 0.09 * (i + 1), -0.4 + i * 0.2));
    tag('▲ ' + toName.toUpperCase(), '#bfe7ff', 'rgba(10,30,50,.8)');
  } else if (p.kind === 'stairs') {
    g.add(box(0.95, 0.02, 0.95, mats.dark, 0, 0.005, 0, false));
    for (let i = 0; i < 4; i++) g.add(box(0.9, 0.06, 0.18, mats.concrete, 0, -0.05 - i * 0.12, -0.35 + i * 0.22, false));
    tag('▼ ' + toName.toUpperCase(), '#ffd4bf', 'rgba(50,20,10,.8)', 1.6);
  } else if (p.kind === 'hole' && isSewer(f)) {
    // thang sắt leo lên nắp cống
    for (const x of [-0.25, 0.25]) g.add(box(0.05, 2.4, 0.05, mats.rust, x, 1.2, -0.3));
    for (let i = 0; i < 7; i++) g.add(box(0.5, 0.04, 0.04, mats.rust, 0, 0.3 + i * 0.32, -0.3));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 16), new THREE.MeshBasicMaterial({ color: '#c9d77a', transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    tag('⬆ ' + toName.toUpperCase() + (p.to.y > 9 ? ' · CĂN ' + roomName((LV(p.to.f).b === 'B' ? 1000 : 0) + 105) : ''), '#e4f0b0', 'rgba(30,40,10,.85)', 2.7);
  } else if (p.kind === 'hole') {
    const lid = cyl(0.42, 0.42, 0.04, mats.iron, 18); lid.position.set(0.25, 0.03, 0.15); g.add(lid);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.4, 18), new THREE.MeshBasicMaterial({ color: '#050505' })); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.012; g.add(hole);
    for (let i = 0; i < 4; i++) { const b = box(0.6, 0.012, 0.04, mats.dark, 0.25, 0.055, 0.15 - 0.2 + i * 0.13, false); g.add(b); }
    tag('⬇ CỐNG NGẦM', '#e4f0b0', 'rgba(30,40,10,.85)', 1.3);
  } else {
    // cầu tạm / ván bắc sang toà bên cạnh (chỉ hiện khi đã mở, từ ngày 2)
    const dir = p.x === 0 ? -1 : 1;
    const deck = new THREE.Group(); deck.userData.link = true;
    const len = 7.5;
    const drop = (LV(p.to.f).n - LV(f).n) * 3; // hai mái lệch nhau một tầng: cầu dốc
    const n = Math.ceil(len / 0.35);
    for (let i = 0; i < n; i++) { const k = i / n; const pl = box(0.32, 0.06, p.kind === 'bridge' ? 1.2 : 0.7, mats.plank, dir * (0.2 + i * 0.35), 0.02 + drop * k, 0, true); pl.rotation.y = (Math.random() - 0.5) * 0.08; deck.add(pl); }
    if (p.kind === 'bridge') for (const z of [-0.65, 0.65]) for (let i = 0; i <= 7; i++) deck.add(box(0.05, 0.9, 0.05, mats.rust, dir * i, 0.45 + drop * (i / len), z));
    if (p.kind === 'bridge') for (const z of [-0.65, 0.65]) { const r = box(Math.hypot(len, drop), 0.05, 0.05, mats.rust, dir * len / 2, 0.9 + drop / 2, z); r.rotation.z = Math.atan2(drop, dir * len); deck.add(r); }
    g.add(deck);
    const closed = new THREE.Group(); closed.userData.unlink = true;
    closed.add(box(0.15, 0.9, 1.0, mats.red, 0, 0.45, 0));
    const ct = textSprite('🚧 MỞ TỪ NGÀY 2', '#ffd0c8', 24, 'rgba(90,10,6,.85)'); ct.position.set(0, 1.5, 0); ct.scale.multiplyScalar(0.8); closed.add(ct);
    g.add(closed);
    tag((p.kind === 'bridge' ? '🌉 ' : '🪵 ') + toName.toUpperCase(), '#ffe9c4', 'rgba(40,24,12,.85)', 2.2).userData.link = true;
  }
  return g;
}

function furnitureMesh(fu) {
  const g = new THREE.Group();
  const cx = fu.x + fu.w / 2, cy = fu.y + fu.h / 2;
  g.position.set(cx, 0, cy);
  switch (fu.kind) {
    case 'bed':
      g.add(box(fu.w - 0.1, 0.35, fu.h - 0.1, mats.frame, 0, 0.18, 0), box(fu.w - 0.2, 0.2, fu.h - 0.2, mats.pillow, 0, 0.45, 0));
      g.add(box(fu.w - 0.15, 0.08, (fu.h - 0.2) * 0.6, mats.blanket, 0, 0.58, (fu.y > 7 ? -1 : 1) * 0.3));
      g.add(box(0.5, 0.15, 0.35, mats.pillow, -0.35, 0.62, (fu.y > 7 ? 1 : -1) * 0.6), box(0.5, 0.15, 0.35, mats.pillow, 0.35, 0.62, (fu.y > 7 ? 1 : -1) * 0.6));
      g.add(box(fu.w - 0.1, 0.9, 0.1, mats.frame, 0, 0.45, (fu.y > 7 ? 1 : -1) * (fu.h / 2 - 0.05)));
      break;
    case 'sofa':
      g.add(box(0.85, 0.35, 0.8, mats.sofa, 0, 0.2, 0), box(0.85, 0.5, 0.2, mats.sofa, 0, 0.5, fu.y > 7 ? 0.3 : -0.3), box(0.15, 0.45, 0.8, mats.sofa, -0.42, 0.3, 0), box(0.15, 0.45, 0.8, mats.sofa, 0.42, 0.3, 0));
      break;
    case 'rug': {
      const r = box(fu.w - 0.2, 0.02, fu.h - 0.1, M(['#7d2f3a', '#2f5d7d', '#6d7d2f'][fu.x % 3]), 0, 0.012, 0, false);
      g.add(r);
      g.add(box(0.7, 0.4, 0.5, mats.frame, 0, 0.2, 0));
      break;
    }
    case 'plant': {
      const p = cyl(0.18, 0.14, 0.35, mats.pot); p.position.y = 0.18; g.add(p);
      for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.ConeGeometry(0.25 - i * 0.05, 0.5, 6), mats.leaf); l.position.y = 0.55 + i * 0.25; l.castShadow = true; g.add(l); }
      break;
    }
    case 'bench':
      g.add(box(0.9, 0.08, 0.35, mats.plank, 0, 0.42, 0.3), box(0.08, 0.42, 0.3, mats.steel, -0.35, 0.21, 0.3), box(0.08, 0.42, 0.3, mats.steel, 0.35, 0.21, 0.3));
      break;
    case 'tank': {
      const t = cyl(0.9, 0.9, 1.6, mats.steel, 16); t.position.y = 1.1; g.add(t);
      for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) g.add(box(0.1, 0.4, 0.1, mats.dark, dx, 0.2, dz));
      break;
    }
    case 'ac':
      g.add(box(0.9, 0.7, 0.6, mats.white, 0, 0.35, 0));
      { const fan = cyl(0.25, 0.25, 0.05, mats.dark, 12); fan.rotation.x = Math.PI / 2; fan.position.set(0, 0.38, 0.31); g.add(fan); }
      break;
    default:
  }
  return g;
}

function containerMesh(c) {
  const g = new THREE.Group();
  g.position.set(c.x + 0.5, 0, c.y + 0.5);
  const back = c.y < 7 ? -1 : 1; // tủ dựa tường phía nào
  switch (c.kind) {
    case 'fridge':
      g.add(box(0.8, 1.85, 0.7, mats.white, 0, 0.93, 0), box(0.04, 0.5, 0.05, mats.steel, 0.3, 1.25, -back * 0.37), box(0.82, 0.02, 0.72, mats.dark, 0, 1.2, 0));
      break;
    case 'cabinet':
      g.add(box(0.95, 0.85, 0.7, M('#c9b89a'), 0, 0.43, 0), box(1, 0.06, 0.75, M('#3c3a38'), 0, 0.88, 0));
      g.add(box(0.95, 0.6, 0.35, M('#c9b89a'), 0, 1.9, back * 0.18));
      { const pot = cyl(0.14, 0.12, 0.16, mats.steel); pot.position.set(-0.2, 0.99, 0); g.add(pot); }
      break;
    case 'wardrobe':
      g.add(box(0.9, 2.0, 0.65, M('#6b4a33'), 0, 1.0, 0), box(0.02, 1.8, 0.02, mats.dark, 0, 1.0, -back * 0.33));
      break;
    case 'desk':
      g.add(box(0.95, 0.06, 0.6, M('#8a6a4a'), 0, 0.75, 0), box(0.06, 0.72, 0.55, M('#5a4a3a'), -0.42, 0.36, 0), box(0.06, 0.72, 0.55, M('#5a4a3a'), 0.42, 0.36, 0));
      { const lap = box(0.4, 0.02, 0.28, mats.dark, 0, 0.79, 0); g.add(lap); const scr = box(0.4, 0.26, 0.02, M('#1a1d24', { emissive: '#3d6cff', emissiveIntensity: 0.5 }), 0, 0.92, back * 0.13); g.add(scr); }
      break;
    case 'safe': {
      g.add(box(0.75, 0.85, 0.7, M('#3b4048', { metalness: 0.6, roughness: 0.35 }), 0, 0.43, 0));
      const dial = cyl(0.12, 0.12, 0.05, mats.steel, 14); dial.rotation.x = Math.PI / 2; dial.position.set(0.12, 0.5, -back * 0.37); g.add(dial);
      g.add(box(0.05, 0.25, 0.05, mats.steel, -0.2, 0.5, -back * 0.37));
      break;
    }
    case 'airdrop': {
      g.add(box(0.9, 0.7, 0.9, M('#4f6b3a'), 0, 0.35, 0), box(0.94, 0.08, 0.94, M('#d8c690'), 0, 0.35, 0));
      const chute = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), M('#e8e2d0', { side: THREE.DoubleSide }));
      chute.scale.y = 0.4; chute.position.set(0.3, 0.72, 0.2); chute.rotation.z = 1.2; g.add(chute);
      const beacon = new THREE.PointLight('#ff4a2a', 4, 5); beacon.position.y = 1.2; g.add(beacon);
      break;
    }
    case 'stash':
      g.add(box(0.9, 0.55, 0.65, M('#3f4a2e'), 0, 0.28, 0), box(0.94, 0.06, 0.7, M('#2a311f'), 0, 0.58, 0));
      g.add(box(0.95, 0.08, 0.08, mats.rust, 0, 0.3, 0.3), box(0.95, 0.08, 0.08, mats.rust, 0, 0.3, -0.3));
      { const bag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), M('#6a5a3a')); bag.scale.y = 0.6; bag.position.set(0.15, 0.72, 0); g.add(bag); }
      break;
    case 'toolbox':
      g.add(box(0.85, 0.5, 0.5, mats.red, 0, 0.25, 0), box(0.5, 0.06, 0.06, mats.dark, 0, 0.55, 0));
      { const ext = cyl(0.1, 0.1, 0.55, mats.red); ext.position.set(0.3, 0.8, 0.1); g.add(ext); }
      break;
    default:
  }
  // ánh lấp lánh khi còn đồ
  const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: '#ffd77a' }));
  sp.position.y = c.kind === 'fridge' || c.kind === 'wardrobe' ? 2.25 : c.kind === 'cabinet' ? 2.45 : c.kind === 'airdrop' ? 1.5 : 1.25;
  if (c.kind === 'safe' || c.kind === 'airdrop' || c.kind === 'stash') sp.material = new THREE.MeshBasicMaterial({ color: '#ff9a3d' });
  sp.userData.sparkle = true;
  g.add(sp);
  g.userData.sparkle = sp;
  return g;
}
function updateContainer(c) {
  const m = cMeshes.get(c.id);
  if (m) m.userData.sparkle.visible = c.n > 0;
}
function addPileMesh(p) {
  const g = new THREE.Group();
  g.position.set(p.x, 0, p.y);
  const bag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), M('#4a5a3a'));
  bag.scale.set(1, 0.6, 1); bag.position.y = 0.16; bag.castShadow = true; g.add(bag);
  g.add(box(0.3, 0.12, 0.2, M('#a33'), 0.22, 0.06, 0.12));
  const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: '#9effa8' }));
  sp.position.y = 0.75; g.add(sp); g.userData.sparkle = sp;
  const hit = box(0.8, 0.5, 0.8, HIT_MAT, 0.05, 0.25, 0.03, false); hit.visible = false; g.add(hit); // đống nhỏ: nới chỗ trỏ tâm cho dễ trúng
  floorGroup.add(g);
  pileMeshes.set(p.id, g);
}

// thành phố xung quanh: nhà cao tầng với cửa sổ sáng, đường phố bên dưới
const cityWinTex = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#20242c'; g.fillRect(0, 0, w, h);
  for (let y = 4; y < h; y += 10) for (let x = 4; x < w; x += 10) {
    const r = Math.random();
    g.fillStyle = r < 0.25 ? '#ffcf7a' : r < 0.32 ? '#9fd0ff' : '#14171d';
    g.fillRect(x, y, 6, 6);
  }
});
let cityMats = null, fires = [];
const B_OFF = 33; // toà B nằm cách toà A 7 ô về phía đông
function buildCity(f) {
  for (const o of [...world.children]) world.remove(o);
  fires = [];
  // thành phố vẽ theo toạ độ toà A; đứng ở toà B thì dời cả thành phố sang trái 33 ô; dưới cống thì không thấy gì
  const lv = LV(f);
  world.visible = !lv.sewer;
  world.position.x = lv.b === 'B' ? -B_OFF : 0;
  if (lv.sewer) return;
  const ground = -(lv.n * 3) - 0.3;
  if (!cityMats) cityMats = { win: new THREE.MeshStandardMaterial({ map: cityWinTex, emissiveMap: cityWinTex, emissive: '#ffffff', emissiveIntensity: 0.7, roughness: 0.9 }), road: M('#25272b'), side: M('#4a4c50') };
  const road = box(140, 0.2, 140, cityMats.road, 13, ground - 0.1, 7.5, false);
  world.add(road);
  for (const z of [-4, 19]) { const s = box(140, 0.1, 0.2, M('#e8e3c8'), 13, ground + 0.02, z, false); world.add(s); }
  // thân toà nhà mình (các tầng dưới)
  // thân toà mình thấp hơn sàn 0,15 để không giành chỗ vẽ với mặt sàn (vệt tam giác trắng)
  // toà bên cạnh cao hơn tầng mình thì cắt bớt (trừ khi đứng trên mái) để khỏi che mất tầng đang chơi
  const cap = (full) => (lv.roof ? full : Math.min(full, lv.n * 3 + 0.15));
  const hA = lv.b === 'A' ? lv.n * 3 + 0.15 : cap(12.3), hB = lv.b === 'B' ? lv.n * 3 + 0.15 : cap(9.3);
  world.add(box(26, hA, 15, lv.b === 'A' ? mats.wall : cityMats.win, 13, ground + hA / 2, 7.5, false));
  world.add(box(26, hB, 15, lv.b === 'B' ? mats.wall : cityMats.win, B_OFF + 13, ground + hB / 2, 7.5, false));
  if (lv.b === 'A' && hB === 9.3) world.add(box(26.4, 0.3, 15.4, M('#8a8f96'), B_OFF + 13, ground + hB, 7.5, false));
  if (lv.b === 'B' && hA === 12.3) world.add(box(26.4, 0.3, 15.4, M('#8a8f96'), 13, ground + hA, 7.5, false));
  const rng = mulberry(7);
  const spots = [[-14, -12], [-14, 6], [-14, 22], [2, -18], [18, -18], [40, -18], [-30, -4], [-4, -32], [68, 4], [56, -30]];
  for (const [x, z] of spots) {
    const h = 6 + rng() * 22;
    const top = ground + h;
    const b = box(9 + rng() * 5, h, 9 + rng() * 5, cityMats.win, x, ground + h / 2, z, false);
    b.material = cityMats.win;
    world.add(b, box(b.geometry.parameters.width + 0.3, 0.3, b.geometry.parameters.depth + 0.3, M('#2c2f36'), x, top, z, false));
  }
  // xe cháy sau khi dịch bùng
  for (const [x, z] of [[-3, -5], [30, 20], [8, 21]]) {
    const car = new THREE.Group();
    car.add(box(1.8, 0.6, 3.6, M('#3a2d2a'), 0, 0.5, 0), box(1.6, 0.5, 1.8, M('#1a1a1a'), 0, 1.05, -0.2));
    car.position.set(x, ground, z); car.rotation.y = rng() * 3;
    const fl = new THREE.PointLight('#ff7a2a', 0, 16, 1.4); fl.position.set(x, ground + 2, z);
    const fm = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 6), new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.85 }));
    fm.position.set(x, ground + 1.9, z);
    world.add(car, fl, fm);
    fires.push({ fl, fm });
  }
}
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function makeHeli() {
  const g = new THREE.Group();
  const bodyM = M('#e8e6df', { roughness: 0.4 }), stripe = M('#d6362a');
  const b = box(1.8, 1.4, 3.6, bodyM, 0, 1.25, 0); g.add(b);
  g.add(box(1.82, 0.3, 3.62, stripe, 0, 1.0, 0));
  g.add(box(1.5, 0.9, 1.0, M('#6fb4e0', { roughness: 0.1, emissive: '#235', emissiveIntensity: 0.4 }), 0, 1.45, -1.9));
  g.add(box(0.4, 0.4, 3.2, bodyM, 0, 1.55, 3.2), box(0.1, 1.0, 0.7, stripe, 0, 2.0, 4.6));
  g.add(box(0.1, 0.1, 3.4, mats.dark, -0.8, 0.15, 0), box(0.1, 0.1, 3.4, mats.dark, 0.8, 0.15, 0));
  const rotor = new THREE.Group(); rotor.position.y = 2.15;
  rotor.add(box(7, 0.05, 0.25, mats.dark), box(0.25, 0.05, 7, mats.dark));
  g.add(rotor); g.userData.rotor = rotor;
  const beacon = new THREE.PointLight('#ff3b2f', 3, 8); beacon.position.set(0, 2.4, 0); g.add(beacon); g.userData.beacon = beacon;
  const search = new THREE.SpotLight('#ffffff', 60, 30, 0.45, 0.5, 1.2); search.position.set(0, 1, -2); search.target.position.set(-6, 0, -4);
  g.add(search, search.target);
  g.rotation.y = Math.PI / 2;
  return g;
}

// ---------- nhân vật low-poly ----------
const HIT_MAT = new THREE.MeshBasicMaterial();
const skinTones = ['#f1c7a1', '#d9a67a', '#b98157', '#e8b48c'];
function makeHuman(shirt, opts = {}) {
  const z = !!opts.zombie;
  const skin = M(z ? ['#8fa27a', '#7d9070', '#9a9b7a', '#86977d'][opts.look % 4] : skinTones[opts.look % 4 || 0]);
  const shirtM = M(shirt), pants = M(z ? '#3d3a35' : '#2c3446'), hair = M(z ? '#2a2620' : ['#1b1410', '#3b2414', '#0f0f10', '#5a3a20'][opts.look % 4 || 0]);
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const torso = box(0.42, 0.55, 0.26, shirtM, 0, 1.05, 0); body.add(torso);
  const head = box(0.32, 0.32, 0.3, skin, 0, 1.55, 0); body.add(head);
  body.add(box(0.34, 0.1, 0.32, hair, 0, 1.73, 0));
  const eyeM = z ? new THREE.MeshBasicMaterial({ color: '#ff2a1a' }) : M('#111');
  const e1 = box(0.05, 0.05, 0.02, eyeM, 0.08, 1.58, 0.16, false), e2 = box(0.05, 0.05, 0.02, eyeM, -0.08, 1.58, 0.16, false);
  body.add(e1, e2);
  const limb = (w, h, mat, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); const m = box(w, h, w, mat, 0, -h / 2, 0); p.add(m); return p; };
  const armL = limb(0.13, 0.55, shirtM, 0.29, 1.3), armR = limb(0.13, 0.55, shirtM, -0.29, 1.3);
  armL.children[0].add(box(0.12, 0.12, 0.12, skin, 0, -0.3, 0)); armR.children[0].add(box(0.12, 0.12, 0.12, skin, 0, -0.3, 0));
  const legL = limb(0.16, 0.6, pants, 0.11, 0.62), legR = limb(0.16, 0.6, pants, -0.11, 0.62);
  body.add(armL, armR, legL, legR);
  // mô hình quay mặt về +z, xoay để mặt về +x (hướng 0)
  body.rotation.y = Math.PI / 2;
  const weapon = new THREE.Group(); weapon.position.set(0, -0.55, 0.05); armR.add(weapon);
  if (z) { armL.rotation.x = -1.35; armR.rotation.x = -1.25; torso.rotation.x = 0.25; head.position.z = 0.08; }
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.015; g.add(sh);
  const mats2 = [skin, shirtM, pants, hair];
  // hộp vô hình rộng hơn người một chút để trỏ tâm cho dễ trúng
  const hit = box(0.7, 1.85, 0.7, HIT_MAT, 0, 0.93, 0, false); hit.visible = false; g.add(hit);
  return { g, hit, body, torso, head, armL, armR, legL, legR, weapon, mats: mats2, zombie: z, phase: Math.random() * 6, wpn: null, hitT: 0 };
}
function setWeapon(h, w) {
  if (h.wpn === w) return;
  h.wpn = w;
  h.weapon.clear();
  const add = (m) => { h.weapon.add(m); return m; };
  h.weapon.rotation.x = 0;
  h.aim = !!(WEAPONS[w] && WEAPONS[w][2]);
  const rod = (r, len, mat, z) => { const b = cyl(r, r, len, mat); b.rotation.x = Math.PI / 2; b.position.z = z; return add(b); };
  if (w === 'gay') { const b = cyl(0.05, 0.03, 0.9, M('#c99a5a')); b.rotation.x = Math.PI / 2; b.position.z = 0.4; add(b); }
  else if (w === 'dao') { add(box(0.03, 0.04, 0.12, mats.dark, 0, 0, 0.05)); add(box(0.02, 0.06, 0.3, mats.steel, 0, 0, 0.25)); }
  else if (w === 'xa') { rod(0.03, 0.85, wMats.redSteel, 0.38); add(box(0.05, 0.15, 0.05, wMats.redSteel, 0, 0.06, 0.8)); }
  else if (w === 'riu') { rod(0.035, 0.9, wMats.wood, 0.4); add(box(0.04, 0.3, 0.22, mats.red, 0, 0.12, 0.78)); add(box(0.045, 0.06, 0.1, mats.steel, 0, -0.04, 0.84)); }
  else if (w === 'chao') { rod(0.025, 0.32, mats.dark, 0.14); const p = cyl(0.19, 0.16, 0.05, wMats.iron, 16); p.position.z = 0.48; add(p); }
  else if (w === 'bua') { rod(0.028, 0.42, wMats.wood, 0.2); add(box(0.06, 0.07, 0.2, wMats.iron, 0, 0, 0.42)).rotation.x = Math.PI / 2; }
  else if (w === 'matau') { add(box(0.04, 0.05, 0.16, mats.dark, 0, 0, 0.05)); const b = add(box(0.015, 0.1, 0.55, wMats.blade, 0, 0.02, 0.4)); b.scale.y = 1; add(box(0.016, 0.13, 0.12, wMats.blade, 0, 0.035, 0.62)); }
  else if (w === 'katana') { add(box(0.035, 0.035, 0.24, wMats.wrap, 0, 0, 0.08)); const g = cyl(0.06, 0.06, 0.015, wMats.gold, 12); g.rotation.x = Math.PI / 2; g.position.z = 0.21; add(g); add(box(0.012, 0.045, 0.85, wMats.blade, 0, 0.01, 0.64)); }
  else if (w === 'cua') { add(box(0.16, 0.2, 0.34, wMats.orange, 0, 0.02, 0.12)); add(box(0.03, 0.09, 0.55, wMats.iron, 0, 0, 0.55)); add(box(0.035, 0.1, 0.58, wMats.chain, 0, 0, 0.55)).scale.set(1, 1.05, 1); add(box(0.04, 0.03, 0.18, mats.dark, 0, 0.13, 0.08)); }
  else if (w === 'no') {
    h.weapon.rotation.x = 1.45;
    add(box(0.06, 0.07, 0.62, wMats.wood, 0, 0, 0.25)); add(box(0.72, 0.035, 0.05, wMats.iron, 0, 0.02, 0.5));
    add(box(0.68, 0.006, 0.006, mats.pillow, 0, 0.03, 0.4)); add(box(0.02, 0.02, 0.42, wMats.gold, 0, 0.05, 0.38));
  } else if (w === 'sungluc') {
    h.weapon.rotation.x = 1.45;
    add(box(0.05, 0.13, 0.07, mats.dark, 0, -0.04, 0.02)); add(box(0.055, 0.06, 0.26, wMats.gun, 0, 0.05, 0.1));
  } else if (w === 'sungsan') {
    h.weapon.rotation.x = 1.45;
    add(box(0.07, 0.11, 0.3, wMats.wood, 0, -0.02, -0.08)); add(box(0.075, 0.08, 0.2, wMats.gun, 0, 0.02, 0.14));
    rod(0.022, 0.62, wMats.gun, 0.5).position.y = 0.04; rod(0.02, 0.4, wMats.wood, 0.4).position.y = -0.02;
  }
}
const wMats = {
  wood: M('#7a4a2a'), iron: M('#3b3d42', { metalness: 0.6, roughness: 0.4 }), redSteel: M('#b02b22', { metalness: 0.4, roughness: 0.4 }),
  blade: M('#d9dde2', { metalness: 0.9, roughness: 0.15 }), wrap: M('#1c1c2a'), gold: M('#c9a23a', { metalness: 0.8, roughness: 0.3 }),
  orange: M('#f07a1a', { roughness: 0.5 }), chain: M('#2a2a2a', { metalness: 0.7, roughness: 0.4, transparent: true, opacity: 0.6 }), gun: M('#2b2d31', { metalness: 0.7, roughness: 0.35 }),
};
function animHuman(h, dt, moving, attacking, speedK = 1) {
  h.phase += dt * (moving ? 9 * speedK : 2);
  const s = moving ? Math.sin(h.phase) : 0;
  h.legL.rotation.x = s * 0.7; h.legR.rotation.x = -s * 0.7;
  if (h.zombie) {
    h.armL.rotation.x = -1.35 + Math.sin(h.phase * 0.5) * 0.15; h.armR.rotation.x = -1.25 + Math.cos(h.phase * 0.5) * 0.15;
    h.body.rotation.z = Math.sin(h.phase * 0.5) * 0.08;
    if (attacking) { h.armL.rotation.x = -2.0; h.armR.rotation.x = -2.0; }
  } else {
    if (h.aim) {
      // cầm súng, nỏ: giơ hai tay ra trước, giật nhẹ khi bắn
      h.armR.rotation.x = -1.45 + attacking * 0.35; h.armL.rotation.x = -1.3; h.armL.rotation.z = -0.35;
    } else {
      h.armL.rotation.z = 0;
      h.armL.rotation.x = -s * 0.6;
      h.armR.rotation.x = attacking ? -2.2 + (1 - attacking) * 2.6 : s * 0.6;
    }
  }
  h.body.position.y = moving ? Math.abs(Math.cos(h.phase)) * 0.05 : 0;
  if (h.hitT > 0) {
    h.hitT -= dt;
    for (const m of h.mats) { m.emissive.set('#ff2a1a'); m.emissiveIntensity = h.hitT * 3; }
  } else for (const m of h.mats) m.emissiveIntensity = 0;
}

// ---------- hiệu ứng ----------
const fx = [];
const partGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
const bloodM = new THREE.MeshBasicMaterial({ color: '#8a0a0a' });
function blood(x, y, n = 10, h = 1.1) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, bloodM);
    m.position.set(x, h, y);
    scene.add(m);
    fx.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3), life: 0.8 });
  }
}
function decal(x, y, r = 0.5) {
  const d = new THREE.Mesh(new THREE.CircleGeometry(r * (0.7 + Math.random() * 0.6), 10), mats.blood);
  d.rotation.x = -Math.PI / 2; d.position.set(x, 0.02 + Math.random() * 0.005, y);
  floorGroup.add(d);
}
function swingArc(e) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.4, 16, 1, -0.9, 1.8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = -e.a; m.position.set(e.x, 0.9, e.y);
  scene.add(m);
  fx.push({ m, life: 0.18, fade: true });
}
const splinterM = new THREE.MeshBasicMaterial({ color: '#a57a4a' });
function splinters(x, y, n) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, splinterM);
    m.scale.set(0.6, 0.6, 2.2); m.position.set(x + (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 1.6, y);
    scene.add(m);
    fx.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4), life: 1.2 });
  }
}
// số sát thương bay lên
const dmgCache = new Map();
function dmgNumber(x, y, n, color) {
  const key = n + color;
  let tex = dmgCache.get(key);
  if (!tex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d');
    g.font = '900 46px "Be Vietnam Pro",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(String(n), 64, 34); g.fillStyle = color; g.fillText(String(n), 64, 34);
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; dmgCache.set(key, tex);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(0.9, 0.45, 1); sp.position.set(x + (Math.random() - 0.5) * 0.4, 2.1, y); sp.renderOrder = 12;
  scene.add(sp);
  fx.push({ m: sp, life: 0.9, rise: 1.6, fade: true, sprite: true });
}
// đạn bay: vệt sáng ngắn từ nòng súng tới chỗ trúng
const tracerM = { dan: new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.9, depthWrite: false }), ten: new THREE.MeshBasicMaterial({ color: '#c9a26a', transparent: true, opacity: 1, depthWrite: false }) };
const muzzle = new THREE.PointLight('#ffcf7a', 0, 8, 1.6);
scene.add(muzzle);
let muzzleT = 0;
function shotFx(e) {
  const crossbow = e.w === 'no';
  const sx = e.x + Math.cos(Math.atan2(e.rays[0][1] - e.y, e.rays[0][0] - e.x)) * 0.6, sy = e.y + Math.sin(Math.atan2(e.rays[0][1] - e.y, e.rays[0][0] - e.x)) * 0.6;
  for (const [x, y] of e.rays) {
    const len = Math.hypot(x - sx, y - sy);
    if (len < 0.05) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(crossbow ? 0.04 : 0.03, crossbow ? 0.04 : 0.03, len), (crossbow ? tracerM.ten : tracerM.dan).clone());
    m.position.set((sx + x) / 2, 1.15, (sy + y) / 2); m.lookAt(x, 1.15, y);
    scene.add(m);
    fx.push({ m, life: crossbow ? 0.35 : 0.09, fade: true, disposeMat: true });
    // tia lửa ở chỗ đạn dừng
    for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(partGeo, sparkM); p.position.set(x, 1.15, y); scene.add(p); fx.push({ m: p, v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3), life: 0.3 }); }
  }
  if (!crossbow) { muzzle.position.set(sx, 1.3, sy); muzzle.intensity = e.w === 'sungsan' ? 40 : 25; muzzleT = 0.06; }
  Snd.gun(e.w);
  if (e.id === S.id) S.shake = Math.max(S.shake, e.w === 'sungsan' ? 0.3 : crossbow ? 0.05 : 0.14);
}
const sparkM = new THREE.MeshBasicMaterial({ color: '#ffd27a' });
// pháo nổ dưới sàn
const lureMeshes = new Map();
function updateLures(list, t) {
  const seen = new Set();
  for (const [id, f, x, y] of list || []) {
    if (f !== S.floor) continue;
    seen.add(id);
    let g = lureMeshes.get(id);
    if (!g) {
      g = new THREE.Group(); g.position.set(x, 0, y);
      const c = cyl(0.06, 0.06, 0.22, M('#d22', { emissive: '#f40', emissiveIntensity: 0.5 })); c.rotation.z = Math.PI / 2; c.position.y = 0.07; g.add(c);
      const l = new THREE.PointLight('#ff9a3d', 6, 4, 1.5); l.position.y = 0.4; g.add(l); g.userData.l = l;
      scene.add(g); lureMeshes.set(id, g);
    }
    g.userData.l.intensity = Math.random() < 0.5 ? 2 : 10;
    if (Math.random() < 0.5) { const p = new THREE.Mesh(partGeo, sparkM); p.position.set(x, 0.15, y); scene.add(p); fx.push({ m: p, v: new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3), life: 0.4 }); }
    if (Math.random() < 0.18) Snd.crackle();
  }
  for (const [id, g] of lureMeshes) if (!seen.has(id)) { scene.remove(g); lureMeshes.delete(id); }
}
function stepFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i];
    p.life -= dt;
    if (p.arc) { const k = 1 - p.life / p.arc.T; p.m.position.set(p.arc.x0 + (p.arc.x1 - p.arc.x0) * k, 1.2 + Math.sin(k * Math.PI) * 2, p.arc.y0 + (p.arc.y1 - p.arc.y0) * k); p.m.rotation.x += dt * 14; }
    if (p.v) { p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); if (p.m.position.y < 0.03) { p.m.position.y = 0.03; p.v.set(0, 0, 0); } }
    if (p.rise) p.m.position.y += p.rise * dt;
    if (p.fade) p.m.material.opacity = Math.max(0, Math.min(1, p.life * (p.sprite ? 3 : 2)));
    if (p.life <= 0) { scene.remove(p.m); if (p.disposeMat || p.sprite) p.m.material.dispose(); if (p.disposeMat) p.m.geometry.dispose(); fx.splice(i, 1); }
  }
}

// ---------- âm thanh (tổng hợp bằng WebAudio) ----------
const Snd = {
  ctx: null,
  init() { if (this.ctx) return; try { this.ctx = new AudioContext(); this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination); this.noiseBuf = this.makeNoise(); } catch { this.ctx = null; } },
  makeNoise() { const b = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; },
  noise(dur, freq, q, vol, type = 'bandpass') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + dur);
  },
  tone(f0, f1, dur, vol, type = 'sine') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur);
  },
  swing() { this.noise(0.15, 900, 0.8, 0.25); },
  hit() { this.tone(140, 50, 0.18, 0.5, 'triangle'); this.noise(0.12, 400, 1, 0.35); },
  groan(vol = 0.15) { this.tone(90 + Math.random() * 40, 60, 0.9, vol, 'sawtooth'); this.noise(0.8, 300, 4, vol * 0.6); },
  eat() { for (let i = 0; i < 3; i++) setTimeout(() => this.noise(0.06, 2500, 1, 0.2), i * 90); },
  loot() { this.noise(0.2, 1500, 0.6, 0.2); this.tone(600, 900, 0.1, 0.08, 'square'); },
  bang() { this.tone(80, 40, 0.3, 0.6, 'square'); this.noise(0.25, 200, 0.7, 0.5); },
  siren() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; const g = c.createGain(); g.gain.value = 0.12;
    for (let i = 0; i < 6; i++) { o.frequency.setValueAtTime(500, t + i * 1.2); o.frequency.linearRampToValueAtTime(900, t + i * 1.2 + 0.6); o.frequency.linearRampToValueAtTime(500, t + i * 1.2 + 1.2); }
    g.gain.setValueAtTime(0.12, t + 6.5); g.gain.linearRampToValueAtTime(0, t + 7.2);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + 7.3);
  },
  heart() { this.tone(60, 40, 0.15, 0.5); setTimeout(() => this.tone(55, 38, 0.15, 0.4), 180); },
  gun(w) {
    if (w === 'no') { this.noise(0.12, 2200, 1.5, 0.18); this.tone(320, 120, 0.12, 0.12, 'triangle'); return; }
    const big = w === 'sungsan';
    this.noise(big ? 0.45 : 0.22, big ? 500 : 1200, 0.6, big ? 0.9 : 0.6, 'lowpass');
    this.tone(big ? 90 : 160, 35, big ? 0.35 : 0.18, big ? 0.7 : 0.45, 'square');
    if (big) setTimeout(() => this.noise(0.08, 3000, 2, 0.15), 380);
  },
  door(close) { this.tone(close ? 180 : 240, close ? 90 : 160, 0.12, 0.25, 'triangle'); this.noise(0.1, close ? 300 : 900, 1, 0.25); },
  crackle() { this.noise(0.04, 2500 + Math.random() * 2500, 2, 0.25); },
  saw() { this.noise(0.18, 700, 3, 0.25); this.tone(110, 130, 0.18, 0.12, 'sawtooth'); },
  heliLoop: null,
  heli(on) {
    if (!this.ctx) return;
    if (on && !this.heliLoop) {
      const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; const g = c.createGain(); g.gain.value = 0;
      const lfo = c.createOscillator(); lfo.frequency.value = 11; const lg = c.createGain(); lg.gain.value = 0.18; lfo.connect(lg).connect(g.gain);
      s.connect(f).connect(g).connect(this.master); s.start(); lfo.start(); this.heliLoop = { s, lfo, g };
    } else if (!on && this.heliLoop) { this.heliLoop.s.stop(); this.heliLoop.lfo.stop(); this.heliLoop = null; }
  },
};

// ---------- mạng ----------
function connect() {
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
  const ws = new WebSocket(url);
  S.ws = ws;
  ws.onopen = () => {
    const pid = localStorage.getItem('ts.id') || (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
    localStorage.setItem('ts.id', pid);
    ws.send(JSON.stringify({ type: 'ts:join', room: S.room, name: S.name, id: pid, color: S.color, mem: S.mem }));
  };
  ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m); };
  ws.onclose = () => { feed('Mất kết nối với server. Tải lại trang để vào lại.'); };
}
const send = (m) => { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(m)); };

function onMsg(m) {
  switch (m.type) {
    case 'ts:welcome':
      S.id = m.id; S.room = m.room; S.host = m.host; setMap(m.map);
      $('joinScreen').classList.add('hide');
      $('roomCode').textContent = m.room;
      break;
    case 'ts:map': setMap(m.map); break;
    case 'ts:snap': onSnap(m); break;
    case 'ts:me': S.priv = m; break;
    case 'ts:ev': for (const e of m.list) onEvent(e); break;
    case 'ts:fix': me.f = m.f; me.x = m.x; me.y = m.y; break;
    case 'ts:error': alert(m.message); break;
    default:
  }
}
function setMap(map) {
  S.map = map;
  S.doorSt = new Map(map.doors.filter((d) => d.closed || d.broken).map((d) => [d.id, { closed: d.closed ? 1 : 0, owner: d.owner, hp: d.hp, planks: d.planks, broken: d.broken ? 1 : 0 }]));
  S.mapVer = (S.mapVer || 0) + 1;
  for (const z of S.zomb.values()) scene.remove(z.h.g);
  S.zomb.clear();
}

function onSnap(m) {
  const prev = S.phase;
  S.phase = m.ph; S.day = m.day; S.left = m.left; S.seats = m.seats; S.host = m.host; S.ev = m.ev; S.fires = m.fires || []; S.lures = m.lu || [];
  const seen = new Set();
  let ci = 0;
  for (const s of m.s) {
    seen.add(s.id);
    let e = S.surv.get(s.id);
    if (!e) {
      const color = s.c || BOT_COLORS[ci++ % BOT_COLORS.length];
      e = { id: s.id, h: makeHuman(color, { look: s.id.length % 4 }), x: s.x, y: s.y, a: s.a, color };
      e.tag = textSprite(s.n, s.b ? '#e8e2d6' : '#ffffff', 26, s.b ? 'rgba(0,0,0,.45)' : 'rgba(20,60,120,.65)');
      e.tag.position.y = 2.15; e.h.g.add(e.tag);
      scene.add(e.h.g);
      S.surv.set(s.id, e);
    }
    Object.assign(e, { n: s.n, b: s.b, f: s.f, tx: s.x, ty: s.y, ta: s.a, hp: s.hp, w: s.w, al: s.al, bd: s.bd, at: s.at, mv: s.mv, k: s.k, tm: s.tm, nr: s.nr });
    setWeapon(e.h, s.w);
    if (s.id === S.id) {
      S.me = e;
      if (s.al && !me.alive && (prev === 'lobby' || prev === 'end' || !S.started)) { me.f = s.f; me.x = s.x; me.y = s.y; me.a = s.a; S.started = true; }
      me.alive = !!s.al && !s.bd;
      if (s.hp < S.lastHp) { $('hurt').style.opacity = String(clamp((S.lastHp - s.hp) / 25, 0.3, 1)); setTimeout(() => ($('hurt').style.opacity = '0'), 220); S.shake = 0.25; }
      S.lastHp = s.hp;
    }
  }
  for (const [id, e] of S.surv) if (!seen.has(id)) { scene.remove(e.h.g); S.surv.delete(id); }
  const zs = new Set();
  for (const z of m.z) {
    const [id, f, x, y, a, hp, npc, look, mv, big] = z;
    zs.add(id);
    let e = S.zomb.get(id);
    if (!e || e.npc !== npc) {
      if (e) scene.remove(e.h.g);
      e = { id, npc, h: npc ? makeHuman(['#c98b5a', '#6a8caf', '#b55d7a', '#9aa05a'][look % 4], { look }) : makeHuman(big ? '#2a1a1a' : ['#5a4a3a', '#4a5a6a', '#6a3a3a', '#55553a'][look % 4], { zombie: true, look }), x, y, a };
      if (big) { e.h.g.scale.setScalar(1.75); e.big = true; }
      scene.add(e.h.g);
      S.zomb.set(id, e);
      if (!npc && prev !== 'lobby') blood(x, y, 6);
    }
    Object.assign(e, { f, tx: x, ty: y, ta: a, hp, mv });
  }
  for (const [id, e] of S.zomb) if (!zs.has(id)) { scene.remove(e.h.g); S.zomb.delete(id); }
  syncDoors(m.dr);
  if (prev !== S.phase) onPhase(prev, S.phase);
  if (S.phase === 'lobby' && S.joined) renderWait(m);
}

function onPhase(prev, ph) {
  S.phaseT = 0;
  if (ph === 'prologue') {
    $('waitScreen').classList.add('hide'); $('endScreen').classList.add('hide');
    S.started = false; S.memFace = false; S.hintAt = performance.now() + INTRO_MS;
    playIntro();
  }
  if (ph === 'day' && prev === 'prologue') {
    Snd.siren(); flash('#ff2a1a', 0.7); S.shake = 1.0;
  }
  if (ph === 'night') { Snd.groan(0.3); }
  if (ph === 'rescue') { Snd.heli(true); flash('#ffffff', 0.4); }
  if (ph === 'end') { Snd.heli(false); closeSearch(); showEnd(); }
  if (ph === 'lobby') { $('endScreen').classList.add('hide'); if (S.joined) $('waitScreen').classList.remove('hide'); S.started = false; me.alive = false; }
}
function flash(color, op) {
  const el = $('flash'); el.style.background = color; el.style.transition = 'none'; el.style.opacity = String(op);
  requestAnimationFrame(() => { el.style.transition = 'opacity 1.4s'; el.style.opacity = '0'; });
}
const INTRO_MS = 3600, HINT_MS = 5000; // màn mở đầu, rồi ký ức hiện giữa màn hình 5 giây
function playIntro() {
  if (S.introShown) return;
  S.introShown = true;
  const el = $('intro');
  el.style.transition = 'none'; el.style.opacity = '1';
  ['in1', 'in2', 'in3'].forEach((id, i) => { $(id).classList.remove('on'); setTimeout(() => $(id).classList.add('on'), 200 + i * 1100); });
  setTimeout(() => { el.style.transition = 'opacity 1.2s'; el.style.opacity = '0'; flash('#ffffff', 0.9); Snd.tone(880, 220, 1.2, 0.2, 'sine'); }, INTRO_MS);
  setTimeout(() => { S.introShown = false; }, 5000);
}

function onEvent(e) {
  const here = (f) => f === S.floor;
  switch (e.k) {
    case 'msg': feed(e.text); break;
    case 'swing': { const s = S.surv.get(e.id); if (s && here(s.f)) { s.swingT = 0.3; if (s.w === 'cua') Snd.saw(); else if (e.id !== S.id) Snd.swing(); } break; }
    case 'shot': { const s = S.surv.get(e.id); if (s) s.swingT = 0.2; if (here(e.f)) shotFx(e); break; }
    case 'lure': if (here(e.f)) throwFx(e, true); break;
    case 'hit':
      if (here(e.f)) {
        blood(e.x, e.y, e.z ? 10 : 14); Snd.hit();
        const t = e.z ? S.zomb.get(e.id) : S.surv.get(e.id); if (t) t.h.hitT = 0.25;
        if (e.dmg && (e.by === S.id || e.id === S.id)) dmgNumber(e.x, e.y, e.dmg, e.by === S.id ? '#ffd27a' : '#ff5a44');
        if (e.by === S.id) S.shake = Math.max(S.shake, 0.12);
      }
      break;
    case 'zdie': if (here(e.f)) { blood(e.x, e.y, 22, 0.8); decal(e.x, e.y, 0.6); } break;
    case 'die': if (here(e.f)) { blood(e.x, e.y, 30, 0.8); decal(e.x, e.y, 0.8); } if (e.id === S.id) { flash('#600', 0.9); me.alive = false; closeSearch(); S.craftOpen = false; $('craft').style.display = 'none'; } break;
    case 'bite': if (here(e.f)) { Snd.groan(0.25); if (e.tgt === S.id) blood(e.x, e.y, 6); } break;
    case 'loot': {
      const list = e.pile ? S.map.piles : S.map.containers;
      const c = list.find((q) => q.id === e.cid);
      if (c) { c.n = e.left; if (!e.pile) updateContainer(c); }
      if (e.pile && !e.left) { S.map.piles = S.map.piles.filter((q) => q.id !== e.cid); const pm = pileMeshes.get(e.cid); if (pm) { floorGroup.remove(pm); pileMeshes.delete(e.cid); } }
      if (S.search && S.search.cid === e.cid) { for (const u of e.gone || []) S.search.items = S.search.items.filter((it) => it.u !== u); renderGrid(true); }
      if (e.id === S.id) {
        Snd.loot();
        if (e.got.length) feed('Lấy được: ' + e.got.map((k) => iconOf(k) + ' ' + nameOf(k)).join(', '));
      }
      break;
    }
    case 'pile': S.map.piles.push(e.pile); if (here(e.pile.f)) addPileMesh(e.pile); break;
    case 'cadd': S.map.containers.push(e.c); if (here(e.c.f)) { const m = containerMesh(e.c); floorGroup.add(m); cMeshes.set(e.c.id, m); } break;
    case 'open': openSearch(e); break;
    case 'bomb': if (here(e.f)) throwFx(e); break;
    case 'craft': if (e.id === S.id) { Snd.loot(); } break;
    case 'event': if (e.ev) { flash(e.ev.k === 'matdien' ? '#000000' : '#ff5a2a', 0.6); Snd.groan(0.3); } break;
    case 'mem': S.mem = e.mem; S.gained = e.gained; localStorage.setItem('ts.mem', JSON.stringify(e.mem)); break;
    case 'invite': Snd.tone(660, 990, 0.2, 0.15, 'triangle'); break;
    case 'team': if (e.betray) { flash('#7a0000', 0.5); Snd.bang(); } break;
    case 'door': {
      if (!S.doorSt) S.doorSt = new Map();
      const prevSt = doorSt(e.id);
      S.doorSt.set(e.id, { closed: e.closed ? 1 : 0, owner: e.owner, hp: e.hp, planks: e.planks, broken: e.broken ? 1 : 0 });
      const dm = doorMeshes.get(e.id);
      if (dm) {
        updateDoorMesh(dm);
        if (e.bash) { dm.g.position.x = dm.d.x + 0.5 + (Math.random() - 0.5) * 0.08; setTimeout(() => (dm.g.position.x = dm.d.x + 0.5), 90); Snd.bang(); splinters(dm.d.x + 0.5, dm.d.y + 0.5, e.broken ? 26 : 5); }
        else if (prevSt.closed !== (e.closed ? 1 : 0)) Snd.door(!!e.closed);
        if (e.broken && !prevSt.broken) { S.shake = Math.max(S.shake, 0.35); }
      }
      break;
    }
    case 'use': if (e.id === S.id) Snd.eat(); break;
    case 'drop': if (e.id === S.id) { Snd.loot(); feed(`Đã vứt: ${iconOf(e.item)} ${nameOf(e.item)}`); } break;
    case 'links': flash('#ffcf7a', 0.35); Snd.door(false); break;
    case 'board': if (e.id === S.id) flash('#ffffff', 0.6); break;
    default:
  }
}

// ---------- HUD ----------
function feed(text) {
  const el = document.createElement('div'); el.textContent = text;
  if (/cửa|💥|🔒/i.test(text)) el.className = 'door';
  else if (/liên minh|Lấy được|chế tạo|sống sót|trực thăng!/i.test(text) && !/PHẢN BỘI/.test(text)) el.className = 'good';
  const box2 = $('feed'); box2.prepend(el);
  while (box2.children.length > 6) box2.lastChild.remove();
  setTimeout(() => el.remove(), 9000);
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const PHASE_LEN = { prologue: 30, day: 75, night: 50, rescue: 45 };
const setHtml = (el, v) => { if (el.dataset.v !== v) { el.innerHTML = v; el.dataset.v = v; } };
const initial = (n) => esc(String(n || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase());
/** Ký ức kiếp trước: hiện giữa màn hình 5 giây rồi bay về thanh trạng thái; sau đó bấm Tab để xem. */
function hudHints(playing) {
  const hint = $('hint'), bars = $('bars');
  const hints = playing && me.alive ? S.priv.hints || [] : [];
  const age = performance.now() - S.hintAt;
  const up = hints.length > 0 && S.phase === 'prologue' && age >= 0 && age < HINT_MS;
  if (up) {
    hint.style.display = 'block';
    setHtml(hint, hints.map((h) => `<div>🧠 Ký ức kiếp trước: ${esc(h)}.</div>`).join('') + '<div class="tip">🚪 Về nhà bấm <b>G</b> để đóng cửa: chỉ bạn và liên minh vào được.</div>');
  } else if (S.hintUp && hints.length) {
    const a = hint.getBoundingClientRect(), b = bars.getBoundingClientRect();
    const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
    const fly = hint.animate([{ transform: 'translateX(-50%)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx}px),${dy}px) scale(.3)`, opacity: 0 }], { duration: 500, easing: 'ease-in' });
    fly.onfinish = () => { hint.style.display = 'none'; bars.classList.remove('ping'); void bars.offsetWidth; bars.classList.add('ping'); };
  } else if (!hint.getAnimations().length) hint.style.display = 'none';
  S.hintUp = up;
  const mem = S.memFace && hints.length > 0;
  bars.classList.toggle('mem', mem);
  $('barsTab').style.display = hints.length && !up ? 'block' : 'none';
  setHtml($('barsTab'), `<b>Tab</b>${mem ? 'trạng thái' : '🧠 ký ức'}`);
  setHtml($('memFace'), hints.map((h) => `<div>🧠 ${esc(h[0].toUpperCase() + h.slice(1))}.</div>`).join(''));
}
function hud() {
  const ph = $('phase');
  const playing = S.phase !== 'lobby' && S.phase !== 'end';
  ph.className = 'hud glass ' + ({ prologue: 'pro', night: 'night', rescue: 'rescue' }[S.phase] || '') + (playing ? '' : ' hidden');
  document.body.classList.toggle('menu', !playing);
  const spec = spectating() ? S.surv.get(S.spec) : null;
  document.body.classList.toggle('spec', spectating());
  if (spec) {
    const w = WEAPONS[spec.w] || WEAPONS.tay;
    setHtml($('spec'), `<div>👁 Đang xem <b>${esc(spec.n)}</b>${spec.b ? ' (máy)' : ''} · ❤️ ${Math.ceil(clamp(spec.hp, 0, 100))} · ${w[0]} ${w[1]} · ${LV(spec.f).name}</div><small><b>Chuột trái</b> người tiếp theo · <b>Chuột phải</b> người trước</small>`);
  }
  $('spec').style.display = spec ? 'block' : 'none';
  const big = $('phBig'), lbl = $('phLbl'), clock = $('phClock'), ic = $('phIc');
  if (S.phase === 'prologue') { big.textContent = S.left; lbl.textContent = 'giây trước đại dịch'; }
  else if (S.phase === 'day') { ic.textContent = '☀️'; big.textContent = `NGÀY ${S.day}`; lbl.textContent = S.day === 1 ? 'Lục đồ · tìm vũ khí · đóng cửa nhà' : 'Trời sáng, zombie chậm hơn'; }
  else if (S.phase === 'night') { ic.textContent = '🌙'; big.textContent = `ĐÊM ${S.day}`; lbl.textContent = 'Zombie nhanh và đánh hơi xa hơn'; }
  else if (S.phase === 'rescue') { ic.textContent = '🚁'; big.textContent = 'TRỰC THĂNG'; lbl.textContent = `Lên sân thượng! Còn ${S.seats} chỗ`; }
  clock.textContent = fmt(S.left);
  $('phProg').style.width = (100 * (1 - S.left / (PHASE_LEN[S.phase] || 60))) + '%';
  let dots = '';
  for (let d = 1; d <= 5; d++) dots += `<i class="${d < S.day || S.phase === 'rescue' ? 'done' : d === S.day ? 'now' : ''}"></i>`;
  setHtml($('phDays'), dots);
  hudHints(playing);
  // sự kiện đêm, dự đoán
  const evEl = $('event'), fc = $('forecast');
  if (S.ev && (S.phase === 'night')) { evEl.style.display = 'block'; evEl.textContent = `⚠ ${S.ev.name} · ${S.ev.desc}`; } else evEl.style.display = 'none';
  if (!S.ev && S.priv.forecast && (S.phase === 'day' || S.phase === 'prologue')) { fc.style.display = 'block'; fc.textContent = `🔮 Bạn nhớ: đêm nay sẽ có ${S.priv.forecast}`; } else fc.style.display = 'none';
  // lời mời liên minh
  const invEl = $('invite');
  const inviter = (S.priv.invites || []).map((id) => S.surv.get(id)).find((o) => o && o.al && o.f === me.f && Math.hypot(o.x - me.x, o.y - me.y) < ALLY + 1);
  if (inviter && me.alive) { invEl.style.display = 'block'; setHtml(invEl, `<kbd class="k">F</kbd>🤝 ${esc(inviter.n)} mời bạn liên minh`); } else invEl.style.display = 'none';
  // người sống sót
  const list = [...S.surv.values()];
  const myTeam = S.me && S.me.tm;
  $('aliveN').textContent = `${list.filter((e) => e.al || e.bd).length}/${list.length}`;
  setHtml($('rosterList'), list.map((e) => {
    const tags = (e.bd ? '🚁' : '') + (!e.al && !e.bd ? '☠' : '') + (e.id !== S.id && myTeam && e.tm === myTeam ? '🤝' : '') + ((S.priv.traitors || []).includes(e.id) ? '🗡' : '');
    const hp = e.al ? clamp(e.hp, 0, 100) : 0;
    return `<div class="r ${e.id === S.id ? 'me' : ''} ${e.al || e.bd ? '' : 'dead'}"><span class="av" style="background:${e.color}">${initial(e.n)}</span>`
      + `<span class="nm">${tags ? `<span class="tag">${tags}</span>` : ''}${esc(e.n)}</span><span class="fl">${e.al && !e.bd ? LV(e.f).short : ''}</span>`
      + `<span class="hb"><i style="width:${hp}%;background:${hp < 35 ? '#ff4b36' : hp < 65 ? '#ffc04a' : '#5fe08a'}"></i></span></div>`;
  }).join(''));
  // toà nhà
  if (S.map) {
    $('floorName').textContent = LV(S.floor).name.toUpperCase();
    let html = '';
    // hai toà đứng cạnh nhau, cống ở dưới cùng
    const eye = miniEye();
    const order = [[4, 8], [3, 7], [2, 6], [1, 5], [0, -1]];
    const row = (f) => {
      if (f < 0 || f >= S.map.FLOORS) return '<div class="fl empty"></div>';
      const ppl = eye && eye.f === f ? `<i style="background:${eye.color};outline:2px solid #fff"></i>` : ''; // chỉ hiện mình (hoặc người đang xem), không lộ người khác
      const zc = [...S.zomb.values()].filter((z) => z.f === f && !z.npc).length;
      return `<div class="fl ${f === S.floor ? 'cur' : ''}"><span>${LV(f).short}</span><div class="ppl">${ppl}</div><span class="zc">${zc ? '🧟' + zc : ''}</span></div>`;
    };
    html += '<div class="cols"><div class="lbl">TOÀ A</div><div class="lbl">TOÀ B ' + (linksOpen() ? '🌉' : '🚧') + '</div>';
    for (const [a, b] of order) html += row(a) + row(b);
    html += '</div>' + row(S.map.SEWER);
    setHtml($('towerList'), html);
    drawMini();
  }
  const e = S.me;
  if (e) {
    const hp = e.al ? clamp(e.hp, 0, 100) : 0;
    $('hpI').style.width = hp + '%'; $('hpN').textContent = Math.ceil(hp);
    $('huI').style.width = S.priv.hunger + '%'; $('huN').textContent = S.priv.hunger;
    $('stI').style.width = S.stamina + '%'; $('stN').textContent = Math.round(S.stamina);
    $('lowhp').style.opacity = me.alive && hp < 35 ? '1' : '0';
    $('myAv').style.background = e.color; $('myAv').textContent = initial(e.n);
    $('myName').textContent = e.n;
    $('myInfo').textContent = `${S.priv.apt ? 'Nhà phòng ' + S.priv.apt + ' · ' : ''}hạ ${e.k} · ${myTeam ? '🤝 có liên minh' : 'đơn độc'}`;
    const w = WEAPONS[e.w] || WEAPONS.tay;
    const ammo = w[2] ? (S.priv.ammo || {})[w[2]] || 0 : null;
    $('wpIcon').textContent = w[0];
    setHtml($('wpName'), `${w[1]}${ammo == null ? '<small>Cận chiến</small>' : `<small><span class="ammo ${ammo ? '' : 'empty'}">${w[2] === 'ten' ? '➶' : '🔸'} ${ammo} ${w[2] === 'ten' ? 'tên' : 'viên'}</span>${ammo ? '' : ' · đập báng'}</small>`}`);
    $('reticle').classList.toggle('gun', ammo != null);
    const mtxt = S.mode === 2 ? '🏃 <b>Đang chạy</b> · zombie nghe xa' : S.mode === 0 ? '🤫 <b>Rón rén</b> · gần như không tiếng động' : '🚶 Đi thường';
    setHtml($('mode'), mtxt);
  }
  const inv = S.priv.inv || [];
  let slots = '';
  for (let i = 0; i < 6; i++) { const k = inv[i]; slots += `<div class="slot ${k ? 'r' + (RARITY[k] || 1) : 'empty'}" data-i="${i}" title="${k ? nameOf(k) : ''}"><b>${i + 1}</b>${k ? iconOf(k) : ''}<small>${k ? nameOf(k) : ''}</small></div>`; }
  if (S.craftOpen) renderCraft();
  setHtml($('inv'), slots);
  // gợi ý thao tác
  const p = $('prompt');
  const acts = [nearestAction(), doorAction()].filter(Boolean);
  if (acts.length && !S.search) {
    p.style.display = 'flex';
    setHtml(p, acts.map((a) => `<div class="${a.cls || ''}"><kbd class="k">${a.key || 'E'}</kbd>${a.text}</div>`).join(''));
  } else p.style.display = 'none';
}
// bản đồ nhỏ của tầng đang xem: 16 điểm ảnh một ô
let miniBase = null, miniKey = '';
const miniEye = () => (me.alive ? S.me : spectating() ? S.surv.get(S.spec) : null);
function drawMini() {
  const cv = $('mini'), g = cv.getContext('2d');
  const map = S.map, f = S.floor, P = 16;
  const key = f + ':' + S.mapVer;
  if (miniKey !== key) {
    miniKey = key;
    miniBase = document.createElement('canvas'); miniBase.width = map.W * P; miniBase.height = map.H * P;
    const b = miniBase.getContext('2d');
    b.fillStyle = '#0b0c10'; b.fillRect(0, 0, miniBase.width, miniBase.height);
    for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
      const t = tileAt(f, x, y);
      const apt = t !== T.WALL && aptAt(f, x, y);
      b.fillStyle = t === T.WALL ? '#25262c' : t === T.WINDOW ? '#5a7b99' : t === T.SOLID ? (apt ? '#4a3a2e' : '#3a3c42') : t === T.UP || t === T.DOWN ? '#3e7bb8'
        : t === T.HOLE ? '#b9c96a' : t === T.LINK ? '#c98a3a' : t === T.PAD ? '#5c5a3a' : t === T.DOOR ? '#000' : isSewer(f) ? (y >= 6 && y <= 8 ? '#34463a' : '#3e403c') : isRoofF(f) ? '#4a4c52' : apt ? '#6b5440' : '#3f444c';
      b.fillRect(x * P, y * P, P, P);
    }
    b.strokeStyle = 'rgba(0,0,0,.35)'; b.lineWidth = 1;
    for (const a of map.apts.filter((q) => q.f === f)) {
      b.strokeRect(a.x0 * P + 0.5, a.ya * P + 0.5, (a.x1 - a.x0 + 1) * P - 1, (a.yb - a.ya + 1) * P - 1);
      b.fillStyle = 'rgba(255,233,196,.55)'; b.font = '700 20px "Be Vietnam Pro",sans-serif'; b.textAlign = 'center'; b.textBaseline = 'middle';
      b.fillText(roomName(a.room), ((a.x0 + a.x1 + 1) / 2) * P, ((a.ya + a.yb + 1) / 2) * P);
    }
  }
  g.drawImage(miniBase, 0, 0);
  for (const d of map.doors) {
    if (d.f !== f) continue;
    const st = doorSt(d.id);
    g.fillStyle = st.closed ? (canPassLocal(st) ? '#5fe08a' : '#ff4b36') : st.broken ? '#ff9a3d' : '#9a7a5a';
    g.fillRect(d.x * P + 2, d.y * P + 5, P - 4, P - 10);
  }
  for (const c of map.containers) if (c.f === f && c.n) { g.fillStyle = c.kind === 'safe' || c.kind === 'airdrop' ? '#ff9a3d' : '#ffd77a'; g.beginPath(); g.arc(c.x * P + 8, c.y * P + 8, 3, 0, 7); g.fill(); }
  for (const p of map.piles) if (p.f === f) { g.fillStyle = '#9effa8'; g.beginPath(); g.arc(p.x * P, p.y * P, 3, 0, 7); g.fill(); }
  for (const [, ff, x, y, r] of S.fires) if (ff === f) { g.fillStyle = 'rgba(255,120,30,.45)'; g.beginPath(); g.arc(x * P, y * P, r * P, 0, 7); g.fill(); }
  for (const z of S.zomb.values()) if (z.f === f) { g.fillStyle = z.npc ? '#c9a0a0' : z.big ? '#ff2a1a' : '#e3412f'; g.beginPath(); g.arc(z.x * P, z.y * P, z.big ? 6 : 4, 0, 7); g.fill(); }
  // chỉ vẽ chính mình (chết rồi thì người đang xem): người chơi khác, kể cả đồng minh, không hiện trên bản đồ
  const e = miniEye();
  if (e && e.f === f) {
    g.fillStyle = e.color; g.strokeStyle = '#fff'; g.lineWidth = 3;
    g.beginPath(); g.arc(e.x * P, e.y * P, 6, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(e.x * P, e.y * P); g.lineTo(e.x * P + Math.cos(e.a) * 16, e.y * P + Math.sin(e.a) * 16); g.stroke();
  }
}
/** Cửa gần nhất trong tầm tay và việc có thể làm với nó (phím G). */
function nearDoorLocal() {
  if (!me.alive || !S.map) return null;
  let best = null, bd = INTERACT;
  for (const d of S.map.doors) { if (d.f !== me.f) continue; const dd = Math.hypot(d.x + 0.5 - me.x, d.y + 0.5 - me.y); if (dd < bd) { bd = dd; best = d; } }
  return best;
}
function doorAction() {
  if (!me.alive || !S.map || S.phase === 'lobby' || S.phase === 'end') return null;
  const d = nearDoorLocal();
  if (!d) return null;
  const st = doorSt(d.id);
  const hasVan = (S.priv.inv || []).includes('van');
  if (st.closed) {
    if (canPassLocal(st)) {
      const extra = hasVan && st.planks < 2 ? ' · số ván để đóng thêm ván' : '';
      return { key: 'G', cls: 'mine', text: `🔒 Cửa ${roomName(d.room)} ${st.owner === S.id ? 'của bạn' : 'của đồng minh'} (${Math.ceil(st.hp)} bền) · G để mở${extra}` };
    }
    const o = S.surv.get(st.owner);
    return { key: '⚔', cls: 'lock', text: `Cửa ${roomName(d.room)} bị ${o ? esc(o.n) : 'ai đó'} khoá (${Math.ceil(st.hp)} bền) · đánh để phá, hoặc liên minh với chủ` };
  }
  if (st.broken) return { key: 'G', cls: 'lock', text: hasVan ? `Cửa ${roomName(d.room)} đã vỡ · dùng 🪵 Ván gỗ để sửa và khoá lại` : `Cửa ${roomName(d.room)} đã bị phá · cần ván gỗ để sửa` };
  return { key: 'G', text: `Đóng cửa ${roomName(d.room)}: chỉ bạn và liên minh vào được` };
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** Mã tủ hoặc đống đồ đang sáng viền, không có thì null. */
const aimedLoot = () => (S.hover && S.hover.type === 'loot' ? S.hover.id : null);
function nearestAction() {
  if (!me.alive || !S.map || S.phase === 'lobby' || S.phase === 'end') return null;
  if (S.phase === 'rescue' && tileAt(me.f, Math.floor(me.x), Math.floor(me.y)) === T.PAD) return { k: 'board', text: `Leo lên trực thăng (còn ${S.seats} chỗ)` };
  let best = null, bd = INTERACT;
  // thứ đang sáng viền mà trong tầm tay thì được chọn trước, không thì lấy thứ gần nhất
  const aimed = aimedLoot();
  const near = (id, d) => { if (d >= INTERACT || (id !== aimed && d >= bd)) return false; bd = id === aimed ? -1 : d; return true; };
  for (const c of S.map.containers) {
    if (c.f !== me.f || !near(c.id, Math.hypot(c.x + 0.5 - me.x, c.y + 0.5 - me.y))) continue;
    best = { k: 'loot', cid: c.id, text: c.n ? `Lục ${KIND[c.kind]}` : `${KIND[c.kind]} (trống)` };
    if (c.kind === 'safe' && c.n) best.text = S.mem.includes('ket') ? 'Mở két sắt (bạn nhớ mật mã)' : 'Cạy két sắt (ồn, mất 8 giây)';
  }
  for (const p of S.map.piles) if (p.f === me.f && near(p.id, Math.hypot(p.x - me.x, p.y - me.y))) best = { k: 'loot', cid: p.id, text: 'Nhặt đống đồ' };
  if (!best && S.phase !== 'prologue') {
    let o = null, od = ALLY;
    for (const e of S.surv.values()) { if (e.id === S.id || !e.al || e.bd || e.f !== me.f) continue; const d = Math.hypot(e.x - me.x, e.y - me.y); if (d < od) { od = d; o = e; } }
    if (o) {
      if (S.me && S.me.tm && o.tm === S.me.tm) return { k: 'betray', key: 'B', text: `Đồng minh ${o.n} · B để phản bội` };
      return { k: 'ally', key: 'F', id: o.id, text: `Mời ${o.n} liên minh` };
    }
  }
  if (!best && (S.priv.inv || []).includes('van')) {
    const d = nearDoorLocal(); const st = d && doorSt(d.id);
    if (d && st.planks < 2 && canPassLocal(st)) return { k: 'van', text: `Đóng ván cửa ${roomName(d.room)} (thêm ${DOORCFG.plankHp} bền, ván ${st.planks + 1}/2)` };
  }
  return best;
}
function renderWait() {
  const humans = [...S.surv.values()].filter((e) => !e.b);
  $('waitList').innerHTML = humans.map((e) => `<div><i style="background:${e.color}"></i>${esc(e.n)}${e.id === S.host ? ' · chủ phòng' : ''}${e.id === S.id ? ' (bạn)' : ''}</div>`).join('')
    + `<div class="small" style="background:none">+ ${Math.max(0, 6 - humans.length)} hàng xóm do máy điều khiển</div>`;
  const host = S.host === S.id;
  $('startBtn').disabled = !host;
  $('waitNote').textContent = host ? 'Bạn là chủ phòng: bấm bắt đầu khi đủ người.' : 'Đang chờ chủ phòng bắt đầu…';
  const mem = S.mem.filter((k) => MEMS[k]);
  const v = mem.length ? `<b style="font-size:12px;letter-spacing:2px;color:#a8a39b">KÝ ỨC TRÙNG SINH (${mem.length}/${Object.keys(MEMS).length})</b>` + mem.map((k) => `<div>🧠 ${MEMS[k]}</div>`).join('')
    : '<span class="small">Mỗi lần chết, bạn sẽ nhớ thêm một điều cho lần trùng sinh sau.</span>';
  if ($('memList').dataset.v !== v) { $('memList').innerHTML = v; $('memList').dataset.v = v; }
}
function showEnd() {
  const won = S.me && S.me.bd;
  $('endTitle').textContent = won ? 'BẠN ĐÃ SỐNG SÓT' : S.me && S.me.al ? 'BẠN BỊ BỎ LẠI' : 'BẠN ĐÃ CHẾT';
  $('endTitle').style.color = won ? 'var(--amber)' : 'var(--red)';
  $('endSub').textContent = won ? 'Trực thăng cất cánh khỏi toà nhà đang chìm trong biển zombie. Lần này, bạn đã thay đổi được số phận.' : 'Có lẽ phải trùng sinh thêm lần nữa.';
  $('endList').innerHTML = [...S.surv.values()].sort((a, b) => b.bd - a.bd || b.al - a.al || b.k - a.k)
    .map((e) => `<div class="${e.bd ? 'win' : ''}"><span>${e.bd ? '🚁' : e.al ? '🏚️' : '☠'} ${esc(e.n)}</span><span>hạ ${e.k}</span></div>`).join('');
  $('endMem').innerHTML = S.gained && MEMS[S.gained] ? `<div>🧠 Ký ức mới cho lần trùng sinh sau: ${MEMS[S.gained]}</div>` : '';
  S.gained = null;
  $('endNote').textContent = 'Trận mới sẽ mở sau ít giây…';
  $('endScreen').classList.remove('hide');
}

// ---------- điều khiển ----------
addEventListener('keydown', (e) => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  S.keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); doAttack(); }
  if (e.code === 'KeyE') { if (S.search) closeSearch(); else doAction(); }
  if (e.code === 'Escape') { closeSearch(); S.craftOpen = false; $('craft').style.display = 'none'; }
  if (e.code === 'KeyR' && S.search) takeAll();
  if (e.code === 'KeyC') { S.craftOpen = !S.craftOpen; $('craft').style.display = S.craftOpen ? 'block' : 'none'; if (S.craftOpen) renderCraft(); }
  if (e.code === 'KeyF') doAlly();
  if (e.code === 'KeyG') { Snd.init(); if (doorAction()) send({ type: 'ts:door' }); }
  if (e.code === 'Tab' && S.phase !== 'lobby' && S.phase !== 'end') {
    e.preventDefault();
    if (!e.repeat && me.alive) { S.memFace = !S.memFace; hudHints(true); }
  }
  if (e.code === 'KeyH') $('keys').classList.toggle('min');
  if (e.code === 'KeyB') { if (S.me && S.me.tm) send({ type: 'ts:betray' }); }
  if (/^Digit[1-6]$/.test(e.code)) { const i = Number(e.code.slice(5)) - 1; if (S.keys.has('KeyX')) { if (!e.repeat) dropSlot(i); } else useSlot(i); }
  if (e.code === 'Digit0' && S.keys.has('KeyX') && !e.repeat) dropSlot(-1);
  $('hotbar').classList.toggle('dropping', S.keys.has('KeyX'));
});
addEventListener('keyup', (e) => { S.keys.delete(e.code); $('hotbar').classList.toggle('dropping', S.keys.has('KeyX')); });
// rời cửa sổ thì nhả hết phím, kẻo X bị kẹt làm phím số thành vứt đồ
addEventListener('blur', () => { S.keys.clear(); $('hotbar').classList.remove('dropping'); });
addEventListener('mousemove', (e) => {
  S.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  const r = $('reticle'); r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
});
// thời gian hồi (giây) để giữ chuột đánh liên tục, khớp với server
const WEAPON_CD = { tay: 0.55, chao: 0.55, dao: 0.45, bua: 0.6, gay: 0.7, giao: 0.75, xa: 0.8, matau: 0.6, riu: 1.0, katana: 0.45, cua: 0.16, no: 1.3, sungluc: 0.4, sungsan: 1.1 };
renderer.domElement.addEventListener('mousedown', (e) => {
  if (spectating()) {
    // vừa chết mà còn đang bấm đánh thì chưa đổi người ngay
    if (performance.now() - S.deadAt > 700 && (e.button === 0 || e.button === 2)) { Snd.init(); specStep(e.button === 0 ? 1 : -1); }
    return;
  }
  if (e.button === 0) { S.mouseDown = true; doAttack(); }
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mouseup', (e) => { if (e.button === 0) S.mouseDown = false; });
addEventListener('wheel', (e) => { S.zoom = clamp(S.zoom + Math.sign(e.deltaY) * 1.2, 9, 26); }, { passive: true });
$('inv').addEventListener('click', (e) => { const s = e.target.closest('.slot'); if (s) useSlot(Number(s.dataset.i)); });
$('hotbar').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const s = e.target.closest('.slot');
  if (s) dropSlot(Number(s.dataset.i));
  else if (e.target.closest('#weapon')) dropSlot(-1);
});
function doAttack() {
  Snd.init();
  if (!me.alive || S.phase === 'lobby' || S.phase === 'end') return;
  if (performance.now() < (S.atkReady || 0)) return;
  send({ type: 'ts:atk', a: me.a });
  const w = S.me ? WEAPONS[S.me.w] || WEAPONS.tay : WEAPONS.tay;
  const loaded = w[2] && ((S.priv.ammo || {})[w[2]] || 0) > 0;
  S.atkReady = performance.now() + (S.me ? WEAPON_CD[S.me.w] || 0.3 : 0.3) * 1000;
  if (S.me && !loaded) { S.me.swingT = 0.3; swingArc({ x: me.x, y: me.y, a: me.a }); }
  if (!loaded) Snd.swing();
}
function doAction() {
  Snd.init();
  const a = nearestAction();
  if (!a) return;
  if (a.k === 'board') send({ type: 'ts:board' });
  else if (a.k === 'loot') send(a.cid === aimedLoot() ? { type: 'ts:open', cid: a.cid } : { type: 'ts:open' });
  else if (a.k === 'ally') send({ type: 'ts:ally', target: a.id });
  else if (a.k === 'van') useSlot((S.priv.inv || []).indexOf('van'));
}
function useSlot(i) {
  const k = (S.priv.inv || [])[i];
  if (i < 0 || !k) return;
  if (k === 'bom' || k === 'phao') { send({ type: 'ts:use', slot: i, tx: +S.aimX.toFixed(2), ty: +S.aimY.toFixed(2) }); return; }
  send({ type: 'ts:use', slot: i });
}
/** Vứt món ở ô túi i (0-5), hoặc vũ khí đang cầm (i = -1), xuống chân. */
function dropSlot(i) {
  if (!me.alive || !S.me) return;
  const k = i === -1 ? S.me.w : (S.priv.inv || [])[i];
  if (!k || k === 'tay') return;
  send({ type: 'ts:drop', slot: i, k });
}
function doAlly() {
  Snd.init();
  const inv = (S.priv.invites || []).find((id) => { const o = S.surv.get(id); return o && o.al && o.f === me.f && Math.hypot(o.x - me.x, o.y - me.y) < ALLY + 1; });
  if (inv) { send({ type: 'ts:ally', target: inv }); return; }
  const a = nearestAction();
  if (a && a.k === 'ally') send({ type: 'ts:ally', target: a.id });
}

// ---------- lục rương: đồ che đen, kính lúp xoay, hiện dần ----------
const CELL = 46;
function openSearch(e) {
  const now = performance.now() / 1000;
  S.search = { cid: e.cid, kind: e.kind, room: e.room, t0: now, crackEnd: now + e.crack, items: e.items.map((it) => ({ ...it, showAt: now + Math.max(0, it.at) })) };
  $('searchTitle').textContent = `${KIND[e.kind] ? KIND[e.kind][0].toUpperCase() + KIND[e.kind].slice(1) : 'Đồ'}${typeof e.room === 'number' ? ' · phòng ' + roomName(e.room) : ''}`;
  const g = $('grid');
  g.style.width = 6 * CELL + 'px'; g.style.height = 4 * CELL + 'px'; g.style.backgroundSize = `${CELL}px ${CELL}px`;
  $('search').style.display = 'block';
  if (e.crack > 0) Snd.bang();
  renderGrid(true);
}
function closeSearch() {
  if (!S.search) return;
  S.search = null;
  $('search').style.display = 'none';
  send({ type: 'ts:close' });
}
function renderGrid(rebuild) {
  const sr = S.search;
  if (!sr) return;
  const g = $('grid');
  const now = performance.now() / 1000;
  if (rebuild) {
    g.innerHTML = sr.items.length ? '' : '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#666;font-size:13px">Trống rỗng</div>';
    for (const it of sr.items) {
      const d = document.createElement('div');
      d.className = 'it hid';
      Object.assign(d.style, { left: it.x * CELL + 2 + 'px', top: it.y * CELL + 2 + 'px', width: it.w * CELL - 4 + 'px', height: it.h * CELL - 4 + 'px' });
      d.innerHTML = '<span class="mag">🔍</span><div class="bar"><i></i></div>';
      d.onclick = () => takeItem(it);
      it.el = d; it.shown = false;
      g.appendChild(d);
    }
    if (sr.crackEnd > now) { const c = document.createElement('div'); c.id = 'crack'; c.innerHTML = '🔒 Đang cạy két sắt…<div class="bar"><i></i></div>'; g.appendChild(c); sr.crackEl = c; }
  }
  if (sr.crackEl) {
    if (now >= sr.crackEnd) { sr.crackEl.remove(); sr.crackEl = null; Snd.loot(); }
    else sr.crackEl.querySelector('i').style.width = (100 * (1 - (sr.crackEnd - now) / (sr.crackEnd - sr.t0))) + '%';
  }
  let prev = sr.crackEnd;
  for (const it of sr.items) {
    if (it.shown) { prev = Math.max(prev, it.showAt); continue; }
    if (now >= it.showAt) {
      it.shown = true;
      it.el.className = 'it show r' + (RARITY[it.k] || 1);
      it.el.innerHTML = `<span>${iconOf(it.k)}</span><small>${nameOf(it.k)}</small>`;
      it.el.style.fontSize = Math.min(it.w, it.h) > 1 ? '38px' : '26px';
      Snd.tone(500 + (RARITY[it.k] || 1) * 180, 900 + (RARITY[it.k] || 1) * 200, 0.12, 0.08, 'triangle');
    } else {
      const start = Math.max(prev, sr.t0), span = it.showAt - start;
      const searching = now >= start;
      it.el.classList.toggle('now', searching);
      if (searching) it.el.querySelector('.bar i').style.width = (100 * (now - start) / Math.max(0.01, span)) + '%';
    }
    prev = it.showAt;
  }
}
function takeItem(it) { if (S.search && it.shown) send({ type: 'ts:take', cid: S.search.cid, u: it.u }); }
function takeAll() { if (S.search) for (const it of S.search.items) if (it.shown) takeItem(it); }
$('takeAll').onclick = takeAll;
$('closeSearch').onclick = closeSearch;

// ---------- chế tạo ----------
function renderCraft() {
  const inv = S.priv.inv || [];
  const wpn = S.me ? S.me.w : 'tay';
  const html = Object.entries(RECIPES).map(([r, rc]) => {
    const pool = [...inv]; let w = wpn;
    const ok = rc.need.every((k) => { const i = pool.indexOf(k); if (i >= 0) { pool.splice(i, 1); return true; } if (w === k) { w = 'tay'; return true; } return false; });
    return `<div class="rc ${ok ? '' : 'off'}" data-r="${r}"><b>${iconOf(r)}</b><span>${rc.name}<br><small style="color:#999">${rc.need.map((k) => iconOf(k) + ' ' + nameOf(k)).join(' + ')}</small></span></div>`;
  }).join('');
  if ($('craftList').dataset.v !== html) { $('craftList').innerHTML = html; $('craftList').dataset.v = html; }
}
$('craftList').addEventListener('click', (e) => { const r = e.target.closest('.rc'); if (r && !r.classList.contains('off')) send({ type: 'ts:craft', r: r.dataset.r }); });

// ---------- bom xăng và lửa ----------
const fireMeshes = new Map();
const flameGeo = new THREE.ConeGeometry(0.22, 0.8, 6);
const flameMats = ['#ff7a1a', '#ffb43a', '#ff4a12'].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
function throwFx(e, lure) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.28, 6), M(lure ? '#d22' : '#7ab86a', { emissive: '#ff6a1a', emissiveIntensity: 0.6 }));
  scene.add(m);
  fx.push({ m, life: 0.55, arc: { x0: e.x0, y0: e.y0, x1: e.x, y1: e.y, T: 0.55 } });
  if (lure) { setTimeout(() => Snd.crackle(), 550); return; }
  setTimeout(() => { Snd.bang(); Snd.noise(0.8, 600, 0.5, 0.4); blood(e.x, e.y, 0); S.shake = Math.max(S.shake, 0.3); }, 550);
}
function updateFires(t) {
  const seen = new Set();
  for (const [id, f, x, y, r] of S.fires) {
    if (f !== S.floor) continue;
    seen.add(id);
    let g = fireMeshes.get(id);
    if (!g) {
      g = new THREE.Group(); g.position.set(x, 0, y);
      const n = Math.round(r * 9);
      for (let i = 0; i < n; i++) {
        const fl = new THREE.Mesh(flameGeo, flameMats[i % 3]);
        const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r * 0.85;
        fl.position.set(Math.cos(a) * d, 0.35, Math.sin(a) * d); fl.userData.ph = Math.random() * 6;
        g.add(fl);
      }
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(r, 16), new THREE.MeshBasicMaterial({ color: '#120804', transparent: true, opacity: 0.7, depthWrite: false }));
      scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.02; g.add(scorch);
      if (fireMeshes.size < 4) { const l = new THREE.PointLight('#ff7a2a', 12, 7, 1.5); l.position.y = 1.2; g.add(l); g.userData.light = l; }
      scene.add(g); fireMeshes.set(id, g);
    }
    for (const fl of g.children) if (fl.userData.ph != null) { fl.scale.y = 0.7 + Math.sin(t * 14 + fl.userData.ph) * 0.35; fl.rotation.y = t * 3 + fl.userData.ph; }
    if (g.userData.light) g.userData.light.intensity = 10 + Math.sin(t * 19 + x) * 4;
  }
  for (const [id, g] of fireMeshes) if (!seen.has(id)) { scene.remove(g); fireMeshes.delete(id); }
}

// vòng tiếng động dưới chân mình
const noiseRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.35, depthWrite: false }));
noiseRing.rotation.x = -Math.PI / 2; noiseRing.position.y = 0.04;
scene.add(noiseRing);

function blockedLocal(f, x, y) {
  const t = tileAt(f, x, y);
  if (t === T.DOOR) { const d = doorAtTile(f, x, y); return !!(d && !canPassLocal(doorSt(d.id))); }
  if (t === T.LINK) return !linksOpen();
  return t === T.WALL || t === T.SOLID || t === T.WINDOW;
}
function hitsWalls(f, x, y, r) {
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) { const t = tileAt(f, tx, ty); if (t === T.WALL || t === T.SOLID || t === T.WINDOW) return true; }
  return false;
}
function hitsLocal(f, x, y, r) {
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) if (blockedLocal(f, tx, ty)) return true;
  return false;
}
const ray = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9), hitP = new THREE.Vector3();
function controlMe(dt) {
  if (!me.alive || !S.map || S.phase === 'lobby' || S.phase === 'end') return;
  // hướng màn hình → hướng trong nhà
  const fwd = new THREE.Vector3(-CAM_OFF.x, 0, -CAM_OFF.z).normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  let mx = 0, mz = 0;
  if (S.keys.has('KeyW') || S.keys.has('ArrowUp')) { mx += fwd.x; mz += fwd.z; }
  if (S.keys.has('KeyS') || S.keys.has('ArrowDown')) { mx -= fwd.x; mz -= fwd.z; }
  if (S.keys.has('KeyD') || S.keys.has('ArrowRight')) { mx += right.x; mz += right.z; }
  if (S.keys.has('KeyA') || S.keys.has('ArrowLeft')) { mx -= right.x; mz -= right.z; }
  const l = Math.hypot(mx, mz);
  me.moving = l > 0;
  // chạy (Shift) tốn thể lực và ồn; rón rén (Q) chậm mà im
  const wantRun = (S.keys.has('ShiftLeft') || S.keys.has('ShiftRight')) && S.stamina > 5 && l > 0;
  S.mode = wantRun ? 2 : S.keys.has('KeyQ') ? 0 : 1;
  S.stamina = clamp(S.stamina + (S.mode === 2 ? -22 : 14) * dt, 0, 100);
  if (S.search && l > 0) closeSearch();
  if (l > 0) {
    const sp = (S.mode === 2 ? RUN : S.mode === 0 ? SNEAK : SPEED) * dt;
    const dx = (mx / l) * sp, dy = (mz / l) * sp;
    // kẹt trong khung cửa vừa bị khoá thì chỉ tính tường để bước ra được
    const stuck = hitsLocal(me.f, me.x, me.y, RADIUS);
    const hit = (x, y) => (stuck ? hitsWalls(me.f, x, y, RADIUS) : hitsLocal(me.f, x, y, RADIUS));
    if (!hit(me.x + dx, me.y)) me.x += dx;
    if (!hit(me.x, me.y + dy)) me.y += dy;
  }
  // nhìn theo chuột
  ray.setFromCamera(S.mouse, camera);
  if (ray.ray.intersectPlane(groundPlane, hitP)) { me.a = Math.atan2(hitP.z - me.y, hitP.x - me.x); S.aimX = hitP.x; S.aimY = hitP.z; }
  // cầu thang
  const pt = portalAt(me.f, Math.floor(me.x), Math.floor(me.y));
  if (!pt || (pt.link && !linksOpen())) me.onStair = false;
  else if (!me.onStair) {
    me.onStair = true;
    me.f = pt.to.f; me.x = pt.to.x + 0.5; me.y = pt.to.y + 0.5;
    send({ type: 'ts:s', f: me.f, x: me.x, y: me.y, a: me.a, m: S.mode });
    flash('#000000', 0.8);
  }
  S.sendT -= dt;
  if (S.sendT <= 0) { S.sendT = 1 / 15; send({ type: 'ts:s', f: me.f, x: +me.x.toFixed(3), y: +me.y.toFixed(3), a: +me.a.toFixed(3), m: S.mode }); }
}

// ---------- xem người khác sau khi chết ----------
const canWatch = (e) => !!(e && e.id !== S.id && e.al && !e.bd);
const spectating = () => !me.alive && !!S.map && S.phase !== 'lobby' && S.phase !== 'end';
/** Chuyển sang người còn sống kế tiếp (dir = 1) hoặc trước đó (dir = -1); người thật xếp trước, máy xếp sau. */
function specStep(dir) {
  const list = [...S.surv.values()].filter((e) => e.id !== S.id).sort((a, b) => a.b - b.b);
  const n = list.length;
  let i = list.findIndex((e) => e.id === S.spec);
  if (i < 0) i = dir > 0 ? -1 : n;
  for (let k = 1; k <= n; k++) {
    const e = list[(((i + dir * k) % n) + n) % n];
    if (canWatch(e)) { S.spec = e.id; return; }
  }
  S.spec = null;
}
/** Người đang được xem; người đó chết hoặc đã lên trực thăng thì tự chuyển sang người kế tiếp. */
function specTarget() {
  if (!canWatch(S.surv.get(S.spec))) specStep(1);
  return S.surv.get(S.spec) || null;
}

// ---------- viền trắng quanh thứ đang trỏ tâm vào ----------
const OUTLINE_PX = 2.5;
// Vẽ hai lượt: lượt đầu đánh dấu (stencil) hình của vật, lượt sau vẽ bản phình to màu trắng ở ngoài phần đã đánh dấu.
// Lượt sau có so độ sâu nên phần khuất sau tường không hiện viền.
const olMask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
  stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp });
const olHull = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, toneMapped: false, depthWrite: false, side: THREE.DoubleSide,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
const olPool = [];
const olSize = new THREE.Vector3(), olMid = new THREE.Vector3(), olScale = new THREE.Vector3(), olM = new THREE.Matrix4();
const hoverRay = new THREE.Raycaster();
/** Thứ nằm ngay dưới tâm ngắm: người, zombie, tủ hoặc đống còn đồ. Tường, cửa đóng và tủ trống che mất thì trả về null. */
function pickHover() {
  camera.updateMatrixWorld();
  hoverRay.setFromCamera(S.mouse, camera);
  const objs = [], owner = new Map();
  const add = (o, info) => { objs.push(o); owner.set(o, info); };
  for (const e of S.surv.values()) if (e.id !== S.id && e.h.g.visible) add(e.h.hit, { type: 'surv', id: e.id, g: e.h.g });
  for (const z of S.zomb.values()) if (z.h.g.visible) add(z.h.hit, { type: 'zomb', id: z.id, g: z.h.g });
  for (const c of S.map.containers) { const g = cMeshes.get(c.id); if (g) add(g, c.n > 0 ? { type: 'loot', id: c.id, g } : null); }
  for (const [id, g] of pileMeshes) add(g, { type: 'loot', id, g });
  if (wallInst) add(wallInst, null);
  for (const dm of doorMeshes.values()) if (dm.hinge.visible) add(dm.hinge, null);
  const hit = hoverRay.intersectObjects(objs, true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !owner.has(o)) o = o.parent;
  return owner.get(o) || null;
}
/** Vẽ viền quanh nhóm g (null = tắt). Độ dày tính theo điểm ảnh nên zoom gần hay xa đều như nhau. */
function drawOutline(g) {
  let n = 0;
  if (g) {
    const px = (OUTLINE_PX * S.zoom) / innerHeight;
    g.updateWorldMatrix(true, true);
    g.traverseVisible((o) => {
      if (!o.isMesh || o.material.isMeshBasicMaterial) return; // bỏ bóng dưới chân, ánh lấp lánh
      let p = olPool[n];
      if (!p) {
        p = [new THREE.Mesh(o.geometry, olMask), new THREE.Mesh(o.geometry, olHull)];
        p.forEach((m, i) => { m.matrixAutoUpdate = false; m.renderOrder = 20 + i; scene.add(m); });
        olPool.push(p);
      }
      n++;
      const geo = o.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      geo.boundingBox.getSize(olSize); geo.boundingBox.getCenter(olMid);
      olScale.setFromMatrixScale(o.matrixWorld);
      const grow = (ax) => 1 + (2 * px) / Math.max(1e-3, olSize[ax] * olScale[ax]);
      const gx = grow('x'), gy = grow('y'), gz = grow('z');
      p[0].matrix.copy(o.matrixWorld);
      p[1].matrix.copy(o.matrixWorld).multiply(olM.makeScale(gx, gy, gz).setPosition(olMid.x * (1 - gx), olMid.y * (1 - gy), olMid.z * (1 - gz)));
      for (const m of p) { m.geometry = geo; m.visible = true; m.matrixWorldNeedsUpdate = true; }
    });
  }
  for (let i = n; i < olPool.length; i++) for (const m of olPool[i]) m.visible = false;
}

// ---------- ánh sáng theo pha ----------
const LOOK = {
  lobby: { sun: 1.6, sunC: '#ffe8c8', hemi: 0.7, bg: '#1a1d24', exp: 1.0, cor: 6, flash: 0, fire: 0 },
  prologue: { sun: 2.6, sunC: '#fff1d6', hemi: 0.95, bg: '#7fa6c9', exp: 1.1, cor: 5, flash: 0, fire: 0 },
  day: { sun: 1.5, sunC: '#d8e2e8', hemi: 0.55, bg: '#5d6a73', exp: 1.0, cor: 4, flash: 0, fire: 1 },
  night: { sun: 0.25, sunC: '#7d95ff', hemi: 0.12, bg: '#06070c', exp: 1.15, cor: 5, flash: 7, fire: 1.4 },
  rescue: { sun: 0.3, sunC: '#7d95ff', hemi: 0.15, bg: '#0a0910', exp: 1.15, cor: 5, flash: 7, fire: 1.6 },
  end: { sun: 0.5, sunC: '#ffb27a', hemi: 0.3, bg: '#2a1712', exp: 1.0, cor: 3, flash: 4, fire: 1 },
};
const cur = { sun: 1.6, hemi: 0.7, exp: 1, cor: 6, flash: 0, fire: 0, bg: new THREE.Color('#1a1d24'), sunC: new THREE.Color('#ffe8c8') };
function lighting(dt, t) {
  const L = LOOK[S.phase] || LOOK.lobby;
  const k = 1 - Math.exp(-dt * 1.5);
  for (const n of ['sun', 'hemi', 'exp', 'cor', 'flash', 'fire']) cur[n] += (L[n] - cur[n]) * k;
  cur.bg.lerp(new THREE.Color(L.bg), k); cur.sunC.lerp(new THREE.Color(L.sunC), k);
  const under = S.map && isSewer(S.floor);
  const dark = (S.ev && S.ev.k === 'matdien' ? 0.35 : 1) * (under ? 0.12 : 1);
  sun.intensity = cur.sun * dark; sun.color.copy(cur.sunC); hemi.intensity = cur.hemi * dark * (under ? 2.5 : 1);
  if (under) { scene.background.set('#050806'); scene.fog.color.set('#0a120c'); } else { scene.background.copy(cur.bg); scene.fog.color.copy(cur.bg); }
  renderer.toneMappingExposure = cur.exp;
  // đèn hành lang chập chờn sau khi dịch bùng
  const broken = S.phase !== 'lobby' && S.phase !== 'prologue';
  for (const c of cLights) {
    let fl = 1;
    if (broken) { const n = Math.sin(t * 13 + c.seed) * Math.sin(t * 7.3 + c.seed * 2); fl = n > 0.75 ? 0.1 : n < -0.9 ? 0.4 : 1; if (S.phase !== 'day') fl *= 0.8; }
    if (S.ev && S.ev.k === 'matdien') fl = 0;
    c.l.intensity = cur.cor * fl;
    c.l.color.set(broken && S.phase !== 'day' ? '#ff6a4a' : '#ffe2b0');
    c.fix.material.emissiveIntensity = 2 * fl;
  }
  const lit = me.alive || (spectating() && S.spec);
  flashlight.intensity = lit ? Math.max(cur.flash, under ? 5 : 0) * 8 : 0;
  meGlow.intensity = lit ? 0.6 + cur.flash * 0.25 : 0;
  for (const fi of fires) { fi.fl.intensity = cur.fire * (30 + Math.sin(t * 17 + fi.fl.position.x) * 10); fi.fm.visible = cur.fire > 0.2; fi.fm.scale.y = 0.8 + Math.sin(t * 11 + fi.fl.position.z) * 0.25; }
  if (cityMats) cityMats.win.emissiveIntensity = S.phase === 'night' || S.phase === 'rescue' ? 0.25 : S.phase === 'prologue' || S.phase === 'lobby' ? 0.7 : 0.35;
  if (wallInst && wallInst.userData.glass) wallInst.userData.glass.material.emissiveIntensity = cur.sun * 0.25;
}

// ---------- vòng lặp ----------
const clock = new THREE.Clock();
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
let hudT = 0, heartT = 0, groanT = 2;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;
  controlMe(dt);
  if (S.mouseDown && me.alive && performance.now() >= (S.atkReady || 0)) doAttack();
  // tầng đang xem: tầng của mình, chết thì theo người còn sống
  let focus = me.alive ? { f: me.f, x: me.x, y: me.y, a: me.a } : null;
  if (me.alive) S.spec = null;
  if (!spectating()) S.deadAt = performance.now();
  if (!focus) {
    const pickE = specTarget();
    focus = pickE ? { f: pickE.f, x: pickE.x, y: pickE.y, a: pickE.a } : { f: S.floor, x: 13, y: 7.5 };
    if (S.phase === 'lobby') focus = { f: 0, x: 13 + Math.sin(t * 0.1) * 4, y: 7.5 };
  }
  S.floor = focus.f;
  if (S.map && (S.builtFloor !== S.floor || S.builtVer !== S.mapVer)) buildFloor(S.floor);
  // nhân vật
  const kk = 1 - Math.exp(-dt * 12);
  for (const e of S.surv.values()) {
    const mine = e.id === S.id && me.alive;
    if (mine) { e.x = me.x; e.y = me.y; e.a = me.a; e.f = me.f; }
    else { e.x += (e.tx - e.x) * kk; e.y += (e.ty - e.y) * kk; e.a += Math.atan2(Math.sin(e.ta - e.a), Math.cos(e.ta - e.a)) * kk; }
    e.h.g.visible = e.f === S.floor && !!e.al && !e.bd;
    e.h.g.position.set(e.x, 0, e.y); e.h.g.rotation.y = -e.a;
    e.swingT = Math.max(0, (e.swingT || 0) - dt);
    animHuman(e.h, dt, mine ? me.moving : !!e.mv || Math.hypot(e.tx - e.x, e.ty - e.y) > 0.05, e.swingT > 0 ? e.swingT / 0.3 : 0);
  }
  for (const z of S.zomb.values()) {
    z.x += (z.tx - z.x) * kk; z.y += (z.ty - z.y) * kk; z.a += Math.atan2(Math.sin(z.ta - z.a), Math.cos(z.ta - z.a)) * kk;
    z.h.g.visible = z.f === S.floor;
    z.h.g.position.set(z.x, 0, z.y); z.h.g.rotation.y = -z.a;
    animHuman(z.h, dt, !!z.mv, 0, z.npc ? 0.6 : 0.7);
  }
  // tường cắt thấp khi che người chơi (kiểu nhà búp bê)
  if (wallInst) {
    const h = wallInst.userData.h;
    wallData.forEach((w, i) => {
      const cx = w.x + 0.5, cy = w.y + 0.5;
      const front = cy > focus.y + 0.2 && cy < focus.y + 7.5 && Math.abs(cx - focus.x - (cy - focus.y) * 0.75) < 5.5;
      const hh = isRoofF(S.floor) ? h : front || w.y === S.map.H - 1 ? 0.45 : h;
      w.cur = w.cur == null ? hh : w.cur + (hh - w.cur) * Math.min(1, dt * 10);
      m4.compose(v1.set(cx, w.cur / 2, cy), q4.identity(), v2.set(1, w.cur, 1));
      wallInst.setMatrixAt(i, m4);
    });
    wallInst.instanceMatrix.needsUpdate = true;
    const gi = wallInst.userData.glass;
    if (gi) gi.userData.wins.forEach((w, i) => { const low = w.cur < 1.5; m4.compose(v1.set(w.x + 0.5, low ? -5 : 1.45, w.y + 0.5), q4.identity(), v2.set(1, 1, 1)); gi.setMatrixAt(i, m4); });
    if (gi) gi.instanceMatrix.needsUpdate = true;
  }
  for (const m of cMeshes.values()) { const s = m.userData.sparkle; s.rotation.y += dt * 2; s.position.y += Math.sin(t * 3) * 0.002; }
  for (const m of pileMeshes.values()) m.userData.sparkle.rotation.y += dt * 2;
  const lo = linksOpen();
  floorGroup.traverse((o) => {
    if (o.userData.blink != null) o.visible = Math.floor(t * 4 + o.userData.blink) % 2 === 0;
    if (o.userData.link) o.visible = lo;
    if (o.userData.unlink) o.visible = !lo;
  });
  if (heli) {
    heli.visible = S.phase === 'rescue' || (S.phase === 'end' && S.phaseT < 4);
    heli.userData.rotor.rotation.y += dt * 25;
    heli.position.y = S.phase === 'end' ? S.phaseT * S.phaseT * 0.8 : Math.max(0, 6 - S.phaseT * 3);
    heli.userData.beacon.intensity = Math.sin(t * 8) > 0 ? 4 : 0;
  }
  S.phaseT += dt;
  // camera
  camTarget.lerp(v1.set(focus.x, 0, focus.y), 1 - Math.exp(-dt * 6));
  S.shake = Math.max(0, S.shake - dt);
  const sh = S.shake * 0.4;
  camera.position.copy(camTarget).add(CAM_OFF).add(v1.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
  camera.lookAt(camTarget);
  const asp = innerWidth / innerHeight;
  camera.top = S.zoom / 2; camera.bottom = -S.zoom / 2; camera.left = (-S.zoom * asp) / 2; camera.right = (S.zoom * asp) / 2;
  camera.updateProjectionMatrix();
  sun.position.copy(camTarget).add(v1.set(-8, 20, 6)); sun.target.position.copy(camTarget);
  // đèn pin đi theo mình, hoặc theo người đang được xem
  const fa = focus.a || 0;
  flashlight.position.set(focus.x, 1.6, focus.y); flashlight.target.position.set(focus.x + Math.cos(fa) * 5, 0, focus.y + Math.sin(fa) * 5);
  meGlow.position.set(focus.x, 2.2, focus.y);
  lighting(dt, t);
  stepFx(dt);
  updateFires(t);
  updateLures(S.lures, t);
  animDoors(dt);
  muzzleT -= dt; if (muzzleT <= 0) muzzle.intensity = 0;
  const aiming = me.alive && S.phase !== 'lobby' && S.phase !== 'end' && !S.search;
  $('reticle').style.display = aiming ? 'block' : 'none';
  renderer.domElement.style.cursor = aiming ? 'none' : '';
  S.hover = aiming && S.map ? pickHover() : null;
  drawOutline(S.hover && S.hover.g);
  if (S.search) renderGrid(false);
  // vòng tiếng động: chỉ hiện khi đang phát ra tiếng
  const nr = me.alive && me.moving ? (S.mode === 2 ? 7 : S.mode === 0 ? 0 : 2.5) * (S.ev && S.ev.k === 'matdien' ? 1.4 : 1) : 0;
  noiseRing.visible = nr > 0 && S.phase !== 'lobby';
  noiseRing.scale.setScalar(Math.max(0.01, noiseRing.scale.x + (nr - noiseRing.scale.x) * Math.min(1, dt * 6)));
  noiseRing.position.set(me.x, 0.04, me.y);
  noiseRing.material.opacity = 0.18 + Math.sin(t * 8) * 0.08;
  // âm thanh môi trường
  heartT -= dt; groanT -= dt;
  if (me.alive && S.me && S.me.hp < 35 && heartT <= 0) { Snd.heart(); heartT = 0.9; }
  if (groanT <= 0) { groanT = 2 + Math.random() * 4; const nz = [...S.zomb.values()].filter((z) => z.f === S.floor && !z.npc && Math.hypot(z.x - focus.x, z.y - focus.y) < 9); if (nz.length) Snd.groan(0.08 + Math.min(0.15, nz.length * 0.02)); }
  hudT -= dt;
  if (hudT <= 0) { hudT = 0.1; hud(); }
  renderer.render(scene, camera);
}
addEventListener('resize', () => renderer.setSize(innerWidth, innerHeight));

// ---------- màn vào phòng ----------
S.color = localStorage.getItem('ts.color') || COLORS[0];
$('colors').innerHTML = COLORS.map((c) => `<i data-c="${c}" style="background:${c}" class="${c === S.color ? 'on' : ''}"></i>`).join('');
$('colors').addEventListener('click', (e) => { const c = e.target.dataset.c; if (!c) return; S.color = c; localStorage.setItem('ts.color', c); for (const i of $('colors').children) i.classList.toggle('on', i.dataset.c === c); });
$('nameIn').value = localStorage.getItem('ts.name') || '';
const qsRoom = new URLSearchParams(location.search).get('room');
if (qsRoom) $('roomIn').value = qsRoom;
$('joinBtn').onclick = () => {
  Snd.init();
  S.name = $('nameIn').value.trim() || 'Người sống sót';
  localStorage.setItem('ts.name', S.name);
  S.room = $('roomIn').value.trim() || 'R' + Math.random().toString(36).slice(2, 7).toUpperCase();
  S.joined = true;
  $('joinScreen').classList.add('hide');
  $('waitScreen').classList.remove('hide');
  connect();
};
$('startBtn').onclick = () => { Snd.init(); send({ type: 'ts:start' }); };
frame();
