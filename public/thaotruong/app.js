// Thao trường kỹ năng: 6 nhân vật, mỗi người 3 chiêu (Q, W, R) có hiệu ứng hình ảnh.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Rig, LIMS } from './anim.js';

const $ = (s) => document.querySelector(s);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = { out: (t) => 1 - (1 - t) ** 3, in: (t) => t * t * t, io: (t) => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 };

// ---------- Dữ liệu nhân vật và chiêu ----------
const HEROES = [
  { id: 'khenh', name: 'P.D.Khénh', role: 'Chỉ huy', h: 1.78, main: 'R', free: [], color: 0xff2a3a,
    skills: [
      { k: 'Q', n: 'Huyết Kỳ Hiệu Lệnh', d: 'Trận đồ huyết kỳ bừng sáng dưới chân, sáu cột sáng dựng lên, cả đội tăng sĩ khí.', cd: 3 },
      { k: 'W', n: 'Trảm Nguyệt', d: 'Vung một nhát chém hình trăng lưỡi liềm, sóng kiếm đỏ bay thẳng xuyên hàng địch.', cd: 3 },
      { k: 'R', n: 'Quân Lệnh Tuyệt Đối', d: 'Huy hiệu biệt đội hiện giữa trời, sấm đỏ giáng xuống, kết thúc bằng cột sáng phán quyết.', cd: 6, ult: 1 }] },
  { id: 'hoang', name: 'Hoàng', role: 'Đột kích', h: 1.75, main: null, free: [], color: 0xff6a1a,
    skills: [
      { k: 'Q', n: 'Xung Kích', d: 'Lao thẳng vào mục tiêu để lại dải tàn ảnh lửa, húc nổ rồi lộn về vị trí.', cd: 2.5 },
      { k: 'W', n: 'Chấn Địa', d: 'Nhảy cao rồi giáng xuống, mặt đất nứt toác phát sáng, đá vụn bắn tung.', cd: 3 },
      { k: 'R', n: 'Hỏa Long Quyển', d: 'Gọi lốc xoáy lửa hút cả hàng địch vào giữa, thiêu liên tục rồi bùng nổ.', cd: 6, ult: 1 }] },
  { id: 'nam', name: 'N.Q.Nam', role: 'Chiến đấu · Trinh sát', code: '#01', h: 1.60, main: 'R', free: ['L', 'R'], color: 0xff3048,
    skills: [
      { k: 'Q', n: 'Ảnh Bộ', d: 'Tan vào khói, hiện ra sau lưng địch và chém chữ thập.', cd: 2.5 },
      { k: 'W', n: 'Liên Hoàn Trảm', d: 'Sáu nhát chém liên tiếp lướt qua cả ba mục tiêu.', cd: 3 },
      { k: 'R', n: 'Huyết Ảnh Phi Phong', d: 'Áo choàng hoá thành hàng trăm lưỡi dao đỏ, xoáy quanh người rồi trút xuống địch.', cd: 6, ult: 1 }] },
  { id: 'khai', name: 'T.Q.Khải', role: 'Hậu cần · Hỗ trợ', code: 'N-04', h: 1.75, main: 'R', free: ['L', 'R'], color: 0xffc04a,
    skills: [
      { k: 'Q', n: 'Tiếp Tế Khẩn Cấp', d: 'Thùng tiếp tế thả dù xuống, mở ra vòng hồi máu cho cả đội.', cd: 3 },
      { k: 'W', n: 'Khiên Hậu Cần', d: 'Dựng mái vòm lục giác chặn đạn, mỗi phát trúng làm khiên gợn sóng.', cd: 4 },
      { k: 'R', n: 'Không Kích Yểm Trợ', d: 'Gọi bộ đàm, laser chỉ điểm khoá mục tiêu, tên lửa trút xuống từ trời.', cd: 6, ult: 1 }] },
  { id: 'nhan', name: 'L.H.Nhân', role: 'Trinh sát · Tác chiến', code: 'N-02', h: 1.76, main: 'L', free: ['L'], color: 0x46e0ff,
    skills: [
      { k: 'Q', n: 'Quét Trinh Sát', d: 'Sóng radar lan ra, mọi mục tiêu bị đánh dấu và lộ vị trí.', cd: 2.5 },
      { k: 'W', n: 'Phát Bắn Xuyên Giáp', d: 'Vòng sang sườn, tụ lực rồi bắn một tia xuyên thủng cả hàng địch.', cd: 3.5 },
      { k: 'R', n: 'Drone Tác Chiến', d: 'Thả drone bay lên xả đạn vạch đường, cuối cùng lao xuống tự huỷ.', cd: 6, ult: 1 }] },
  { id: 'ken', name: 'Ken', role: 'Trinh sát · Tác chiến', code: 'K-05', h: 1.75, main: 'L', free: ['L'], color: 0xb04cff,
    skills: [
      { k: 'Q', n: 'Ẩn Thân', d: 'Hoà vào bóng tối, cơ thể gần như trong suốt, chỉ còn ánh mắt.', cd: 3 },
      { k: 'W', n: 'Phi Dao Bóng Tối', d: 'Phóng năm phi dao hình quạt, vệt khói tím đỏ uốn theo mục tiêu.', cd: 2.5 },
      { k: 'R', n: 'Nhất Kích Tất Sát', d: 'Thời gian như ngừng lại, bảy vết chém đóng băng giữa không trung rồi cùng lúc vỡ tung.', cd: 6, ult: 1 }] },
];

// ---------- Cảnh ----------
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // hậu kỳ tự làm mượt, khử răng cưa của canvas vô ích
// độ phân giải: màn lớn thì vẽ ít điểm ảnh hơn; tự hạ thêm nếu máy chạy không nổi
let pr = Math.min(devicePixelRatio, innerWidth > 1600 ? 1 : 1.25);
renderer.setPixelRatio(pr);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x09070a);
scene.fog = new THREE.FogExp2(0x0b0709, 0.035);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.8);
composer.addPass(bloom);
// nhoè màu + sóng xung kích màn hình khi có cú đánh mạnh
const punch = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uAmt: { value: 0 }, uWave: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uAmt,uWave;uniform vec2 uC;varying vec2 vUv;
    void main(){vec2 d=vUv-uC;float r=length(d);vec2 n=d/max(r,1e-4);
    float w=uWave>0.?exp(-pow((r-uWave)*14.,2.))*(1.-uWave)*.035:0.;vec2 uv=vUv-n*w;
    vec2 o=n*uAmt*r*.06;vec4 c=texture2D(tDiffuse,uv);c.r=texture2D(tDiffuse,uv+o).r;c.b=texture2D(tDiffuse,uv-o).b;
    c.rgb*=1.+uAmt*.25*(1.-r);gl_FragColor=c;}`,
});
composer.addPass(punch);
composer.addPass(new OutputPass());

const hemi = new THREE.HemisphereLight(0x8a90b0, 0x1a0c0e, 0.9); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff0e6, 2.2); key.position.set(4, 9, 6); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); key.shadow.bias = -0.0005;
scene.add(key);
const rim = new THREE.DirectionalLight(0xff2a3a, 2.4); rim.position.set(-5, 4, -8); scene.add(rim);
const baseLights = { hemi: 0.9, key: 2.2, rim: 2.4 };
// đèn điểm dùng chung cho chớp sáng (tạo sẵn để không phải biên dịch lại shader)
const flashes = [];
for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xff3040, 0, 9, 2); scene.add(l); flashes.push({ l, t: 0, d: 1, i: 0 }); }

// ---------- Kết cấu vẽ bằng canvas ----------
function cvs(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const T = {
  glow: cvs(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }),
  smoke: cvs(128, 128, (g) => { for (let i = 0; i < 14; i++) { const x = 64 + rnd(-26, 26), y = 64 + rnd(-26, 26), r0 = rnd(18, 36); const r = g.createRadialGradient(x, y, 0, x, y, r0); r.addColorStop(0, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); } }),
  ring: cvs(256, 256, (g) => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.7, 'rgba(255,255,255,0.05)'); r.addColorStop(.9, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }),
  streak: cvs(256, 32, (g) => { const r = g.createLinearGradient(0, 0, 256, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.5, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 12, 256, 8); const v = g.createLinearGradient(0, 0, 0, 32); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(.5, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = v; g.fillRect(0, 0, 256, 32); }),
  plus: cvs(64, 64, (g) => { g.shadowColor = '#fff'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.fillRect(26, 10, 12, 44); g.fillRect(10, 26, 44, 12); }),
};
function emblem(g, s) {
  g.beginPath();
  g.moveTo(0, -s); g.lineTo(.13 * s, -.2 * s); g.lineTo(.05 * s, .55 * s); g.lineTo(0, .78 * s); g.lineTo(-.05 * s, .55 * s); g.lineTo(-.13 * s, -.2 * s); g.closePath();
  for (const k of [-1, 1]) {
    g.moveTo(.1 * k * s, .12 * s); g.quadraticCurveTo(.58 * k * s, .05 * s, .72 * k * s, -.62 * s); g.quadraticCurveTo(.45 * k * s, -.02 * s, .16 * k * s, .32 * s); g.closePath();
    g.moveTo(.08 * k * s, .46 * s); g.quadraticCurveTo(.4 * k * s, .5 * s, .64 * k * s, .18 * s); g.quadraticCurveTo(.44 * k * s, .72 * s, .06 * k * s, .7 * s); g.closePath();
  }
  g.fill();
}
T.sigil = cvs(512, 512, (g) => {
  g.translate(256, 256); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 8;
  g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 240, 0, 7); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 222, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 160, 0, 7); g.stroke();
  for (let i = 0; i < 72; i++) { g.save(); g.rotate(i / 72 * Math.PI * 2); g.fillRect(-2, -218, 4, i % 6 ? 10 : 22); g.restore(); }
  for (let i = 0; i < 24; i++) { g.save(); g.rotate(i / 24 * Math.PI * 2 + .1); g.fillRect(-9, -200, 6 + (i % 3) * 5, 14); g.fillRect(4, -196, 4, 8); g.restore(); }
  g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * 160, Math.sin(a) * 160); } g.stroke();
  g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2; g.lineTo(Math.cos(a) * 160, Math.sin(a) * 160); } g.stroke();
  emblem(g, 120);
});
T.floor = cvs(1024, 1024, (g, w) => {
  g.fillStyle = '#151114'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd(20, 50)},${rnd(14, 30)},${rnd(18, 34)},.5)`; g.fillRect(rnd(0, w), rnd(0, w), rnd(2, 9), rnd(2, 9)); }
  g.strokeStyle = 'rgba(160,30,44,.35)'; g.lineWidth = 2;
  for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, w); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  g.translate(512, 512); g.strokeStyle = 'rgba(220,40,58,.7)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 500, 0, 7); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 470, 0, 7); g.stroke();
  g.fillStyle = 'rgba(200,40,58,.18)'; emblem(g, 220);
});
function crackTex() {
  return cvs(512, 512, (g) => {
    g.translate(256, 256); g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12; g.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      let a = i / 13 * Math.PI * 2 + rnd(-.2, .2), r = 10, x = 0, y = 0, w = 9;
      g.beginPath(); g.moveTo(0, 0);
      while (r < 245) { r += rnd(18, 34); a += rnd(-.35, .35); x = Math.cos(a) * r; y = Math.sin(a) * r; g.lineWidth = w; g.lineTo(x, y); w = Math.max(1.5, w * .82); }
      g.stroke();
      if (Math.random() < .6) { g.beginPath(); g.moveTo(x * .5, y * .5); g.lineTo(x * .5 + rnd(-50, 50), y * .5 + rnd(-50, 50)); g.lineWidth = 2; g.stroke(); }
    }
  });
}

// ---------- Hệ hạt ----------
const PF = 23; // số float mỗi hạt
class Pool {
  constructor(max, tex, additive) {
    this.max = max; this.n = 0; this.d = new Float32Array(max * PF);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rgba', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uScale: { value: 400 } }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute float size;attribute vec4 rgba;varying vec4 vC;uniform float uScale;void main(){vC=rgba;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*uScale/-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform sampler2D map;varying vec4 vC;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vC.rgb*t.rgb,t.a*vC.a);}',
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; scene.add(this.pts);
  }
  // o: {p, v, life, s0, s1, c, c2, a, drag, grav, sw, cx, cz, pull}
  add(o) {
    if (this.n >= this.max) return;
    const d = this.d, i = this.n++ * PF, c = o.c || [1, 1, 1], c2 = o.c2 || c;
    d[i] = o.p.x; d[i + 1] = o.p.y; d[i + 2] = o.p.z;
    d[i + 3] = o.v ? o.v.x : 0; d[i + 4] = o.v ? o.v.y : 0; d[i + 5] = o.v ? o.v.z : 0;
    d[i + 6] = 0; d[i + 7] = o.life || 1; d[i + 8] = o.s0 ?? .2; d[i + 9] = o.s1 ?? 0;
    d[i + 10] = c[0]; d[i + 11] = c[1]; d[i + 12] = c[2]; d[i + 13] = c2[0]; d[i + 14] = c2[1]; d[i + 15] = c2[2];
    d[i + 16] = o.a ?? 1; d[i + 17] = o.drag ?? 0; d[i + 18] = o.grav ?? 0; d[i + 19] = o.sw ?? 0; d[i + 20] = o.cx ?? 0; d[i + 21] = o.cz ?? 0; d[i + 22] = o.pull ?? 0;
  }
  update(dt) {
    const d = this.d;
    for (let k = 0; k < this.n;) {
      const i = k * PF;
      d[i + 6] += dt;
      if (d[i + 6] >= d[i + 7]) { this.n--; if (k < this.n) d.copyWithin(i, this.n * PF, this.n * PF + PF); continue; }
      const dr = Math.exp(-d[i + 17] * dt);
      d[i + 3] *= dr; d[i + 4] = d[i + 4] * dr - d[i + 18] * dt; d[i + 5] *= dr;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt;
      if (d[i + 19] || d[i + 22]) { // xoáy quanh tâm
        const x = d[i] - d[i + 20], z = d[i + 2] - d[i + 21], a = d[i + 19] * dt, ca = Math.cos(a), sa = Math.sin(a), s = 1 + d[i + 22] * dt;
        d[i] = d[i + 20] + (x * ca - z * sa) * s; d[i + 2] = d[i + 21] + (x * sa + z * ca) * s;
      }
      if (d[i + 1] < 0.02 && d[i + 18] > 0) { d[i + 1] = 0.02; d[i + 4] *= -.3; d[i + 3] *= .6; d[i + 5] *= .6; }
      k++;
    }
    for (let k = 0; k < this.n; k++) {
      const i = k * PF, t = d[i + 6] / d[i + 7];
      this.pos[k * 3] = d[i]; this.pos[k * 3 + 1] = d[i + 1]; this.pos[k * 3 + 2] = d[i + 2];
      this.size[k] = lerp(d[i + 8], d[i + 9], t);
      this.col[k * 4] = lerp(d[i + 10], d[i + 13], t); this.col[k * 4 + 1] = lerp(d[i + 11], d[i + 14], t); this.col[k * 4 + 2] = lerp(d[i + 12], d[i + 15], t);
      this.col[k * 4 + 3] = d[i + 16] * Math.min(1, t * 12) * (1 - t);
    }
    const g = this.pts.geometry; g.setDrawRange(0, this.n);
    g.attributes.position.needsUpdate = g.attributes.rgba.needsUpdate = g.attributes.size.needsUpdate = true;
  }
}
const P = new Pool(18000, T.glow, true);   // tia lửa, ánh sáng
const S = new Pool(2500, T.smoke, false); // khói
const H = new Pool(300, T.plus, true);    // dấu cộng hồi máu
const hexc = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const RED = [1, .16, .2], WHITE = [1, 1, 1], GOLD = [1, .75, .3], ORANGE = [1, .45, .1];

