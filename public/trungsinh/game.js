// Trùng Sinh: 30 Giây — phần hình ảnh và điều khiển trên trình duyệt.
// Server (trungsinh/server.js) giữ zombie, máu, đồ đạc; client tự đi và vẽ chung cư 3D low-poly nhìn chéo.
import * as THREE from 'three';

// ---------- hằng số khớp với server ----------
const T = { FLOOR: 0, WALL: 1, DOOR: 2, UP: 3, DOWN: 4, SOLID: 5, PAD: 6, WINDOW: 7 };
const SPEED = 3.2, RUN = 4.6, SNEAK = 1.7, RADIUS = 0.3, INTERACT = 1.6, ALLY = 2.5, WALL_H = 2.4, INNER_H = 1.8, CUT_H = 0.42;
const ITEMS = {
  mi: { icon: '🍜', name: 'Mì gói' }, hop: { icon: '🥫', name: 'Đồ hộp' }, nuoc: { icon: '💧', name: 'Chai nước' },
  bang: { icon: '🩹', name: 'Băng gạc' }, van: { icon: '🪵', name: 'Ván gỗ' },
  ong: { icon: '🔩', name: 'Ống nước' }, chai: { icon: '🍾', name: 'Chai rỗng' }, vai: { icon: '🧣', name: 'Mảnh vải' }, bom: { icon: '🔥', name: 'Bom xăng' },
};
// độ xịn (màu ô khi lục ra): 1 thường, 2 khá, 3 hiếm, 4 quý
const RARITY = { vai: 1, mi: 1, nuoc: 1, chai: 1, hop: 2, van: 2, ong: 2, bang: 2, dao: 2, bom: 3, gay: 3, xa: 3, giao: 3, riu: 4 };
const RECIPES = { giao: { name: 'Giáo tự chế', need: ['ong', 'dao'] }, bom: { name: 'Bom xăng', need: ['chai', 'vai'] }, bang: { name: 'Băng gạc tạm', need: ['vai', 'nuoc'] } };
const MEMS = { ket: 'Mật mã két sắt: mở két không phải cạy.', dudoan: 'Biết trước sự kiện của đêm tới.', phanboi: 'Biết ai là kẻ hung hăng, dễ phản bội.', kho: 'Nhớ thêm 2 chỗ cất đồ quý.', thuoc: 'Nhớ tủ thuốc nhà mình: bắt đầu với băng gạc và đồ hộp.' };
const iconOf = (k) => (ITEMS[k] ? ITEMS[k].icon : (WEAPONS[k] || ['?'])[0]);
const nameOf = (k) => (ITEMS[k] ? ITEMS[k].name : (WEAPONS[k] || ['', k])[1]);
const WEAPONS = { tay: ['✊', 'Tay không'], dao: ['🔪', 'Dao bếp'], gay: ['🏏', 'Gậy bóng chày'], xa: ['🔧', 'Xà beng'], riu: ['🪓', 'Rìu cứu hoả'], giao: ['🔱', 'Giáo tự chế'] };
const KIND = { fridge: 'tủ lạnh', cabinet: 'tủ bếp', wardrobe: 'tủ quần áo', desk: 'bàn làm việc', toolbox: 'thùng đồ nghề', safe: 'két sắt', airdrop: 'thùng tiếp tế', pile: 'đống đồ' };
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
  aimX: 0, aimY: 0, search: null, craftOpen: false, stamina: 100, mode: 1, ev: null, fires: [], mem: JSON.parse(localStorage.getItem('ts.mem') || '[]'), gained: null,
};
const me = { f: 0, x: 2.5, y: 7.5, a: 0, onStair: false, alive: false, moving: false };
window.__ts = { S, me, get scene() { return scene; }, get renderer() { return renderer; } };

