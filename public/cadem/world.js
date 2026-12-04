// ĐÈN KHUYA — thế giới 3D: tiệm tạp hoá 24h, con phố mưa, trạm xe buýt, hẻm 41, căn phòng của Na.
// Mọi chuyển động trong phim đều là hàm của thời gian, nên xuất MP4 từng khung vẫn ra y hệt.
import * as THREE from '../lachan/vendor/three.module.min.js';
import { EffectComposer } from '../lachan/vendor/three-addons/EffectComposer.js';
import { RenderPass } from '../lachan/vendor/three-addons/RenderPass.js';
import { UnrealBloomPass } from '../lachan/vendor/three-addons/UnrealBloomPass.js';
import { OutputPass } from '../lachan/vendor/three-addons/OutputPass.js';
import { ShaderPass } from '../lachan/vendor/three-addons/ShaderPass.js';

const D = window.CADEM_DATA;
const PI = Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;

/** Toạ độ quan trọng (mét). Người chơi đứng sau quầy, nhìn về phía -x. */
export const SPOT = {
  eye: new THREE.Vector3(4.3, 1.62, 0.3),
  customer: new THREE.Vector3(2.45, 0, 0.3),
  doorOut: new THREE.Vector3(1.8, 0, -7.2),
  doorIn: new THREE.Vector3(1.8, 0, -5.2),
  street: new THREE.Vector3(9, 0, -8.5),
  streetL: new THREE.Vector3(-9, 0, -8.5),
  busStop: new THREE.Vector3(6.2, 0, -14.6),
  glassKnock: new THREE.Vector3(1.8, 0, -6.75),
  behind: new THREE.Vector3(5.0, 0, 0.3),
  storage: new THREE.Vector3(-1, 0, 7.4),
  vyWork: new THREE.Vector3(-2.2, 0, 6.2),
  vyChat: new THREE.Vector3(2.4, 0, 1.55),
  fridge3: new THREE.Vector3(-5.6, 1.2, -0.8),
  room: new THREE.Vector3(60, 0, 0),
  alley: new THREE.Vector3(-60, 0, 0),
};

// ---------- Kết cấu vẽ bằng canvas ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.userData = { canvas: c, g };
  return t;
}
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const floorTex = () => canvasTex(512, 512, (g, w, h) => {
  const n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 214 + ((i + j) % 2) * 14 + rnd() * 8;
    g.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
    g.fillRect(i * s, j * s, s, s);
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(90,80,60,${rnd() * 0.05})`; g.fillRect(i * s + rnd() * s, j * s + rnd() * s, rnd() * 30, rnd() * 30); }
  }
  g.strokeStyle = 'rgba(80,80,80,0.5)'; g.lineWidth = 3;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
}, [12, 14]);

const asphaltTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 5000; k++) { const v = 20 + rnd() * 40; g.fillStyle = `rgba(${v},${v},${v + 4},0.5)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  for (let k = 0; k < 12; k++) { g.fillStyle = 'rgba(70,80,100,0.18)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 30 + rnd() * 60, 10 + rnd() * 20, rnd() * 3, 0, 7); g.fill(); }
}, [8, 8]);

function windowsTex(lit) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#16171c'; g.fillRect(0, 0, w, h);
    for (let y = 16; y < h - 16; y += 40) for (let x = 14; x < w - 20; x += 46) {
      const on = rnd() < lit;
      g.fillStyle = on ? (rnd() < 0.5 ? '#f3c77a' : '#9fc4e8') : '#23252c';
      g.fillRect(x, y, 28, 24);
      if (on && rnd() < 0.4) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, y + 10, 28, 14); }
    }
  });
}