function burst({ p, n: n0 = 30, sp = 4, life = .6, s0 = .18, s1 = 0, c = RED, c2, up = 0, grav = 0, drag = 2, spread = 1, dir, pool = P, a = 1, jitter = 0 }) {
  const n = Math.round(n0 * 1.6);
  for (let i = 0; i < n; i++) {
    let v = V(rnd(-1, 1), rnd(-1, 1) * spread, rnd(-1, 1)).normalize().multiplyScalar(sp * rnd(.35, 1));
    if (dir) v.add(dir.clone().multiplyScalar(sp * rnd(.4, 1.1)));
    v.y += up;
    pool.add({ p: jitter ? p.clone().add(V(rnd(-jitter, jitter), rnd(-jitter, jitter), rnd(-jitter, jitter))) : p, v, life: life * rnd(.6, 1.1), s0: s0 * rnd(.6, 1.3), s1, c, c2, grav, drag, a });
  }
}
function smoke(p, n = 12, { c = [.2, .17, .18], sz = 1.2, sp = 1.2, life = 1.4, up = .6, a = .8 } = {}) {
  for (let i = 0; i < n; i++) S.add({ p: p.clone().add(V(rnd(-.3, .3), rnd(0, .3), rnd(-.3, .3))), v: V(rnd(-sp, sp), rnd(0, sp) + up, rnd(-sp, sp)), life: life * rnd(.7, 1.2), s0: sz * .5, s1: sz * rnd(1.2, 2), c, c2: c.map((x) => x * .5), drag: 1.8, a });
}

// ---------- Vòng lặp hiệu ứng và thời gian ----------
let fx = [], timers = [], gtime = 0, timeScale = 1;
const wait = (s) => new Promise((r) => timers.push({ t: gtime + s, r }));
function tween(d, fn, e) { return new Promise((r) => { let t = 0; fx.push({ update(dt) { t += dt; const k = Math.min(1, t / d); fn(e ? e(k) : k); if (k >= 1) { r(); return false; } return true; } }); }); }
function every(d, step, fn) { let t = 0, acc = 0; fx.push({ update(dt) { t += dt; acc += dt; while (acc >= step) { acc -= step; fn(t / d); } return t < d; } }); }
function addMesh(m, life, fn, onEnd) {
  scene.add(m); let t = 0;
  fx.push({ update(dt) { t += dt; const k = Math.min(1, t / life); fn && fn(k, dt, t); if (k >= 1) { scene.remove(m); m.traverse((o) => { if (o.isMesh && o.userData.own) { o.geometry.dispose(); o.material.dispose(); } }); onEnd && onEnd(); return false; } return true; } });
  return m;
}
const addMat = (tex, color, extra = {}) => new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...extra });
function own(m) { m.userData.own = true; return m; }

function light(pos, color, intensity = 30, dur = .4, dist = 9) {
  const f = flashes.reduce((a, b) => (a.t / a.d >= b.t / b.d ? a : b));
  f.l.position.copy(pos); f.l.color.set(color); f.l.distance = dist; f.t = 0; f.d = dur; f.i = intensity;
}
let shakeA = 0, fovKick = 0, bloomBoost = 0, caAmt = 0, stopUntil = 0, rtime = 0;
// mọi cú rung mạnh kéo theo: khựng hình, giật ống kính, bloom bùng, nhoè màu, sóng màn hình
function impact(a, at) {
  fovKick = Math.max(fovKick, a * 7); bloomBoost = Math.max(bloomBoost, a * 1.6); caAmt = Math.max(caAmt, a * 1.4);
  if (a >= .35) stopUntil = Math.max(stopUntil, rtime + Math.min(.14, a * .16));
  if (a >= .3) { punch.uniforms.uWave.value = .001; if (at) { const v = at.clone().project(camera); punch.uniforms.uC.value.set(v.x * .5 + .5, v.y * .5 + .5); } else punch.uniforms.uC.value.set(.5, .5); }
}
const shake = (a, at) => { shakeA = Math.max(shakeA, a * 1.5); impact(a, at); };
function screenFlash(color = '#ff3040', a = .5, d = .35) {
  const el = $('#flash'); el.style.background = color; let t = 0;
  fx.push({ update(dt) { t += dt; el.style.opacity = a * Math.max(0, 1 - t / d); return t < d; } });
}
function ring(p, color, r0, r1, d = .5, { y = .04, a = 1, vertical, quat } = {}) {
  const m = own(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), addMat(T.ring, color)));
  m.position.copy(p); if (!vertical) { m.position.y = p.y + y; m.rotation.x = -Math.PI / 2; } if (quat) m.quaternion.copy(quat);
  return addMesh(m, d, (k) => { const r = lerp(r0, r1, ease.out(k)); m.scale.set(r, r, r); m.material.opacity = a * (1 - k); });
}
function sigil(p, size, color, d, { spin = .8, y = .05, a = 1, rise = 0 } = {}) {
  const m = own(new THREE.Mesh(new THREE.PlaneGeometry(size, size), addMat(T.sigil, color)));
  m.position.set(p.x, p.y + y, p.z); m.rotation.x = -Math.PI / 2;
  return addMesh(m, d, (k, dt) => { m.rotation.z += spin * dt; const fi = Math.min(1, k * 6), fo = Math.min(1, (1 - k) * 5); m.material.opacity = a * fi * fo; const s = .6 + .4 * ease.out(Math.min(1, k * 4)); m.scale.set(s, s, s); m.position.y += rise * dt; });
}
function beam(a, b, r, color, d = .4, { core = true, grow = 0 } = {}) {
  const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(.5);
  const grp = new THREE.Group(); grp.position.copy(mid);
  grp.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  const outer = own(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16, 1, true), addMat(null, color, { opacity: .3 })));
  grp.add(outer);
  const inner = core ? own(new THREE.Mesh(new THREE.CylinderGeometry(r * .35, r * .35, len, 10, 1, true), addMat(null, 0xffffff))) : null;
  if (inner) grp.add(inner);
  return addMesh(grp, d, (k) => { const w = grow ? Math.min(1, k * 8) * (1 - k) : (1 - k); grp.scale.set(.2 + w, 1, .2 + w); outer.material.opacity = .3 * (1 - k); if (inner) inner.material.opacity = .8 * (1 - k); });
}
function bolt(a, b, color, d = .35, w = .05) {
  const mk = () => {
    const pts = [a.clone()]; const n = 12;
    for (let i = 1; i < n; i++) { const t = i / n; pts.push(a.clone().lerp(b, t).add(V(rnd(-.45, .45), rnd(-.15, .15), rnd(-.45, .45)).multiplyScalar(Math.sin(t * Math.PI) + .2))); }
    pts.push(b.clone());
    const path = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    return path;
  };
  const grp = new THREE.Group();
  const core = own(new THREE.Mesh(new THREE.TubeGeometry(mk(), 48, w, 4), addMat(null, 0xffffff)));
  const glow = own(new THREE.Mesh(new THREE.TubeGeometry(mk(), 48, w * 3.2, 5), addMat(null, color, { opacity: .5 })));
  grp.add(core, glow); let acc = 0;
  return addMesh(grp, d, (k, dt) => {
    acc += dt; if (acc > .05) { acc = 0; const p = mk(); core.geometry.dispose(); core.geometry = new THREE.TubeGeometry(p, 48, w, 4); glow.geometry.dispose(); glow.geometry = new THREE.TubeGeometry(p, 48, w * 3.2, 5); }
    core.material.opacity = 1 - k; glow.material.opacity = .5 * (1 - k);
  });
}
// cung chém: dải hình trăng khuyết vẽ dần theo góc
const slashMatProto = new THREE.ShaderMaterial({
  uniforms: { uP: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Color(0xff2a3a) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'attribute vec2 tv;varying vec2 vT;void main(){vT=tv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform float uP,uA;uniform vec3 uC;varying vec2 vT;void main(){float head=uP*1.4;float d=head-vT.x;if(d<0.)discard;float tail=1.-smoothstep(0.,.75,d);float w=1.-abs(vT.y*2.-1.);float thin=mix(.25,1.,sin(vT.x*3.14159));float core=smoothstep(.55,1.,w)*thin;float a=tail*smoothstep(0.,.5,w*thin)*uA;vec3 c=mix(uC,vec3(1.),core);gl_FragColor=vec4(c*a*1.6,a);}',
});
function arcGeo(r, w, len, segs = 48) {
  const pos = [], tv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = -len / 2 + t * len, ww = w * Math.sin(t * Math.PI) + .01;
    pos.push(Math.cos(a) * (r - ww / 2), Math.sin(a) * (r - ww / 2), 0, Math.cos(a) * (r + ww / 2), Math.sin(a) * (r + ww / 2), 0);
    tv.push(t, 0, t, 1);
    if (i < segs) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tv', new THREE.Float32BufferAttribute(tv, 2)); g.setIndex(idx); return g;
}
function slash(p, { r = 1.2, w = .35, len = 2.6, rot = [0, 0, 0], color = 0xff2a3a, d = .35, move } = {}) {
  const mat = slashMatProto.clone(); mat.uniforms.uC.value = new THREE.Color(color);
  const m = own(new THREE.Mesh(arcGeo(r, w, len), mat)); m.position.copy(p); m.rotation.set(...rot);
  return addMesh(m, d, (k, dt) => { mat.uniforms.uP.value = k; mat.uniforms.uA.value = 1 - Math.max(0, k - .7) / .3; if (move) m.position.addScaledVector(move, dt); });
}
// vết chém thẳng (dùng cho Ken)
function line(a, b, color, w = .07) {
  const len = a.distanceTo(b);
  const m = own(new THREE.Mesh(new THREE.PlaneGeometry(len, w * 4), addMat(T.streak, color)));
  m.position.copy(a).add(b).multiplyScalar(.5);
  const dir = b.clone().sub(a).normalize();
  m.quaternion.setFromUnitVectors(V(1, 0, 0), dir);
  m.lookAt(camera.position); // xoay mặt về camera rồi sửa lại hướng dài
  const q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0).applyQuaternion(m.quaternion), dir); m.quaternion.premultiply(q);
  return m;
}

// ---------- Âm thanh tổng hợp ----------
let AC = null, sndOn = true;
function ac() { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { sndOn = false; } return AC; }
function noise(d) { const a = ac(), b = a.createBuffer(1, a.sampleRate * d, a.sampleRate), ch = b.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; return s; }
function sfx(kind, vol = 1) {
  if (!sndOn || !ac()) return; const a = AC, t = a.currentTime, g = a.createGain(); g.connect(a.destination);
  const env = (peak, at, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * vol, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dec); };
  if (kind === 'whoosh' || kind === 'slash') {
    const n = noise(.5), f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(kind === 'slash' ? 3000 : 600, t); f.frequency.exponentialRampToValueAtTime(kind === 'slash' ? 900 : 2400, t + .25);
    n.connect(f); f.connect(g); env(.35, .02, .3); n.start(t);
  } else if (kind === 'boom') {
    const n = noise(1.2), f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(80, t + 1);
    n.connect(f); f.connect(g); env(.9, .01, 1.1); n.start(t);
    const o = a.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(30, t + .6); o.connect(g); o.start(t); o.stop(t + .7);
  } else if (kind === 'zap') {
    const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(1600, t); o.frequency.exponentialRampToValueAtTime(90, t + .3);
    const n = noise(.3), f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2000; n.connect(f); f.connect(g); o.connect(g); env(.3, .005, .3); o.start(t); o.stop(t + .35); n.start(t);
  } else if (kind === 'shot') {
    const n = noise(.25), f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2500; n.connect(f); f.connect(g); env(.45, .003, .18); n.start(t);
  } else if (kind === 'chime') {
    [523, 659, 784, 1047].forEach((fq, i) => { const o = a.createOscillator(), gg = a.createGain(); o.frequency.value = fq; o.connect(gg); gg.connect(a.destination); gg.gain.setValueAtTime(0.0001, t + i * .08); gg.gain.exponentialRampToValueAtTime(.12 * vol, t + i * .08 + .02); gg.gain.exponentialRampToValueAtTime(0.0001, t + i * .08 + .7); o.start(t + i * .08); o.stop(t + i * .08 + .8); });
  } else if (kind === 'hum') {
    const o = a.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(330, t + .8); o.connect(g); env(.25, .2, .8); o.start(t); o.stop(t + 1.1);
  } else if (kind === 'hit') {
    const n = noise(.15), f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200; n.connect(f); f.connect(g); env(.35, .003, .12); n.start(t);
  }
}

