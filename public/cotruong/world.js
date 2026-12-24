// Cơ Trưởng — cảnh 3D: trời, biển, đảo, cây, mây, giông, sân bay, vòng dẫn đường.
import * as THREE from 'three';
import { AIRPORTS, STRIPS } from './data.js';
import { WORLD, getGrid, heightAt, fbm, runwayAxes, runwayAt } from './terrain.js';
import { glowTexture } from './models.js';

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** Lưới địa hình với màu theo độ cao, độ dốc và nhiễu. */
function buildTerrain(night) {
  const g = getGrid(), n = WORLD.n, N = n + 1;
  const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
  const c = new THREE.Color(), tmp = new THREE.Color();
  const sand = new THREE.Color(0xd9c89b), grass = new THREE.Color(0x5d8c3a), grass2 = new THREE.Color(0x7a9a45),
    forest = new THREE.Color(0x2f5a2c), rock = new THREE.Color(0x7d7669), snow = new THREE.Color(0xf2f4f6), seabed = new THREE.Color(0xc8b98e);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = -WORLD.half + i * WORLD.cell, z = -WORLD.half + j * WORLD.cell, h = g[k];
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    const hx = g[j * N + Math.min(n, i + 1)] - g[j * N + Math.max(0, i - 1)];
    const hz = g[Math.min(n, j + 1) * N + i] - g[Math.max(0, j - 1) * N + i];
    const slope = Math.hypot(hx, hz) / (2 * WORLD.cell);
    const nz = fbm(x * 0.0009, z * 0.0009, 4);
    if (h < 0) c.copy(seabed).lerp(tmp.set(0x6f8a8a), smooth(0, -30, h));
    else {
      c.copy(sand).lerp(grass.clone().lerp(grass2, nz), smooth(1.5, 4.5, h));
      c.lerp(forest, smooth(0.5, 0.62, nz) * smooth(10, 40, h) * (1 - smooth(600, 900, h)));
      c.lerp(rock, Math.max(smooth(0.22, 0.5, slope), smooth(700, 1000, h)));
      c.lerp(snow, smooth(1180, 1350, h + nz * 120));
    }
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  const idx = new Uint32Array(n * n * 6);
  let p = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * N + i, b = a + 1, d = a + N, cc = d + 1;
    idx[p++] = a; idx[p++] = d; idx[p++] = b;
    idx[p++] = b; idx[p++] = d; idx[p++] = cc;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  // Hoạ tiết chi tiết lặp lại
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const cg = cv.getContext('2d');
  const im = cg.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const v = 200 + (fbm(x * 0.06, y * 0.06, 4) - 0.5) * 110 + (Math.random() - 0.5) * 24;
    const o = (y * 256 + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255;
  }
  cg.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(WORLD.size / 90, WORLD.size / 90);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/** Biển: màu theo độ sâu (bản đồ độ cao), sóng lấp lánh theo mặt trời. */
function buildWater(sunDir, fogColor, night) {
  const g = getGrid(), N = WORLD.n + 1;
  const data = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    const d = Math.min(1, Math.max(0, -g[k] / 40));
    data[k * 4] = Math.round(d * 255); data[k * 4 + 3] = 255;
  }
  const depth = new THREE.DataTexture(data, N, N);
  depth.magFilter = depth.minFilter = THREE.LinearFilter;
  depth.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uDepth: { value: depth }, uTime: { value: 0 }, uSun: { value: sunDir.clone() },
      uFog: { value: new THREE.Color(fogColor) }, uFogNear: { value: 1000 }, uFogFar: { value: 50000 },
      uHalf: { value: WORLD.half }, uNight: { value: night ? 1 : 0 }, uSky: { value: new THREE.Color(0x9cc3e6) }, uFlash: { value: 0 },
    },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform sampler2D uDepth; uniform float uTime, uFogNear, uFogFar, uHalf, uNight, uFlash; uniform vec3 uSun, uFog, uSky;
      varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 uv = (vW.xz + uHalf) / (2.*uHalf);
        float d = (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) ? 1. : texture2D(uDepth, uv).r;
        vec2 p = vW.xz*0.035;
        float e = 0.6;
        vec3 nrm = normalize(vec3(
          (n2(p + vec2(uTime*0.6, 0.)) - n2(p + vec2(uTime*0.6 + e, 0.))) * 0.9 + (n2(p*3.1 - uTime) - n2(p*3.1 - uTime + vec2(e,0.)))*0.35,
          1.0,
          (n2(p + vec2(0., uTime*0.5)) - n2(p + vec2(0., uTime*0.5 + e))) * 0.9 + (n2(p*2.7 + uTime) - n2(p*2.7 + uTime + vec2(0.,e)))*0.35));
        vec3 V = normalize(cameraPosition - vW);
        vec3 shallow = vec3(0.16,0.62,0.62), deep = vec3(0.02,0.16,0.3);
        vec3 col = mix(shallow, deep, smoothstep(0.03, 0.75, d));
        col = mix(vec3(0.85,0.9,0.85), col, smoothstep(0.0, 0.04, d)); // bọt sóng sát bờ
        float fres = pow(1. - max(dot(V, nrm), 0.), 4.);
        col = mix(col, uSky*0.85, fres*0.45);
        vec3 Hh = normalize(normalize(uSun) + V);
        float spec = pow(max(dot(nrm, Hh), 0.), 320.) * 1.4;
        col += vec3(1.,0.95,0.85) * spec * (1. - uNight*0.9);
        col *= mix(1., 0.12, uNight);
        col += uFlash*0.5;
        float dist = length(cameraPosition - vW);
        float f = smoothstep(uFogNear, uFogFar, dist);
        gl_FragColor = vec4(mix(col, uFog, f), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(400000, 400000, 1, 1), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  return mesh;
}