function labelTex(text, opt = {}) {
  const w = opt.w || 1024, h = opt.h || 256;
  return canvasTex(w, h, (g) => {
    g.fillStyle = opt.bg || '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = opt.color || '#fff';
    g.font = `${opt.weight || 800} ${opt.size || 140}px ${opt.font || 'Arial, sans-serif'}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (opt.glow) { g.shadowColor = opt.glow; g.shadowBlur = 30; }
    g.fillText(text, w / 2, h / 2 + 6);
  });
}

/** Tờ quảng cáo tuyển người trên cột điện. */
const adTex = (fresh) => canvasTex(512, 720, (g, w, h) => {
  g.fillStyle = fresh ? '#f4efe2' : '#e6dcc2'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#111'; g.textAlign = 'center';
  g.font = '900 58px Arial'; g.fillText('TUYỂN GẤP', w / 2, 90);
  g.font = '800 40px Arial'; g.fillText('NHÂN VIÊN CA ĐÊM', w / 2, 150);
  g.fillStyle = '#b3121b'; g.font = '900 62px Arial'; g.fillText('1.000.000đ', w / 2, 260);
  g.fillStyle = '#111'; g.font = '700 36px Arial'; g.fillText('MỖI ĐÊM', w / 2, 310);
  g.font = '500 28px Arial';
  ['Trả tiền mặt mỗi sáng', 'Không cần kinh nghiệm', 'Chỉ cần làm đúng quy định'].forEach((s, i) => g.fillText(s, w / 2, 390 + i * 44));
  g.font = '800 34px Arial'; g.fillText('Tiệm 24h ĐÈN KHUYA', w / 2, 560);
  g.font = '500 28px Arial'; g.fillText('cuối hẻm 41', w / 2, 604);
  for (let i = 0; i < 8; i++) { g.strokeStyle = '#888'; g.beginPath(); g.moveTo(30 + i * 60, 640); g.lineTo(30 + i * 60, h); g.stroke(); }
  g.fillStyle = 'rgba(120,90,40,0.18)';
  for (let i = 0; i < 30; i++) g.fillRect(rnd() * w, rnd() * h, rnd() * 50, rnd() * 50);
});

/** Bảng quy định nhỏ trên quầy (dùng chung hình với lớp phủ đọc quy định). */
const ruleSheetTex = () => canvasTex(512, 700, (g, w, h) => {
  g.fillStyle = '#efe2a8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#5b0f0f'; g.font = '900 34px Arial'; g.textAlign = 'center';
  g.fillText('QUY ĐỊNH CA ĐÊM', w / 2, 52);
  g.textAlign = 'left'; g.fillStyle = '#222'; g.font = '500 17px Arial';
  let y = 92;
  for (const r of D.rules) {
    const words = (r.n + '. ' + r.text).split(' ');
    let line = '';
    for (const wd of words) {
      if (g.measureText(line + wd).width > w - 50) { g.fillText(line, 24, y); y += 22; line = ''; }
      line += wd + ' ';
    }
    g.fillText(line, 24, y); y += 32;
  }
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
});

// ---------- Hiệu ứng hậu kỳ: hạt phim, viền tối, lệch màu, "sợ hãi" ----------
const FilmShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, grain: { value: 0.07 }, vignette: { value: 1.1 },
    dread: { value: 0 }, aberr: { value: 0.0015 }, fade: { value: 0 }, red: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, grain, vignette, dread, aberr, fade, red; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time*7.0) * 43758.5453); }
    void main(){
      vec2 uv = vUv; vec2 d = uv - 0.5;
      float wob = dread * 0.004 * sin(uv.y*40.0 + time*9.0);
      float a = aberr * (1.0 + dread*4.0);
      vec3 c;
      c.r = texture2D(tDiffuse, uv + vec2(a + wob, 0.0)).r;
      c.g = texture2D(tDiffuse, uv + vec2(wob, 0.0)).g;
      c.b = texture2D(tDiffuse, uv - vec2(a - wob, 0.0)).b;
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(c, vec3(l)*vec3(1.0,0.95,0.9), dread*0.6);
      c = mix(c, vec3(l*1.3, l*0.15, l*0.12), red);
      c *= 1.0 - dot(d,d) * vignette * (1.0 + dread*0.8);
      c += (h(uv*vec2(1920.0,1080.0)) - 0.5) * grain * (1.0 + dread);
      c *= 1.0 - fade;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const CCTVShader = {
  uniforms: { map: { value: null }, time: { value: 0 }, glitch: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D map; uniform float time, glitch; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time*3.0) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      uv.x += glitch * 0.05 * sin(uv.y*60.0 + time*20.0) * step(0.7, h(vec2(floor(uv.y*20.0), floor(time*8.0))));
      vec3 c = texture2D(map, uv).rgb;
      float l = dot(c, vec3(0.3,0.59,0.11)) * 1.6;
      l *= 0.85 + 0.15*sin(uv.y*400.0);
      l += (h(uv*300.0)-0.5)*0.12;
      gl_FragColor = vec4(l*0.75, l, l*0.8, 1.0);
    }`,
};

// ---------- Nhân vật dựng bằng khối ----------
function faceTex(c, kind) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = c.skin; g.fillRect(0, 0, w, h);
    const cx = w * 0.25, cy = h * 0.55;
    if (kind === 'blank') {
      const gr = g.createRadialGradient(cx, cy, 5, cx, cy, 90);
      gr.addColorStop(0, '#000'); gr.addColorStop(1, c.skin);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(cx, cy + 24, 26, 4, 0, 0, PI); g.fill();
      return;
    }
    const black = kind === 'black' || kind === 'hollow';
    for (const s of [-1, 1]) {
      const ex = cx + s * 26;
      if (kind === 'hollow') { g.fillStyle = '#050505'; g.beginPath(); g.ellipse(ex, cy - 4, 12, 15, 0, 0, 7); g.fill(); continue; }
      g.fillStyle = black ? '#000' : '#fff'; g.beginPath(); g.ellipse(ex, cy - 4, 10, 7, 0, 0, 7); g.fill();
      if (!black) { g.fillStyle = '#1b1210'; g.beginPath(); g.arc(ex, cy - 4, 5.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(ex + 1, cy - 8, 2.5, 2.5); }
      g.strokeStyle = c.hair === '#e9e6e0' || c.hair === '#d8d4cc' ? '#aaa' : '#2a1d16'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(ex - 11, cy - 18 - (kind === 'sad' ? s * -3 : 0)); g.lineTo(ex + 11, cy - 18 + (kind === 'sad' ? s * -3 : 0)); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(cx, cy + 10, 5, 7, 0, 0, 7); g.fill();
    g.strokeStyle = kind === 'smile' ? '#7a2b2b' : '#6b3b33'; g.lineWidth = 4; g.beginPath();
    if (kind === 'smile' || kind === 'grin') g.arc(cx, cy + 22, kind === 'grin' ? 22 : 12, 0.15 * PI, 0.85 * PI);
    else if (kind === 'sad') g.arc(cx, cy + 38, 10, 1.2 * PI, 1.8 * PI);
    else { g.moveTo(cx - 10, cy + 28); g.lineTo(cx + 10, cy + 28); }
    g.stroke();
    if (kind === 'pale') { g.fillStyle = 'rgba(40,60,70,0.35)'; g.fillRect(cx - 40, cy - 2, 80, 6); }
    g.fillStyle = 'rgba(200,90,80,0.12)'; g.beginPath(); g.arc(cx - 32, cy + 14, 10, 0, 7); g.arc(cx + 32, cy + 14, 10, 0, 7); g.fill();
  });
}

const STYLE = {
  hai: { hair: 'short', h: 1.74 },
  bay: { hair: 'bald', h: 1.62, glasses: true },
  vy: { hair: 'pony', h: 1.58, apron: true },
  ba: { hair: 'bun', h: 1.48, long: true },
  man: { hair: 'hood', h: 1.86, face: 'blank', long: true },
  child: { hair: 'short', h: 1.1 },
  na: { hair: 'bob', h: 1.15 },
  khoa: { hair: 'short', h: 1.76, face: 'pale', apron: true },
  sv: { hair: 'messy', h: 1.7, hoodie: true },
  taxi: { hair: 'cap', h: 1.72 },
  pin: { hair: 'hood', h: 1.7, face: 'normal' },
  nurse: { hair: 'bob', h: 1.6 },
};

/** Một nhân vật: group + các khớp để đi, giơ tay, ngồi, nằm. */
export class Actor {
  constructor(id) {
    const c = D.characters[id], st = STYLE[id] || { hair: 'short', h: 1.7 };
    this.id = id;
    const k = st.h / 1.7;
    const g = this.group = new THREE.Group();
    const mat = (col, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.75 }, o));
    const skin = mat(c.skin, { roughness: 0.6 });
    const shirt = mat(c.shirt);
    const pants = mat(id === 'ba' ? '#3c2a4a' : id === 'man' ? '#6d6124' : '#24262c');
    const hairM = mat(c.hair, { roughness: 0.9 });
    this.mats = [skin, shirt, pants, hairM];

    const hip = this.hip = new THREE.Group(); hip.position.y = 0.86 * k; g.add(hip);
    this.legs = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set(s * 0.1 * k, 0, 0); hip.add(p);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075 * k, 0.66 * k, 4, 10), st.long ? shirt : pants);
      leg.position.y = -0.41 * k; p.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12 * k, 0.07 * k, 0.24 * k), mat('#151515'));
      shoe.position.set(0, -0.82 * k, 0.04 * k); p.add(shoe);
      return p;
    });
    const torso = this.torso = new THREE.Group(); hip.add(torso);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2 * k, 0.42 * k, 6, 14), shirt);
    body.scale.set(1, 1, 0.62); body.position.y = 0.32 * k; torso.add(body);
    if (st.long) { const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * k, 0.3 * k, 0.6 * k, 14, 1, true), shirt); skirt.position.y = -0.18 * k; skirt.material.side = THREE.DoubleSide; torso.add(skirt); }
    if (st.apron) { const ap = new THREE.Mesh(new THREE.PlaneGeometry(0.3 * k, 0.5 * k), mat('#e9efe9')); ap.position.set(0, 0.24 * k, 0.14 * k); torso.add(ap); const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.03), mat('#f2c230', { emissive: '#5a4600' })); tag.position.set(0.08 * k, 0.43 * k, 0.142 * k); torso.add(tag); }
    if (st.hoodie) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.13 * k, 0.05 * k, 8, 16), shirt); hd.rotation.x = PI / 2; hd.position.set(0, 0.62 * k, -0.05); torso.add(hd); }
    this.arms = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set(s * 0.26 * k, 0.58 * k, 0); torso.add(p);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06 * k, 0.5 * k, 4, 10), shirt);
      arm.position.y = -0.28 * k; p.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06 * k, 10, 8), skin);
      hand.position.y = -0.6 * k; p.add(hand);
      p.rotation.z = s * 0.08;
      return p;
    });
    const neck = this.neck = new THREE.Group(); neck.position.y = 0.72 * k; torso.add(neck);
    this.faceKinds = {};
    this.headMat = new THREE.MeshStandardMaterial({ map: this.face(st.face || 'normal'), roughness: 0.6 });
    const head = this.head = new THREE.Mesh(new THREE.SphereGeometry(0.15 * Math.max(k, 0.85), 24, 18), this.headMat);
    head.scale.set(0.92, 1.08, 0.98); head.position.y = 0.14 * k; neck.add(head);
    const hk = Math.max(k, 0.85);
    const addHair = (geo, pos, scl, m = hairM) => { const x = new THREE.Mesh(geo, m); x.position.copy(pos); if (scl) x.scale.copy(scl); head.add(x); return x; };
    const cap = new THREE.SphereGeometry(0.158 * hk, 20, 12, 0, PI * 2, 0, PI * 0.5);
    if (st.hair === 'short' || st.hair === 'messy' || st.hair === 'bob' || st.hair === 'pony' || st.hair === 'bun') {
      const h1 = addHair(cap, new THREE.Vector3(0, 0.01, -0.012), new THREE.Vector3(1, 1, 1));
      h1.rotation.x = -0.25;
    }
    if (st.hair === 'bald') { addHair(new THREE.TorusGeometry(0.13 * hk, 0.03 * hk, 6, 20, PI * 1.2), new THREE.Vector3(0, -0.01, 0), null).rotation.set(PI / 2, 0, PI * 0.9); }
    if (st.hair === 'bob') addHair(new THREE.CylinderGeometry(0.165 * hk, 0.17 * hk, 0.16 * hk, 18, 1, true, PI * 0.15, PI * 1.7), new THREE.Vector3(0, -0.04, -0.01)).material.side = THREE.DoubleSide;
    if (st.hair === 'pony') { const p = addHair(new THREE.CapsuleGeometry(0.04, 0.22, 4, 8), new THREE.Vector3(0, -0.06, -0.17)); p.rotation.x = 0.4; }
    if (st.hair === 'bun') addHair(new THREE.SphereGeometry(0.07, 12, 10), new THREE.Vector3(0, 0.09, -0.13));
    if (st.hair === 'messy') for (let i = 0; i < 6; i++) addHair(new THREE.ConeGeometry(0.04, 0.1, 6), new THREE.Vector3(Math.cos(i) * 0.08, 0.13, Math.sin(i * 2) * 0.06 - 0.02)).rotation.set(Math.sin(i) * 0.6, 0, Math.cos(i) * 0.6);
    if (st.hair === 'cap') { addHair(cap, new THREE.Vector3(0, 0.02, 0), null, mat('#1f5c2f')); const b = addHair(new THREE.BoxGeometry(0.2, 0.015, 0.12), new THREE.Vector3(0, 0.04, 0.15), null, mat('#1f5c2f')); b.rotation.x = 0.15; }
    if (st.hair === 'hood') {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.2 * hk, 20, 14, 0, PI * 2, 0, PI * 0.62), shirt);
      hood.position.set(0, 0.02, -0.03); hood.scale.set(1, 1.15, 1.1); head.add(hood);
      hood.material = mat(c.shirt, { roughness: 0.25, metalness: 0.1 });
      shirt.roughness = 0.25;
    }
    if (st.glasses) { const gl = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 14), mat('#222')); for (const s of [-1, 1]) { const x = gl.clone(); x.position.set(s * 0.05, 0.015, 0.14); head.add(x); } }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    this.k = k;
    this.path = null; this.speed = 1.25; this.phase = rnd() * 10; this.pose = 'stand'; this.wave = 0; this.reach = 0; this.headTurn = 0;
    this.shadow = true;
  }
  face(kind) {
    if (!this.faceKinds[kind]) this.faceKinds[kind] = faceTex(D.characters[this.id], kind);
    return this.faceKinds[kind];
  }
  setFace(kind) { this.headMat.map = this.face(kind); this.headMat.needsUpdate = true; }
  setShadow(on) { this.shadow = on; this.group.traverse((o) => { if (o.isMesh) o.castShadow = on; }); }
  setOpacity(a) {
    this.group.traverse((o) => { if (o.isMesh) { o.material.transparent = a < 1; o.material.opacity = a; o.material.depthWrite = a > 0.5; } });
    this.group.visible = a > 0.01;
  }
  place(p, rotY = 0) { this.group.position.set(p.x, p.y || 0, p.z); this.group.rotation.y = rotY; this.path = null; }
  /** Đi theo các điểm; xong thì gọi cb. */
  walk(points, cb, speed) { this.path = points.map((p) => p.clone ? p.clone() : new THREE.Vector3(p.x, 0, p.z)); this.onArrive = cb; if (speed) this.speed = speed; }
  faceTo(p) { const d = new THREE.Vector3().subVectors(p, this.group.position); this.group.rotation.y = Math.atan2(d.x, d.z); }
  /** Dáng đứng/đi ở pha `ph` (dùng trực tiếp trong phim). */
  animate(dt, moving, t) {
    this.phase += dt * (moving ? 7.5 : 1.6);
    const s = Math.sin(this.phase);
    const amp = moving ? 0.55 : 0;
    this.legs[0].rotation.x = s * amp; this.legs[1].rotation.x = -s * amp;
    this.arms[0].rotation.x = -s * amp * 0.8 - this.reach * 1.3; this.arms[1].rotation.x = s * amp * 0.8 - this.wave * (2.4 + 0.3 * Math.sin(t * 8));
    this.hip.position.y = 0.86 * this.k + (moving ? Math.abs(Math.cos(this.phase)) * 0.03 : Math.sin(this.phase) * 0.004);
    this.neck.rotation.y = this.headTurn;
    if (this.pose === 'sit') { this.legs.forEach((l) => (l.rotation.x = -1.45)); this.hip.position.y = 0.46 * this.k; }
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

// ---------- Thế giới ----------
export function createWorld(canvas, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.record });
  renderer.setPixelRatio(Math.min(devicePixelRatio, opt.pixelRatio || 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#05070c');
  scene.fog = new THREE.FogExp2('#0a0d14', 0.028);
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.05, 220);
  camera.position.copy(SPOT.eye);
  camera.rotation.order = 'YXZ';
  camera.layers.enable(0);

  const W = { THREE, scene, camera, renderer, SPOT, actors: {}, pick: [], time: 0, flick: 0, dark: 0, lampOn: true, locked: true, doorOpen: 0, storageOpen: 0, phoneRing: false, rain: 1, dawn: 0, neon: 1, hum: 1 };

  // ---- vật liệu ----
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.35, metalness: 0.0 }),
    wall: new THREE.MeshStandardMaterial({ color: '#d8d6cf', roughness: 0.9 }),
    ceil: new THREE.MeshStandardMaterial({ color: '#c9c8c2', roughness: 0.95 }),
    shelf: new THREE.MeshStandardMaterial({ color: '#e8e8e8', roughness: 0.5, metalness: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2a2c31', roughness: 0.6, metalness: 0.4 }),
    counter: new THREE.MeshStandardMaterial({ color: '#2d6b55', roughness: 0.45 }),
    counterTop: new THREE.MeshStandardMaterial({ color: '#b9b5aa', roughness: 0.25, metalness: 0.1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#9fb6c8', roughness: 0.05, metalness: 0, transmission: 0, transparent: true, opacity: 0.12, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ color: '#9a9ea6', roughness: 0.35, metalness: 0.8 }),
    tube: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e4fff2', emissiveIntensity: 1.6 }),
    asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.18, metalness: 0.2, color: '#9aa0aa' }),
    sidewalk: new THREE.MeshStandardMaterial({ color: '#4c4d50', roughness: 0.5 }),
  };
  W.M = M;

  const box = (w, h, d, m, x, y, z, parent = scene) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); parent.add(o); return o; };
  const pickable = (o, name) => { o.userData.pick = name; W.pick.push(o); return o; };

  // ---- vỏ tiệm ----
  const X0 = -6, X1 = 5.5, Z0 = -6, Z1 = 8, H = 3;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), M.floor);
  floor.rotation.x = -PI / 2; floor.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2); floor.receiveShadow = true; scene.add(floor);
  const ceil = box(X1 - X0, 0.05, Z1 - Z0, M.ceil, (X0 + X1) / 2, H, (Z0 + Z1) / 2);
  box(0.1, H, Z1 - Z0, M.wall, X0, H / 2, (Z0 + Z1) / 2);
  box(0.1, H, Z1 - Z0, M.wall, X1, H / 2, (Z0 + Z1) / 2);
  box(X1 - X0, H, 0.1, M.wall, (X0 + X1) / 2, H / 2, Z1);
  // dải màu xanh chạy quanh tường (nhận diện tiệm)
  const stripe = new THREE.MeshStandardMaterial({ color: '#2f8a66', roughness: 0.6 });
  box(0.02, 0.25, Z1 - Z0, stripe, X0 + 0.06, 2.55, (Z0 + Z1) / 2);
  box(X1 - X0, 0.25, 0.02, stripe, (X0 + X1) / 2, 2.55, Z1 - 0.06);
  box(0.02, 0.25, Z1 - Z0, stripe, X1 - 0.06, 2.55, (Z0 + Z1) / 2);
  // mặt kính phía trước + cửa
  box(X1 - X0, 0.5, 0.12, M.frame, (X0 + X1) / 2, H - 0.25, Z0);
  box(X1 - X0, 0.35, 0.12, M.frame, (X0 + X1) / 2, 0.175, Z0);
  for (const x of [X0 + 0.05, -3.2, -0.4, 1.0, 2.6, 4.2, X1 - 0.05]) box(0.08, H, 0.14, M.frame, x, H / 2, Z0);
  for (const [a, b] of [[X0, 1.0], [2.6, X1]]) { const gp = new THREE.Mesh(new THREE.PlaneGeometry(b - a, H - 0.85), M.glass); gp.position.set((a + b) / 2, 0.35 + (H - 0.85) / 2, Z0); scene.add(gp); }
  // cánh cửa kính (bản lề ở x=1.0)
  const doorPivot = new THREE.Group(); doorPivot.position.set(1.0, 0, Z0); scene.add(doorPivot);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.3), M.glass); doorGlass.position.set(0.8, 1.2, 0); doorPivot.add(doorGlass);
  box(1.6, 0.06, 0.06, M.frame, 0.8, 0.05, 0, doorPivot); box(1.6, 0.06, 0.06, M.frame, 0.8, 2.35, 0, doorPivot);
  box(0.06, 2.3, 0.06, M.frame, 1.57, 1.2, 0, doorPivot);
  box(0.04, 0.4, 0.06, M.dark, 1.4, 1.1, -0.05, doorPivot);
  const pushSign = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.12), new THREE.MeshBasicMaterial({ map: labelTex('ĐẨY', { w: 256, h: 80, size: 50, bg: '#c23a2b' }) }));
  pushSign.position.set(0.8, 1.45, 0.02); pushSign.rotation.y = PI; doorPivot.add(pushSign);
  const openSign = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.2), new THREE.MeshBasicMaterial({ map: labelTex('MỞ CỬA 24/24', { w: 512, h: 160, size: 62, bg: '#111', color: '#ff4b3a', glow: '#ff2a1a' }) }));
  openSign.position.set(3.5, 2.1, Z0 - 0.04); openSign.rotation.y = PI; scene.add(openSign);
  W.doorPivot = doorPivot;
  pickable(doorGlass, 'door');

  // ---- đèn trần huỳnh quang ----
  W.tubes = []; W.lights = [];
  for (const x of [-4, -1.2, 1.6, 4.2]) for (const z of [-3.5, 0.3, 4.2]) {
    const fx = box(0.3, 0.06, 1.5, M.dark, x, H - 0.04, z);
    const tm = M.tube.clone();
    const tb = box(0.12, 0.04, 1.4, tm, x, H - 0.09, z);
    W.tubes.push(tb);
  }
  const amb = new THREE.HemisphereLight('#cfe0ff', '#3a3428', 0.15); scene.add(amb); W.amb = amb;
  for (const [x, z] of [[-3, -2.5], [-3, 4], [1.5, -2.5], [1.5, 4], [4, 0.3], [-5, 0.8]]) {
    const L = new THREE.PointLight('#e2f4ec', 3.4, 10, 1.7); L.position.set(x, H - 0.3, z); scene.add(L); W.lights.push(L);
  }

  // ---- quầy thu ngân ----
  const counterG = new THREE.Group(); scene.add(counterG);
  box(0.7, 1.0, 3.8, M.counter, 3.55, 0.5, 0.3, counterG);
  box(0.82, 0.05, 3.9, M.counterTop, 3.55, 1.02, 0.3, counterG);
  box(0.5, 0.05, 1.2, M.counterTop, 4.85, 0.9, -1.7, counterG);
  // máy tính tiền + màn hình
  box(0.36, 0.1, 0.4, M.dark, 3.62, 1.1, -0.65, counterG);
  const regCanvasTex = canvasTex(512, 256, (g) => { g.fillStyle = '#061a10'; g.fillRect(0, 0, 512, 256); });
  const regScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), new THREE.MeshBasicMaterial({ map: regCanvasTex }));
  regScreen.position.set(3.7, 1.33, -0.65); regScreen.rotation.set(0, PI / 2, 0); regScreen.rotation.order = 'YXZ'; regScreen.rotation.x = -0.25; scene.add(regScreen);
  box(0.06, 0.22, 0.06, M.dark, 3.75, 1.2, -0.65, counterG);
  W.reg = regCanvasTex;
  pickable(regScreen, 'register');
  // máy quét mã
  const scanner = box(0.2, 0.03, 0.26, new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ff1a1a', emissiveIntensity: 0.5 }), 3.35, 1.06, 0.1);
  W.scanner = scanner;
  // tờ quy định trên quầy
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.38), new THREE.MeshStandardMaterial({ map: ruleSheetTex(), roughness: 0.3 }));
  sheet.rotation.set(-PI / 2, 0, PI / 2 - 0.15); sheet.position.set(3.85, 1.05, 0.55); scene.add(sheet);
  pickable(sheet, 'rules');
  // sổ ghi nhiệt độ
  const book = box(0.24, 0.035, 0.32, new THREE.MeshStandardMaterial({ color: '#7b1e1e', roughness: 0.7 }), 3.82, 1.06, 1.05);
  book.rotation.y = 0.2; pickable(book, 'logbook');
  const bookPage = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.28), new THREE.MeshStandardMaterial({ map: labelTex('SỔ NHIỆT ĐỘ', { w: 512, h: 700, size: 52, bg: '#efe8d6', color: '#7b1e1e' }) }));
  bookPage.rotation.set(-PI / 2, 0, PI / 2 + 0.2); bookPage.position.set(3.82, 1.08, 1.05); scene.add(bookPage); pickable(bookPage, 'logbook');
  // điện thoại bàn
  const phoneG = new THREE.Group(); phoneG.position.set(3.7, 1.05, 1.75); scene.add(phoneG);
  box(0.22, 0.07, 0.24, new THREE.MeshStandardMaterial({ color: '#d9d2c2', roughness: 0.4 }), 0, 0.035, 0, phoneG);
  const handset = box(0.07, 0.06, 0.26, new THREE.MeshStandardMaterial({ color: '#d9d2c2', roughness: 0.4 }), -0.04, 0.1, 0, phoneG);
  const phoneLed = box(0.03, 0.02, 0.03, new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff0000', emissiveIntensity: 0 }), 0.07, 0.08, 0.08, phoneG);
  W.handset = handset; W.phoneLed = phoneLed;
  phoneG.traverse((o) => { if (o.isMesh) pickable(o, 'phone'); });
  // bảng công tắc: đèn cửa + khoá
  const panel = box(0.04, 0.3, 0.5, M.dark, 4.4, 1.3, -1.75);
  panel.rotation.y = 0;
  const panelLbl = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.08), new THREE.MeshBasicMaterial({ map: labelTex('ĐÈN CỬA      KHOÁ', { w: 512, h: 90, size: 44, bg: '#1d1f24', color: '#ddd' }) }));
  panelLbl.position.set(4.37, 1.48, -1.75); panelLbl.rotation.y = -PI / 2; scene.add(panelLbl);
  const lampSw = box(0.06, 0.1, 0.05, new THREE.MeshStandardMaterial({ color: '#eee', emissive: '#ffd27a', emissiveIntensity: 0.6 }), 4.36, 1.3, -1.87);
  const lockSw = box(0.06, 0.1, 0.05, new THREE.MeshStandardMaterial({ color: '#eee', emissive: '#ff3030', emissiveIntensity: 0.6 }), 4.36, 1.3, -1.63);
  pickable(lampSw, 'lamp'); pickable(lockSw, 'lock');
  W.lampSw = lampSw; W.lockSw = lockSw;
  // màn hình camera an ninh
  const cctvRT = new THREE.WebGLRenderTarget(320, 180);
  const cctvMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CCTVShader.uniforms), vertexShader: CCTVShader.vertexShader, fragmentShader: CCTVShader.fragmentShader });
  cctvMat.uniforms.map.value = cctvRT.texture;
  box(0.06, 0.26, 0.42, M.dark, 3.95, 1.32, -1.45);
  const cctvScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.215), cctvMat);
  cctvScreen.position.set(3.915, 1.33, -1.45); cctvScreen.rotation.y = PI / 2; scene.add(cctvScreen);
  pickable(cctvScreen, 'cctv');
  const cctvCam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 40);
  cctvCam.position.set(4.6, 2.85, -4.6); cctvCam.lookAt(1.9, 0.6, -6.4);
  W.cctv = { rt: cctvRT, mat: cctvMat, cam: cctvCam };
  // giá hàng sau lưng: hộp nhỏ, nhang, pin
  for (let i = 0; i < 4; i++) box(0.35, 0.03, 3.2, M.shelf, 5.3, 0.9 + i * 0.42, 0.3);
  const smallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5 }), 160);
  { const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(); let si = 0;
    const cols = ['#8a5a2b', '#2a2a2a', '#c7303a', '#f2efe6', '#3fa7e0', '#e7b84a', '#5d3a7a'].map((c) => new THREE.Color(c));
    for (let i = 0; i < 4; i++) for (let z = -1.2; z < 1.8 && si < 160; z += 0.09 + rnd() * 0.05) {
      const h = 0.12 + rnd() * 0.2; m4.compose(new THREE.Vector3(5.32, 0.92 + i * 0.42 + h / 2, z), q4, new THREE.Vector3(0.14 + rnd() * 0.08, h, 0.07));
      smallInst.setMatrixAt(si, m4); smallInst.setColorAt(si, cols[Math.floor(rnd() * cols.length)]); si++;
    }
    smallInst.count = si; scene.add(smallInst); }
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshStandardMaterial({ map: labelTex('MÌ LY BA SAO  9K', { w: 1024, h: 640, size: 96, bg: '#c23a2b', color: '#fff7d6' }) }));
  poster.position.set(5.44, 2.4, 0.3); poster.rotation.y = -PI / 2; scene.add(poster);
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.55), new THREE.MeshStandardMaterial({ map: labelTex('13', { w: 256, h: 352, size: 180, bg: '#f4efe2', color: '#b3121b' }) }));
  cal.position.set(5.44, 2.2, 1.6); cal.rotation.y = -PI / 2; scene.add(cal);
  // đồng hồ treo tường (trên cửa kho)
  const clockTex = canvasTex(256, 256, () => {});
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.32, 40), new THREE.MeshBasicMaterial({ map: clockTex }));
  clockFace.position.set(-1, 2.45, Z1 - 0.07); clockFace.rotation.y = PI; scene.add(clockFace);
  W.clockTex = clockTex;

  // ---- kệ hàng (instanced) ----
  const shelfRows = [[-3.4, 1.4], [3.2, 1.4], [5.5, 1.4]];
  const prodColors = Object.values(D.products).map((p) => new THREE.Color(p.color)).concat(['#e94b3c', '#f1c40f', '#2e86de', '#ff9f43', '#10ac84', '#ee5253', '#5f27cd'].map((c) => new THREE.Color(c)));
  const pGeo = new THREE.BoxGeometry(1, 1, 1);
  const pMat = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  const pInst = new THREE.InstancedMesh(pGeo, pMat, 1400);
  let pi = 0; const mtx = new THREE.Matrix4(); const q = new THREE.Quaternion();
  for (const [z] of shelfRows) {
    box(5.2, 1.45, 0.08, M.shelf, -1.5, 0.75, z);
    for (let lv = 0; lv < 4; lv++) {
      const y = 0.12 + lv * 0.4;
      box(5.2, 0.03, 0.8, M.shelf, -1.5, y, z);
      box(5.2, 0.06, 0.02, new THREE.MeshStandardMaterial({ color: '#f4d03f' }), -1.5, y + 0.02, z - 0.41).visible = lv > 0;
      box(5.2, 0.06, 0.02, new THREE.MeshStandardMaterial({ color: '#f4d03f' }), -1.5, y + 0.02, z + 0.41).visible = lv > 0;
      for (const side of [-1, 1]) {
        let x = -4.05;
        while (x < 1.0 && pi < 1400) {
          const w = 0.1 + rnd() * 0.14, hh = 0.14 + rnd() * 0.2, dd = 0.12 + rnd() * 0.1;
          if (rnd() < 0.06) { x += w + 0.1; continue; }
          mtx.compose(new THREE.Vector3(x + w / 2, y + hh / 2 + 0.015, z + side * (0.22 + rnd() * 0.05)), q, new THREE.Vector3(w, hh, dd));
          pInst.setMatrixAt(pi, mtx); pInst.setColorAt(pi, prodColors[Math.floor(rnd() * prodColors.length)]);
          pi++; x += w + 0.012;
        }
      }
    }
  }
  pInst.count = pi; scene.add(pInst);

  // ---- tủ mát dọc tường xa (x = -6) ----
  W.fridgeDisp = [];
  const bottleGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8);
  const bInst = new THREE.InstancedMesh(bottleGeo, new THREE.MeshStandardMaterial({ roughness: 0.2, emissive: '#111' }), 900);
  let bi = 0;
  W.fridge3Light = null;
  [2.4, 0.8, -0.8, -2.4].forEach((z, i) => {
    box(0.7, 2.3, 1.55, M.dark, -5.62, 1.15, z);
    const inner = new THREE.MeshStandardMaterial({ color: '#eaf6ff', emissive: '#bfe6ff', emissiveIntensity: 0.9 });
    const back = box(0.02, 1.9, 1.4, inner, -5.9, 1.15, z);
    for (let lv = 0; lv < 5; lv++) {
      box(0.5, 0.02, 1.4, M.frame, -5.6, 0.32 + lv * 0.4, z);
      for (let k = 0; k < 13 && bi < 900; k++) {
        mtx.compose(new THREE.Vector3(-5.55 + (k % 2) * 0.1, 0.45 + lv * 0.4, z - 0.6 + k * 0.1), q, new THREE.Vector3(1, 0.8 + rnd() * 0.4, 1));
        bInst.setMatrixAt(bi, mtx); bInst.setColorAt(bi, prodColors[Math.floor(rnd() * prodColors.length)]); bi++;
      }
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.95), M.glass.clone());
    door.material.opacity = 0.22; door.position.set(-5.26, 1.15, z); door.rotation.y = PI / 2; scene.add(door);
    pickable(door, 'fridge' + (i + 1)); pickable(back, 'fridge' + (i + 1));
    const disp = canvasTex(256, 96, () => {});
    const dm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshBasicMaterial({ map: disp, toneMapped: false }));
    dm.position.set(-5.25, 2.42, z); dm.rotation.y = PI / 2; scene.add(dm);
    pickable(dm, 'fridge' + (i + 1));
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ map: labelTex('TỦ ' + (i + 1), { w: 256, h: 160, size: 64, bg: '#2f8a66' }) }));
    num.position.set(-5.25, 2.42, z + 0.52); num.rotation.y = PI / 2; scene.add(num);
    W.fridgeDisp.push({ tex: disp, inner, back, door, value: 4 });
    const fl = new THREE.PointLight('#cfeaff', 2.5, 3.5, 2); fl.position.set(-5.75, 1.3, z); scene.add(fl);
    if (i === 2) W.fridge3Light = fl;
  });
  bInst.count = bi; scene.add(bInst);
  W.setFridge = (i, v) => {
    const f = W.fridgeDisp[i]; f.value = v;
    const { g } = f.tex.userData;
    g.fillStyle = '#0a0202'; g.fillRect(0, 0, 256, 96);
    g.font = '700 64px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = v < 0 ? '#6fd3ff' : '#ff3b2a'; g.shadowColor = g.fillStyle; g.shadowBlur = 16;
    g.fillText((v > 0 ? ' ' : '') + v + '°C', 128, 52); g.shadowBlur = 0;
    f.tex.needsUpdate = true;
    f.inner.emissive.set(v < 0 ? '#5aa8ff' : '#bfe6ff');
    f.inner.emissiveIntensity = v < 0 ? 1.6 : 0.9;
  };
  for (let i = 0; i < 4; i++) W.setFridge(i, 4);

  // ---- cửa kho (tường sau) ----
  const stPivot = new THREE.Group(); stPivot.position.set(-1.6, 0, Z1 - 0.06); scene.add(stPivot);
  const stDoor = box(1.2, 2.2, 0.06, new THREE.MeshStandardMaterial({ color: '#7d8a90', roughness: 0.5, metalness: 0.5 }), 0.6, 1.1, 0, stPivot);
  const stLbl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshBasicMaterial({ map: labelTex('KHO', { w: 256, h: 96, size: 64, bg: '#c23a2b' }) }));
  stLbl.position.set(0.6, 1.7, -0.04); stLbl.rotation.y = PI; stPivot.add(stLbl);
  const stDark = box(1.2, 2.2, 0.02, new THREE.MeshBasicMaterial({ color: '#000' }), -1, 1.1, Z1 + 0.02);
  W.stPivot = stPivot;
  pickable(stDoor, 'storage');

  // ---- gương cầu trên trần ----
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(0.05, 30, cubeRT);
  cubeCam.layers.enable(2);
  cubeCam.children.forEach((c) => c.layers.enable(2));
  const mirrorPos = new THREE.Vector3(-0.6, 2.42, 2.3);
  cubeCam.position.copy(mirrorPos);
  scene.add(cubeCam);
  const MR = 0.55, MT = PI * 0.28;
  const mdir = new THREE.Vector3().subVectors(SPOT.eye, mirrorPos).normalize();
  const mirror = new THREE.Mesh(new THREE.SphereGeometry(MR, 40, 16, 0, PI * 2, 0, MT), new THREE.MeshStandardMaterial({ envMap: cubeRT.texture, metalness: 1, roughness: 0.03, color: '#eef3f6' }));
  mirror.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mdir);
  mirror.position.copy(mirrorPos).addScaledVector(mdir, -MR);
  scene.add(mirror);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(MR * Math.sin(MT), 0.025, 8, 40), new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.5 }));
  rim.position.copy(mirrorPos).addScaledVector(mdir, -MR + MR * Math.cos(MT)); rim.lookAt(rim.position.clone().add(mdir)); scene.add(rim);
  box(0.03, H - mirrorPos.y, 0.03, M.frame, mirrorPos.x, (H + mirrorPos.y) / 2, mirrorPos.z);
  pickable(mirror, 'mirror');
  W.mirror = { mesh: mirror, cam: cubeCam, rt: cubeRT, every: 3 };

  // ---- phố bên ngoài ----
  const outG = new THREE.Group(); scene.add(outG);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(120, 14), M.asphalt); street.rotation.x = -PI / 2; street.position.set(0, -0.12, -14); street.receiveShadow = true; outG.add(street);
  const walk1 = box(120, 0.12, 4, M.sidewalk, 0, -0.06, -8.05, outG); walk1.receiveShadow = true;
  const walk2 = box(120, 0.12, 4, M.sidewalk, 0, -0.06, -20, outG); walk2.receiveShadow = true;
  for (let x = -50; x < 50; x += 6) box(3, 0.01, 0.15, new THREE.MeshStandardMaterial({ color: '#c9c3a0', roughness: 0.6 }), x, -0.11, -14, outG);
  // mặt tiền tiệm + biển hiệu neon
  box(X1 - X0 + 0.6, 1.2, 0.3, new THREE.MeshStandardMaterial({ color: '#1d2a26' }), (X0 + X1) / 2, H + 0.6, Z0 - 0.1, outG);
  box(X1 - X0 + 0.6, 6, 0.3, new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: 0.9 }), (X0 + X1) / 2, H + 4.2, Z0 + 0.1, outG);
  const neonTex = labelTex('ĐÈN KHUYA  24H', { w: 1024, h: 160, size: 112, bg: '#071510', color: '#9effd2', glow: '#2cff9a' });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.0), new THREE.MeshBasicMaterial({ map: neonTex, toneMapped: false }));
  neon.position.set(-0.3, H + 0.6, Z0 - 0.27); neon.rotation.y = PI; outG.add(neon);
  W.neonMesh = neon;
  const neonLight = new THREE.PointLight('#4dffb0', 6, 9, 2); neonLight.position.set(-0.3, H + 0.4, Z0 - 1.2); outG.add(neonLight);
  W.neonLight = neonLight;
  // đèn cửa (quy định 2, 9) — đèn duy nhất đổ bóng
  const lampHousing = box(0.4, 0.12, 0.3, M.dark, 1.8, H - 0.1, Z0 - 0.35, outG);
  const lampBulb = box(0.3, 0.03, 0.2, new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe3a8', emissiveIntensity: 4 }), 1.8, H - 0.17, Z0 - 0.35, outG);
  const doorLamp = new THREE.SpotLight('#ffe2a6', 70, 14, 0.95, 0.55, 1.5);
  doorLamp.position.set(1.8, H - 0.2, Z0 - 0.5);
  doorLamp.target.position.set(1.8, 0, Z0 - 0.3);
  doorLamp.castShadow = true; doorLamp.shadow.mapSize.set(1024, 1024); doorLamp.shadow.bias = -0.0008; doorLamp.shadow.camera.near = 0.3; doorLamp.shadow.camera.far = 12;
  outG.add(doorLamp); outG.add(doorLamp.target);
  W.doorLamp = doorLamp; W.lampBulb = lampBulb;
  const redLight = new THREE.PointLight('#ff2a1a', 0, 5, 1.5); redLight.position.set(2.9, 2.3, 0.6); scene.add(redLight); W.redLight = redLight;
  // trạm xe buýt bên kia đường
  const bs = new THREE.Group(); bs.position.copy(SPOT.busStop); outG.add(bs);
  for (const x of [-1.6, 1.6]) box(0.08, 2.4, 0.08, M.frame, x, 1.2, -0.6, bs);
  box(3.5, 0.08, 1.4, M.frame, 0, 2.42, -0.1, bs);
  const bsBack = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2), M.glass.clone()); bsBack.material.opacity = 0.25; bsBack.position.set(0, 1.2, -0.62); bs.add(bsBack);
  box(2.4, 0.06, 0.4, M.frame, 0, 0.48, -0.35, bs);
  const bsSign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), new THREE.MeshBasicMaterial({ map: labelTex('TRẠM XE BUÝT', { w: 512, h: 256, size: 60, bg: '#1d4fa0' }), toneMapped: false }));
  bsSign.position.set(1.9, 2.4, 0.2); bsSign.rotation.y = PI; bs.add(bsSign);
  const bsLight = new THREE.PointLight('#a8c7ff', 3, 6, 2); bsLight.position.set(0, 2.2, 0); bs.add(bsLight);
  // cột đèn đường
  W.streetLights = [];
  for (const x of [-12, 12]) {
    box(0.15, 6, 0.15, M.dark, x, 3, -10.4, outG);
    box(1.4, 0.1, 0.2, M.dark, x + 0.6, 6, -10.4, outG);
    const sl = new THREE.PointLight('#ffa64d', 30, 18, 1.6); sl.position.set(x + 1.1, 5.8, -10.6); outG.add(sl); W.streetLights.push(sl);
    box(0.4, 0.1, 0.25, new THREE.MeshStandardMaterial({ emissive: '#ffb060', emissiveIntensity: 3 }), x + 1.1, 5.92, -10.4, outG);
  }
  // nhà đối diện
  for (let i = 0; i < 9; i++) {
    const w = 6 + rnd() * 5, h = 8 + rnd() * 14, x = -42 + i * 10.5;
    const tex = windowsTex(0.25); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(w / 6, h / 12);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 6), new THREE.MeshStandardMaterial({ color: '#555', map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.9 }));
    b.position.set(x, h / 2 - 0.1, -26); outG.add(b);
  }
  for (const x of [-14, 13]) {
    const tex = windowsTex(0.15);
    const b = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 14), new THREE.MeshStandardMaterial({ color: '#555', map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.4 }));
    b.position.set(x, 5.9, 1); outG.add(b);
  }
  // bầu trời
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#05070d') }, bot: { value: new THREE.Color('#1a1626') } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, bot; varying vec3 p; void main(){ float k = clamp(normalize(p).y*1.6+0.15,0.0,1.0); gl_FragColor = vec4(mix(bot, top, k),1.0); }',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 12), skyMat); scene.add(sky);
  W.sky = skyMat;

  // ---- mưa ----
  const RN = 2600;
  const rainGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(RN * 6);
  const rseed = []; for (let i = 0; i < RN; i++) rseed.push([rnd(), rnd(), rnd()]);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#9fb4d1', transparent: true, opacity: 0.38 }));
  rain.frustumCulled = false; scene.add(rain);
  W.rainMesh = rain;
  const rainBox = { x0: -20, x1: 20, z0: -32, z1: -6.4, y: 12 };
  W.rainCenter = new THREE.Vector3(0, 0, 0);
  function updateRain(t) {
    const c = W.rainCenter;
    for (let i = 0; i < RN; i++) {
      const [a, b, s] = rseed[i];
      const x = c.x + rainBox.x0 + a * (rainBox.x1 - rainBox.x0);
      const z = c.z + rainBox.z0 + b * (rainBox.z1 - rainBox.z0);
      const y = rainBox.y - ((t * (9 + s * 4) + s * rainBox.y) % rainBox.y);
      rp.set([x, y, z, x - 0.02, y + 0.45, z], i * 6);
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  // ---- bối cảnh phụ cho phim: phòng của Na (x = 60) ----
  const room = new THREE.Group(); room.position.copy(SPOT.room); scene.add(room);
  const wood = new THREE.MeshStandardMaterial({ color: '#6e4b33', roughness: 0.7 });
  const rf = box(5, 0.05, 5, new THREE.MeshStandardMaterial({ color: '#8a6a4f', roughness: 0.8 }), 0, 0, 0, room); rf.receiveShadow = true;
  box(5, 2.8, 0.1, new THREE.MeshStandardMaterial({ color: '#9fb1a8', roughness: 0.95 }), 0, 1.4, 2.5, room);
  box(0.1, 2.8, 5, new THREE.MeshStandardMaterial({ color: '#9fb1a8', roughness: 0.95 }), -2.5, 1.4, 0, room);
  box(0.1, 2.8, 5, new THREE.MeshStandardMaterial({ color: '#9fb1a8', roughness: 0.95 }), 2.5, 1.4, 0, room);
  box(5, 0.05, 5, M.ceil, 0, 2.8, 0, room);
  box(1.0, 0.35, 1.9, wood, -1.6, 0.18, 1.2, room);
  box(0.9, 0.12, 1.8, new THREE.MeshStandardMaterial({ color: '#f1e9dc', roughness: 0.9 }), -1.6, 0.42, 1.2, room);
  const blanket = box(0.92, 0.1, 1.1, new THREE.MeshStandardMaterial({ color: '#e58fb1', roughness: 0.9 }), -1.6, 0.52, 0.95, room);
  box(0.5, 0.1, 0.3, new THREE.MeshStandardMaterial({ color: '#fff' }), -1.6, 0.53, 1.95, room);
  box(0.4, 0.5, 0.4, wood, -0.6, 0.25, 2.1, room);
  const lampR = new THREE.PointLight('#ffb36b', 1.3, 4, 2); lampR.position.set(-0.6, 0.85, 2.1); room.add(lampR);
  box(0.15, 0.25, 0.15, new THREE.MeshStandardMaterial({ emissive: '#ffb36b', emissiveIntensity: 0.7 }), -0.6, 0.65, 2.1, room);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.2), new THREE.MeshStandardMaterial({ color: '#1a2438', emissive: '#18233a', emissiveIntensity: 1 })); win.position.set(-2.44, 1.6, 0); win.rotation.y = PI / 2; room.add(win);
  const roomPhone = box(0.08, 0.01, 0.15, new THREE.MeshStandardMaterial({ color: '#111', emissive: '#7fb6ff', emissiveIntensity: 1.2 }), -1.35, 0.58, 1.45, room);
  box(0.6, 1.8, 0.4, wood, 1.8, 0.9, 2.2, room);
  const rlight = new THREE.PointLight('#4060a0', 1.5, 6, 2); rlight.position.set(-2, 1.6, 0); room.add(rlight);

  // ---- hẻm 41 (x = -60) ----
  const alley = new THREE.Group(); alley.position.copy(SPOT.alley); scene.add(alley);
  const af = new THREE.Mesh(new THREE.PlaneGeometry(4, 40), M.asphalt); af.rotation.x = -PI / 2; af.receiveShadow = true; alley.add(af);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const tex = windowsTex(0.12);
    const b = new THREE.Mesh(new THREE.BoxGeometry(3, 6 + rnd() * 6, 6), new THREE.MeshStandardMaterial({ color: '#6a6660', map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.35, roughness: 0.95 }));
    b.position.set(s * 3.5, b.geometry.parameters.height / 2, -16 + i * 6.4); alley.add(b);
  }
  const pole = box(0.22, 7, 0.22, new THREE.MeshStandardMaterial({ color: '#6d6d68', roughness: 0.9 }), 1.6, 3.5, -2, alley);
  const ad = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ map: adTex(false), roughness: 0.9 }));
  ad.position.set(1.48, 1.6, -2); ad.rotation.y = -PI / 2; alley.add(ad);
  W.alleyAd = ad; W.adFresh = adTex(true);
  for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ color: ['#e8e1d0', '#d8c9a8', '#f0f0e8'][i % 3], roughness: 1 })); p.position.set(1.48, 0.9 + rnd() * 2, -2 + (rnd() - 0.5) * 0.18); p.rotation.set(0, -PI / 2, (rnd() - 0.5) * 0.5); alley.add(p); }
  const alleyFill = new THREE.PointLight('#8aa0d0', 8, 18, 1.4); alleyFill.position.set(0, 5, -10); alley.add(alleyFill);
  const alleyLamp = new THREE.PointLight('#ffb56b', 30, 14, 1.5); alleyLamp.position.set(1.2, 4.2, -2); alley.add(alleyLamp);
  box(0.6, 0.1, 0.25, new THREE.MeshStandardMaterial({ emissive: '#ffb56b', emissiveIntensity: 3 }), 1.2, 4.35, -2, alley);
  // xe máy cũ phủ bụi (của Khoa)
  const bike = new THREE.Group(); bike.position.set(-1, 0, -6); bike.rotation.y = 0.5; alley.add(bike);
  const bm = new THREE.MeshStandardMaterial({ color: '#6b6f73', roughness: 0.95 });
  for (const z of [-0.65, 0.65]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 20), new THREE.MeshStandardMaterial({ color: '#222', roughness: 1 })); w.position.set(0, 0.32, z); w.rotation.y = PI / 2; bike.add(w); }
  box(0.3, 0.3, 1.1, bm, 0, 0.62, 0, bike); box(0.32, 0.12, 0.7, new THREE.MeshStandardMaterial({ color: '#3a2a22', roughness: 1 }), 0, 0.85, -0.2, bike);
  box(0.6, 0.05, 0.05, M.dark, 0, 1.1, 0.6, bike); box(0.06, 0.5, 0.06, M.dark, 0, 0.85, 0.6, bike);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.18), new THREE.MeshStandardMaterial({ map: labelTex('59-K1 041.20', { w: 512, h: 320, size: 72, bg: '#e8e8e8', color: '#111' }) }));
  plate.position.set(0, 0.55, -0.63); plate.rotation.y = PI; bike.add(plate);
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.04), new THREE.MeshStandardMaterial({ color: '#6b5a3a', side: THREE.DoubleSide }), 60);
  for (let i = 0; i < 60; i++) { mtx.compose(new THREE.Vector3((rnd() - 0.5) * 0.4, 0.7 + rnd() * 0.25, (rnd() - 0.5) * 0.9), new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2 + rnd(), rnd() * 3, 0)), new THREE.Vector3(1, 1, 1)); leaves.setMatrixAt(i, mtx); }
  bike.add(leaves);
  W.bike = bike;

  // ---- nhân vật ----
  W.actor = (id) => {
    if (!W.actors[id]) { const a = new Actor(id); a.group.visible = false; scene.add(a.group); W.actors[id] = a; }
    return W.actors[id];
  };
  // thân Hải: chỉ gương cầu thấy (lớp 2)
  const self = new Actor('hai');
  self.group.position.set(SPOT.eye.x + 0.05, 0, SPOT.eye.z); self.group.rotation.y = -PI / 2;
  self.group.traverse((o) => o.layers.set(2));
  scene.add(self.group);
  W.self = self;

  // ---- đồ trên quầy khi tính tiền ----
  W.items = [];
  W.putItems = (keys) => {
    W.clearItems();
    keys.forEach((k, i) => {
      const p = D.products[k];
      const big = ['tra', 'cafe', 'nuoc', 'sua'].includes(k);
      const geo = big ? new THREE.CylinderGeometry(0.045, 0.045, 0.2, 14) : k === 'nhang' ? new THREE.BoxGeometry(0.05, 0.05, 0.36) : new THREE.BoxGeometry(0.14, 0.1, 0.16);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.5, emissive: '#000' }));
      m.position.set(3.25 + (i % 2) * 0.12, 1.05 + (big ? 0.1 : 0.05), -0.25 + i * 0.2 - Math.floor(i / 2) * 0.05);
      m.rotation.y = (i * 0.7) % 1;
      m.castShadow = true;
      pickable(m, 'item:' + i);
      scene.add(m); W.items.push(m);
    });
  };
  W.clearItems = () => { for (const m of W.items) { scene.remove(m); W.pick.splice(W.pick.indexOf(m), 1); } W.items = []; };
  W.ghostMoney = null;
  W.putGhostMoney = (on) => {
    if (on && !W.ghostMoney) {
      const g = new THREE.Group();
      const tex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#d9a520'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a1b12'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#8a1b12'; c.font = '900 54px serif'; c.textAlign = 'center'; c.fillText('冥 寶', w / 2, h / 2 + 18); });
      for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.09), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide })); p.rotation.set(-PI / 2, 0, PI / 2 + (i - 3) * 0.05); p.position.set(3.3, 1.05 + i * 0.004, 0.6 + (i - 3) * 0.006); g.add(p); }
      g.traverse((o) => { if (o.isMesh) pickable(o, 'ghostmoney'); });
      scene.add(g); W.ghostMoney = g;
    } else if (!on && W.ghostMoney) { W.ghostMoney.traverse((o) => { const i = W.pick.indexOf(o); if (i >= 0) W.pick.splice(i, 1); }); scene.remove(W.ghostMoney); W.ghostMoney = null; }
  };

  // ---- hậu kỳ ----
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.38, 0.45, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);
  W.film = film.uniforms; W.bloom = bloom; W.composer = composer;

  // ---- API ----
  W.resize = (w, h) => {
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  W.look = (yaw, pitch) => { camera.position.copy(SPOT.eye); camera.rotation.set(pitch, PI / 2 + yaw, 0); };
  W.raycast = (nx, ny) => {
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const hits = rc.intersectObjects(W.pick, false).filter((h) => h.object.visible);
    return hits.length ? hits[0].object.userData.pick : null;
  };
  W.setClock = (min) => {
    const { g } = clockTex.userData; const w = 256, c = w / 2;
    g.fillStyle = '#f5f3ee'; g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 8; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; g.fillStyle = '#222'; g.fillRect(c + Math.sin(a) * 100 - 3, c - Math.cos(a) * 100 - 3, 6, 6); }
    const hA = ((min / 60) % 12) / 12 * 2 * PI, mA = (min % 60) / 60 * 2 * PI;
    g.lineCap = 'round';
    g.lineWidth = 10; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(hA) * 60, c - Math.cos(hA) * 60); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(mA) * 92, c - Math.cos(mA) * 92); g.stroke();
    g.fillStyle = '#b3121b'; g.beginPath(); g.arc(c, c, 8, 0, 7); g.fill();
    clockTex.needsUpdate = true;
  };
  W.setRegister = (lines) => {
    const { g } = W.reg.userData;
    g.fillStyle = '#061a10'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#5dff9b'; g.font = '700 34px "Courier New", monospace';
    lines.slice(-5).forEach((s, i) => g.fillText(s, 18, 46 + i * 46));
    W.reg.needsUpdate = true;
  };
  W.setRegister(['ĐÈN KHUYA 24H', 'SẴN SÀNG']);
  W.setLamp = (on) => { W.lampOn = on; };
  W.setLock = (locked) => { W.locked = locked; W.lockSw.material.emissive.set(locked ? '#ff3030' : '#30ff60'); };
  /** Sáng sớm: 0 = đêm, 1 = bình minh. */
  W.setDawn = (k) => {
    W.dawn = k;
    W.sky.uniforms.top.value.set('#05070d').lerp(new THREE.Color('#5d7fa8'), k);
    W.sky.uniforms.bot.value.set('#1a1626').lerp(new THREE.Color('#f0b48a'), k);
    scene.fog.color.set('#0a0d14').lerp(new THREE.Color('#9aa6b8'), k);
    scene.fog.density = lerp(0.028, 0.012, k);
  };
  W.setRain = (k) => { W.rain = k; rain.visible = k > 0.01; rain.material.opacity = 0.38 * k; };

  let frame = 0;
  /** Vẽ một khung. dt: giây; t: thời gian tuyệt đối (để mưa/nhấp nháy xác định được). */
  W.render = (dt, t) => {
    W.time = t; frame++;
    if (!W.filmMode) for (const a of Object.values(W.actors)) if (a.group.visible) a.update(dt, t);
    self.animate(dt, false, t);
    if (W.rain > 0.01) updateRain(t);
    // đèn huỳnh quang: hum nhẹ + chớp khi "flick" > 0, tắt hẳn khi dark = 1
    W.flick = Math.max(0, W.flick - dt);
    const fl = W.flick > 0 ? (Math.sin(t * 61) * Math.sin(t * 23.7) > -0.1 ? 1 : 0.05) : 1;
    const base = (1 - W.dark) * fl * W.hum;
    W.tubes.forEach((tb, i) => { const lk = base * (i === 5 ? 0.6 + 0.4 * (Math.sin(t * 13) > -0.6 ? 1 : 0.2) : 1); tb.material.emissiveIntensity = 1.6 * lk; });
    W.lights.forEach((L, i) => (L.intensity = 3.4 * base * (i === 5 ? 0.85 : 1)));
    W.amb.intensity = 0.03 + 0.12 * base + W.dawn * 0.7;
    W.fridgeDisp.forEach((f, i) => { f.inner.emissiveIntensity = (f.value < 0 ? 1.6 : 0.9) * Math.max(0.15, base); });
    if (W.fridge3Light) W.fridge3Light.intensity = 2.5 * Math.max(0.2, base) * (W.fridgeDisp[2].value < 0 ? 1.6 : 1);
    W.doorLamp.intensity = W.lampOn ? 70 * (W.flick > 0 ? fl : 1) : 0;
    W.lampBulb.material.emissiveIntensity = W.lampOn ? 4 : 0.02;
    W.lampSw.material.emissiveIntensity = W.lampOn ? 0.8 : 0.05;
    const nOn = W.neon * (1 - W.dawn * 0.8) * (Math.sin(t * 3.1) * Math.sin(t * 17) > 0.97 ? 0.3 : 1);
    W.neonMesh.material.color.setScalar(nOn); W.neonLight.intensity = 6 * nOn;
    W.streetLights.forEach((s) => (s.intensity = 30 * (1 - W.dawn * 0.9)));
    // cửa
    W.doorPivot.rotation.y = -W.doorOpen * 1.2;
    W.stPivot.rotation.y = W.storageOpen * 1.4;
    // điện thoại reo
    if (W.phoneRing) { const r = Math.sin(t * 40) * (Math.sin(t * 2.2 * PI) > 0 ? 1 : 0); W.handset.position.y = 0.1 + Math.abs(r) * 0.015; W.handset.rotation.z = r * 0.06; W.phoneLed.material.emissiveIntensity = Math.sin(t * 2.2 * PI) > 0 ? 3 : 0; }
    else { W.handset.position.y = 0.1; W.handset.rotation.z = 0; W.phoneLed.material.emissiveIntensity = 0; }
    // gương cầu (mỗi vài khung)
    if (frame % W.mirror.every === 0 || opt.record) {
      W.mirror.mesh.visible = false;
      W.mirror.cam.update(renderer, scene);
      W.mirror.mesh.visible = true;
    }
    // camera an ninh
    if (frame % 3 === 0 || opt.record) {
      W.cctv.mat.uniforms.time.value = t;
      renderer.setRenderTarget(W.cctv.rt); renderer.render(scene, W.cctv.cam); renderer.setRenderTarget(null);
    }
    W.film.time.value = t;
    composer.render(dt);
  };
  return W;
}