// ---------- renderer / cảnh ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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
// đèn phụ từ phía camera: làm mặt tường hướng về người chơi không bị tối đen
const fill = new THREE.DirectionalLight('#dfe6ff', 0.55);
scene.add(fill, fill.target);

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
  wall: M('#e8e0d2', { map: wallTex }), wallTop: M('#8a8178', { roughness: 0.95 }), wallTrim: M('#6e655a'),
  door: M('#7a4a2a'), frame: M('#4a3020'), plank: M('#a57a4a'), white: M('#eeeeea', { roughness: 0.4 }), steel: M('#9aa3ad', { metalness: 0.6, roughness: 0.35 }),
  dark: M('#25262b'), fabric: M('#8c3b3b'), blanket: M('#3a5a8c'), pillow: M('#f4f1ea'), sofa: M('#4f6b5a'), pot: M('#8b5a3c'), leaf: M('#3f8a4a'),
  red: M('#c43a2a'), glass: M('#9ed0ff', { emissive: '#3a6d99', emissiveIntensity: 0.25, transparent: true, opacity: 0.55, roughness: 0.1 }),
  lamp: M('#fff7e0', { emissive: '#ffe4a8', emissiveIntensity: 2 }), pad: M('#3b3d42', { map: concreteTex }), yellow: M('#f2c230'),
  blood: new THREE.MeshBasicMaterial({ color: '#5a0606', transparent: true, opacity: 0.8, depthWrite: false }),
};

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
  const groups = { wood: [], tile: [], concrete: [], pad: [] };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tileAt(f, x, y);
    if (t === T.WALL || t === T.WINDOW || t === T.DOWN) continue;
    const a = aptAt(f, x, y);
    const k = f === map.ROOF ? (t === T.PAD ? 'pad' : 'concrete') : a ? 'wood' : 'tile';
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
      else if (k === 'tile') col.set((x + y) % 2 ? '#7d8792' : '#8f99a4');
      else if (k === 'pad') col.set('#55585e');
      else col.set('#9a958c');
      im.setColorAt(i, col);
    });
    im.receiveShadow = true;
    floorGroup.add(im);
  }
  // tường (cắt thấp khi che người chơi), cửa sổ
  wallData = [];
  const solidT = (x, y) => { const t = tileAt(f, x, y); return t == null || t === T.WALL || t === T.WINDOW; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tileAt(f, x, y);
    if (t !== T.WALL && t !== T.WINDOW) continue;
    // ô tường không giáp ô đi được nào = khối kỹ thuật: vẽ thấp, không dựng thành khối đen
    let core = true;
    for (let dy = -1; dy <= 1 && core; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (!solidT(nx, ny)) { core = false; break; }
    }
    const back = y === 0 || x === 0, front = y === H - 1, side = x === W - 1;
    const base = f === map.ROOF ? 1.1 : core ? 0.32 : back ? WALL_H : front ? CUT_H : side ? 1.05 : INNER_H;
    // tường ngay phía trước lỗ cầu thang xuống: hạ thấp để luôn nhìn thấy bậc
    const nearDown = [-1, 0, 1].some((dx) => tileAt(f, x + dx, y - 1) === T.DOWN);
    wallData.push({ x, y, win: t === T.WINDOW, core: core && !nearDown, base: nearDown ? CUT_H : base, outer: back || front || side });
  }
  const wallMats = [mats.wall, mats.wall, mats.wallTop, mats.wall, mats.wall, mats.wall];
  wallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallMats, wallData.length);
  wallInst.castShadow = true; wallInst.receiveShadow = true;
  const wc = new THREE.Color();
  wallData.forEach((w, i) => {
    wc.set(w.core ? '#8d877f' : w.outer ? '#d9d0c1' : '#efe6d6').offsetHSL(0, 0, ((w.x * 13 + w.y * 7) % 3) * 0.01);
    if (w.win) wc.set('#cfc6b6');
    wallInst.setColorAt(i, wc);
  });
  floorGroup.add(wallInst);
  // khối kỹ thuật: ống gió, máy lạnh, bồn nước nhỏ cho đỡ trống
  const cores = wallData.filter((w) => w.core && !w.outer);
  cores.forEach((w) => {
    const r = (w.x * 31 + w.y * 17 + f * 7) % 9;
    if (r === 0) floorGroup.add(box(0.7, 0.45, 0.5, mats.steel, w.x + 0.5, 0.32 + 0.22, w.y + 0.5));
    else if (r === 3) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 12), mats.white); c.position.set(w.x + 0.5, 0.62, w.y + 0.5); c.castShadow = true; floorGroup.add(c); }
    else if (r === 6) floorGroup.add(box(0.9, 0.12, 0.14, mats.dark, w.x + 0.5, 0.4, w.y + 0.5));
  });
  // kính cửa sổ (sáng ban ngày, tối ban đêm)
  const wins = wallData.filter((w) => w.win);
  if (wins.length && f !== map.ROOF) {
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
    g.add(box(0.12, INNER_H, 0.3, mats.frame, -0.5, INNER_H / 2, 0), box(0.12, INNER_H, 0.3, mats.frame, 0.5, INNER_H / 2, 0), box(1.12, 0.14, 0.32, mats.frame, 0, INNER_H - 0.07, 0));
    const leaf = box(0.9, INNER_H - 0.16, 0.06, mats.door, 0.45, (INNER_H - 0.16) / 2, 0);
    const hinge = new THREE.Group(); hinge.position.set(-0.45, 0, 0); hinge.add(leaf); hinge.rotation.y = d.y < 7 ? 1.25 : -1.25;
    g.add(hinge);
    const bar = new THREE.Group();
    for (let i = 0; i < 3; i++) { const p = box(1.15, 0.16, 0.07, mats.plank, 0, 0.5 + i * 0.55, d.y < 7 ? 0.2 : -0.2); p.rotation.z = (i - 1) * 0.25; bar.add(p); }
    bar.visible = !!d.barricaded;
    g.add(bar);
    const label = textSprite(String(d.room), '#ffe9c4', 30, 'rgba(40,24,12,.8)');
    label.position.set(0, INNER_H + 0.45, d.y < 7 ? 0.2 : -0.2); label.scale.multiplyScalar(0.8);
    g.add(label);
    floorGroup.add(g);
    doorMeshes.set(d.id, { g, bar, hinge, d });
  }
  // cầu thang: bậc thật, tay vịn, mũi tên phát sáng trên sàn
  const stairM = M('#b9b2a7', { map: concreteTex }), nosing = M('#e2b33a', { roughness: 0.6 });
  // tay vịn chạy dọc bậc: từ x0 (thấp, cao y0) lùi về x0-len (cao y1)
  const rail = (g, z, x0, y0, y1, len) => {
    const r = box(Math.hypot(len, y1 - y0), 0.05, 0.05, mats.steel, x0 - len / 2, (y0 + y1) / 2 + 0.8, z, false);
    r.rotation.z = -Math.atan2(y1 - y0, len); g.add(r);
    for (const t of [0.04, 0.5, 0.96]) g.add(box(0.04, 0.8, 0.04, mats.steel, x0 - len * t, y0 + (y1 - y0) * t + 0.4, z, false));
  };
  const arrow = (g, col) => {
    const sh = new THREE.Shape(); sh.moveTo(0, 0.3); sh.lineTo(0.22, 0); sh.lineTo(0.08, 0); sh.lineTo(0.08, -0.28); sh.lineTo(-0.08, -0.28); sh.lineTo(-0.08, 0); sh.lineTo(-0.22, 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; m.position.set(0.95, 0.012, 0); m.userData.pulse = true; g.add(m);
  };
  if (f !== map.ROOF) {
    // bậc đi lên về phía tây (x giảm), ăn sang ô tường bên cạnh
    const g = new THREE.Group(); g.position.set(1.5, 0, 6.5);
    const N = 7, rise = 0.2, run = 1.5 / N;
    for (let i = 0; i < N; i++) {
      const x = 0.45 - i * run - run / 2;
      g.add(box(run + 0.01, rise * (i + 1), 0.9, stairM, x, rise * (i + 1) / 2, 0));
      g.add(box(0.03, 0.025, 0.9, nosing, x + run / 2 - 0.015, rise * (i + 1) + 0.012, 0, false));
    }
    rail(g, 0.44, 0.45, rise, rise * N, 1.5);
    arrow(g, '#7fd4ff');
    const up = textSprite('▲ LÊN', '#bfe7ff', 26, 'rgba(10,30,50,.8)'); up.position.set(-0.2, 2.25, 0); up.scale.multiplyScalar(0.8); g.add(up);
    floorGroup.add(g);
  }
  if (f > 0) {
    // lỗ cầu thang đi xuống, có lan can 3 phía
    const g = new THREE.Group(); g.position.set(1.5, 0, 8.5);
    const pitM = M('#1a1a1e');
    g.add(box(1, 0.04, 1, pitM, 0, -1.3, 0, false));
    g.add(box(1, 1.3, 0.04, pitM, 0, -0.65, -0.5, false), box(1, 1.3, 0.04, pitM, 0, -0.65, 0.5, false), box(0.04, 1.3, 1, pitM, -0.5, -0.65, 0, false));
    const N = 6, rise = 0.2, run = 0.9 / N;
    for (let i = 0; i < N; i++) {
      const x = 0.45 - i * run - run / 2, top = -rise * (i + 1);
      g.add(box(run + 0.01, 0.1, 0.88, stairM, x, top - 0.05, 0, false));
      g.add(box(0.03, 0.02, 0.88, nosing, x + run / 2 - 0.015, top + 0.01, 0, false));
    }
    g.add(box(0.06, 0.12, 1, mats.wallTrim, -0.5, 0.06, 0), box(1, 0.12, 0.06, mats.wallTrim, 0, 0.06, 0.5), box(1, 0.12, 0.06, mats.wallTrim, 0, 0.06, -0.5));
    for (const [x, z, w, d] of [[-0.5, 0, 0.05, 1], [0, 0.5, 1, 0.05], [0, -0.5, 1, 0.05]]) g.add(box(w, 0.05, d, mats.steel, x, 0.85, z, false));
    for (const [x, z] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, 0], [0, 0.5], [0, -0.5]]) g.add(box(0.04, 0.85, 0.04, mats.steel, x, 0.425, z, false));
    arrow(g, '#ff9a6a');
    const dn = textSprite('▼ XUỐNG', '#ffd4bf', 26, 'rgba(50,20,10,.8)'); dn.position.set(0, 1.6, 0); dn.scale.multiplyScalar(0.8); g.add(dn);
    floorGroup.add(g);
  }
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
  if (f !== map.ROOF) {
    for (const x of [6.5, 13.5, 20.5]) {
      const l = new THREE.PointLight('#ffe2b0', 6, 9, 1.6);
      l.position.set(x, 2.35, 7.5);
      floorGroup.add(l);
      cLights.push({ l, seed: Math.random() * 100 });
    }
  } else {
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
  }
  buildCity(f);
  S.builtFloor = f;
  S.builtVer = S.mapVer;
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
    case 'toolbox':
      g.add(box(0.85, 0.5, 0.5, mats.red, 0, 0.25, 0), box(0.5, 0.06, 0.06, mats.dark, 0, 0.55, 0));
      { const ext = cyl(0.1, 0.1, 0.55, mats.red); ext.position.set(0.3, 0.8, 0.1); g.add(ext); }
      break;
    default:
  }
  // ánh lấp lánh khi còn đồ
  const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: '#ffd77a' }));
  sp.position.y = c.kind === 'fridge' || c.kind === 'wardrobe' ? 2.25 : c.kind === 'cabinet' ? 2.45 : c.kind === 'airdrop' ? 1.5 : 1.25;
  if (c.kind === 'safe' || c.kind === 'airdrop') sp.material = new THREE.MeshBasicMaterial({ color: '#ff9a3d' });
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
function buildCity(f) {
  for (const o of [...world.children]) world.remove(o);
  fires = [];
  const ground = -(f * 3) - 0.3;
  if (!cityMats) cityMats = { win: new THREE.MeshStandardMaterial({ map: cityWinTex, emissiveMap: cityWinTex, emissive: '#ffffff', emissiveIntensity: 0.7, roughness: 0.9 }), road: M('#25272b'), side: M('#4a4c50') };
  const road = box(140, 0.2, 140, cityMats.road, 13, ground - 0.1, 7.5, false);
  world.add(road);
  for (const z of [-4, 19]) { const s = box(140, 0.1, 0.2, M('#e8e3c8'), 13, ground + 0.02, z, false); world.add(s); }
  // thân toà nhà mình (các tầng dưới)
  // đỉnh thân nằm dưới mặt sàn 0.15 để không giành độ sâu với sàn (z-fighting tạo vệt tam giác trắng)
  const bodyH = f * 3 + 0.15;
  const body = box(26, bodyH, 15, M('#a39a8d', { map: wallTex }), 13, ground + bodyH / 2, 7.5, false);
  world.add(body);
  const rng = mulberry(7);
  const spots = [[-14, -12], [-14, 6], [-14, 22], [2, -18], [18, -18], [34, -16], [-30, -4], [-4, -32]];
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
  return { g, body, torso, head, armL, armR, legL, legR, weapon, mats: mats2, zombie: z, phase: Math.random() * 6, wpn: null, hitT: 0 };
}
function setWeapon(h, w) {
  if (h.wpn === w) return;
  h.wpn = w;
  h.weapon.clear();
  const add = (m) => { h.weapon.add(m); return m; };
  if (w === 'gay') { const b = cyl(0.05, 0.03, 0.9, M('#c99a5a')); b.rotation.x = Math.PI / 2; b.position.z = 0.4; add(b); }
  else if (w === 'dao') { add(box(0.03, 0.04, 0.12, mats.dark, 0, 0, 0.05)); add(box(0.02, 0.06, 0.3, mats.steel, 0, 0, 0.25)); }
  else if (w === 'xa') { const b = cyl(0.03, 0.03, 0.85, M('#b02b22')); b.rotation.x = Math.PI / 2; b.position.z = 0.38; add(b); add(box(0.05, 0.15, 0.05, M('#b02b22'), 0, 0.06, 0.8)); }
  else if (w === 'riu') { const b = cyl(0.035, 0.035, 0.9, M('#7a4a2a')); b.rotation.x = Math.PI / 2; b.position.z = 0.4; add(b); add(box(0.04, 0.3, 0.22, mats.red, 0, 0.12, 0.78)); }
}
function animHuman(h, dt, moving, attacking, speedK = 1) {
  h.phase += dt * (moving ? 9 * speedK : 2);
  const s = moving ? Math.sin(h.phase) : 0;
  h.legL.rotation.x = s * 0.7; h.legR.rotation.x = -s * 0.7;
  if (h.zombie) {
    h.armL.rotation.x = -1.35 + Math.sin(h.phase * 0.5) * 0.15; h.armR.rotation.x = -1.25 + Math.cos(h.phase * 0.5) * 0.15;
    h.body.rotation.z = Math.sin(h.phase * 0.5) * 0.08;
    if (attacking) { h.armL.rotation.x = -2.0; h.armR.rotation.x = -2.0; }
  } else {
    h.armL.rotation.x = -s * 0.6;
    h.armR.rotation.x = attacking ? -2.2 + (1 - attacking) * 2.6 : s * 0.6;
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
function stepFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i];
    p.life -= dt;
    if (p.arc) { const k = 1 - p.life / p.arc.T; p.m.position.set(p.arc.x0 + (p.arc.x1 - p.arc.x0) * k, 1.2 + Math.sin(k * Math.PI) * 2, p.arc.y0 + (p.arc.y1 - p.arc.y0) * k); p.m.rotation.x += dt * 14; }
    if (p.v) { p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); if (p.m.position.y < 0.03) { p.m.position.y = 0.03; p.v.set(0, 0, 0); } }
    if (p.fade) p.m.material.opacity = Math.max(0, p.life * 2);
    if (p.life <= 0) { scene.remove(p.m); fx.splice(i, 1); }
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
  S.mapVer = (S.mapVer || 0) + 1;
  for (const z of S.zomb.values()) scene.remove(z.h.g);
  S.zomb.clear();
}

