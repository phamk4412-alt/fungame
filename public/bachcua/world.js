// Dựng thế giới 3D của con đèo: bầu trời, địa hình, mặt đường, lan can, biển báo, cây, mây, biển, mưa, tia lửa.
import * as THREE from 'three';
import { rng } from './noise.js';
import { STEP } from './track.js';

const DEG = Math.PI / 180;

/** Bảng màu và ánh sáng theo thời điểm trong ngày. */
export const TIMES = {
  sang: {
    top: 0x4f8fd6, hor: 0xe3eef5, sunDir: [0.35, 0.75, 0.55], sun: 0xfff4e2, sunI: 2.6, hemiSky: 0xcfe3ff, hemiGround: 0x5d6b45, hemiI: 1.0,
    fog: 0xd2e2ee, fogD: 0.00085, grass: 0x557f37, grass2: 0x86a04a, rock: 0x8a857a, exposure: 1.0, clouds: true,
  },
  chieu: {
    top: 0x4a7fc9, hor: 0xf1dcb6, sunDir: [-0.55, 0.45, 0.35], sun: 0xffe2b0, sunI: 2.5, hemiSky: 0xd8e2f5, hemiGround: 0x5a5a3a, hemiI: 0.85,
    fog: 0xd9d4c4, fogD: 0.0008, grass: 0x4c6a33, grass2: 0x7a8a40, rock: 0x857b6c, exposure: 1.0, clouds: false,
  },
  hoanghon: {
    top: 0x2a3768, hor: 0xff9a55, sunDir: [-0.85, 0.16, 0.2], sun: 0xffb27a, sunI: 3.2, hemiSky: 0xa0a8d8, hemiGround: 0x6a5a45, hemiI: 1.05,
    fog: 0xc98a72, fogD: 0.0007, grass: 0x6a7a3a, grass2: 0x9a8a4a, rock: 0x8a6e5a, exposure: 1.05, clouds: false, sea: true,
  },
  dem: {
    top: 0x050912, hor: 0x1c2638, sunDir: [-0.3, 0.6, -0.5], sun: 0x9ab0e0, sunI: 0.45, hemiSky: 0x3a4a6a, hemiGround: 0x12161c, hemiI: 0.45,
    fog: 0x121a26, fogD: 0.0035, grass: 0x2b3a28, grass2: 0x3a4630, rock: 0x4a4a4a, exposure: 1.15, clouds: false, night: true,
  },
};

function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

function asphalt(wet) {
  return canvasTex(256, 1024, (g, w, h) => {
    g.fillStyle = wet ? '#2a2c30' : '#47484a';
    g.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let i = 0; i < 26000; i++) {
      const v = 40 + r() * 70 | 0;
      g.fillStyle = `rgba(${v},${v},${v + 4},${0.25 + r() * 0.4})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // vệt bánh xe sẫm
    for (const x of [0.28, 0.72]) {
      const gr = g.createLinearGradient(w * (x - 0.1), 0, w * (x + 0.1), 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(w * (x - 0.1), 0, w * 0.2, h);
    }
    // vá đường
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(20,20,22,${0.2 + r() * 0.2})`;
      g.fillRect(r() * w * 0.8, r() * h, 20 + r() * 60, 30 + r() * 120);
    }
    g.fillStyle = '#eeeeea';
    g.fillRect(8, 0, 7, h); g.fillRect(w - 15, 0, 7, h);
    g.fillStyle = '#e8e4d8';
    g.fillRect(w / 2 - 4, 0, 8, h * 0.4);
  }, true);
}

function gravel() {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#7a6d58'; g.fillRect(0, 0, w, h);
    const r = rng(8);
    for (let i = 0; i < 6000; i++) {
      const v = 70 + r() * 90 | 0;
      g.fillStyle = `rgba(${v},${v * 0.9 | 0},${v * 0.75 | 0},0.6)`;
      g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
  }, true);
}