/** Bầu trời gradient + mặt trời + sao. */
function buildSky(T, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color(T.top) }, uHor: { value: new THREE.Color(T.horizon) }, uSun: { value: sunDir.clone() }, uNight: { value: T.night ? 1 : 0 }, uFlash: { value: 0 }, uDark: { value: 0 }, uFogCol: { value: new THREE.Color(T.fog) }, uFogMix: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uTop, uHor, uSun, uFogCol; uniform float uNight, uFlash, uDark, uFogMix; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){
        float y = max(vD.y, 0.);
        vec3 c = mix(uHor, uTop, pow(y, 0.55));
        c = mix(c, uHor*0.8, smoothstep(0.0, -0.2, vD.y));
        float s = max(dot(normalize(vD), normalize(uSun)), 0.);
        c += vec3(1.,0.85,0.6) * (pow(s, 900.)*3. + pow(s, 12.)*0.25) * (1. - uNight);
        if (uNight > 0.5) { vec3 q = floor(vD*420.); float st = step(0.9975, h(q)) * y; c += st*0.9; }
        c = mix(c, c*0.38 + vec3(0.04), uDark);
        c = mix(c, uFogCol, uFogMix * (1. - smoothstep(0.1, 0.9, y) * 0.25));
        c += uFlash;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  m.scale.setScalar(150000);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

function cloudTexture(dark) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 18; i++) {
    const x = 30 + Math.random() * 68, y = 40 + Math.random() * 50, r = 18 + Math.random() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const top = dark ? 'rgba(120,124,134,' : 'rgba(255,255,255,';
    gr.addColorStop(0, top + '0.9)'); gr.addColorStop(1, top + '0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Họa tiết đường băng: số hiệu, vạch thềm, tim đường, vùng chạm bánh. */
function runwayTexture(ap) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 2048;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3d41'; g.fillRect(0, 0, 128, 2048);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 255},${Math.random() < 0.5 ? 0 : 255},255,0.04)`; g.fillRect(Math.random() * 128, Math.random() * 2048, 2, 6); }
  g.fillStyle = '#e8eaec';
  const pxm = 2048 / ap.len;
  // Vạch thềm hai đầu
  for (const end of [0, 1]) {
    const y0 = end ? 2048 - 6 - 30 * pxm : 6;
    for (let k = 0; k < 8; k++) g.fillRect(10 + k * 14 + (k >= 4 ? 4 : 0), y0, 7, 30 * pxm);
  }
  // Tim đường
  for (let y = 90 * pxm; y < 2048 - 90 * pxm; y += 60 * pxm) g.fillRect(62, y, 4, 30 * pxm);
  // Vùng chạm bánh và điểm ngắm
  for (const end of [0, 1]) for (let k = 0; k < 3; k++) {
    const d = (150 + k * 150) * pxm, y = end ? 2048 - d - 22 * pxm : d;
    g.fillRect(28, y, 8, 22 * pxm); g.fillRect(92, y, 8, 22 * pxm);
    if (k === 1) { g.fillRect(20, y, 18, 45 * pxm); g.fillRect(90, y, 18, 45 * pxm); }
  }
  // Viền
  g.fillRect(3, 0, 3, 2048); g.fillRect(122, 0, 3, 2048);
  // Số hiệu (đọc từ hướng hạ cánh)
  const num = (h) => String(Math.round(((h % 360) + 360) % 360 / 10) || 36).padStart(2, '0');
  g.font = `bold ${Math.round(28 * pxm * 0.9)}px sans-serif`; g.textAlign = 'center';
  g.save(); g.translate(64, 2048 - 48 * pxm); g.fillText(num(ap.hdg), 0, 0); g.restore();
  g.save(); g.translate(64, 48 * pxm); g.rotate(Math.PI); g.fillText(num(ap.hdg + 180), 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Sân bay: đường băng, đường lăn, nhà ga, tháp, đèn, ống gió. */
function buildAirport(ap, night) {
  const grp = new THREE.Group();
  grp.position.set(ap.x, ap.elev, ap.z);
  grp.rotation.y = -ap.hdg * Math.PI / 180;
  // Trong nhóm: -z là hướng đường băng (hdg)
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(ap.wid, ap.len), new THREE.MeshLambertMaterial({ map: runwayTexture(ap) }));
  rw.rotation.x = -Math.PI / 2; rw.position.y = 0.25; rw.receiveShadow = true;
  grp.add(rw);
  const asphalt = new THREE.MeshLambertMaterial({ color: 0x55585c });
  const concrete = new THREE.MeshLambertMaterial({ color: 0x9a9c98 });
  const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(ap.wid + 30, ap.len + 120), new THREE.MeshLambertMaterial({ color: 0x7c8a64 }));
  shoulder.rotation.x = -Math.PI / 2; shoulder.position.y = 0.12; grp.add(shoulder);
  const tx = new THREE.Mesh(new THREE.PlaneGeometry(23, ap.len * 0.9), asphalt);
  tx.rotation.x = -Math.PI / 2; tx.position.set(150, 0.2, 0); grp.add(tx);
  for (const zz of [-ap.len * 0.42, 0, ap.len * 0.42]) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(130, 20), asphalt);
    c.rotation.x = -Math.PI / 2; c.position.set(85, 0.2, zz); grp.add(c);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(160, 560), concrete);
  apron.rotation.x = -Math.PI / 2; apron.position.set(255, 0.18, 0); grp.add(apron);
  // Nhà ga
  const term = new THREE.Mesh(new THREE.BoxGeometry(60, 18, 420), new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.6 }));
  term.position.set(370, 9, 0); term.castShadow = true; grp.add(term);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(61, 7, 400), new THREE.MeshStandardMaterial({ color: 0x2a4a66, metalness: 0.6, roughness: 0.15, emissive: night ? 0xffcc77 : 0x000000, emissiveIntensity: night ? 0.7 : 0 }));
  glass.position.set(370, 10, 0); grp.add(glass);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 430, 24, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.5, roughness: 0.35 }));
  roof.rotation.x = Math.PI / 2; roof.rotation.z = Math.PI / 2; roof.scale.set(0.2, 1, 1); roof.position.set(370, 18, 0); grp.add(roof);
  // Tháp
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(4, 6, 42, 12), new THREE.MeshStandardMaterial({ color: 0xe8e8e2 }));
  tower.position.set(330, 21, 260); grp.add(tower);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(9, 7, 7, 10), new THREE.MeshStandardMaterial({ color: 0x1d3a52, metalness: 0.6, roughness: 0.15, emissive: night ? 0x88ccff : 0, emissiveIntensity: night ? 0.5 : 0 }));
  cab.position.set(330, 45, 260); grp.add(cab);
  // Nhà chứa máy bay
  for (const zz of [-380, -300]) {
    const hg = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 60, 16, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8e979e, metalness: 0.4, roughness: 0.5 }));
    hg.rotation.z = Math.PI / 2; hg.rotation.y = Math.PI / 2; hg.position.set(300, 0, zz); grp.add(hg);
  }
  // Ống gió (cập nhật hướng sau)
  const sock = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 9, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd }));
  pole.position.y = 4.5; sock.add(pole);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 7, 10, 1, true), new THREE.MeshLambertMaterial({ color: 0xff6a00, side: THREE.DoubleSide }));
  cone.rotation.x = -Math.PI / 2; cone.position.set(0, 9, -3.5);
  const sockPivot = new THREE.Group(); sockPivot.add(cone); sockPivot.position.y = 0; sock.add(sockPivot);
  sock.position.set(-50, 0, -ap.len * 0.35);
  grp.add(sock);

  // Đèn: viền đường băng, đèn tiếp cận hai đầu
  const lights = [];
  const addL = (x, z, color, size = 4) => lights.push({ x, z, color, size });
  for (let zz = -ap.len / 2; zz <= ap.len / 2; zz += 60) { addL(-ap.wid / 2 - 1, zz, 0xfff2c8); addL(ap.wid / 2 + 1, zz, 0xfff2c8); }
  for (let xx = -ap.wid / 2; xx <= ap.wid / 2; xx += 4) { addL(xx, -ap.len / 2 - 1, 0xff3030); addL(xx, ap.len / 2 + 1, 0x30ff60); }
  for (const s of [1, -1]) for (let d = 60; d <= 900; d += 30) {
    addL(0, s * (ap.len / 2 + d), 0xffffff, d % 150 === 0 ? 7 : 5);
    if (d % 150 === 0) for (const xo of [-12, -6, 6, 12]) addL(xo, s * (ap.len / 2 + d), 0xffffff, 4);
  }
  const lgeo = new THREE.BufferGeometry();
  const lp = new Float32Array(lights.length * 3), lc = new Float32Array(lights.length * 3);
  const cc = new THREE.Color();
  lights.forEach((l, i) => { lp[i * 3] = l.x; lp[i * 3 + 1] = 0.8; lp[i * 3 + 2] = l.z; cc.setHex(l.color); lc[i * 3] = cc.r; lc[i * 3 + 1] = cc.g; lc[i * 3 + 2] = cc.b; });
  lgeo.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  lgeo.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lmat = new THREE.PointsMaterial({ size: night ? 7 : 3, sizeAttenuation: false, vertexColors: true, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: night ? 1 : 0.55 });
  grp.add(new THREE.Points(lgeo, lmat));

  // PAPI: 4 đèn bên trái mỗi đầu, màu theo góc nhìn
  const papi = [];
  for (const s of [1, -1]) {
    const set = [];
    for (let k = 0; k < 4; k++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      spr.scale.setScalar(9);
      spr.position.set(-ap.wid / 2 - 18 - k * 10, 1.4, s * (ap.len / 2 - 350));
      grp.add(spr); set.push(spr);
    }
    papi.push({ end: s, set });
  }
  return { grp, sockPivot, papi, ap };
}