function onSnap(m) {
  const prev = S.phase;
  S.phase = m.ph; S.day = m.day; S.left = m.left; S.seats = m.seats; S.host = m.host; S.ev = m.ev; S.fires = m.fires || [];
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
  if (prev !== S.phase) onPhase(prev, S.phase);
  if (S.phase === 'lobby' && S.joined) renderWait(m);
}

function onPhase(prev, ph) {
  S.phaseT = 0;
  if (ph === 'prologue') {
    $('waitScreen').classList.add('hide'); $('endScreen').classList.add('hide');
    S.started = false;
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
function playIntro() {
  if (S.introShown) return;
  S.introShown = true;
  const el = $('intro');
  el.style.transition = 'none'; el.style.opacity = '1';
  ['in1', 'in2', 'in3'].forEach((id, i) => { $(id).classList.remove('on'); setTimeout(() => $(id).classList.add('on'), 200 + i * 1100); });
  setTimeout(() => { el.style.transition = 'opacity 1.2s'; el.style.opacity = '0'; flash('#ffffff', 0.9); Snd.tone(880, 220, 1.2, 0.2, 'sine'); }, 3600);
  setTimeout(() => { S.introShown = false; }, 5000);
}

function onEvent(e) {
  const here = (f) => f === S.floor;
  switch (e.k) {
    case 'msg': feed(e.text); break;
    case 'swing': { const s = S.surv.get(e.id); if (s && here(s.f)) { s.swingT = 0.3; if (e.id !== S.id) Snd.swing(); } break; }
    case 'hit':
      if (here(e.f)) {
        blood(e.x, e.y, e.z ? 10 : 14); Snd.hit();
        const t = e.z ? S.zomb.get(e.id) : S.surv.get(e.id); if (t) t.h.hitT = 0.25;
        if (e.by === S.id) S.shake = Math.max(S.shake, 0.12);
      }
      break;
    case 'zdie': if (here(e.f)) { blood(e.x, e.y, 22, 0.8); decal(e.x, e.y, 0.6); } break;
    case 'die': if (here(e.f)) { blood(e.x, e.y, 30, 0.8); decal(e.x, e.y, 0.8); } if (e.id === S.id) { flash('#600', 0.9); me.alive = false; } break;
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
      const d = S.map.doors.find((q) => q.id === e.id); if (d) { d.barricaded = e.barricaded; d.hp = e.hp; }
      const dm = doorMeshes.get(e.id); if (dm) { dm.bar.visible = e.barricaded; if (e.bash) { dm.g.position.x += (Math.random() - 0.5) * 0.06; Snd.bang(); } }
      break;
    }
    case 'use': if (e.id === S.id) Snd.eat(); break;
    case 'board': if (e.id === S.id) flash('#ffffff', 0.6); break;
    default:
  }
}

// ---------- HUD ----------
function feed(text) {
  const el = document.createElement('div'); el.textContent = text;
  const box2 = $('feed'); box2.prepend(el);
  while (box2.children.length > 6) box2.lastChild.remove();
  setTimeout(() => el.remove(), 9000);
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function hud() {
  const ph = $('phase');
  ph.className = 'hud ' + ({ prologue: 'pro', night: 'night', rescue: 'rescue' }[S.phase] || '');
  if (S.phase === 'prologue') { $('phBig').textContent = S.left; $('phLbl').textContent = 'giây trước đại dịch'; }
  else if (S.phase === 'day') { $('phBig').textContent = `NGÀY ${S.day} · ${fmt(S.left)}`; $('phLbl').textContent = S.day === 1 ? 'Lục đồ, tìm vũ khí, chặn cửa' : 'Trời sáng, zombie chậm hơn'; }
  else if (S.phase === 'night') { $('phBig').textContent = `ĐÊM ${S.day} · ${fmt(S.left)}`; $('phLbl').textContent = 'Zombie nhanh và đánh hơi xa hơn'; }
  else if (S.phase === 'rescue') { $('phBig').textContent = `🚁 TRỰC THĂNG · ${fmt(S.left)}`; $('phLbl').textContent = `Lên sân thượng! Còn ${S.seats} chỗ`; }
  else { $('phBig').textContent = ''; $('phLbl').textContent = ''; }
  const hint = $('hint');
  const hints = S.priv.hints || [];
  if (S.phase === 'prologue' && hints.length) {
    hint.style.display = 'block';
    const v = hints.map((h) => `<div>🧠 Ký ức kiếp trước: ${esc(h)}.</div>`).join('');
    if (hint.dataset.v !== v) { hint.innerHTML = v; hint.dataset.v = v; }
  } else hint.style.display = 'none';
  // sự kiện đêm, dự đoán
  const evEl = $('event'), fc = $('forecast');
  if (S.ev && (S.phase === 'night')) { evEl.style.display = 'block'; evEl.textContent = `⚠ ${S.ev.name} · ${S.ev.desc}`; } else evEl.style.display = 'none';
  if (!S.ev && S.priv.forecast && (S.phase === 'day' || S.phase === 'prologue')) { fc.style.display = 'block'; fc.textContent = `🔮 Bạn nhớ: đêm nay sẽ có ${S.priv.forecast}`; } else fc.style.display = 'none';
  // lời mời liên minh
  const invEl = $('invite');
  const inviter = (S.priv.invites || []).map((id) => S.surv.get(id)).find((o) => o && o.al && o.f === me.f && Math.hypot(o.x - me.x, o.y - me.y) < ALLY + 1);
  if (inviter && me.alive) { invEl.style.display = 'block'; invEl.innerHTML = `<kbd>F</kbd>${esc(inviter.n)} mời bạn liên minh`; } else invEl.style.display = 'none';
  // người sống sót
  const list = [...S.surv.values()];
  $('rosterList').innerHTML = list.map((e) => `<div class="r ${e.id === S.id ? 'me' : ''} ${e.al ? '' : 'dead'}"><i class="dot" style="background:${e.color}"></i><span class="nm">${e.bd ? '🚁 ' : e.al ? '' : '☠ '}${S.me && e.id !== S.id && e.tm && e.tm === S.me.tm ? '🤝 ' : ''}${(S.priv.traitors || []).includes(e.id) ? '🗡 ' : ''}${esc(e.n)}</span><span class="fl">${e.al && !e.bd ? (S.map && e.f === S.map.ROOF ? 'ST' : 'T' + (e.f + 1)) : ''}</span><span class="hb"><i style="width:${e.al ? e.hp : 0}%;background:${e.hp < 35 ? '#e3412f' : '#5fd36b'}"></i></span></div>`).join('');
  // toà nhà
  if (S.map) {
    const names = ['Tầng 1', 'Tầng 2', 'Tầng 3', 'Tầng 4', 'Sân thượng'];
    $('floorName').textContent = names[S.floor].toUpperCase();
    let html = '';
    for (let f = S.map.FLOORS - 1; f >= 0; f--) {
      const ppl = list.filter((e) => e.al && !e.bd && e.f === f).map((e) => `<i style="background:${e.color};${e.id === S.id ? 'outline:2px solid #fff' : ''}"></i>`).join('');
      const zc = [...S.zomb.values()].filter((z) => z.f === f && !z.npc).length;
      html += `<div class="fl ${f === S.floor ? 'cur' : ''}"><span>${f === S.map.ROOF ? 'ST' : 'T' + (f + 1)}</span><div class="ppl">${ppl}</div><span class="zc">${zc ? '🧟' + zc : ''}</span></div>`;
    }
    $('towerList').innerHTML = html;
  }
  const e = S.me;
  if (e) {
    $('hpI').style.width = (e.al ? e.hp : 0) + '%';
    $('huI').style.width = S.priv.hunger + '%';
    const w = WEAPONS[e.w] || WEAPONS.tay;
    $('wpName').innerHTML = `${w[0]} ${w[1]} <small>· hạ ${e.k} zombie/người</small>`;
    $('stI').style.width = S.stamina + '%';
    const mtxt = S.mode === 2 ? '🏃 <b>Đang chạy</b> · zombie nghe xa' : S.mode === 0 ? '🤫 <b>Rón rén</b> · gần như không tiếng động' : '🚶 Đi thường';
    if ($('mode').dataset.v !== mtxt) { $('mode').innerHTML = mtxt; $('mode').dataset.v = mtxt; }
  }
  const inv = S.priv.inv || [];
  let slots = '';
  for (let i = 0; i < 6; i++) { const k = inv[i]; slots += `<div class="slot" data-i="${i}"><b>${i + 1}</b>${k ? iconOf(k) : ''}<small>${k ? nameOf(k) : ''}</small></div>`; }
  if (S.craftOpen) renderCraft();
  if ($('inv').dataset.v !== slots) { $('inv').innerHTML = slots; $('inv').dataset.v = slots; }
  // gợi ý thao tác
  const p = $('prompt');
  const act = nearestAction();
  if (act && !S.search) { p.style.display = 'block'; p.innerHTML = `<kbd>${act.key || 'E'}</kbd>${act.text}`; } else p.style.display = 'none';
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function nearestAction() {
  if (!me.alive || !S.map || S.phase === 'lobby' || S.phase === 'end') return null;
  if (S.phase === 'rescue' && tileAt(me.f, Math.floor(me.x), Math.floor(me.y)) === T.PAD) return { k: 'board', text: `Leo lên trực thăng (còn ${S.seats} chỗ)` };
  let best = null, bd = INTERACT;
  for (const c of S.map.containers) { if (c.f !== me.f) continue; const d = Math.hypot(c.x + 0.5 - me.x, c.y + 0.5 - me.y); if (d < bd) { bd = d; best = { k: 'loot', text: c.n ? `Lục ${KIND[c.kind]}` : `${KIND[c.kind]} (trống)` + '' }; if (c.kind === 'safe' && c.n) best.text = S.mem.includes('ket') ? 'Mở két sắt (bạn nhớ mật mã)' : 'Cạy két sắt (ồn, mất 8 giây)'; } }
  for (const p of S.map.piles) { if (p.f !== me.f) continue; const d = Math.hypot(p.x - me.x, p.y - me.y); if (d < bd) { bd = d; best = { k: 'loot', text: 'Nhặt đống đồ' }; } }
  if (!best && S.phase !== 'prologue') {
    let o = null, od = ALLY;
    for (const e of S.surv.values()) { if (e.id === S.id || !e.al || e.bd || e.f !== me.f) continue; const d = Math.hypot(e.x - me.x, e.y - me.y); if (d < od) { od = d; o = e; } }
    if (o) {
      if (S.me && S.me.tm && o.tm === S.me.tm) return { k: 'betray', key: 'B', text: `Đồng minh ${o.n} · B để phản bội` };
      return { k: 'ally', key: 'F', id: o.id, text: `Mời ${o.n} liên minh` };
    }
  }
  if (!best && (S.priv.inv || []).includes('van')) {
    for (const d of S.map.doors) if (d.f === me.f && !d.barricaded && Math.hypot(d.x + 0.5 - me.x, d.y + 0.5 - me.y) < INTERACT) return { k: 'van', text: 'Đóng ván chặn cửa (zombie phải phá)' };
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
  if (e.code === 'KeyB') { if (S.me && S.me.tm) send({ type: 'ts:betray' }); }
  if (/^Digit[1-6]$/.test(e.code)) useSlot(Number(e.code.slice(5)) - 1);
});
addEventListener('keyup', (e) => S.keys.delete(e.code));
addEventListener('mousemove', (e) => { S.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
renderer.domElement.addEventListener('mousedown', (e) => { if (e.button === 0) doAttack(); });
addEventListener('wheel', (e) => { S.zoom = clamp(S.zoom + Math.sign(e.deltaY) * 1.2, 9, 26); }, { passive: true });
$('inv').addEventListener('click', (e) => { const s = e.target.closest('.slot'); if (s) useSlot(Number(s.dataset.i)); });
function doAttack() {
  Snd.init();
  if (!me.alive || S.phase === 'lobby' || S.phase === 'end') return;
  if (S.me && S.me.atkLocal > 0) return;
  send({ type: 'ts:atk', a: me.a });
  if (S.me) { S.me.swingT = 0.3; S.me.atkLocal = 0.3; swingArc({ x: me.x, y: me.y, a: me.a }); }
  Snd.swing();
}
function doAction() {
  Snd.init();
  const a = nearestAction();
  if (!a) return;
  if (a.k === 'board') send({ type: 'ts:board' });
  else if (a.k === 'loot') send({ type: 'ts:open' });
  else if (a.k === 'ally') send({ type: 'ts:ally', target: a.id });
  else if (a.k === 'van') useSlot((S.priv.inv || []).indexOf('van'));
}
function useSlot(i) {
  const k = (S.priv.inv || [])[i];
  if (i < 0 || !k) return;
  if (k === 'bom') { send({ type: 'ts:use', slot: i, tx: +S.aimX.toFixed(2), ty: +S.aimY.toFixed(2) }); return; }
  send({ type: 'ts:use', slot: i });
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
  $('searchTitle').textContent = `${KIND[e.kind] ? KIND[e.kind][0].toUpperCase() + KIND[e.kind].slice(1) : 'Đồ'}${typeof e.room === 'number' ? ' · phòng ' + e.room : ''}`;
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
function throwFx(e) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.28, 6), M('#7ab86a', { emissive: '#ff6a1a', emissiveIntensity: 0.6 }));
  scene.add(m);
  fx.push({ m, life: 0.55, arc: { x0: e.x0, y0: e.y0, x1: e.x, y1: e.y, T: 0.55 } });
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
  return t === T.WALL || t === T.SOLID || t === T.WINDOW;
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
    if (!hitsLocal(me.f, me.x + dx, me.y, RADIUS)) me.x += dx;
    if (!hitsLocal(me.f, me.x, me.y + dy, RADIUS)) me.y += dy;
  }
  // nhìn theo chuột
  ray.setFromCamera(S.mouse, camera);
  if (ray.ray.intersectPlane(groundPlane, hitP)) { me.a = Math.atan2(hitP.z - me.y, hitP.x - me.x); S.aimX = hitP.x; S.aimY = hitP.z; }
  // cầu thang
  const t = tileAt(me.f, Math.floor(me.x), Math.floor(me.y));
  if (t !== T.UP && t !== T.DOWN) me.onStair = false;
  else if (!me.onStair) {
    me.onStair = true;
    if (t === T.UP) { me.f += 1; me.x = 1.5; me.y = 8.5; } else { me.f -= 1; me.x = 1.5; me.y = 6.5; }
    send({ type: 'ts:s', f: me.f, x: me.x, y: me.y, a: me.a, m: S.mode });
    flash('#000000', 0.8);
  }
  S.sendT -= dt;
  if (S.sendT <= 0) { S.sendT = 1 / 15; send({ type: 'ts:s', f: me.f, x: +me.x.toFixed(3), y: +me.y.toFixed(3), a: +me.a.toFixed(3), m: S.mode }); }
}

// ---------- ánh sáng theo pha ----------
const LOOK = {
  lobby: { sun: 1.2, sunC: '#ffe8c8', hemi: 0.9, bg: '#1a1d24', exp: 1.0, cor: 3.5, flash: 0, fire: 0 },
  prologue: { sun: 1.9, sunC: '#fff1d6', hemi: 1.1, bg: '#7fa6c9', exp: 1.1, cor: 3, flash: 0, fire: 0 },
  day: { sun: 1.15, sunC: '#d8e2e8', hemi: 0.9, bg: '#5d6a73', exp: 1.0, cor: 3, flash: 0, fire: 1 },
  night: { sun: 0.25, sunC: '#7d95ff', hemi: 0.16, bg: '#06070c', exp: 1.15, cor: 4, flash: 7, fire: 1.4 },
  rescue: { sun: 0.3, sunC: '#7d95ff', hemi: 0.15, bg: '#0a0910', exp: 1.15, cor: 5, flash: 7, fire: 1.6 },
  end: { sun: 0.5, sunC: '#ffb27a', hemi: 0.3, bg: '#2a1712', exp: 1.0, cor: 3, flash: 4, fire: 1 },
};
const cur = { sun: 1.6, hemi: 0.7, exp: 1, cor: 6, flash: 0, fire: 0, bg: new THREE.Color('#1a1d24'), sunC: new THREE.Color('#ffe8c8') };
function lighting(dt, t) {
  const L = LOOK[S.phase] || LOOK.lobby;
  const k = 1 - Math.exp(-dt * 1.5);
  for (const n of ['sun', 'hemi', 'exp', 'cor', 'flash', 'fire']) cur[n] += (L[n] - cur[n]) * k;
  cur.bg.lerp(new THREE.Color(L.bg), k); cur.sunC.lerp(new THREE.Color(L.sunC), k);
  const dark = S.ev && S.ev.k === 'matdien' ? 0.35 : 1;
  sun.intensity = cur.sun * dark; sun.color.copy(cur.sunC); hemi.intensity = cur.hemi * dark; fill.intensity = (0.12 + cur.hemi * 0.5) * dark;
  scene.background.copy(cur.bg); scene.fog.color.copy(cur.bg);
  renderer.toneMappingExposure = cur.exp;
  // đèn hành lang chập chờn sau khi dịch bùng
  const broken = S.phase !== 'lobby' && S.phase !== 'prologue';
  for (const c of cLights) {
    let fl = 1;
    if (broken) { const n = Math.sin(t * 13 + c.seed) * Math.sin(t * 7.3 + c.seed * 2); fl = n > 0.75 ? 0.1 : n < -0.9 ? 0.4 : 1; if (S.phase !== 'day') fl *= 0.8; }
    if (S.ev && S.ev.k === 'matdien') fl = 0;
    c.l.intensity = cur.cor * fl;
    c.l.color.set(broken && S.phase !== 'day' ? '#ff6a4a' : '#ffe2b0');
  }
  flashlight.intensity = me.alive ? cur.flash * 8 : 0;
  meGlow.intensity = me.alive ? 0.6 + cur.flash * 0.25 : 0;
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
  // tầng đang xem: tầng của mình, chết thì theo người còn sống
  let focus = me.alive ? { f: me.f, x: me.x, y: me.y } : null;
  if (!focus) {
    const alive = [...S.surv.values()].filter((e) => e.al && !e.bd);
    const pickE = alive.find((e) => !e.b) || alive[0];
    focus = pickE ? { f: pickE.f, x: pickE.x, y: pickE.y } : { f: S.floor, x: 13, y: 7.5 };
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
    e.swingT = Math.max(0, (e.swingT || 0) - dt); e.atkLocal = Math.max(0, (e.atkLocal || 0) - dt);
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
    const roof = S.floor === S.map.ROOF;
    wallData.forEach((w, i) => {
      const cx = w.x + 0.5, cy = w.y + 0.5;
      const front = cy > focus.y + 0.2 && cy < focus.y + 7.5 && Math.abs(cx - focus.x - (cy - focus.y) * 0.75) < 5.5;
      const hh = roof || w.core ? w.base : front ? Math.min(w.base, CUT_H) : w.base;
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
  floorGroup.traverse((o) => { if (o.userData.blink != null) o.visible = Math.floor(t * 4 + o.userData.blink) % 2 === 0; });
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
  fill.position.copy(camTarget).add(CAM_OFF); fill.target.position.copy(camTarget);
  floorGroup.traverse((o) => { if (o.userData.pulse) o.material.opacity = 0.55 + Math.sin(t * 4) * 0.3; });
  flashlight.position.set(me.x, 1.6, me.y); flashlight.target.position.set(me.x + Math.cos(me.a) * 5, 0, me.y + Math.sin(me.a) * 5);
  meGlow.position.set(me.x, 2.2, me.y);
  lighting(dt, t);
  stepFx(dt);
  updateFires(t);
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