// ---------- Hình nộm tập luyện ----------
const dummies = [];
function makeDummy(x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3b26, roughness: .8 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: .9, emissive: 0xff2020, emissiveIntensity: 0 });
  const redm = new THREE.MeshStandardMaterial({ color: 0x9a1424, roughness: .7, emissive: 0xff2020, emissiveIntensity: 0 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.45, .55, .18, 24), new THREE.MeshStandardMaterial({ color: 0x2a2428, metalness: .6, roughness: .4 }));
  base.position.y = .09; base.castShadow = base.receiveShadow = true; grp.add(base);
  const pivot = new THREE.Group(); pivot.position.y = .18; grp.add(pivot);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .8, 10), wood); post.position.y = .4; pivot.add(post);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .55, 6, 16), cloth); body.position.y = 1.05; pivot.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.305, .045, 8, 24), redm); band.rotation.x = Math.PI / 2; band.position.y = 1.15; pivot.add(band);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 20, 16), cloth); head.position.y = 1.65; pivot.add(head);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.1, 8), wood); arm.rotation.z = Math.PI / 2; arm.position.y = 1.25; pivot.add(arm);
  const tgt = new THREE.Mesh(new THREE.CircleGeometry(.14, 24), redm); tgt.position.set(0, 1.1, .3); pivot.add(tgt);
  pivot.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(grp);
  const d = { grp, pivot, mats: [cloth, redm], tilt: V(), tv: V(), flash: 0, home: V(x, 0, z), off: V(), ov: V(), lift: 0, lv: 0, mark: null,
    get center() { return grp.position.clone().add(V(0, 1.1, 0)).add(this.off); } };
  dummies.push(d); return d;
}
[-2.6, 0, 2.6].forEach((x) => makeDummy(x, -3));
function hit(d, dmg, { dir, crit = false, push = .5, up = 0, color } = {}) {
  dir = (dir || d.center.sub(hero.position)).clone().setY(0).normalize();
  d.tv.x += dir.z * push * 6; d.tv.z += -dir.x * push * 6; d.ov.addScaledVector(dir, push * 2); d.lv += up; d.flash = 1;
  if (d.mark) dmg = Math.round(dmg * 1.2);
  pop(d.center.add(V(rnd(-.3, .3), .7, 0)), crit ? dmg + '!' : '' + dmg, crit ? 'crit' : '');
  burst({ p: d.center, n: crit ? 26 : 12, sp: 5, life: .35, s0: .14, c: color || WHITE, c2: RED, dir: dir.clone().multiplyScalar(.6) });
  sfx('hit', .7);
  if (crit) { impact(.3, d.center); ring(d.center, 0xffd080, .2, 1.6, .3, { vertical: true, quat: camera.quaternion }); }
}
function updateDummies(dt) {
  for (const d of dummies) {
    // lò xo nghiêng
    d.tv.x += (-d.tilt.x * 60 - d.tv.x * 7) * dt; d.tv.z += (-d.tilt.z * 60 - d.tv.z * 7) * dt;
    d.tilt.x += d.tv.x * dt; d.tilt.z += d.tv.z * dt;
    d.ov.addScaledVector(d.off, -14 * dt).multiplyScalar(Math.exp(-6 * dt)); d.off.addScaledVector(d.ov, dt);
    d.lv -= 18 * dt; d.lift = Math.max(0, d.lift + d.lv * dt); if (d.lift === 0 && d.lv < 0) d.lv = 0;
    d.pivot.rotation.set(d.tilt.x, 0, d.tilt.z);
    d.grp.position.set(d.home.x + d.off.x, d.lift, d.home.z + d.off.z);
    d.flash = Math.max(0, d.flash - dt * 5); d.mats.forEach((m) => (m.emissiveIntensity = d.flash * 2.2));
    if (d.mark) { d.mark.position.copy(d.grp.position).add(V(0, 2.25 + Math.sin(gtime * 4) * .05, 0)); d.mark.rotation.y += dt * 3; }
  }
}

// ---------- Số sát thương ----------
const nums = $('#nums'), popList = [];
function pop(p, text, cls = '') {
  const el = document.createElement('div'); el.className = 'num ' + cls; el.textContent = text; nums.appendChild(el);
  popList.push({ el, p: p.clone(), t: 0, vx: rnd(-.4, .4) });
}
function updatePops(dt) {
  for (let i = popList.length - 1; i >= 0; i--) {
    const o = popList[i]; o.t += dt; o.p.y += dt * .9; o.p.x += o.vx * dt;
    const v = o.p.clone().project(camera);
    o.el.style.left = (v.x * .5 + .5) * innerWidth + 'px'; o.el.style.top = (-v.y * .5 + .5) * innerHeight + 'px';
    const k = o.t / 1.1; o.el.style.opacity = k < .7 ? 1 : 1 - (k - .7) / .3;
    o.el.style.transform = `translate(-50%,-50%) scale(${o.t < .12 ? 1.6 - o.t * 5 : 1})`;
    if (k >= 1) { o.el.remove(); popList.splice(i, 1); }
  }
}

