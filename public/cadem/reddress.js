// ĐÈN KHUYA — ma váy đỏ: mô hình Rodin tô màu đỉnh, gắn xương và 4 chuyển động trong Blender
// (models/ma-do.glb). Khác các nhân vật ở rig.js: không bám theo khớp của Actor mà chạy thẳng
// các clip có sẵn trong file: dung_tho (đứng thở), buoc_le (bước lê), co_giat (co giật), lao_toi (lao tới).
import * as THREE from '../lachan/vendor/three.module.min.js';
import { GLTFLoader } from '../lachan/vendor/three-addons/GLTFLoader.js';
import { MeshoptDecoder } from '../lachan/vendor/three-addons/meshopt_decoder.module.js';

/** Tên các clip chuyển động trong ma-do.glb. */
export const RED_CLIPS = ['dung_tho', 'buoc_le', 'co_giat', 'lao_toi'];

/**
 * Tạo ma váy đỏ trong cảnh `scene`. Trả về đối tượng điều khiển; `loaded` là Promise<boolean>.
 * Mô hình nhìn theo trục +z, gốc ở giữa hai bàn chân.
 */
export function createRedDress(scene) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  // ánh đỏ mờ hắt lên váy, để cô ta vẫn hiện ra trong bóng tối ngoài phố
  const glow = new THREE.PointLight('#ff3b2e', 0, 3.2, 1.6);
  glow.position.set(0, 1.5, 0.7);
  group.add(glow);
  const R = {
    group, glow, ready: false, mixer: null, actions: {}, cur: null, manual: false, head: null,
    /** Hiện tại vị trí pos (Vector3, y = mặt đất). */
    show(pos) { group.position.copy(pos); group.visible = true; return R; },
    hide() { group.visible = false; glow.intensity = 0; if (R.cur) R.cur.stop(); R.cur = null; },
    /** Quay mặt về điểm p (chỉ xoay quanh trục đứng). */
    faceTo(p) { group.rotation.set(0, Math.atan2(p.x - group.position.x, p.z - group.position.z), 0); return R; },
    /** Chạy clip `name`; loop = false thì dừng ở khung cuối. */
    play(name, { loop = true, speed = 1, fade = 0.25 } = {}) {
      const a = R.actions[name]; if (!a) return null;
      a.reset();
      a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      a.clampWhenFinished = !loop;
      a.timeScale = speed;
      if (R.cur && R.cur !== a) { a.play(); R.cur.crossFadeTo(a, fade, false); } else a.play();
      R.cur = a;
      return a;
    },
    /** Gọi mỗi khung hình (bỏ qua khi đang có cảnh tự điều khiển, manual = true). */
    update(dt) { if (R.mixer && group.visible && !R.manual) R.mixer.update(dt); },
    /** Dời cả người sao cho đầu nằm đúng điểm p (dùng khi lao vào ống kính). */
    headTo(p) {
      if (!R.head) return;
      group.updateMatrixWorld(true);
      const h = R.head.getWorldPosition(new THREE.Vector3());
      group.position.add(p.clone().sub(h));
    },
  };
  R.loaded = new Promise((res) => {
    if (window.CADEM_NO_MODELS) return res(false);
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(new URL('./models/ma-do.glb', import.meta.url).href, (g) => {
      const root = g.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false;   // mesh có xương: hộp bao gốc không theo kịp lúc lao tới
        o.castShadow = false; o.receiveShadow = false;
        const m = o.material;
        if (m) { m.vertexColors = true; m.roughness = 0.82; m.metalness = 0; m.needsUpdate = true; }
      });
      group.add(root);
      R.head = root.getObjectByName('head');
      R.mixer = new THREE.AnimationMixer(root);
      for (const c of g.animations) R.actions[c.name] = R.mixer.clipAction(c);
      R.ready = RED_CLIPS.every((n) => R.actions[n]);
      res(R.ready);
    }, undefined, (e) => { console.warn('Không tải được ma váy đỏ', e); res(false); });
  });
  return R;
}

/** Chụp chân dung khuôn mặt ma váy đỏ cho khung hội thoại (canvas 256×256), hoặc null nếu chưa tải. */
export function redPortrait(R, renderer) {
  if (!R.ready) return null;
  if (R.shot) return R.shot;
  const T = THREE, S = 256;
  const sc = new T.Scene();
  sc.background = new T.Color('#0b0d10');
  const was = { p: R.group.position.clone(), r: R.group.rotation.y, v: R.group.visible, parent: R.group.parent };
  R.group.position.set(0, 0, 0); R.group.rotation.set(0, 0, 0); R.group.visible = true;
  sc.add(R.group);
  R.mixer.update(0);
  R.group.updateMatrixWorld(true);
  const c = R.head.getWorldPosition(new T.Vector3()); c.y += 0.08;
  sc.add(new T.HemisphereLight('#b8c4d0', '#1a0d0a', 0.8));
  const kl = new T.DirectionalLight('#ffd9c8', 2.2); kl.position.set(c.x - 0.5, c.y - 0.4, c.z + 1.2); kl.target.position.copy(c); sc.add(kl, kl.target);
  const rim = new T.DirectionalLight('#ff4a3a', 1.4); rim.position.set(c.x + 0.8, c.y + 0.3, c.z - 0.8); rim.target.position.copy(c); sc.add(rim, rim.target);
  const cam = new T.PerspectiveCamera(26, 1, 0.05, 10); cam.position.set(c.x + 0.05, c.y - 0.02, c.z + 0.95); cam.lookAt(c.x, c.y - 0.04, c.z);
  const gl = R.glow.intensity; R.glow.intensity = 0;
  const rt = new T.WebGLRenderTarget(S, S, { samples: 4 }); rt.texture.colorSpace = T.SRGBColorSpace;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(prev);
  const px = new Uint8Array(S * S * 4); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
  rt.dispose();
  R.glow.intensity = gl;
  was.parent.add(R.group); R.group.position.copy(was.p); R.group.rotation.set(0, was.r, 0); R.group.visible = was.v;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); const im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  g.putImageData(im, 0, 0);
  return (R.shot = cv);
}