/** Đê cỏ thẳng cạnh con kênh, vài nhà xưởng gần đó. */
function buildLevee(st) {
  const grp = new THREE.Group();
  grp.position.set(st.x, 0, st.z);
  grp.rotation.y = -st.hdg * Math.PI / 180;
  const h = st.elev - st.base, W = st.wid + 8, L = st.len + 60;
  // Thân đê: hình thang kéo dài theo trục đê
  const sh = new THREE.Shape([[-W / 2 - h * 4, st.base - 1], [W / 2 + h * 4, st.base - 1], [W / 2, st.elev], [-W / 2, st.elev]].map(([x, y]) => new THREE.Vector2(x, y)));
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color: 0x5f9440 }));
  body.position.z = -L / 2; body.receiveShadow = true; grp.add(body);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(5, L), new THREE.MeshLambertMaterial({ color: 0x9aa56a }));
  path.rotation.x = -Math.PI / 2; path.position.y = st.elev + 0.06; grp.add(path);
  const canal = new THREE.Mesh(new THREE.PlaneGeometry(90, L), new THREE.MeshStandardMaterial({ color: 0x2f5d6e, roughness: 0.25, metalness: 0.3 }));
  canal.rotation.x = -Math.PI / 2; canal.position.set(-W / 2 - h * 4 - 55, st.base + 0.35, 0); grp.add(canal);
  const wall = new THREE.MeshLambertMaterial({ color: 0xc9ced2 });
  for (const [x, z, w, d, t] of [[260, -300, 120, 260, 22], [250, 60, 90, 160, 14], [270, 330, 130, 200, 18]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), wall); b.position.set(x, st.base + t / 2, z); b.castShadow = true; grp.add(b);
  }
  return grp;
}