function chevronTex(dir) {
  return canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = '#f2c200'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#111';
    g.beginPath();
    const s = dir > 0 ? 1 : -1, cx = w / 2;
    g.moveTo(cx - 22 * s, 14); g.lineTo(cx + 18 * s, h / 2); g.lineTo(cx - 22 * s, h - 14);
    g.lineTo(cx - 6 * s, h - 14); g.lineTo(cx + 34 * s, h / 2); g.lineTo(cx - 6 * s, 14);
    g.closePath(); g.fill();
  });
}

function warnTex(corner) {
  return canvasTex(256, 300, (g, w) => {
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w - 8, 220); g.lineTo(8, 220); g.closePath(); g.fill();
    g.lineWidth = 18; g.strokeStyle = '#d0141a'; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = '#f3d400';
    g.beginPath(); g.moveTo(w / 2, 40); g.lineTo(w - 38, 204); g.lineTo(38, 204); g.closePath(); g.fill();
    g.strokeStyle = '#111'; g.lineWidth = 14; g.lineCap = 'round';
    const s = corner.sign > 0 ? -1 : 1; // cua trái vẽ mũi tên trái
    g.beginPath();
    if (corner.deg > 140) {
      g.moveTo(w / 2 - 22 * s, 192); g.lineTo(w / 2 - 22 * s, 120);
      g.arc(w / 2, 120, 22, Math.PI, 0, s < 0);
      g.lineTo(w / 2 + 22 * s, 150);
    } else {
      g.moveTo(w / 2 - 10 * s, 192); g.lineTo(w / 2 - 10 * s, 140);
      g.quadraticCurveTo(w / 2 - 10 * s, 100, w / 2 + 26 * s, 92);
    }
    g.stroke();
    g.fillStyle = '#fff'; g.fillRect(40, 232, w - 80, 62);
    g.strokeStyle = '#d0141a'; g.lineWidth = 6; g.strokeRect(40, 232, w - 80, 62);
    g.fillStyle = '#111'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center';
    g.fillText(corner.adv + ' km/h', w / 2, 280);
  });
}