// ---------- Sàn ----------
const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 96), new THREE.MeshStandardMaterial({ map: T.floor, roughness: .85, metalness: .15 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const embers = []; // tàn lửa bay lơ lửng làm nền
every(1e9, .08, () => P.add({ p: V(rnd(-12, 12), rnd(0, .5), rnd(-12, 8)), v: V(rnd(-.1, .1), rnd(.2, .6), rnd(-.1, .1)), life: rnd(3, 6), s0: .06, s1: .02, c: [1, .3, .25], a: .6 }));

// ---------- Nhân vật ----------
const hero = new THREE.Group(); hero.position.set(0, 0, 3.4); scene.add(hero);
const HOME = V(0, 0, 3.4);
const models = {}, rigs = {};
const R = () => rigs[HEROES[cur].id];
const A = { to(p, d = .15) { const r = R(); if (r && r.ok) r.to(p, d); return wait(d); }, idle(d = .3) { const r = R(); if (r && r.ok) r.idle(d); }, run(on) { const r = R(); if (r && r.ok) r.run(on); } };
const handPos = () => { const r = R(); return (r && r.ok && r.hand()) || chest(); };
let cur = 0, busy = false;
const loader = new GLTFLoader();
// hộp bao theo hình đã skin (mô hình có xương: hình hiển thị khác hình gốc)
function skinBox(m) { m.updateMatrixWorld(true); m.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); }); return new THREE.Box3().setFromObject(m, true); }
function prepModel(gltf, h, hcolor) {
  const m = gltf.scene;
  const rimU = { uRim: { value: .2 }, uRimC: { value: new THREE.Color(hcolor) } };
  m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; const mt = o.material; if (mt) { mt.envMapIntensity = .7; o.userData.mat = mt;
    // viền sáng fresnel theo màu nhân vật
    mt.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, rimU);
      sh.fragmentShader = 'uniform float uRim;uniform vec3 uRimC;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n{float fr=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.5);totalEmissiveRadiance+=uRimC*fr*uRim;}'); };
    mt.needsUpdate = true; } } });
  const box = skinBox(m), size = box.getSize(V()), c = box.getCenter(V());
  const s = h / size.y; m.scale.setScalar(s); m.userData.sy = s;
  m.position.set(-c.x * s, -box.min.y * s, -c.z * s);
  const wrap = new THREE.Group(); wrap.add(m); wrap.rotation.y = Math.PI; // nhìn về phía hình nộm
  wrap.userData.rim = rimU.uRim;
  return wrap;
}
// lỗi biên dịch shader trên máy thật (ví dụ ANGLE/Direct3D) được ghi lại thay vì chỉ in ra console
const shaderErrs = [];
renderer.debug.onShaderError = (gl, prog, vs, fs) => {
  const log = (gl.getProgramInfoLog(prog) || '') + (gl.getShaderInfoLog(vs) || '') + (gl.getShaderInfoLog(fs) || '');
  shaderErrs.push(log.trim().slice(0, 300)); console.error('THREE shader error', log);
};
// đếm số điểm ảnh nhân vật vẽ ra khi chỉ vẽ mình nó
const probeRT = new THREE.WebGLRenderTarget(96, 96), probeBuf = new Uint8Array(96 * 96 * 4);
function coverage(wrap) {
  const vis = [], bg = scene.background, fog = scene.fog;
  scene.children.forEach((o) => { vis.push(o.visible); o.visible = o === hero; });
  if (!wrap.parent) hero.add(wrap);
  const was = hero.children.map((c) => c.visible); hero.children.forEach((c) => { c.visible = c === wrap; });
  scene.background = null; scene.fog = null;
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  renderer.setClearColor(0, 0); renderer.setRenderTarget(probeRT); renderer.clear(); renderer.render(scene, camera);
  renderer.readRenderTargetPixels(probeRT, 0, 0, 96, 96, probeBuf); renderer.setRenderTarget(null); renderer.setClearColor(cc, ca);
  scene.background = bg; scene.fog = fog;
  scene.children.forEach((o, i) => { o.visible = vis[i]; }); hero.children.forEach((c, i) => { c.visible = was[i]; });
  let n = 0; for (let i = 3; i < probeBuf.length; i += 4) if (probeBuf[i]) n++;
  return n;
}
function swapMats(wrap, make) {
  wrap.traverse((o) => { if (o.isMesh) { const old = o.userData.mat || o.material; o.material = make(old); o.material.needsUpdate = true; o.userData.mat = o.material; } });
}
// các bậc lùi: bỏ viền sáng, rồi vật liệu chuẩn mới, rồi vật liệu không ánh sáng
const STEPS = [
  ['bỏ viền sáng', (w) => swapMats(w, (m) => { const c = m.clone(); c.onBeforeCompile = () => {}; c.customProgramCacheKey = () => 'norim'; return c; })],
  ['vật liệu chuẩn', (w) => swapMats(w, (m) => new THREE.MeshStandardMaterial({ map: m.map || null, color: m.color || 0xffffff, roughness: .8, metalness: 0 }))],
  ['vật liệu Lambert', (w) => swapMats(w, (m) => new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color || 0xffffff }))],
  ['vật liệu cơ bản', (w) => swapMats(w, (m) => new THREE.MeshBasicMaterial({ map: m.map || null, color: m.color || 0xffffff }))],
];
function heal() {
  const fix = [], saveRot = hero.rotation.y, savePos = hero.position.clone();
  hero.position.copy(HOME); hero.rotation.y = 0; hero.updateMatrixWorld(true);
  for (const h of HEROES) {
    const w = models[h.id]; if (!w) continue;
    const inner = w.children[0]; if (inner.userData.sy) inner.scale.setScalar(inner.userData.sy);
    coverage(w); // lần vẽ đầu chỉ để biên dịch và nạp xương
    let n = coverage(w), k = 0;
    while (n === 0 && k < STEPS.length) { STEPS[k][1](w); n = coverage(w); k++; }
    if (k) fix.push(`${h.name}: ${n ? STEPS[k - 1][0] : 'vẫn không thấy'}`);
    w.userData.px = n;
  }
  hero.position.copy(savePos); hero.rotation.y = saveRot;
  if (shaderErrs.length) fix.push('lỗi shader: ' + shaderErrs[0].slice(0, 120));
  window.__heal = { fix, px: Object.fromEntries(HEROES.map((h) => [h.id, models[h.id] && models[h.id].userData.px])), shaderErrs };
  return fix;
}
let rimFlare = 0;
const rimFx = (a) => { rimFlare = Math.max(rimFlare, a); };
function setHero(i, fxOn = true) {
  const changed = cur !== i;
  cur = i; for (const k in models) models[k].visible = false;
  const m = models[HEROES[i].id]; if (m) { m.visible = true; if (!m.parent) hero.add(m); }
  buildAura();
  if (m && fxOn && changed && window.__ready) spawnFx(m);
  document.querySelectorAll('.ch').forEach((b, j) => b.classList.toggle('on', j === i));
  renderSkills();
}
const heroH = () => HEROES[cur].h;
const hcol = () => HEROES[cur].color;
// xuất hiện: cột sáng giáng xuống, người hiện dần từ chân lên
function spawnFx(m) {
  const c = hcol(), p = hero.position.clone();
  beam(p.clone().setY(12), p, .7, c, .6, { grow: 1 }); ring(p, c, .2, 3.2, .6); ring(p, 0xffffff, .2, 1.6, .35);
  burst({ p: p.clone().setY(.2), n: 50, sp: 4, up: 2, life: .7, c: WHITE, c2: hexc(c), spread: .3 });
  light(p.clone().setY(1.2), c, 60, .6); sfx('zap', .5); rimFx(4); shake(.15);
  const inner = m.children[0]; tween(.35, (k) => { inner.scale.y = inner.userData.sy * Math.max(.02, k); }, ease.back);
}
// hào quang lúc đứng yên, mỗi người một kiểu
let aura = null;
function buildAura() {
  if (aura) { scene.remove(aura.grp); aura.grp.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  const id = HEROES[cur].id, c = hcol(), grp = new THREE.Group(); scene.add(grp);
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), addMat(T.sigil, c, { opacity: .35 })); disc.rotation.x = -Math.PI / 2; disc.position.y = .03; grp.add(disc);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), addMat(T.glow, c, { opacity: .3 })); glow.rotation.x = -Math.PI / 2; glow.position.y = .02; grp.add(glow);
  const extra = [];
  if (id === 'nhan') for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(.52, .56, 48), addMat(null, c, { opacity: .7 })); r.rotation.x = -Math.PI / 2; grp.add(r); extra.push(r); }
  if (id === 'khai') for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(.06), addMat(null, c, { opacity: .9 })); grp.add(o); extra.push(o); }
  if (id === 'khenh') for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(.75 + i * .12, .77 + i * .12, 64, 1, 0, 4), addMat(null, c, { opacity: .5 })); r.rotation.x = -Math.PI / 2; r.position.y = .05 + i * .02; grp.add(r); extra.push(r); }
  aura = { grp, disc, glow, extra, id, acc: 0 };
}
function updateAura(dt) {
  if (!aura || !models[aura.id]) return;
  const { grp, disc, glow, extra, id } = aura, hp = hero.position, h = heroH(), c = hexc(hcol());
  const stealth = id === 'ken' && models.ken && models.ken.children[0] && (() => { let o = 1; models.ken.traverse((x) => { if (x.isMesh) o = x.material.opacity; }); return o < .5; })();
  grp.position.set(hp.x, Math.max(0, hp.y * 0), hp.z); grp.visible = hp.y < .5;
  disc.rotation.z += dt * .6; disc.material.opacity = .25 + .1 * Math.sin(gtime * 3) + rimFlare * .08;
  glow.material.opacity = .25 + rimFlare * .1;
  aura.acc += dt; if (aura.acc < .03) return; const st = aura.acc; aura.acc = 0;
  const rate = (n) => Math.random() < n * st;
  if (id === 'khenh') {
    extra.forEach((r, i) => (r.rotation.z += (i % 2 ? -1 : 1) * st * (1 + i)));
    if (rate(14)) P.add({ p: hp.clone().add(V(rnd(-.5, .5), rnd(0, .2), rnd(-.5, .5))), v: V(rnd(-.1, .1), rnd(.8, 1.6), rnd(-.1, .1)), life: 1.4, s0: .07, s1: .02, c: RED, c2: GOLD });
  } else if (id === 'hoang') {
    if (rate(30)) { const a = rnd(0, 6.28), r = rnd(.2, .45); P.add({ p: hp.clone().add(V(Math.cos(a) * r, rnd(0, h * .9), Math.sin(a) * r)), v: V(0, rnd(.8, 1.8), 0), life: .6, s0: .12, s1: .02, c: [1, .75, .3], c2: [1, .15, 0] }); }
    if (rate(4)) S.add({ p: hp.clone().add(V(rnd(-.3, .3), .1, rnd(-.3, .3))), v: V(0, .6, 0), life: 1.2, s0: .3, s1: .8, c: [.25, .12, .08], a: .35 });
  } else if (id === 'nam') {
    if (rate(26)) { const a = gtime * 3 + rnd(-.3, .3), r = .5; P.add({ p: hp.clone().add(V(Math.cos(a) * r, rnd(.3, h * .8), Math.sin(a) * r)), v: V(0, .3, 0), life: .9, s0: .09, s1: .01, c: [1, .2, .3], c2: [.3, 0, .05], sw: 3, cx: hp.x, cz: hp.z }); }
  } else if (id === 'khai') {
    extra.forEach((o, i) => { const a = gtime * 1.4 + i / 6 * 6.28; o.position.set(Math.cos(a) * .7, 1 + Math.sin(gtime * 2 + i) * .25, Math.sin(a) * .7); o.rotation.y += st * 3; });
    if (rate(10)) H.add({ p: hp.clone().add(V(rnd(-.5, .5), rnd(.2, 1), rnd(-.5, .5))), v: V(0, .6, 0), life: 1, s0: .12, s1: .05, c: [1, .85, .4], a: .7 });
  } else if (id === 'nhan') {
    extra.forEach((r, i) => { const k = ((gtime * .45 + i * .5) % 1); r.position.y = k * h; r.material.opacity = .7 * Math.sin(k * Math.PI); });
    if (rate(8)) P.add({ p: hp.clone().add(V(rnd(-.4, .4), rnd(0, h), rnd(-.4, .4))), life: .4, s0: .05, c: [.4, .9, 1] });
  } else if (id === 'ken') {
    if (rate(12)) S.add({ p: hp.clone().add(V(rnd(-.4, .4), .05, rnd(-.4, .4))), v: V(rnd(-.2, .2), .25, rnd(-.2, .2)), life: 1.6, s0: .35, s1: .9, c: [.09, .03, .12], a: .5 });
    if (rate(6)) P.add({ p: hp.clone().add(V(rnd(-.3, .3), rnd(0, .4), rnd(-.3, .3))), v: V(0, .5, 0), life: 1, s0: .05, c: [.75, .3, 1] });
  }
  void stealth;
}
// tụ lực trước khi ra chiêu
async function chargeUp(big) {
  const c = hcol(), cc = hexc(c), p = hero.position.clone();
  rimFx(big ? 5 : 3); sfx('hum', big ? 1 : .5); if (!big) A.to('ready', .15);
  ring(p, c, 2.2, .2, .3, { a: .8 });
  for (let i = 0; i < (big ? 70 : 30); i++) { const a = rnd(0, 6.28), r = rnd(1, 2), y = rnd(0, heroH()); const from = p.clone().add(V(Math.cos(a) * r, y, Math.sin(a) * r)); const to = p.clone().add(V(0, y * .8 + .3, 0)); P.add({ p: from, v: to.sub(from).multiplyScalar(1 / .28), life: .28, s0: .1, s1: .03, c: WHITE, c2: cc }); }
  await wait(.25);
  burst({ p: p.clone().add(V(0, heroH() * .55, 0)), n: big ? 40 : 18, sp: 3, life: .4, c: WHITE, c2: cc, s0: .12 }); ring(p, c, .3, big ? 3 : 1.8, .35);
  light(p.clone().add(V(0, 1.2, 0)), c, big ? 50 : 25, .35);
}
// cảnh cận mặt + băng rôn tên chiêu khi tung chiêu R
let camOverride = null;
async function cutIn(skill) {
  const el = document.getElementById('cutin'), h = HEROES[cur];
  el.querySelector('.who').textContent = h.name; el.querySelector('.what').textContent = skill.n;
  el.style.setProperty('--hc', '#' + new THREE.Color(h.color).getHexString());
  const bb = new THREE.Box3().setFromObject(models[h.id], true), hh = bb.max.y - bb.min.y;
  const face = V((bb.min.x + bb.max.x) / 2, bb.max.y - hh * .09, (bb.min.z + bb.max.z) / 2);
  camOverride = { pos: face.clone().add(V(.85, -.02, -1.5)), tgt: face.clone().add(V(.25, -.05, 0)), fov: 32 };
  rimFx(1); A.to('power', .35); document.body.classList.add('cine'); sfx('whoosh', 1.2); sfx('hum', 1.2);
  every(1.05, .02, () => P.add({ p: hero.position.clone().add(V(rnd(-.6, .6), rnd(0, heroH()), rnd(-.6, .6))), v: V(0, rnd(1, 3), 0), life: .6, s0: .08, c: WHITE, c2: hexc(h.color) }));
  await tween(1.05, (k) => {
    const x = k < .18 ? (1 - ease.out(k / .18)) * 110 : k > .82 ? -ease.in((k - .82) / .18) * 110 : 0;
    el.style.opacity = 1; el.style.transform = `translateX(${x}%)`;
    el.querySelector('.lines').style.backgroundPositionX = (k * 900) + 'px';
  });
  el.style.opacity = 0; camOverride = null; document.body.classList.remove('cine'); rimFx(5); shake(.35, hero.position.clone().add(V(0, 1, 0)));
}
const chest = () => hero.position.clone().add(V(0, heroH() * .7, 0));
// mô hình nhìn về -Z khi rotation.y = 0 (phía hình nộm); quay mặt về điểm p
function faceTo(p) { const d = p.clone().sub(hero.position); if (d.x * d.x + d.z * d.z > 1e-6) hero.rotation.y = Math.atan2(-d.x, -d.z); }
async function moveTo(p, d, e = ease.io, arc = 0, auto = true) {
  const a = hero.position.clone(), horiz = Math.hypot(p.x - a.x, p.z - a.z);
  let mode = null;
  if (auto) { if (arc > .3 || p.y > .5) mode = 'jump'; else if (horiz > .3) mode = d <= .25 ? 'dash' : 'run'; }
  if (mode === 'jump') A.to('jump', Math.min(.15, d * .4)); else if (mode === 'dash') A.to('dash', .06); else if (mode === 'run') A.run(true);
  await tween(d, (k) => { hero.position.lerpVectors(a, p, k); hero.position.y = lerp(a.y, p.y, k) + Math.sin(k * Math.PI) * arc; }, e);
  if (mode === 'run') A.run(false);
  if (mode === 'jump' && p.y < .2) A.to('crouch', .06).then(() => R() && R().idle(.25));
}
async function goHome(d = .35) { faceTo(HOME); await moveTo(HOME.clone(), d, ease.io, .6); hero.rotation.y = 0; }
function ghostOf(color, a = .55, d = .45, scale = 1) {
  const m = models[HEROES[cur].id]; if (!m) return;
  const g = SkeletonUtils.clone(m); const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false });
  g.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
  const holder = new THREE.Group(); holder.position.copy(hero.position); holder.rotation.copy(hero.rotation); holder.add(g); g.scale.multiplyScalar(scale);
  addMesh(holder, d, (k) => { mat.opacity = a * (1 - k); }, () => mat.dispose());
}
function setOpacity(o) {
  const m = models[HEROES[cur].id]; if (!m) return;
  m.traverse((x) => { if (x.isMesh) { x.material.transparent = o < 1; x.material.opacity = o; x.material.depthWrite = o >= 1; x.castShadow = o > .5; } });
}
const fwd = () => V(-Math.sin(hero.rotation.y), 0, -Math.cos(hero.rotation.y));