/** Cây rải rác trên đảo (instanced). */
function buildTrees(count) {
  const geo = new THREE.ConeGeometry(5, 16, 6);
  geo.translate(0, 9, 0);
  const trunk = new THREE.CylinderGeometry(0.8, 1, 3, 5); trunk.translate(0, 1.5, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  let k = 0, tries = 0;
  let seed = 12345;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  while (k < count && tries < count * 40) {
    tries++;
    const x = (rnd() - 0.5) * WORLD.size * 0.9, z = (rnd() - 0.5) * WORLD.size * 0.9;
    const h = heightAt(x, z);
    if (h < 8 || h > 950) continue;
    if (fbm(x * 0.0009, z * 0.0009, 4) < 0.48) continue;
    if (runwayAt(x, z, 700)) continue;
    const sl = Math.abs(heightAt(x + 20, z) - h) + Math.abs(heightAt(x, z + 20) - h);
    if (sl > 18) continue;
    const sc = 0.7 + rnd() * 0.9;
    p.set(x, h - 1, z); s.set(sc, sc * (0.8 + rnd() * 0.5), sc);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
    m4.compose(p, q, s); mesh.setMatrixAt(k, m4);
    c.setHSL(0.27 + rnd() * 0.06, 0.45, 0.16 + rnd() * 0.1); mesh.setColorAt(k, c);
    k++;
  }
  mesh.count = k;
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Làng mạc gần sân bay: nhà nhỏ instanced, đèn ban đêm. */
function buildTowns(night) {
  const geo = new THREE.BoxGeometry(10, 7, 12); geo.translate(0, 3.5, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const count = 2600;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  const lightPos = [];
  let k = 0, seed = 777;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const centers = Object.values(AIRPORTS).map((ap) => { const { right } = runwayAxes(ap); return [ap.x + right[0] * 1500, ap.z + right[1] * 1500]; });
  for (const [cx, cz] of centers) {
    for (let i = 0; i < 520 && k < count; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 1300;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const h = heightAt(x, z);
      if (h < 3 || runwayAt(x, z, 350)) continue;
      const tall = rnd() < 0.08 ? 3 + rnd() * 5 : 1 + rnd() * 0.8;
      p.set(x, h - 0.5, z); s.set(1 + rnd(), tall, 1 + rnd());
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.round(rnd() * 4) * Math.PI / 2 + 0.3);
      m4.compose(p, q, s); mesh.setMatrixAt(k, m4);
      c.setHSL(rnd() < 0.5 ? 0.05 : 0.1, 0.35 + rnd() * 0.3, 0.55 + rnd() * 0.25); mesh.setColorAt(k, c);
      if (night) lightPos.push(x, h + 4 * tall, z);
      k++;
    }
  }
  mesh.count = k; mesh.instanceMatrix.needsUpdate = true;
  const grp = new THREE.Group(); grp.add(mesh);
  if (night && lightPos.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lightPos, 3));
    grp.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffc670, size: 4, sizeAttenuation: false, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  }
  return grp;
}