function textTex(text, bg, fg, w = 512, h = 128, font = 'bold 72px sans-serif') {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

function softTex() {
  return canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

/** Hệ hạt nhỏ: tia lửa, bụi, khói lốp. */
class Particles {
  constructor(scene, n, size, additive) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.base = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = g;
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({
      size, vertexColors: true, transparent: true, depthWrite: false, map: softTex(),
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: additive ? 1 : 0.55,
    }));
    this.pts.frustumCulled = false;
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -1e5;
    scene.add(this.pts);
    this.gravity = additive ? -9.8 : 0.6;
    this.drag = additive ? 0.5 : 2.2;
  }
  spawn(p, v, life, c) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.life[i] = this.max[i] = life;
    this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b;
  }
  update(dt) {
    const k = Math.exp(-this.drag * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -1e5; continue; }
      this.vel[j] *= k; this.vel[j + 1] = this.vel[j + 1] * k + this.gravity * dt; this.vel[j + 2] *= k;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = this.life[i] / this.max[i];
      this.col[j] = this.base[j] * f; this.col[j + 1] = this.base[j + 1] * f; this.col[j + 2] = this.base[j + 2] * f;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

/**
 * Thế giới của một con đèo.
 * @param {THREE.Scene} scene
 * @param {Track} track
 * @param {object} q chất lượng { trees, shadow, terrainStep }
 */
export class World {
  constructor(scene, track, q = {}) {
    this.scene = scene;
    this.track = track;
    this.T = TIMES[track.spec.time] || TIMES.sang;
    this.q = { trees: 2600, terrainStep: 5, ...q };
    this.group = new THREE.Group();
    scene.add(this.group);
    this._sky();
    this._lights();
    this._terrain();
    this._road();
    this._rails();
    this._signs();
    this._trees();
    if (this.T.clouds) this._clouds();
    if (track.spec.terrain.sea) this._sea();
    if (track.spec.wet) this._rain();
    this.sparks = new Particles(scene, 600, 0.12, true);
    this.dust = new Particles(scene, 500, 1.1, false);
  }

  _sky() {
    const T = this.T;
    const sunDir = new THREE.Vector3(...T.sunDir).normalize();
    this.sunDir = sunDir;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(T.top) }, hor: { value: new THREE.Color(T.hor) }, sun: { value: sunDir }, sunC: { value: new THREE.Color(T.sun) }, night: { value: T.night ? 1 : 0 } },
      vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top, hor, sunC; uniform vec3 sun; uniform float night; varying vec3 vd;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
        void main(){
          float y = max(vd.y, 0.0);
          vec3 c = mix(hor, top, pow(y, 0.55));
          if (vd.y < 0.0) c = hor * 0.92;
          float d = max(dot(vd, sun), 0.0);
          c += sunC * (pow(d, 900.0) * (night > 0.5 ? 1.2 : 6.0) + pow(d, 12.0) * (night > 0.5 ? 0.05 : 0.35));
          if (night > 0.5) { vec3 q = floor(vd * 380.0); float s = h(q); c += vec3(step(0.9975, s) * (0.5 + 0.5 * h(q + 1.0))) * smoothstep(0.02, 0.25, vd.y); }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), mat);
    this.sky.frustumCulled = false;
    this.group.add(this.sky);
    this.scene.fog = new THREE.FogExp2(T.fog, T.fogD);
    this.scene.background = new THREE.Color(T.fog);
  }

  _lights() {
    const T = this.T;
    this.hemi = new THREE.HemisphereLight(T.hemiSky, T.hemiGround, T.hemiI);
    this.group.add(this.hemi);
    const sun = new THREE.DirectionalLight(T.sun, T.sunI);
    sun.castShadow = this.q.shadow !== false;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 400;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    this.sun = sun;
    this.group.add(sun, sun.target);
  }

  /** Cho bóng nắng chạy theo người chơi. */
  follow(p) {
    const d = this.sunDir;
    this.sun.position.set(p.x + d.x * 150, p.y + d.y * 150, p.z + d.z * 150);
    this.sun.target.position.set(p.x, p.y, p.z);
    this.sky.position.set(p.x, 0, p.z);
    if (this.seaMesh) this.seaMesh.position.set(p.x, 0, p.z);
    if (this.rain) this._rainFollow(p);
  }

  _terrain() {
    const t = this.track, T = this.T, b = t.bounds;
    const M = 320, st = this.q.terrainStep;
    const x0 = Math.floor((b.x0 - M) / st) * st, z0 = Math.floor((b.z0 - M) / st) * st;
    const nx = Math.ceil((b.x1 + M - x0) / st) + 1, nz = Math.ceil((b.z1 + M - z0) / st) + 1;
    this.near = { x0, z0, x1: x0 + (nx - 1) * st, z1: z0 + (nz - 1) * st };
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
    const H = new Float32Array(nx * nz), D = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * st, z = z0 + j * st, k = j * nx + i;
      H[k] = t.groundAt(x, z); D[k] = t.lastD;
      pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z;
    }
    this.grid = { x0, z0, nx, nz, st, H, D };
    const g1 = new THREE.Color(T.grass), g2 = new THREE.Color(T.grass2), rock = new THREE.Color(T.rock);
    const dirt = new THREE.Color(0x8b7657), sand = new THREE.Color(0xd8c49a), tmp = new THREE.Color();
    const r = rng(11);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const hx = H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)];
      const hz = H[Math.min(nz - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i];
      const slope = Math.hypot(hx, hz) / (2 * st);
      tmp.copy(g1).lerp(g2, (Math.sin(pos[k * 3] * 0.013) * Math.cos(pos[k * 3 + 2] * 0.011) * 0.5 + 0.5) * 0.7 + r() * 0.3);
      tmp.lerp(rock, Math.min(1, Math.max(0, (slope - 0.55) * 2.2)));
      const d = D[k], edge = t.half + t.shoulder;
      if (d < edge + 3) tmp.lerp(dirt, 0.85);
      else if (d < edge + 10) tmp.lerp(dirt, 0.35 * (1 - (d - edge - 3) / 7));
      if (t.spec.terrain.sea && H[k] < 3.5) tmp.lerp(sand, 0.85);
      const v = 0.9 + r() * 0.18;
      col[k * 3] = tmp.r * v; col[k * 3 + 1] = tmp.g * v; col[k * 3 + 2] = tmp.b * v;
    }
    const idx = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b2 = a + 1, c = a + nx, d = c + 1;
      idx.push(a, c, b2, b2, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // vùng núi xa: địa hình tự nhiên thưa, khoét lỗ chỗ lưới gần
    const fs = 60, R = 6000;
    const fx0 = Math.floor((b.x0 - R) / fs) * fs, fz0 = Math.floor((b.z0 - R) / fs) * fs;
    const fnx = Math.ceil((b.x1 + R - fx0) / fs) + 1, fnz = Math.ceil((b.z1 + R - fz0) / fs) + 1;
    const fp = new Float32Array(fnx * fnz * 3), fc = new Float32Array(fnx * fnz * 3);
    const nat = t.natural;
    for (let j = 0; j < fnz; j++) for (let i = 0; i < fnx; i++) {
      const x = fx0 + i * fs, z = fz0 + j * fs, k = j * fnx + i;
      const dEdge = Math.max(0, Math.max(b.x0 - x, x - b.x1, b.z0 - z, z - b.z1));
      let y = nat(x, z);
      // núi xa cao dần để khép chân trời
      y += Math.max(0, dEdge - 900) * (t.spec.terrain.sea ? 0 : 0.12);
      if (t.spec.terrain.sea) y = Math.min(y, nat(x, z));
      fp[k * 3] = x; fp[k * 3 + 1] = y - 1.5; fp[k * 3 + 2] = z;
      tmp.copy(g1).lerp(rock, 0.25 + Math.min(0.5, dEdge / 6000));
      if (t.spec.terrain.sea && y < 3.5) tmp.lerp(sand, 0.8);
      fc[k * 3] = tmp.r; fc[k * 3 + 1] = tmp.g; fc[k * 3 + 2] = tmp.b;
    }
    const n = this.near, fi = [];
    for (let j = 0; j < fnz - 1; j++) for (let i = 0; i < fnx - 1; i++) {
      const xa = fx0 + i * fs, za = fz0 + j * fs;
      if (xa >= n.x0 + 5 && xa + fs <= n.x1 - 5 && za >= n.z0 + 5 && za + fs <= n.z1 - 5) continue;
      const a = j * fnx + i, b2 = a + 1, c = a + fnx, d = c + 1;
      fi.push(a, c, b2, b2, c, d);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    fg.setIndex(fi);
    fg.computeVertexNormals();
    const far = new THREE.Mesh(fg, m);
    far.receiveShadow = false;
    this.group.add(far);
  }

  /** Độ cao mặt đất đã dựng (nội suy lưới, dùng để đặt cây, đá). */
  heightAt(x, z) {
    const g = this.grid;
    const fx = (x - g.x0) / g.st, fz = (z - g.z0) / g.st;
    const i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) return this.track.natural(x, z);
    const tx = fx - i, tz = fz - j, k = j * g.nx + i;
    const a = g.H[k], b = g.H[k + 1], c = g.H[k + g.nx], d = g.H[k + g.nx + 1];
    return a * (1 - tx) * (1 - tz) + b * tx * (1 - tz) + c * (1 - tx) * tz + d * tx * tz;
  }

  /** Ruy băng chạy dọc đường giữa hai độ lệch ngang a, b. */
  _ribbon(a, b, ya, yb, mat, vScale, every = 1) {
    const t = this.track, n = t.n;
    const pos = [], uv = [], idx = [];
    let row = 0;
    for (let i = 0; i < n; i += every) {
      const h = t.hs[i], rx = -Math.cos(h), rz = Math.sin(h), y = t.ys[i];
      pos.push(t.xs[i] + rx * a, y + ya, t.zs[i] + rz * a, t.xs[i] + rx * b, y + yb, t.zs[i] + rz * b);
      const v = (i * STEP) / vScale;
      uv.push(0, v, 1, v);
      if (row > 0) { const q = (row - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      row++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  _road() {
    const t = this.track, wet = !!t.spec.wet;
    const tex = asphalt(wet);
    const road = new THREE.MeshStandardMaterial({ map: tex, roughness: wet ? 0.42 : 0.86, metalness: wet ? 0.12 : 0, polygonOffset: true, polygonOffsetFactor: -2 });
    // ruy băng đi từ phải (-) sang trái: a = +half (phải), b = -half
    this._ribbon(t.half, -t.half, 0.04, 0.04, road, 8);
    const gv = new THREE.MeshStandardMaterial({ map: gravel(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
    this._ribbon(t.half + t.shoulder, t.half, -0.06, 0.02, gv, 6);
    this._ribbon(-t.half, -t.half - t.shoulder, 0.02, -0.06, gv, 6);
    // vạch xuất phát và về đích
    for (const s of [6, t.length - 6]) {
      const p = t.pointAt(s), check = canvasTex(256, 32, (g, w, h) => {
        for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 16, j * 16, 16, 16); }
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(t.half * 2, 1.2), new THREE.MeshStandardMaterial({ map: check, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.rotation.set(-Math.PI / 2, 0, 0);
      const o = new THREE.Group(); o.add(m); o.position.set(p.x, p.y + 0.06, p.z); o.rotation.y = p.h;
      this.group.add(o);
      this._arch(s, s < 10 ? 'XUẤT PHÁT' : 'VỀ ĐÍCH');
    }
  }

  _arch(s, text) {
    const t = this.track, p = t.pointAt(s), w = t.half + 1.2;
    const o = new THREE.Group();
    o.position.set(p.x, p.y, p.z); o.rotation.y = p.h;
    const pole = new THREE.MeshStandardMaterial({ color: 0xd0141a, roughness: 0.5 });
    for (const sx of [-w, w]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.6, 12), pole);
      m.position.set(sx, 2.8, 0); m.castShadow = true; o.add(m);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.6, 1.3, 0.2), [pole, pole, pole, pole,
      new THREE.MeshStandardMaterial({ map: textTex(text, '#c4141a', '#fff7d6', 1024, 160, 'bold 110px sans-serif'), roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ map: textTex(text, '#c4141a', '#fff7d6', 1024, 160, 'bold 110px sans-serif'), roughness: 0.6 })]);
    banner.position.y = 5.2; banner.castShadow = true;
    banner.rotation.y = Math.PI;
    o.add(banner);
    this.group.add(o);
  }

  _rails() {
    const t = this.track, n = t.n;
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide });
    const postM = new THREE.MeshStandardMaterial({ color: 0x8c8f94, roughness: 0.6, metalness: 0.5 });
    const off = t.half + t.shoulder + 0.15;
    const posts = [];
    for (const [arr, sgn] of [[t.guardR, 1], [t.guardL, -1]]) {
      let i = 0;
      while (i < n) {
        if (!arr[i]) { i++; continue; }
        let j = i;
        while (j < n && arr[j]) j++;
        // dải tôn lượn sóng: 2 mặt đứng
        const pos = [], idx = [];
        for (let k = i; k < j; k++) {
          const h = t.hs[k], rx = -Math.cos(h) * sgn, rz = Math.sin(h) * sgn, y = t.ys[k];
          const x = t.xs[k] + rx * off, z = t.zs[k] + rz * off;
          pos.push(x, y + 0.45, z, x, y + 0.78, z);
          if (k > i) { const q = (k - i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
          if ((k - i) % 2 === 0) posts.push([t.xs[k] + rx * (off + 0.12), y, t.zs[k] + rz * (off + 0.12), h]);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, metal);
        m.castShadow = true; m.receiveShadow = true;
        this.group.add(m);
        i = j;
      }
    }
    const pg = new THREE.BoxGeometry(0.1, 0.9, 0.1);
    pg.translate(0, 0.35, 0);
    const im = new THREE.InstancedMesh(pg, postM, posts.length);
    const o = new THREE.Object3D();
    posts.forEach(([x, y, z, h], k) => { o.position.set(x, y, z); o.rotation.set(0, h, 0); o.updateMatrix(); im.setMatrixAt(k, o.matrix); });
    im.castShadow = true;
    this.group.add(im);

    // cọc tiêu trắng đỏ ở bên không có lan can, dọc các khúc cua
    const cg = new THREE.CylinderGeometry(0.09, 0.1, 0.9, 8);
    cg.translate(0, 0.45, 0);
    const tg = new THREE.CylinderGeometry(0.092, 0.092, 0.22, 8);
    tg.translate(0, 0.78, 0);
    const cp = [];
    for (const c of t.corners) {
      for (let s = c.start - 10; s < c.end + 10; s += 9) {
        const i = Math.max(0, Math.min(n - 1, Math.round(s / STEP)));
        const outer = c.sign > 0 ? 1 : -1; // cua trái thì bên ngoài là bên phải
        const arr = outer > 0 ? t.guardR : t.guardL;
        if (arr[i]) continue;
        const p = t.pointAt(s, outer * (t.half + t.shoulder - 0.2));
        cp.push([p.x, p.y - 0.05, p.z]);
      }
    }
    const white = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 }), cp.length);
    const red = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: 0xd0141a, roughness: 0.5, emissive: this.T.night ? 0x400000 : 0 }), cp.length);
    cp.forEach(([x, y, z], k) => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.updateMatrix(); white.setMatrixAt(k, o.matrix); red.setMatrixAt(k, o.matrix); });
    white.castShadow = true;
    this.group.add(white, red);

    // mắt mèo phản quang hai mép đường (sáng rõ ban đêm)
    if (this.T.night) {
      const eg = new THREE.BoxGeometry(0.12, 0.05, 0.12);
      const pts = [];
      for (let s = 4; s < t.length; s += 12) for (const sg of [-1, 1]) pts.push(t.pointAt(s, sg * (t.half - 0.15)));
      const em = new THREE.InstancedMesh(eg, new THREE.MeshBasicMaterial({ color: 0xffd27a }), pts.length);
      pts.forEach((p, k) => { o.position.set(p.x, p.y + 0.07, p.z); o.updateMatrix(); em.setMatrixAt(k, o.matrix); });
      this.group.add(em);
    }
  }

  _signs() {
    const t = this.track;
    const chev = [new THREE.MeshStandardMaterial({ map: chevronTex(1), roughness: 0.5, emissive: 0x222200, emissiveIntensity: this.T.night ? 1 : 0 }),
      new THREE.MeshStandardMaterial({ map: chevronTex(-1), roughness: 0.5, emissive: 0x222200, emissiveIntensity: this.T.night ? 1 : 0 })];
    const poleM = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.6, roughness: 0.4 });
    const board = new THREE.PlaneGeometry(0.9, 0.66);
    const pole = new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6);
    pole.translate(0, 0.6, 0);
    for (const c of t.corners) {
      const outer = c.sign > 0 ? 1 : -1;
      // biển chevron dọc mép ngoài khúc cua
      const span = c.end - c.start;
      const cnt = Math.max(2, Math.min(7, Math.round(span / 14)));
      for (let q = 0; q < cnt; q++) {
        const s = c.start + span * (q + 0.5) / cnt;
        const p = t.pointAt(s, outer * (t.half + t.shoulder + 0.7));
        const g = new THREE.Group();
        g.position.set(p.x, p.y, p.z); g.rotation.y = p.h + Math.PI;
        const pl = new THREE.Mesh(pole, poleM); g.add(pl);
        const b = new THREE.Mesh(board, chev[c.sign > 0 ? 1 : 0]);
        // cua phải: mũi tên chỉ sang phải người lái
        b.position.y = 1.45; g.add(b);
        b.castShadow = true;
        this.group.add(g);
      }
      // biển cảnh báo trước khúc cua
      const s0 = Math.max(8, c.start - 70);
      const p = t.pointAt(s0, t.half + t.shoulder + 0.8);
      const g = new THREE.Group();
      g.position.set(p.x, p.y, p.z); g.rotation.y = p.h + Math.PI;
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), poleM);
      pl.position.y = 1.2; g.add(pl);
      const wb = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.17), new THREE.MeshStandardMaterial({ map: warnTex(c), transparent: true, alphaTest: 0.1, roughness: 0.5, emissive: 0x111111, emissiveIntensity: this.T.night ? 1 : 0 }));
      wb.position.y = 2.3; g.add(wb);
      this.group.add(g);
    }
    // cột cây số mỗi 500 m
    for (let s = 500; s < t.length - 50; s += 500) {
      const p = t.pointAt(s, t.half + t.shoulder + 0.5);
      const g = new THREE.Group();
      g.position.set(p.x, p.y, p.z); g.rotation.y = p.h + Math.PI;
      const tex = canvasTex(128, 200, (c, w, h) => {
        c.fillStyle = '#f2f2ee'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#c4141a'; c.beginPath(); c.arc(w / 2, 60, 64, Math.PI, 0); c.fill(); c.fillRect(0, 0, w, 60);
        c.fillStyle = '#fff'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText('KM', w / 2, 48);
        c.fillStyle = '#111'; c.font = 'bold 48px sans-serif'; c.fillText((s / 1000).toFixed(1).replace('.', ','), w / 2, 140);
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 0.16), [poleM, poleM, poleM, poleM, new THREE.MeshStandardMaterial({ map: tex }), new THREE.MeshStandardMaterial({ map: tex })]);
      m.position.y = 0.37; m.castShadow = true; g.add(m);
      this.group.add(g);
    }
  }

  _trees() {
    const t = this.track, r = rng(t.spec.terrain.seed * 13 + 5);
    const pine = t.spec.time === 'chieu' || t.spec.time === 'dem';
    const N = this.q.trees;
    const trunkG = new THREE.CylinderGeometry(0.18, 0.28, 3, 6);
    trunkG.translate(0, 1.5, 0);
    let leafG;
    if (pine) {
      const a = new THREE.ConeGeometry(2.2, 5, 8); a.translate(0, 4.5, 0);
      const b = new THREE.ConeGeometry(1.6, 4, 8); b.translate(0, 7, 0);
      leafG = mergeGeos([a, b]);
    } else {
      const a = new THREE.IcosahedronGeometry(2.4, 1); a.translate(0, 4.4, 0); a.scale(1, 0.85, 1);
      const b = new THREE.IcosahedronGeometry(1.7, 1); b.translate(0.9, 5.6, 0.4);
      leafG = mergeGeos([a, b]);
    }
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }), N);
    const leafC = pine ? 0x2f5130 : t.spec.time === 'hoanghon' ? 0x56702e : 0x3f7a2e;
    const leaf = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: leafC, roughness: 0.9, flatShading: true }), N);
    const o = new THREE.Object3D(), c = new THREE.Color();
    const n = this.near, edge = t.half + t.shoulder + 3;
    let k = 0, tries = 0;
    while (k < N && tries < N * 12) {
      tries++;
      const x = n.x0 + r() * (n.x1 - n.x0), z = n.z0 + r() * (n.z1 - n.z0);
      // dày hơn gần đường để thấy rõ tốc độ
      const y = t.groundAt(x, z), d = t.lastD;
      if (d < edge || (d > 160 && r() < 0.75)) continue;
      if (t.spec.terrain.sea && y < 4) continue;
      const sl = Math.abs(this.heightAt(x + 2, z) - this.heightAt(x - 2, z)) + Math.abs(this.heightAt(x, z + 2) - this.heightAt(x, z - 2));
      if (sl > 5) continue;
      const s = 0.7 + r() * 0.8;
      o.position.set(x, this.heightAt(x, z) - 0.2, z);
      o.rotation.set(0, r() * 6.28, 0);
      o.scale.set(s, s * (0.85 + r() * 0.4), s);
      o.updateMatrix();
      trunk.setMatrixAt(k, o.matrix); leaf.setMatrixAt(k, o.matrix);
      c.setHSL(0, 0, 0.75 + r() * 0.4);
      leaf.setColorAt(k, c);
      k++;
    }
    trunk.count = leaf.count = k;
    trunk.castShadow = leaf.castShadow = true;
    leaf.receiveShadow = true;
    this.group.add(trunk, leaf);

    // đá tảng ven taluy
    const rockG = new THREE.DodecahedronGeometry(1, 0);
    const rocks = new THREE.InstancedMesh(rockG, new THREE.MeshStandardMaterial({ color: this.T.rock, roughness: 1, flatShading: true }), 500);
    let rk = 0;
    for (let q = 0; q < 2500 && rk < 500; q++) {
      const s = r() * t.length, side = r() < 0.5 ? -1 : 1;
      const i = Math.round(s / STEP);
      if ((side > 0 ? t.guardR : t.guardL)[i]) continue;
      const p = t.pointAt(s, side * (t.half + t.shoulder + 1.5 + r() * 10));
      const y = this.heightAt(p.x, p.z);
      const sl = Math.abs(this.heightAt(p.x + 1.5, p.z) - this.heightAt(p.x - 1.5, p.z)) + Math.abs(this.heightAt(p.x, p.z + 1.5) - this.heightAt(p.x, p.z - 1.5));
      if (sl > 2.2) continue;
      const sc = 0.35 + r() * 1.1;
      o.position.set(p.x, y + sc * 0.15, p.z); o.rotation.set(r() * 3, r() * 3, r() * 3); o.scale.set(sc, sc * 0.7, sc);
      o.updateMatrix(); rocks.setMatrixAt(rk++, o.matrix);
    }
    rocks.count = rk; rocks.castShadow = true; rocks.receiveShadow = true;
    this.group.add(rocks);
  }

  _clouds() {
    const t = this.track, r = rng(77), tex = softTex();
    const n = this.near;
    let ymin = Infinity;
    for (let i = 0; i < t.n; i++) ymin = Math.min(ymin, t.ys[i]);
    this.cloudList = [];
    for (let i = 0; i < 140; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0.55 + r() * 0.3, depthWrite: false, fog: true });
      const sp = new THREE.Sprite(m);
      const x = n.x0 - 600 + r() * (n.x1 - n.x0 + 1200), z = n.z0 - 600 + r() * (n.z1 - n.z0 + 1200);
      const ground = t.natural(x, z);
      const pr = t.project(x, z);
      if (Math.hypot(t.xs[pr.i] - x, t.zs[pr.i] - z) < 40) continue;
      const y = Math.max(ground + 10, ymin - 30 + r() * 60);
      sp.position.set(x, y, z);
      const s = 60 + r() * 120;
      sp.scale.set(s, s * 0.45, 1);
      this.group.add(sp);
      this.cloudList.push(sp);
    }
  }

  _sea() {
    const m = new THREE.MeshStandardMaterial({ color: 0x1f5672, roughness: 0.12, metalness: 0.35 });
    this.seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000, 1, 1), m);
    this.seaMesh.rotation.x = -Math.PI / 2;
    this.seaMesh.position.y = 0;
    this.seaMesh.receiveShadow = true;
    this.group.add(this.seaMesh);
  }

  _rain() {
    const N = 2200, pos = new Float32Array(N * 6);
    this.rainData = { N, pos, seed: rng(5) };
    for (let i = 0; i < N; i++) {
      const x = (this.rainData.seed() - 0.5) * 60, y = this.rainData.seed() * 30, z = (this.rainData.seed() - 0.5) * 60;
      pos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb4d0, transparent: true, opacity: 0.35 }));
    this.rain.frustumCulled = false;
    this.group.add(this.rain);
  }

  _rainFollow(p) {
    this.rain.position.set(p.x, p.y - 4, p.z);
  }

  /** Cập nhật mỗi khung: hạt, mưa. */
  update(dt) {
    this.sparks.update(dt);
    this.dust.update(dt);
    if (this.rain) {
      const d = this.rainData, pos = d.pos;
      for (let i = 0; i < d.N; i++) {
        const j = i * 6;
        pos[j + 1] -= 22 * dt; pos[j + 4] -= 22 * dt;
        if (pos[j + 4] < 0) { const y = 30 + d.seed() * 4; pos[j + 1] = y; pos[j + 4] = y - 0.7; }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.group, this.sparks.pts, this.dust.pts);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
}

/** Gộp vài BufferGeometry không chỉ mục thành một (đủ dùng cho cây). */
function mergeGeos(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