// ---------- Kỹ năng ----------
const D = () => dummies;
const SK = {
  // ===== P.D.Khénh =====
  async khenh0() {
    A.to('raise', .25); sfx('hum'); sigil(hero.position, 6, 0xff2a3a, 2.4, { spin: .9 }); ring(hero.position, 0xff3a48, .5, 4, .8);
    light(hero.position.clone().add(V(0, 1, 0)), 0xff2030, 40, 2.2);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, p = hero.position.clone().add(V(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4));
      setTimeout(() => {}, 0);
      await wait(.07); beam(p, p.clone().add(V(0, 5, 0)), .12, 0xff3040, 1.4, { grow: 1 });
      burst({ p, n: 20, sp: 1.5, up: 3, life: 1.2, c: RED, c2: GOLD, s0: .12 });
    }
    every(1.6, .04, () => P.add({ p: hero.position.clone().add(V(rnd(-.8, .8), rnd(0, .3), rnd(-.8, .8))), v: V(0, rnd(1.5, 3), 0), life: 1, s0: .15, c: RED, c2: GOLD }));
    for (let i = 0; i < 3; i++) { ghostOf(0xff2030, .5, .5, 1.06); await wait(.25); }
    A.to('power', .2); pop(chest().add(V(0, 1.1, 0)), 'Sĩ khí +30%', 'buff');
    await wait(.6);
  },
  async khenh1() {
    sfx('whoosh'); A.to('windup', .25);
    await tween(.25, (k) => { hero.rotation.y = -k * .6; hero.position.z = HOME.z + k * .3; }, ease.out);
    A.to('slash', .1); sfx('slash'); slash(chest().add(V(0, -.2, -.4)), { r: 1.4, w: .5, len: 3, rot: [0, 0, Math.PI / 2], d: .3 });
    await tween(.12, (k) => { hero.rotation.y = lerp(-.6, .5, k); hero.position.z = HOME.z + .3 - k * .8; });
    // sóng kiếm trăng khuyết bay về trước
    const m = slash(V(0, 1.1, hero.position.z - .8), { r: 2.4, w: .9, len: 2.4, rot: [0, Math.PI / 2, Math.PI / 2], d: .9, move: V(0, 0, -14) });
    const hitSet = new Set();
    every(.9, .02, () => {
      const z = m.position.z;
      burst({ p: V(rnd(-2.4, 2.4), rnd(.2, 2), z), n: 3, sp: 1, life: .4, c: RED, c2: GOLD, s0: .14 });
      for (const d of D()) if (!hitSet.has(d) && z < d.home.z + .2) { hitSet.add(d); hit(d, 860 + (Math.random() * 120 | 0), { dir: V(0, 0, -1), push: 1, crit: d.home.x === 0 }); light(d.center, 0xff3040, 25, .3); }
    });
    shake(.12);
    await wait(.5); await tween(.3, (k) => { hero.rotation.y = lerp(.5, 0, k); hero.position.z = lerp(HOME.z - .5, HOME.z, k); });
  },
  async khenh2() {
    sfx('hum', 1.4);
    const sky = V(0, 4.4, -3.6);
    every(1.2, .03, () => P.add({ p: hero.position.clone().add(V(rnd(-1, 1), 0, rnd(-1, 1))), v: V(0, rnd(2, 5), 0), life: .8, s0: .2, c: RED, c2: [.3, 0, 0] }));
    sigil(hero.position, 4, 0xff2030, 4.2, { spin: 2 }); A.to('raise', .4);
    await moveTo(HOME.clone().add(V(0, 1.4, 0)), .6, ease.out);
    ghostOf(0xff2030, .6, .6, 1.08);
    const s = sigil(V(sky.x, sky.y, sky.z), 8, 0xff2a3a, 3.6, { spin: 0, y: 0 }); s.lookAt(camera.position); s.rotateX(-.5);
    every(3.6, .02, () => { s.rotateZ(.02); });
    beam(chest(), sky, .05, 0xff3040, .6);
    light(sky, 0xff2030, 60, 3.4, 20);
    await wait(.7); A.to('power', .2);
    const pts = [];
    for (let i = 0; i < 10; i++) pts.push(i < 3 ? D()[i].center.setY(0) : V(rnd(-5, 5), 0, rnd(-6, -.5)));
    for (const p of pts.sort(() => Math.random() - .5)) {
      bolt(V(p.x + rnd(-1, 1), sky.y, p.z + rnd(-1, 1)), p, 0xff2030, .35, .045); sfx('zap', .6);
      ring(p, 0xff4050, .2, 1.6, .45); burst({ p: p.clone().setY(.1), n: 22, sp: 5, up: 2, grav: 9, life: .7, c: WHITE, c2: RED, s0: .1 });
      light(p.clone().setY(1), 0xff3040, 40, .25);
      for (const d of D()) if (d.home.distanceTo(p.clone().setY(0)) < 1.3) hit(d, 420 + (Math.random() * 80 | 0), { push: .3 });
      shake(.08); await wait(.12);
    }
    await wait(.25);
    const c = V(0, 0, -3); A.to('slash', .1);
    beam(V(0, sky.y, -3), c, 1.6, 0xff2030, 1.0, { grow: 1 }); beam(V(0, sky.y, -3), c, .5, 0xffffff, .8, { grow: 1, core: false });
    sfx('boom', 1.2); screenFlash('#ff2030', .7, .7); shake(1.1, c.clone().setY(1)); nova(c, 0xff2a3a, 1.1); explode(c.clone().setY(1), 1.4, [1, .15, .2]); light(V(0, 1.5, -3), 0xff3040, 120, .9, 18);
    ring(c, 0xff3040, .5, 9, 1.1); ring(c, 0xffd080, .5, 6, .8);
    burst({ p: c.clone().setY(.3), n: 260, sp: 11, up: 3, grav: 6, life: 1.4, s0: .22, c: WHITE, c2: RED, spread: .4 });
    smoke(c.clone().setY(.3), 30, { c: [.25, .08, .1], sz: 2.2, sp: 3, life: 2 });
    for (const d of D()) hit(d, 2400 + (Math.random() * 300 | 0), { crit: true, push: 1.2, up: 5, dir: d.home.clone().sub(c).add(V(0, 0, .01)) });
    await moveTo(HOME.clone(), .5, ease.in);
    ring(HOME, 0xff3040, .3, 2.5, .4); await wait(.6);
  },
  // ===== Hoàng =====
  async hoang0() {
    const t = D()[1], to = t.home.clone().add(V(0, 0, 1)), from = hero.position.clone();
    A.to('crouch', .18); await tween(.18, (k) => { hero.position.y = -k * .05; }, ease.out); sfx('whoosh', 1.2);
    let last = 0;
    await tween(.2, (k) => {
      hero.position.lerpVectors(from, to, k); hero.position.y = 0;
      if (k - last > .12) { last = k; ghostOf(0xff6a1a, .6, .35); }
      burst({ p: hero.position.clone().add(V(0, .9, 0)), n: 6, sp: 1.2, life: .5, c: [1, .7, .2], c2: [1, .1, 0], s0: .3, jitter: .3 });
    }, ease.in);
    A.to('kick', .06); explode(t.center.add(V(0, 0, .5)), .7, ORANGE); hit(t, 1180, { push: 1.4, crit: true, dir: V(0, 0, -1) }); shake(.25);
    await wait(.12);
    await moveTo(HOME.clone(), .45, ease.out, 1.5);
  },
  async hoang1() {
    const at = V(0, 0, -1);
    hero.rotation.y = Math.PI * 0; sfx('whoosh');
    await moveTo(at.clone().add(V(0, 3, 0)), .45, ease.out);
    ghostOf(0xff8a2a, .5, .5); A.to('kneeUp', .1);
    await tween(.12, (k) => { hero.position.y = lerp(3, 0, k); }, ease.in); A.to('crouch', .05);
    sfx('boom'); shake(.8, at.clone().setY(.5)); screenFlash('#ff7a2a', .45, .35); explode(at.clone().setY(.3), .9, ORANGE); light(at.clone().setY(1), 0xff6a20, 80, .6, 14);
    const tex = crackTex(); const m = own(new THREE.Mesh(new THREE.PlaneGeometry(10, 10), addMat(tex, 0xff7a2a))); m.rotation.x = -Math.PI / 2; m.position.set(at.x, .03, at.z);
    addMesh(m, 2.4, (k) => { m.material.opacity = k < .1 ? k * 10 : 1 - (k - .1) / .9; const s = .5 + .5 * ease.out(Math.min(1, k * 6)); m.scale.set(s, s, s); }, () => tex.dispose());
    ring(at, 0xffa050, .5, 7, .7); ring(at, 0xff4010, .5, 10, 1.1, { a: .7 });
    burst({ p: at.clone().setY(.2), n: 120, sp: 7, up: 6, grav: 14, drag: .5, life: 1.4, s0: .14, c: [.6, .4, .3], c2: [.2, .12, .1] });
    burst({ p: at.clone().setY(.2), n: 90, sp: 9, up: 3, grav: 6, life: .8, s0: .16, c: [1, .8, .3], c2: [1, .2, 0], spread: .3 });
    smoke(at, 26, { c: [.35, .3, .27], sz: 2, sp: 3.5, life: 1.8, up: .4 });
    for (const d of D()) hit(d, 980 + (Math.random() * 150 | 0), { push: .8, up: 6, dir: d.home.clone().sub(at) });
    await wait(.35); await moveTo(HOME.clone(), .5, ease.io, 1.2);
  },
  async hoang2() {
    const c = V(0, 0, -3); sfx('hum', 1.2); A.to('kneeUp', .25); wait(.35).then(() => A.to('crouch', .08)); wait(.7).then(() => A.to('power', .4));
    sigil(c, 7, 0xff5a10, 3.4, { spin: 3 });
    ghostOf(0xff6a1a, .5, .5, 1.05);
    light(c.clone().setY(2), 0xff5a10, 50, 3.2, 14);
    every(3, .012, (k) => {
      const y = rnd(0, 5.5), r = .3 + y * .42 + rnd(0, .3), a = rnd(0, 6.28);
      P.add({ p: V(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r), v: V(0, rnd(1.5, 3), 0), life: rnd(.5, 1), s0: rnd(.2, .45), s1: .05, c: [1, .85, .4], c2: [1, .15, 0], sw: 7, cx: c.x, cz: c.z, pull: .25 });
      if (Math.random() < .25) S.add({ p: V(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r), v: V(0, 2, 0), life: 1.2, s0: .8, s1: 1.8, c: [.2, .1, .08], sw: 5, cx: c.x, cz: c.z, pull: .3, a: .5 });
    });
    every(3, .01, () => { // bụi xoáy dưới chân
      const a = rnd(0, 6.28), r = rnd(2, 4);
      P.add({ p: V(c.x + Math.cos(a) * r, .1, c.z + Math.sin(a) * r), v: V(0, .5, 0), life: .8, s0: .1, c: ORANGE, sw: 4, cx: c.x, cz: c.z, pull: -.8 });
    });
    let acc = 0; sfx('whoosh', 1.5);
    await tween(3, (k) => {
      for (const d of D()) { const dir = c.clone().sub(d.home); dir.y = 0; d.off.lerp(dir.multiplyScalar(.35 * Math.min(1, k * 3)), .1); d.tilt.z = Math.sin(gtime * 9 + d.home.x) * .15; }
      if (k > acc) { acc += .07; const d = D()[(Math.random() * 3) | 0]; hit(d, 120 + (Math.random() * 60 | 0), { push: .05, color: [1, .7, .2] }); if (Math.random() < .3) sfx('whoosh', .4); }
    });
    A.to('kick', .08); explode(c.clone().setY(1.5), 2, ORANGE); sfx('boom', 1.2); shake(1.1, c.clone().setY(1.5)); nova(c, 0xff6a1a, 1.1); screenFlash('#ff8a30', .45, .5);
    beam(c, c.clone().setY(9), 1.4, 0xff6a10, .8, { grow: 1 });
    for (const d of D()) hit(d, 1600 + (Math.random() * 200 | 0), { crit: true, push: 1.2, up: 7, dir: d.home.clone().sub(c).add(V(0, 0, .01)) });
    await wait(.8);
  },
  // ===== N.Q.Nam =====
  async nam0() {
    const t = D()[1]; sfx('whoosh');
    smoke(chest().setY(.8), 24, { c: [.12, .08, .1], sz: 1.4, sp: 1.4, life: 1 }); burst({ p: chest(), n: 30, sp: 3, life: .5, c: RED });
    setOpacity(0); await wait(.25);
    hero.position.copy(t.home.clone().add(V(0, 0, -1.1))); faceTo(t.home);
    smoke(chest().setY(.8), 20, { c: [.12, .08, .1], sz: 1.3, sp: 1.2, life: .9 }); setOpacity(1); ghostOf(0xff2a3a, .7, .3);
    A.to('windup', .08); await wait(.1); sfx('slash'); A.to('slash', .06);
    const q = t.center;
    slash(q, { r: .9, w: .3, len: 2.4, rot: [0, 0, Math.PI / 4], d: .3, color: 0xff3048 }); hit(t, 640, { dir: V(0, 0, 1), push: .4 });
    await wait(.12); sfx('slash'); A.to('slashUp', .06);
    slash(q, { r: .9, w: .3, len: 2.4, rot: [0, 0, -Math.PI / 4 + Math.PI], d: .3, color: 0xff3048 }); hit(t, 1320, { dir: V(0, 0, 1), push: .9, crit: true });
    light(q, 0xff3048, 35, .3); shake(.15);
    await wait(.35);
    smoke(chest().setY(.8), 20, { c: [.12, .08, .1], sz: 1.3, sp: 1.2, life: .9 }); setOpacity(0); await wait(.2);
    hero.position.copy(HOME); hero.rotation.y = 0; smoke(chest().setY(.8), 16, { c: [.12, .08, .1] }); setOpacity(1);
    await wait(.3);
  },
  async nam1() {
    const plan = [[0, -Math.PI / 5], [0, Math.PI * .8], [1, Math.PI / 2.2], [1, -Math.PI / 6], [2, Math.PI * 1.2], [2, Math.PI / 5]];
    for (let i = 0; i < plan.length; i++) {
      const [ti, rz] = plan[i], d = D()[ti], to = d.home.clone().add(V(i % 2 ? .9 : -.9, 0, .9));
      sfx('whoosh', .6); ghostOf(0xff3048, .5, .3);
      faceTo(d.home); await moveTo(to, .1, ease.out); faceTo(d.home);
      A.to(i % 2 ? 'slashUp' : 'slash', .06); sfx('slash'); slash(d.center, { r: 1, w: .32, len: 2.8, rot: [rnd(-.4, .4), rnd(-.6, .6), rz], d: .28 });
      hit(d, 380 + (Math.random() * 90 | 0), { push: .35, crit: i === 5 });
      burst({ p: d.center, n: 16, sp: 6, life: .3, c: WHITE, c2: [1, .3, .2], s0: .08 });
      await wait(.07);
    }
    shake(.15); await goHome(.35);
  },
  async nam2() {
    sfx('hum', 1.2);
    const N = 140, blades = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.1, 0).scale(.5, 2.4, .2), new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), N);
    blades.userData.own = true; blades.frustumCulled = false;
    const st = []; const o3 = new THREE.Object3D();
    for (let i = 0; i < N; i++) st.push({ a: rnd(0, 6.28), r: rnd(.7, 1.6), y: rnd(.3, 2.2), sp: rnd(3, 6), p: V(), v: V(), tgt: D()[i % 3], go: 1.4 + i * .008, hit: false });
    ghostOf(0xff2a3a, .6, .6, 1.08); A.to('wide', .4);
    light(chest(), 0xff2030, 40, 2.6, 12);
    await moveTo(HOME.clone().add(V(0, .6, 0)), .4, ease.out);
    addMesh(blades, 3.2, (k, dt, t) => {
      for (let i = 0; i < N; i++) {
        const s = st[i];
        if (t < s.go) { s.a += s.sp * dt; s.p.set(hero.position.x + Math.cos(s.a) * s.r * Math.min(1, t * 2), hero.position.y + s.y, hero.position.z + Math.sin(s.a) * s.r * Math.min(1, t * 2)); o3.position.copy(s.p); o3.lookAt(s.p.x + Math.cos(s.a + 1.6), s.p.y, s.p.z + Math.sin(s.a + 1.6)); o3.rotateX(Math.PI / 2); }
        else if (!s.hit) {
          const tc = s.tgt.center.add(V(rnd(-.3, .3), rnd(-.4, .4), 0)); const dir = tc.clone().sub(s.p); const dist = dir.length();
          s.v.lerp(dir.normalize().multiplyScalar(22), .2); s.p.addScaledVector(s.v, dt);
          o3.position.copy(s.p); o3.lookAt(s.p.clone().add(s.v)); o3.rotateX(Math.PI / 2);
          if (Math.random() < .5) P.add({ p: s.p.clone(), life: .25, s0: .1, c: RED });
          if (dist < .35) { s.hit = true; burst({ p: s.p, n: 5, sp: 3, life: .25, c: WHITE, c2: RED, s0: .08 }); if (i % 4 === 0) { hit(s.tgt, 90 + (Math.random() * 30 | 0), { push: .1 }); } }
        } else o3.position.set(0, -99, 0);
        o3.updateMatrix(); blades.setMatrixAt(i, o3.matrix);
      }
      blades.instanceMatrix.needsUpdate = true; blades.material.opacity = k > .9 ? (1 - k) * 10 : 1;
    });
    await wait(2.6); A.to('slash', .1); await wait(.1); shake(.9, D()[1].center); sfx('boom', 1); nova(D()[1].home, 0xff2a3a, .9); screenFlash('#ff2a3a', .45, .4);
    for (const d of D()) { hit(d, 1500 + (Math.random() * 200 | 0), { crit: true, push: 1 }); ring(d.home, 0xff2a3a, .2, 2.2, .5); }
    await moveTo(HOME.clone(), .3, ease.in); await wait(.4);
  },
  // ===== T.Q.Khải =====
  async khai0() {
    const at = HOME.clone().add(V(1.6, 0, -.6));
    A.to('radio', .25); pop(chest().add(V(0, .9, 0)), 'Thả tiếp tế!', 'info');
    const crate = new THREE.Group();
    const box = own(new THREE.Mesh(new THREE.BoxGeometry(.7, .55, .7), new THREE.MeshStandardMaterial({ color: 0x2a2b22, roughness: .6, metalness: .3 })));
    const strap = own(new THREE.Mesh(new THREE.BoxGeometry(.72, .1, .72), new THREE.MeshStandardMaterial({ color: 0xd9b26a, metalness: .7, roughness: .3, emissive: 0x553300 })));
    const chute = own(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, 6.29, 0, 1.2), new THREE.MeshStandardMaterial({ color: 0xb01828, side: THREE.DoubleSide, roughness: .8 })));
    chute.position.y = 2; box.castShadow = true; crate.add(box, strap, chute);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(.06), new THREE.MeshBasicMaterial({ color: 0xffd080 })); beacon.position.y = .32; beacon.userData.own = true; crate.add(beacon);
    let landed = false;
    sigil(at, 2.2, 0xffc04a, 2.4, { spin: 1.5 });
    addMesh(crate, 4.4, (k, dt, t) => {
      if (t < 1.6) { const kk = t / 1.6; crate.position.set(at.x + Math.sin(t * 3) * .2 * (1 - kk), lerp(11, .28, ease.out(kk)), at.z); crate.rotation.z = Math.sin(t * 3) * .12 * (1 - kk); }
      else if (!landed) { landed = true; crate.position.y = .28; crate.rotation.z = 0; }
      if (landed) { chute.scale.y = Math.max(.01, chute.scale.y - dt * 2); chute.position.y = 2 * chute.scale.y; chute.material.transparent = true; chute.material.opacity = chute.scale.y; }
      if (k > .9) crate.scale.setScalar((1 - k) * 10);
      beacon.material.color.setHSL(.12, 1, .5 + .5 * Math.sin(t * 12));
    });
    await wait(1.6);
    A.to('power', .25); sfx('chime'); smoke(at, 14, { c: [.4, .37, .3], sz: 1, sp: 1.5, life: 1, up: .2 }); light(at.clone().setY(1), 0x60ff90, 40, 1.6);
    const c = HOME.clone().add(V(.8, 0, -.3));
    ring(c, 0x5aff8a, .5, 4, 1); sigil(c, 6, 0x40ff80, 2.2, { spin: -.8 });
    every(1.8, .035, () => H.add({ p: c.clone().add(V(rnd(-2.2, 2.2), rnd(0, .4), rnd(-2.2, 2.2))), v: V(0, rnd(1, 2), 0), life: 1.2, s0: .35, s1: .2, c: [.4, 1, .55] }));
    every(1.8, .02, () => P.add({ p: c.clone().add(V(rnd(-2.5, 2.5), 0, rnd(-2.5, 2.5))), v: V(0, rnd(1, 3), 0), life: 1, s0: .1, c: [.5, 1, .6], c2: GOLD }));
    for (let i = 0; i < 3; i++) { ghostOf(0x40ff70, .45, .5, 1.04); if (i === 1) pop(chest().add(V(0, 1, 0)), '+350 HP', 'buff'); await wait(.4); }
    await wait(.5);
  },
  async khai1() {
    sfx('hum', 1.3); A.to('guard', .3);
    const c = HOME.clone();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uG: { value: 0 }, uA: { value: 1 }, uHit: { value: V(0, -9, 0) }, uHt: { value: 9 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float uT,uG,uA,uHt;uniform vec3 uHit;varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vW;
        float hexd(vec2 p){vec2 r=vec2(1.,1.732);vec2 h=r*.5;vec2 a=mod(p,r)-h;vec2 b=mod(p-h,r)-h;vec2 g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return max(dot(g,normalize(vec2(1.,1.732))),g.x);}
        void main(){float y=1.-vUv.y; if(y>uG)discard; float d=hexd(vec2(vUv.x*34.,vUv.y*12.));float edge=smoothstep(.40,.5,d);
        float fr=pow(1.-abs(dot(normalize(vN),vV)),2.2);float band=exp(-pow((y-fract(uT*.45))*9.,2.));float front=smoothstep(uG-.08,uG,y);
        float hd=distance(vW,uHit);float rip=exp(-pow((hd-uHt*3.)*3.,2.))*exp(-uHt*2.5)+exp(-hd*3.)*exp(-uHt*6.);
        float a=(edge*.3+fr*.6+band*.25+front*1.2+rip*2.)*uA;vec3 col=mix(vec3(1.,.62,.2),vec3(1.,.95,.75),edge*.5+rip);gl_FragColor=vec4(col*a,a);}`,
    });
    const dome = own(new THREE.Mesh(new THREE.SphereGeometry(2.6, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat)); dome.position.copy(c);
    ring(c, 0xffc04a, .3, 2.8, .6);
    addMesh(dome, 4.2, (k, dt, t) => { mat.uniforms.uT.value = t; mat.uniforms.uG.value = Math.min(1.01, t * 1.6); mat.uniforms.uHt.value += dt; mat.uniforms.uA.value = k > .88 ? (1 - k) / .12 : 1; });
    pop(chest().add(V(0, 1, 0)), 'Khiên 800', 'buff');
    await wait(.8);
    // hình nộm bắn đạn vào khiên
    for (let i = 0; i < 6; i++) {
      const d = D()[i % 3], from = d.center, to = c.clone().add(V(rnd(-1.2, 1.2), rnd(1, 2), 0)).sub(c).normalize().multiplyScalar(2.6).add(c);
      const orb = own(new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3a3a })));
      sfx('shot', .5);
      addMesh(orb, .45, (k) => { orb.position.lerpVectors(from, to, k); P.add({ p: orb.position.clone(), life: .3, s0: .2, c: [1, .3, .2] }); }, () => {
        mat.uniforms.uHit.value.copy(to); mat.uniforms.uHt.value = 0; burst({ p: to, n: 24, sp: 3, life: .4, c: [1, .85, .4], s0: .1 }); light(to, 0xffc04a, 25, .25); sfx('hit', .6);
      });
      await wait(.32);
    }
    await wait(1.2);
  },
  async khai2() {
    A.to('radio', .25); pop(chest().add(V(0, .9, 0)), 'Yêu cầu yểm trợ!', 'info'); sfx('zap', .4);
    // laser chỉ điểm
    const lasers = [];
    for (const d of D()) {
      const m = beam(d.home.clone().add(V(0, 12, 2)), d.home.clone().setY(.02), .015, 0xff1020, 1.8, { core: true });
      lasers.push(m); const s = sigil(d.home, 1.6, 0xff2030, 2.2, { spin: 4 });
    }
    every(1.6, .05, () => { for (const d of D()) P.add({ p: d.home.clone().setY(.1), life: .3, s0: .4, c: [1, .1, .1] }); });
    await wait(1.1); A.to('raise', .2); await wait(.3); A.to('point', .15);
    const targets = [];
    for (let i = 0; i < 9; i++) targets.push(i < 3 ? D()[i].home.clone() : V(rnd(-4.5, 4.5), 0, rnd(-5, -1.5)));
    for (const tg of targets.sort(() => Math.random() - .5)) {
      const start = V(tg.x + rnd(-6, 6), 16, tg.z + 8), mid = V(tg.x, 9, tg.z + 2);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, tg.clone().setY(.2));
      const mis = new THREE.Group();
      const body = own(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .6, 8), new THREE.MeshStandardMaterial({ color: 0x777777, metalness: .8, roughness: .3 })));
      const nose = own(new THREE.Mesh(new THREE.ConeGeometry(.06, .2, 8), new THREE.MeshStandardMaterial({ color: 0xaa2222 }))); nose.position.y = .4; mis.add(body, nose);
      sfx('whoosh', .5);
      addMesh(mis, .75, (k) => {
        const p = curve.getPoint(ease.in(k)), p2 = curve.getPoint(Math.min(1, ease.in(k) + .02));
        mis.position.copy(p); mis.quaternion.setFromUnitVectors(V(0, 1, 0), p2.sub(p).normalize());
        P.add({ p: p.clone(), life: .2, s0: .35, c: [1, .8, .4], c2: [1, .2, 0] });
        S.add({ p: p.clone(), v: V(rnd(-.2, .2), rnd(0, .3), rnd(-.2, .2)), life: 1.6, s0: .3, s1: 1.1, c: [.55, .52, .5], a: .55, drag: 1 });
      }, () => {
        explode(tg.clone().setY(.5), .8, ORANGE); shake(.18); sfx('boom', .6);
        for (const d of D()) if (d.home.distanceTo(tg) < 1.6) hit(d, 700 + (Math.random() * 200 | 0), { push: .6, up: 3, dir: d.home.clone().sub(tg).add(V(0, 0, .01)), crit: d.home.distanceTo(tg) < .1 });
      });
      await wait(.16);
    }
    await wait(1.2);
  },
  // ===== L.H.Nhân =====
  async nhan0() {
    sfx('hum', .8); A.to('raise', .2);
    const c = hero.position.clone();
    const sweep = own(new THREE.Mesh(new THREE.CircleGeometry(12, 48, 0, .6), addMat(null, 0x46e0ff, { opacity: .25 })));
    sweep.rotation.x = -Math.PI / 2; sweep.position.set(c.x, .05, c.z);
    addMesh(sweep, 1.6, (k) => { sweep.rotation.z = k * Math.PI * 4; sweep.material.opacity = .25 * (1 - k); });
    for (let i = 0; i < 3; i++) { ring(c, 0x46e0ff, .3, 13, 1.4, { a: .9 }); await wait(.18); }
    ring(c, 0x46e0ff, 1, 1.6, .6, { y: hero.position.y + heroH() * .6 });
    const marked = [];
    for (const d of D()) {
      const dist = d.home.distanceTo(c); setTimeout(() => {}, 0);
      marked.push(d);
    }
    await wait(.55);
    for (const d of marked) {
      if (d.mark) { scene.remove(d.mark); }
      const mk = new THREE.Mesh(new THREE.OctahedronGeometry(.16).scale(1, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0xff3048, transparent: true, blending: THREE.AdditiveBlending }));
      scene.add(mk); d.mark = mk; d.flash = .6;
      ring(d.home, 0xff3048, .3, 1.5, .5); pop(d.center.add(V(0, .9, 0)), 'Đã đánh dấu', 'info');
      burst({ p: d.center, n: 20, sp: 2, life: .6, c: [.3, .9, 1], s0: .1 });
      const mm = mk; setTimeout(() => { if (d.mark === mm) { scene.remove(mm); mm.geometry.dispose(); mm.material.dispose(); d.mark = null; } }, 9000);
      sfx('hit', .4); await wait(.12);
    }
    await wait(.4);
  },
  async nhan1() {
    const side = V(-6.4, 0, -3);
    ghostOf(0x46e0ff, .5, .4); sfx('whoosh');
    faceTo(side); await moveTo(side, .45, ease.io, .4);
    faceTo(V(10, 0, -3));
    A.to('point', .2);
    const muzzle = () => handPos();
    sfx('hum', .9);
    // tụ lực
    every(.7, .015, () => { const m = muzzle(), off = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(.6, 1.2)); P.add({ p: m.clone().add(off), v: off.multiplyScalar(-1.6), life: .6, s0: .08, s1: .02, c: [.4, .95, 1], c2: WHITE }); });
    ring(muzzle(), 0x46e0ff, .1, .7, .7, { vertical: true, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)) });
    await wait(.75);
    const a = muzzle(), b = V(14, 1.35, -3);
    A.to({ spine: [-12, 18, 0], aM: [[-.1, .35, .93], [0, .5, .87]] }, .04); sfx('shot', 1.3); sfx('zap', .6); shake(.2); screenFlash('#8ff0ff', .25, .2);
    beam(a, b, .14, 0x46e0ff, .55); beam(a, b, .45, 0x2090ff, .35, { core: false });
    light(a, 0x46e0ff, 40, .25); burst({ p: a, n: 30, sp: 5, life: .3, c: WHITE, c2: [.3, .9, 1], dir: V(1, 0, 0) });
    for (let x = a.x; x < 12; x += .4) P.add({ p: V(x, 1.35 + rnd(-.1, .1), -3 + rnd(-.1, .1)), v: V(rnd(-.3, .3), rnd(0, .6), rnd(-.3, .3)), life: rnd(.4, .9), s0: .08, c: [.5, .95, 1] });
    for (const d of D()) {
      const q = V(d.home.x, 1.35, -3);
      ring(q, 0x46e0ff, .2, 1.2, .35, { vertical: true, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)) });
      hit(d, 1400 + (Math.random() * 120 | 0), { dir: V(1, 0, 0), push: .9, crit: true, color: [.5, 1, 1] });
      burst({ p: q, n: 30, sp: 6, life: .4, c: WHITE, c2: [.2, .8, 1], dir: V(1, 0, 0), s0: .1 });
    }
    // vỏ đạn
    burst({ p: hero.position.clone().add(V(.3, 1.4, 0)), n: 1, sp: 2, up: 3, grav: 9, life: 1.2, c: GOLD, s0: .12 });
    await wait(.6); await goHome(.5);
  },
  async nhan2() {
    const drone = new THREE.Group();
    const dm = new THREE.MeshStandardMaterial({ color: 0x1b1c20, metalness: .7, roughness: .35 });
    const body = own(new THREE.Mesh(new THREE.BoxGeometry(.5, .14, .5), dm)); drone.add(body);
    const eye = own(new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0x46e0ff }))); eye.position.set(0, -.08, .2); drone.add(eye);
    const rotors = [];
    for (const [x, z] of [[.36, .36], [-.36, .36], [.36, -.36], [-.36, -.36]]) {
      const arm = own(new THREE.Mesh(new THREE.BoxGeometry(.06, .04, .45), dm)); arm.position.set(x / 2, 0, z / 2); arm.rotation.y = Math.atan2(x, z); drone.add(arm);
      const r = own(new THREE.Mesh(new THREE.CircleGeometry(.2, 20), addMat(null, 0x88ccff, { opacity: .35 }))); r.rotation.x = -Math.PI / 2; r.position.set(x, .06, z); drone.add(r); rotors.push(r);
    }
    A.to('throw', .15); wait(.4).then(() => A.to('point', .25)); drone.position.copy(handPos()); sfx('hum', .8);
    let pos = drone.position, phase = 0, fire = 0;
    const stops = [V(0, 3.2, .4), V(-2.4, 3.1, -1.2), V(2.4, 3.1, -1.2), V(0, 3.4, -1.6)];
    drone.scale.setScalar(1.6);
    addMesh(drone, 6.4, (k, dt, t) => {
      rotors.forEach((r) => (r.rotation.z += dt * 40));
      eye.material.color.setHSL(.53, 1, .5 + .3 * Math.sin(t * 20));
      if (t < 1) pos.lerp(stops[0], .06);
      else if (t < 4.6) {
        const s = stops[1 + (Math.floor((t - 1) / 1.2) % 3)]; pos.lerp(s, .05);
        drone.rotation.z = Math.sin(t * 3) * .1;
        fire += dt; if (fire > .07) { fire = 0;
          const d = D()[(Math.random() * 3) | 0], tc = d.center.add(V(rnd(-.3, .3), rnd(-.4, .3), rnd(-.2, .2))), from = pos.clone().add(V(0, -.12, 0));
          const tr = line(from, tc, 0x8ff0ff, .03); addMesh(tr, .08, (kk) => { tr.material.opacity = 1 - kk; });
          burst({ p: tc, n: 6, sp: 4, life: .25, c: WHITE, c2: [.2, .8, 1], s0: .07 }); sfx('shot', .25);
          if (Math.random() < .45) hit(d, 60 + (Math.random() * 30 | 0), { push: .08, color: [.6, 1, 1] });
          light(from, 0x8ff0ff, 8, .06);
        }
      } else if (t < 5.4) { pos.lerp(V(0, 4.6, -2), .08); drone.rotation.x += dt * 4; P.add({ p: pos.clone(), life: .3, s0: .25, c: [.5, .9, 1] }); }
      else { const kk = Math.min(1, (t - 5.4) / .35); pos.lerpVectors(V(0, 4.6, -2), V(0, 1.1, -3), ease.in(kk)); S.add({ p: pos.clone(), v: V(0, .3, 0), life: 1, s0: .3, s1: .9, c: [.4, .4, .45], a: .5 }); P.add({ p: pos.clone(), life: .2, s0: .4, c: [1, .7, .3] }); }
    }, () => {
      explode(V(0, 1.1, -3), 1.8, [.4, .9, 1]); sfx('boom'); shake(1, V(0, 1.1, -3)); nova(V(0, 0, -3), 0x46e0ff, 1); screenFlash('#9ff3ff', .3, .4);
      for (const d of D()) hit(d, 1700 + (Math.random() * 200 | 0), { crit: true, push: 1, up: 5, dir: d.home.clone().sub(V(0, 0, -3)).add(V(0, 0, .01)) });
    });
    await wait(7);
  },
  // ===== Ken =====
  async ken0() {
    sfx('whoosh', .8); A.to('kneel', .3);
    smoke(chest().setY(.6), 26, { c: [.08, .05, .1], sz: 1.3, sp: 1, life: 1.4, up: .3 });
    every(2.6, .03, () => S.add({ p: hero.position.clone().add(V(rnd(-.5, .5), rnd(0, 1.6), rnd(-.5, .5))), v: V(0, .4, 0), life: 1, s0: .4, s1: .9, c: [.07, .04, .1], a: .4 }));
    ring(hero.position, 0xb04cff, .3, 2.2, .6);
    await tween(.5, (k) => setOpacity(1 - k * .88));
    const eyes = new THREE.Group();
    for (const x of [-.04, .04]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.014), new THREE.MeshBasicMaterial({ color: 0xff3060 })); e.position.set(x, heroH() * .93, .1); e.userData.own = true; eyes.add(e); }
    const ep = own(new THREE.Mesh(new THREE.PlaneGeometry(.5, .25), addMat(T.glow, 0xff2050, { opacity: .6 }))); ep.position.set(0, heroH() * .93, .12); eyes.add(ep);
    eyes.position.copy(hero.position); eyes.rotation.y = hero.rotation.y;
    pop(chest().add(V(0, 1, 0)), 'Ẩn thân', 'info');
    addMesh(eyes, 2.2, (k, dt, t) => { setOpacity(.1 + .05 * Math.sin(t * 9)); });
    await wait(2.2);
    A.to('ready', .3); await tween(.35, (k) => setOpacity(.12 + k * .88)); setOpacity(1);
    ring(hero.position, 0xb04cff, .3, 1.8, .4); ghostOf(0xb04cff, .5, .4);
  },
  async ken1() {
    sfx('whoosh'); A.to('throwWind', .15);
    await tween(.15, (k) => { hero.rotation.y = -k * .5; });
    A.to('throw', .07); await wait(.07);
    const angles = [-.5, -.25, 0, .25, .5], from = handPos();
    angles.forEach((a, i) => {
      const d = D()[[0, 1, 1, 2, 2][i]], tgt = d.center.add(V(rnd(-.15, .15), rnd(-.3, .3), .25));
      const knife = new THREE.Group();
      const blade = own(new THREE.Mesh(new THREE.ConeGeometry(.04, .32, 4), new THREE.MeshStandardMaterial({ color: 0xcfd2d8, metalness: 1, roughness: .2, emissive: 0x401060 })));
      const ringm = own(new THREE.Mesh(new THREE.TorusGeometry(.04, .012, 6, 12), new THREE.MeshStandardMaterial({ color: 0x222222, metalness: .8 }))); ringm.position.y = -.22;
      knife.add(blade, ringm);
      const mid = from.clone().lerp(tgt, .5).add(V(Math.sin(a) * 2.2, .5, 0));
      const curve = new THREE.QuadraticBezierCurve3(from.clone(), mid, tgt);
      let stuck = false;
      addMesh(knife, 1.6, (k, dt, t) => {
        const u = Math.min(1, t / .42);
        if (u < 1) { const p = curve.getPoint(u), p2 = curve.getPoint(Math.min(1, u + .03)); knife.position.copy(p); knife.quaternion.setFromUnitVectors(V(0, 1, 0), p2.sub(p).normalize());
          P.add({ p: p.clone(), life: .35, s0: .14, c: [.75, .3, 1], c2: [1, .1, .3] }); S.add({ p: p.clone(), life: .7, s0: .15, s1: .5, c: [.1, .04, .12], a: .5 }); }
        else if (!stuck) { stuck = true; hit(d, 420 + (Math.random() * 80 | 0), { push: .35, crit: i === 2, color: [.8, .4, 1] }); burst({ p: tgt, n: 14, sp: 3, life: .4, c: [.8, .4, 1], c2: RED, s0: .1 }); light(tgt, 0xb04cff, 20, .2); }
        if (k > .8) knife.scale.setScalar((1 - k) * 5);
      });
    });
    sfx('slash', .8);
    await wait(.6); await tween(.25, (k) => { hero.rotation.y = lerp(-.5, 0, k); });
  },
  async ken2() {
    // vùng thời gian ngưng: tối sân, sương đỏ
    sfx('hum', 1.4);
    const fog0 = scene.fog.color.clone(), bg0 = scene.background.clone();
    await tween(.4, (k) => { hemi.intensity = lerp(baseLights.hemi, .15, k); key.intensity = lerp(baseLights.key, .3, k); rim.intensity = lerp(baseLights.rim, 4, k); scene.fog.color.lerpColors(fog0, new THREE.Color(0x200308), k); scene.background.lerpColors(bg0, new THREE.Color(0x120204), k); });
    ring(hero.position, 0xb04cff, .3, 14, .8);
    const lines = [], pts = [];
    D().forEach((d) => pts.push(d.home, d.home));
    pts.push(D()[1].home);
    for (let i = 0; i < 7; i++) {
      const d = pts[i].clone(), c = d.clone().add(V(0, 1.1, 0));
      const a = rnd(0, Math.PI), dir = V(Math.cos(a), rnd(-.6, .6), Math.sin(a)).normalize();
      ghostOf(0xb04cff, .5, 1.2);
      hero.position.copy(d.clone().add(V(-dir.x * 1.3, 0, -dir.z * 1.3))); faceTo(d); A.to(i % 2 ? 'slashUp' : 'slash', .04);
      const m = line(c.clone().addScaledVector(dir, -2.2), c.clone().addScaledVector(dir, 2.2), 0xff2040, .06);
      m.material.opacity = 0; lines.push(m); scene.add(m);
      tween(.08, (k) => { m.material.opacity = k; });
      sfx('slash', .5); burst({ p: c, n: 10, sp: 2, life: .5, c: WHITE, c2: RED, s0: .07 });
      await wait(.13);
    }
    hero.position.copy(HOME); hero.rotation.y = Math.PI; A.to('sheath', .3); ghostOf(0xb04cff, .6, .5);
    pop(chest().add(V(0, 1, 0)), 'Kết thúc.', 'info');
    await wait(.9);
    hero.rotation.y = 0; A.to('slash', .06);
    sfx('boom', 1.2); sfx('slash', 1.2); screenFlash('#ffffff', .85, .6); shake(1.2, D()[1].center); nova(D()[1].home, 0xb04cff, 1.1);
    for (const m of lines) {
      const p = m.position.clone();
      burst({ p, n: 60, sp: 6, life: .8, c: WHITE, c2: RED, s0: .12, spread: .6 }); light(p, 0xff2040, 50, .5);
      addMesh(m, .4, (k) => { m.material.opacity = 1 - k; m.scale.y = 1 + k * 6; }); scene.remove(m); scene.add(m);
    }
    for (const d of D()) hit(d, 3333, { crit: true, push: 1.4, up: 4 });
    await tween(.6, (k) => { hemi.intensity = lerp(.15, baseLights.hemi, k); key.intensity = lerp(.3, baseLights.key, k); rim.intensity = lerp(4, baseLights.rim, k); scene.fog.color.lerpColors(new THREE.Color(0x200308), fog0, k); scene.background.lerpColors(new THREE.Color(0x120204), bg0, k); });
    await wait(.3);
  },
};
const scorchTex = cvs(256, 256, (g) => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(0,0,0,.95)'); r.addColorStop(.5, 'rgba(10,4,2,.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
const fireMat = new THREE.ShaderMaterial({
  uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(1, .45, .1) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 vN;varying vec3 vV;varying vec3 vP;uniform float uK;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}void main(){vP=position;float n=sin(position.x*9.+uK*20.)*sin(position.y*7.-uK*15.)*sin(position.z*8.+uK*12.);vec3 p=position*(1.+n*.18);vec4 w=modelMatrix*vec4(p,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: 'uniform float uK;uniform vec3 uC;varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){float f=abs(dot(normalize(vN),vV));float core=pow(f,2.);vec3 col=mix(uC,vec3(1.,.95,.8),core);float a=(1.-uK)*(.35+core*.9);gl_FragColor=vec4(col*a*1.5,a);}',
});
// cú kết của chiêu R: vòng xung kích kép, đĩa sáng, cột sáng
function nova(p, color, s = 1) {
  const g = p.clone().setY(0);
  ring(g, color, .3, 11 * s, 1.2); ring(g, 0xffffff, .3, 7 * s, .6); ring(p, color, .2, 5 * s, .5, { vertical: true, quat: camera.quaternion });
  beam(g, g.clone().setY(14), .9 * s, color, .9, { grow: 1 });
  const disc = own(new THREE.Mesh(new THREE.CircleGeometry(1, 48), addMat(T.glow, color))); disc.rotation.x = -Math.PI / 2; disc.position.set(g.x, .06, g.z);
  addMesh(disc, .8, (k) => { disc.scale.setScalar(1 + 9 * s * ease.out(k)); disc.material.opacity = 1 - k; });
  burst({ p: g.clone().setY(.2), n: 160 * s | 0, sp: 14 * s, up: 1, life: 1, s0: .16, c: WHITE, c2: hexc(color), spread: .15, drag: 1.5 });
}
function explode(p, s = 1, c = ORANGE) {
  light(p, 0xff7a30, 90 * s, .7, 12 * s);
  impact(Math.min(1.2, .45 * s), p);
  // quả cầu lửa phồng lên
  const fm = fireMat.clone(); fm.uniforms.uC.value = new THREE.Color(...c);
  const ball = own(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), fm)); ball.position.copy(p);
  addMesh(ball, .55, (k) => { fm.uniforms.uK.value = k; ball.scale.setScalar(.2 + 1.6 * s * ease.out(k)); ball.position.y = p.y + k * .6 * s; });
  // lõi chớp trắng
  const core = own(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addMat(T.glow, 0xffffff))); core.position.copy(p);
  addMesh(core, .25, (k) => { core.quaternion.copy(camera.quaternion); core.scale.setScalar((2 + 6 * k) * s); core.material.opacity = 1 - k; });
  burst({ p, n: 70 * s | 0, sp: 6 * s, life: .7, s0: .4 * s, s1: .1, c: [1, .95, .7], c2: c, drag: 3 });
  burst({ p, n: 50 * s | 0, sp: 11 * s, up: 4, grav: 10, life: 1.3, s0: .08, c: [1, .85, .4], c2: [1, .2, 0], drag: .5 });
  // tia văng dài
  for (let i = 0; i < 10 * s; i++) {
    const dir = V(rnd(-1, 1), rnd(.1, 1.2), rnd(-1, 1)).normalize(), len = rnd(.6, 1.4) * s;
    const m = line(p, p.clone().addScaledVector(dir, len), 0xffc070, .05); const sp = rnd(8, 16) * s;
    addMesh(m, .35, (k, dt) => { m.position.addScaledVector(dir, sp * dt); m.material.opacity = 1 - k; m.scale.x = 1 - k * .7; });
  }
  smoke(p, 22 * s | 0, { c: [.2, .16, .15], sz: 1.8 * s, sp: 2.6 * s, life: 2.2 });
  ring(p.clone().setY(0), 0xff8a40, .3, 4.5 * s, .55); ring(p.clone().setY(0), 0xffe0a0, .2, 2.5 * s, .3);
  burst({ p: p.clone().setY(.1), n: 30 * s | 0, sp: 5 * s, up: .3, life: .9, s0: .5 * s, c: [.5, .4, .35], c2: [.15, .12, .1], drag: 2.5, spread: .1, pool: S, a: .6 });
  // vết cháy sém trên sàn
  const sc = own(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, depthWrite: false, opacity: .8 })));
  sc.rotation.x = -Math.PI / 2; sc.position.set(p.x, .025, p.z); sc.scale.setScalar(2.6 * s);
  addMesh(sc, 5, (k) => { sc.material.opacity = .8 * (1 - k); });
  // nổ dây chuyền nhỏ
  if (s >= .7) for (let i = 0; i < 3; i++) wait(.09 + i * .09).then(() => {
    const q = p.clone().add(V(rnd(-1, 1) * s, rnd(0, .8) * s, rnd(-1, 1) * s));
    burst({ p: q, n: 25, sp: 4 * s, life: .45, s0: .3 * s, c: [1, .9, .6], c2: c, drag: 3 }); light(q, 0xff8a40, 30 * s, .25); sfx('shot', .4);
  });
}

// ---------- Giao diện ----------
const roster = $('#roster'), skillsEl = $('#skills'), desc = $('#desc');
roster.innerHTML = HEROES.map((h, i) => `<button class="ch" data-i="${i}"><i>${i + 1}</i><span class="nm">${h.name}</span><small>${h.role}${h.code ? ' · ' + h.code : ''}</small></button>`).join('');
roster.addEventListener('click', (e) => { const b = e.target.closest('.ch'); if (b && !busy) setHero(+b.dataset.i); });
const cds = {};
function renderSkills() {
  const h = HEROES[cur];
  skillsEl.innerHTML = h.skills.map((s, i) => `<button class="sk${s.ult ? ' ult' : ''}" data-i="${i}"><kbd>${s.k}</kbd><b>${s.n}</b><small>Hồi chiêu ${s.cd}s</small><span class="cd"></span></button>`).join('');
  showDesc(0);
}
function showDesc(i) { const s = HEROES[cur].skills[i]; desc.innerHTML = ''; const b = document.createElement('b'); b.textContent = `${HEROES[cur].name} · ${s.k} · ${s.n}`; const sp = document.createElement('span'); sp.textContent = s.d; desc.append(b, sp); }
skillsEl.addEventListener('pointerover', (e) => { const b = e.target.closest('.sk'); if (b) showDesc(+b.dataset.i); });
skillsEl.addEventListener('click', (e) => { const b = e.target.closest('.sk'); if (b) cast(+b.dataset.i); });
async function cast(i) {
  const h = HEROES[cur], s = h.skills[i], id = h.id + i;
  if (busy || (cds[id] || 0) > gtime) return false;
  ac(); if (AC && AC.state === 'suspended') AC.resume();
  busy = true; showDesc(i); window.__casts = (window.__casts || 0) + 1;
  try { if (s.ult) await cutIn(s); await chargeUp(!!s.ult); await SK[id](); } catch (err) { console.error(err); }
  setOpacity(1); A.run(false);
  // về chỗ đứng mượt (không nhảy cóc), rồi xoay mặt về phía hình nộm
  try {
    const dist = Math.hypot(hero.position.x - HOME.x, hero.position.z - HOME.z);
    if (dist > .05 || Math.abs(hero.position.y) > .05) { faceTo(HOME); await moveTo(HOME.clone(), Math.min(.55, .2 + dist * .08), ease.io, dist > 2.5 ? .5 : 0); }
    let r0 = hero.rotation.y % (Math.PI * 2); if (r0 > Math.PI) r0 -= Math.PI * 2; if (r0 < -Math.PI) r0 += Math.PI * 2;
    if (Math.abs(r0) > .02) await tween(.22, (k) => { hero.rotation.y = lerp(r0, 0, k); }, ease.io);
  } catch (err) { console.error(err); }
  hero.position.copy(HOME); hero.rotation.set(0, 0, 0); A.idle(.35);
  cds[id] = gtime + s.cd; busy = false; return true;
}
function updateCd() {
  const h = HEROES[cur];
  skillsEl.querySelectorAll('.sk').forEach((b, i) => { const id = h.id + i, s = h.skills[i], left = Math.max(0, (cds[id] || 0) - gtime); b.querySelector('.cd').style.transform = `scaleX(${busy ? 1 : left / s.cd})`; });
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const n = +e.key; if (n >= 1 && n <= 6 && !busy) setHero(n - 1);
  const k = e.key.toUpperCase(); const idx = ['Q', 'W', 'R'].indexOf(k); if (idx >= 0) cast(idx);
  if (k === 'E') cast(2);
});
let autoOn = false;
$('#auto').addEventListener('click', async () => {
  autoOn = !autoOn; $('#auto').classList.toggle('on', autoOn); $('#auto').textContent = autoOn ? 'Dừng trình diễn' : 'Trình diễn tất cả';
  ac();
  while (autoOn) {
    for (let h = 0; h < HEROES.length && autoOn; h++) {
      while (busy) await wait(.1);
      setHero(h); await wait(.6);
      for (let i = 0; i < 3 && autoOn; i++) { const id = HEROES[h].id + i; cds[id] = 0; await cast(i); await wait(.7); }
    }
  }
});
$('#snd').addEventListener('click', () => { sndOn = !sndOn; $('#snd').textContent = 'Âm thanh: ' + (sndOn ? 'bật' : 'tắt'); });

// ---------- Camera ----------
const cam = { yaw: 1.0, pitch: .32, r: 12, tgt: V(0, .4, .2) };
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!drag) return; cam.yaw -= (e.clientX - drag.x) * .005; cam.pitch = Math.min(1.2, Math.max(.05, cam.pitch + (e.clientY - drag.y) * .004)); drag = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', () => (drag = null));
canvas.addEventListener('wheel', (e) => { cam.r = Math.min(22, Math.max(5, cam.r * (1 + Math.sign(e.deltaY) * .08))); e.preventDefault(); }, { passive: false });
function placeCam() {
  const t = cam.tgt;
  camera.position.set(t.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.r, t.y + Math.sin(cam.pitch) * cam.r, t.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.r);
  camera.lookAt(t);
  if (camOverride) { camera.position.copy(camOverride.pos); camera.lookAt(camOverride.tgt); camera.fov = camOverride.fov; camera.updateProjectionMatrix(); }
  if (shakeA > .001) { camera.position.add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(shakeA * .5)); }
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h;
  cam.r = w / h < .8 ? 21 : w < 700 ? 16 : 12; camera.updateProjectionMatrix();
  const sc = h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  [P, S, H].forEach((p) => (p.mat.uniforms.uScale.value = sc));
}
addEventListener('resize', resize); resize();
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const d = document.getElementById('diag'); if (d) d.insertAdjacentHTML('beforeend', '<div style="color:#ff6b6b;font-size:13px">Card đồ hoạ bị quá tải (mất ngữ cảnh WebGL). Hãy tải lại trang.</div>'); });

// ---------- Vòng lặp ----------
const clock = new THREE.Clock();
let slowT = 0, fastT = 0;
function adapt(real) { // giữ khung hình: chậm hơn ~40 hình/giây trong 1,5 giây thì giảm độ phân giải
  if (real > 1 / 40) { slowT += real; fastT = 0; } else { fastT += real; slowT = Math.max(0, slowT - real * .5); }
  if (slowT > 1.5 && pr > .55) { pr = Math.max(.55, pr * .8); renderer.setPixelRatio(pr); composer.setPixelRatio(pr); resize(); slowT = 0; if (pr < .8) { key.castShadow = false; } }
}
function frame(fixed) {
  const step = typeof fixed === 'number';
  const real = step ? fixed : clock.getDelta();
  if (!step && !window.__manual && window.__ready && !document.hidden) adapt(real);
  const rdt = step ? fixed : Math.min(real, 1 / 20); rtime += rdt;
  const dt = rdt * (rtime < stopUntil ? .04 : timeScale);
  gtime += dt;
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].t <= gtime) { const t = timers[i]; timers.splice(i, 1); t.r(); }
  { const run = fx; fx = []; const keep = run.filter((f) => f.update(dt) !== false); fx = keep.concat(fx); }
  for (const f of flashes) { f.t += dt; f.l.intensity = f.t < f.d ? f.i * (1 - f.t / f.d) ** 2 : 0; }
  updateAura(dt);
  { const r = R(); if (r && r.ok) r.update(dt); }
  rimFlare *= Math.exp(-dt * 3);
  for (const k in models) if (models[k].userData.rim) models[k].userData.rim.value = .2 + .1 * Math.sin(gtime * 2.5) + rimFlare;
  P.update(dt); S.update(dt); H.update(dt);
  updateDummies(dt); updatePops(rdt); updateCd();
  shakeA *= Math.exp(-rdt * 6);
  fovKick *= Math.exp(-rdt * 7); camera.fov = 42 - fovKick; camera.updateProjectionMatrix();
  bloomBoost *= Math.exp(-rdt * 4); bloom.strength = .6 + bloomBoost;
  caAmt *= Math.exp(-rdt * 5); punch.uniforms.uAmt.value = caAmt;
  if (punch.uniforms.uWave.value > 0) { punch.uniforms.uWave.value += rdt * 1.6; if (punch.uniforms.uWave.value > 1) punch.uniforms.uWave.value = 0; }
  placeCam();
  composer.render();
  if (!step && !window.__manual) requestAnimationFrame(() => frame()); // rAF truyền mốc thời gian (số): không được coi là bước tay
}

// ---------- Tải mô hình ----------
const lbar = $('#bar1'), lt = $('#lt');
const prog = {};
// mô hình lưu dạng tài sản của trang (Artifact); chạy ở máy khác thì đọc ./models/
const BLOB = { khenh: '/_blob/771dc0ce1e636ccf785c4d6f2371d507', hoang: '/_blob/192d8bce8abb731c6245646eb2fa9b81', nam: '/_blob/559fec4781f477e4796f3deb1e17ebf4', khai: '/_blob/3846f0827052d41d2237f3fab025664b', nhan: '/_blob/76487052025f3e451a332c1023c14a64', ken: '/_blob/2910a66c2dcd749bc632ba824ec25539' };
const errs = [];
const total = () => Object.values(prog).reduce((a, b) => a + b, 0) / HEROES.length;
Promise.all(HEROES.map((h) => new Promise((res) => {
  const urls = [`./models/${h.id}.glb`, BLOB[h.id]]; // trên web game: ./models; trong Artifact: tài sản /_blob
  const tryLoad = (j) => loader.load(urls[j], (g) => { models[h.id] = prepModel(g, h.h, h.color); rigs[h.id] = new Rig(g.scene, { free: h.free, main: h.main, lim: LIMS[h.id] }); prog[h.id] = 1; lbar.style.width = total() * 100 + '%'; lt.textContent = `Đã tải ${h.name}`; res(); },
    (e) => { if (e.total) { prog[h.id] = e.loaded / e.total; lbar.style.width = total() * 100 + '%'; } },
    (err) => { errs.push(`${h.name} (${urls[j]}): ${err && err.message ? err.message : err}`); console.error(err);
      if (j + 1 < urls.length) tryLoad(j + 1); else { prog[h.id] = 1; lt.textContent = `Không tải được ${h.name}`; res(); } });
  tryLoad(0);
}))).then(() => {
  setHero(0);
  // bảng chẩn đoán nhỏ góc dưới trái: card đồ hoạ, số mô hình tải được, khung hình/giây, lỗi nếu có
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const ok = Object.keys(models).length, soft = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
  const box = document.createElement('div'); box.id = 'diag';
  box.style.cssText = 'position:fixed;left:12px;bottom:8px;z-index:6;font:11px/1.4 system-ui;color:#c9a;opacity:.75;max-width:22vw;pointer-events:none';
  document.body.appendChild(box);
  const warn = [];
  if (ok < HEROES.length) warn.push(`Chỉ tải được ${ok}/${HEROES.length} nhân vật. ${errs.slice(0, 3).join(' | ')}`);
  if (soft) warn.push('Trình duyệt đang vẽ bằng CPU (chưa bật tăng tốc phần cứng) nên sẽ rất giật: vào chrome://settings/system bật "Dùng tính năng tăng tốc đồ hoạ khi có", rồi khởi động lại Chrome.');
  let fps = 60, last = performance.now(), cnt = 0, drawn = '';
  (function tick() { cnt++; const now = performance.now(); if (now - last > 1000) { fps = Math.round(cnt * 1000 / (now - last)); cnt = 0; last = now;
    box.innerHTML = `GPU: ${gpu} · ${ok}/${HEROES.length} nhân vật · ${fps} hình/giây · độ nét ${pr.toFixed(2)}${drawn}` + warn.map((w) => `<div style="color:#ff6b6b;font-size:13px;opacity:1">${w}</div>`).join(''); }
    requestAnimationFrame(tick); })();
  // tự kiểm tra: vẽ riêng từng nhân vật vào ảnh nhỏ, nếu không ra điểm ảnh nào thì đổi vật liệu đơn giản hơn
  setTimeout(() => { const fix = heal(); const px = window.__heal.px, n = Object.values(px).filter((v) => v > 0).length;
    drawn = ` · vẽ được ${n}/${HEROES.length}`;
    if (fix.length) { warn.push('Đã tự sửa hiển thị: ' + fix.join(', ')); box.style.opacity = 1; } }, 900);
  if (warn.length) box.style.opacity = 1;
  $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 700);
  window.__ready = true;
});
setHero(0);
frame();
window.__frame = frame;
window.__dbg = { cam, A, R, hero, heal, models };
window.__skill = { cast, setHero, get busy() { return busy; }, get t() { return gtime; } };