/**
 * Toàn bộ thế giới của một chuyến bay.
 */
export class World {
  constructor(scene, flight, T, quality) {
    this.scene = scene; this.flight = flight; this.T = T; this.q = quality;
    const w = flight.def.weather || {};
    const night = !!T.night;
    this.night = night;
    const sun = new THREE.Vector3(...T.sun).normalize();
    this.sunDir = sun;
    const stormy = (w.storms || []).length > 0 || w.rain;
    const fogCol = new THREE.Color(T.fog);
    if (stormy) fogCol.multiplyScalar(0.75);
    if (w.fog) fogCol.setHex(0xc3cad0);
    const vis = w.fog || (stormy ? 30000 : 60000);
    scene.fog = new THREE.Fog(fogCol, w.fog ? 30 : 1500, vis);
    scene.background = fogCol;
    this.fogCol = fogCol;

    this.hemi = new THREE.HemisphereLight(night ? 0x46598a : 0xcfe4ff, night ? 0x0a0c10 : 0x56604a, night ? 0.6 : 0.9 * T.light);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(night ? 0x8aa4d8 : 0xfff1dc, night ? 0.55 : 2.1 * T.light * (stormy ? 0.6 : 1));
    this.sun.castShadow = quality !== 'low';
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 1; sc.far = 1500;
    this.sun.shadow.bias = -0.0004;
    scene.add(this.sun); scene.add(this.sun.target);

    this.sky = buildSky(T, sun);
    this.sky.material.uniforms.uDark.value = stormy ? 0.45 : 0;
    this.sky.material.uniforms.uFogCol.value.copy(fogCol);
    this.sky.material.uniforms.uFogMix.value = w.fog ? 1 : 0;
    scene.add(this.sky);
    this.terrain = buildTerrain(night);
    scene.add(this.terrain);
    this.water = buildWater(sun, fogCol, night);
    this.water.material.uniforms.uFogNear.value = scene.fog.near;
    this.water.material.uniforms.uFogFar.value = scene.fog.far;
    this.water.material.uniforms.uSky.value = new THREE.Color(T.horizon).multiplyScalar(stormy ? 0.6 : 1);
    scene.add(this.water);
    scene.add(buildTrees(quality === 'low' ? 6000 : quality === 'high' ? 26000 : 14000));
    scene.add(buildTowns(night));
    for (const st of Object.values(STRIPS)) scene.add(buildLevee(st));
    this.airports = Object.values(AIRPORTS).map((ap) => { const a = buildAirport(ap, night); scene.add(a.grp); return a; });

    // Mây
    this.clouds = new THREE.Group(); scene.add(this.clouds);
    const ctexW = cloudTexture(false), ctexD = cloudTexture(true);
    let seed = 99;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const nCloud = quality === 'low' ? 120 : 260;
    for (let i = 0; i < nCloud; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: rnd() < 0.5 ? ctexW : ctexW, transparent: true, depthWrite: false, fog: true, opacity: night ? 0.25 : stormy ? 0.75 : 0.9, color: night ? 0x445066 : stormy ? 0xb8bec6 : 0xffffff }));
      const s = 700 + rnd() * 1600;
      sp.scale.set(s, s * 0.45, 1);
      sp.position.set((rnd() - 0.5) * WORLD.size, 1300 + rnd() * 1400, (rnd() - 0.5) * WORLD.size);
      this.clouds.add(sp);
    }
    // Ổ giông: cột mây tối cao, màn mưa
    this.storms = [];
    for (const [x, z, r] of (w.storms || [])) {
      const g = new THREE.Group();
      for (let i = 0; i < 46; i++) {
        const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * r * 0.75, y = 300 + rnd() * 5200;
        const s = r * (0.5 + rnd() * 0.6) * (1 - y / 9000);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctexD, transparent: true, depthWrite: false, opacity: 0.92, color: night ? 0x262a33 : 0x6b707a }));
        sp.scale.set(s, s * 0.7, 1); sp.position.set(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr);
        g.add(sp);
      }
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.7, 2400, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x59606a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: true }));
      shaft.position.set(x, 1200, z); g.add(shaft);
      scene.add(g);
      this.storms.push({ x, z, r, g });
    }
    // Tia sét
    this.boltMat = new THREE.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0 });
    this.bolt = new THREE.Line(new THREE.BufferGeometry(), this.boltMat);
    this.bolt.frustumCulled = false;
    scene.add(this.bolt);
    this.flash = 0;
    this.flashLight = new THREE.AmbientLight(0xdfe8ff, 0);
    scene.add(this.flashLight);

    // Mưa quanh máy quay
    this.rainOn = !!w.rain || stormy;
    const RN = quality === 'low' ? 1200 : 3000;
    const rp = new Float32Array(RN * 6);
    for (let i = 0; i < RN; i++) {
      const x = (Math.random() - 0.5) * 160, y = (Math.random() - 0.5) * 120, z = (Math.random() - 0.5) * 160;
      rp.set([x, y, z, x, y - 2.5, z], i * 6);
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.35 }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);

    // Vòng dẫn đường tiếp cận
    this.rings = new THREE.Group(); scene.add(this.rings);
    this.buildRings();
  }

  /** Dựng lại vòng dẫn đường theo sân đích hiện tại. */
  buildRings() {
    const f = this.flight;
    this.rings.clear();
    this.ringList = [];
    if (!f.diff.rings) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0x4dff9a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const d = f.ils.dir;
    for (let dist = 900; dist <= 16000; dist += dist < 4000 ? 700 : 1300) {
      const p = f.ils.point(dist);
      const size = 26 + dist * 0.004;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(size, 1.6 + dist * 0.0002, 6, 40), mat.clone());
      ring.position.set(p[0], p[1], p[2]);
      ring.rotation.y = Math.atan2(d[0], d[1]);
      this.rings.add(ring);
      this.ringList.push({ ring, dist });
    }
    this.ringDest = f.dest.id;
  }

  /** Cập nhật mỗi khung. cam: máy quay, t: giây. */
  update(dt, cam, t) {
    const f = this.flight, s = f.sim;
    if (this.ringDest !== f.dest.id) this.buildRings();
    this.water.material.uniforms.uTime.value = t;
    this.sky.position.copy(cam.position);
    // Bóng đổ bám theo máy bay
    const p = s.pos;
    this.sun.position.set(p[0] + this.sunDir.x * 600, p[1] + this.sunDir.y * 600, p[2] + this.sunDir.z * 600);
    this.sun.target.position.set(p[0], p[1], p[2]);
    // Ống gió
    const wnd = f.air.base;
    const wa = Math.atan2(wnd[0], -wnd[2]);
    for (const a of this.airports) {
      a.sockPivot.rotation.y = -(wa - a.ap.hdg * Math.PI / 180) + Math.sin(t * 3) * 0.08;
      a.sockPivot.rotation.x = 0;
    }
    // PAPI ở sân đích, đầu đang hạ cánh
    const ap = f.dest;
    const dest = this.airports.find((a) => a.ap === ap);
    if (dest) {
      const dev = f.ils.dev(p);
      const ang = 3 + dev.gs;
      const thr = [2.5, 2.83, 3.17, 3.5];
      const endSign = Math.abs(((f.landHdg - ap.hdg) % 360 + 360) % 360) < 1 ? 1 : -1;
      for (const set of dest.papi) {
        set.set.forEach((spr, k) => {
          const white = set.end === endSign ? ang > thr[k] : true;
          spr.material.color.setHex(white ? 0xffffff : 0xff2a2a);
        });
      }
    }
    // Vòng: vòng gần nhất phía trước sáng hơn
    if (this.ringList && this.ringList.length) {
      const dev = f.ils.dev(p);
      for (const r of this.ringList) {
        const ahead = r.dist < dev.dist - 50;
        const next = ahead && r.dist > dev.dist - 1500;
        r.ring.material.opacity = ahead ? (next ? 0.9 : 0.4) : 0.0;
        r.ring.material.color.setHex(next ? 0xffe14d : 0x4dff9a);
        r.ring.visible = ahead && !s.landed;
      }
    }
    // Mưa
    const a = f.air.at(p, s.t);
    const raining = this.rainOn && (a.storm > 0.15 || f.def.weather.rain);
    this.rain.visible = raining;
    if (raining) {
      this.rain.position.copy(cam.position);
      this.rain.position.y -= (t * 60) % 2.5;
    }
    // Sét
    for (const fl of f.flashes.splice(0)) {
      this.flash = fl.hit ? 1.4 : 0.9;
      const st = this.storms.reduce((b, x) => (!b || Math.hypot(x.x - p[0], x.z - p[2]) < Math.hypot(b.x - p[0], b.z - p[2]) ? x : b), null);
      if (st) {
        const pts = [];
        let x = st.x + (Math.random() - 0.5) * st.r, z = st.z + (Math.random() - 0.5) * st.r, y = 3500;
        if (fl.hit) { x = p[0]; z = p[2]; }
        const gnd = Math.max(0, heightAt(x, z));
        const top = fl.hit ? p[1] + 1500 : y;
        for (let k = 0; k <= 14; k++) {
          const yy = top - (top - (fl.hit ? p[1] : gnd)) * (k / 14);
          pts.push(new THREE.Vector3(x + (Math.random() - 0.5) * 140, yy, z + (Math.random() - 0.5) * 140));
        }
        this.bolt.geometry.setFromPoints(pts);
      }
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const fv = this.flash > 0 ? this.flash * (0.6 + 0.4 * Math.sin(t * 60)) : 0;
    this.boltMat.opacity = Math.min(1, fv);
    this.flashLight.intensity = fv * 2.5;
    this.sky.material.uniforms.uFlash.value = fv * 0.5;
    this.water.material.uniforms.uFlash.value = fv * 0.4;
    return fv;
  }
}
