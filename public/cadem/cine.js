// ĐÈN KHUYA — trình chiếu phim (cắt cảnh). Mỗi khung là hàm của thời gian t:
// cảnh 3D dựng trong thế giới của game + cảnh 2D vẽ bằng canvas + phụ đề + nhạc tổng hợp.
// Chơi trực tiếp trong game (có giọng đọc) và xuất được MP4 từng khung (tools/cadem-video.js).
import { scheduleFilm, toWav } from './audio.js';
import { drawPortrait } from './portrait.js';
import { Voice } from './voice.js';

const D = window.CADEM_DATA;
const PI = Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const VW = 1920, VH = 1080;

let nseed = 1;
const nr = () => { nseed = (nseed * 16807) % 2147483647; return nseed / 2147483647; };

// ---------- cảnh 3D ----------
function resetEnv(W) {
  W.dawn = 0; W.setDawn(0); W.setRain(1); W.lampOn = true; W.dark = 0; W.flick = 0; W.neon = 1; W.hum = 1;
  W.doorOpen = 0; W.storageOpen = 0; W.phoneRing = false; W.redLight.intensity = 0; W.hands = 0; W.bust.visible = false; W.bustLight.intensity = 0;
  W.film.dread.value = 0; W.film.red.value = 0; W.film.fade.value = 0;
  W.rainCenter.set(0, 0, 0);
  W.camera.fov = 45; W.camera.updateProjectionMatrix();
  for (const a of Object.values(W.actors)) { a.group.visible = false; a.pose = 'stand'; a.wave = 0; a.reach = 0; a.headTurn = 0; a.group.rotation.set(0, 0, 0); a.group.rotation.order = 'XYZ'; a.setOpacity(1); }
  W.self.group.visible = false;
  W.clearItems(); W.putGhostMoney(false);
}
/** Đặt nhân vật ở vị trí p, quay về hướng rotY, đi bộ nếu walking. */
function pose(W, id, p, rotY, walking, t, face) {
  const a = W.actor(id);
  a.group.visible = true;
  a.group.position.set(p.x, p.y || 0, p.z);
  a.group.rotation.y = rotY;
  a.phase = walking ? t * 7.5 : t * 1.6;
  a.animate(0, walking, t);
  if (face) a.setFace(face);
  return a;
}
const V = (x, y, z) => ({ x, y, z });
const along = (a, b, k) => V(lerp(a.x, b.x, k), lerp(a.y || 0, b.y || 0, k), lerp(a.z, b.z, k));
const cam = (W, p, look, fov) => { W.camera.position.set(p.x, p.y, p.z); W.camera.lookAt(look.x, look.y, look.z); if (fov && W.camera.fov !== fov) { W.camera.fov = fov; W.camera.updateProjectionMatrix(); } };

const SETS = {
  room(W, lt) {
    const R = W.SPOT.room; W.setRain(0);
    W.camera.fov = 40;
    const na = pose(W, 'na', V(R.x - 1.6, 0.47, R.z + 0.8), 0, false, lt, 'normal');
    na.group.rotation.order = 'YXZ'; na.group.rotation.set(-PI / 2, PI, 0);
    na.setFace('normal');
    const k = ease(lt / 12);
    cam(W, V(R.x + lerp(0.3, -0.7, k), lerp(1.9, 1.5, k), R.z + lerp(0.2, 0.9, k)), V(R.x - 1.6, 0.5, R.z + 1.75), lerp(42, 30, k));
  },
  roomDay(W, lt) {
    const R = W.SPOT.room; W.setRain(0); W.setDawn(1);
    const na = pose(W, 'na', V(R.x - 0.5, 0, R.z + 0.8), PI, false, lt, 'smile');
    na.wave = 1; na.animate(0, false, lt * 3);
    const k = ease(lt / 7);
    cam(W, V(R.x - 0.4, 1.0, R.z - lerp(1.6, 1.0, k)), V(R.x - 0.5, 0.95, R.z + 0.8), 45);
  },
  alley(W, lt) {
    const A = W.SPOT.alley; W.rainCenter.set(A.x, 0, A.z + 20);
    W.alleyAd.material.map = W.alleyAd.userData.old || W.alleyAd.material.map;
    const k = clamp(lt / 7, 0, 1);
    const hai = pose(W, 'hai', V(A.x + 0.4, 0, A.z - 12 + k * 9), 0, k < 1, lt);
    // cuối hẻm: một bóng trắng tóc dài đứng dưới mưa, chớp mắt đã không còn
    const wm = pose(W, 'wom', V(A.x - 1.3, 0, A.z + 3.5), PI, false, lt, 'hollow');
    wm.group.visible = lt > 1.5 && lt < 5.2 && !(lt > 4.6 && lt < 4.8);
    if (k >= 1) { hai.headTurn = -0.9 * ease((lt - 7) / 1.5); hai.animate(0, false, lt); }
    const c = ease((lt - 5) / 5);
    cam(W, V(A.x + lerp(-0.8, 0.2, c), lerp(1.9, 1.62, c), A.z + lerp(-15.5, -2.1, c)), V(A.x + lerp(0.4, 1.48, c), lerp(1.5, 1.6, c), A.z + lerp(-6, -2, c)), lerp(50, 32, c));
  },
  storefront(W, lt) {
    const p = lt < 4 ? along(V(9, 0, -9.2), V(3.2, 0, -8.2), lt / 4) : along(V(3.2, 0, -8.2), V(1.8, 0, -7.1), clamp((lt - 4) / 3, 0, 1));
    const walking = lt < 7;
    pose(W, 'hai', p, lt < 4 ? -PI / 2 + 0.17 : lt < 7 ? -0.9 : 0, walking, lt);
    const bay = pose(W, 'bay', V(1.8, 0, -4.6), PI, false, lt);
    W.doorOpen = ease((lt - 7.5) / 1.2);
    if (lt > 8.5) { bay.reach = ease((lt - 8.5) / 1); bay.animate(0, false, lt); }
    const c = ease(lt / 13);
    cam(W, V(lerp(7.5, 3.6, c), lerp(1.4, 1.75, c), lerp(-17, -11.8, c)), V(lerp(1.5, 1.8, c), lerp(2.2, 1.5, c), -6.5), lerp(52, 38, c));
  },
  dawn(W, lt) {
    W.setDawn(0.55); W.setRain(0); W.lampOn = false; W.neon = 0.25;
    const vy = pose(W, 'vy', V(5.8, 0.02, -15.0), 0, false, lt); vy.pose = 'sit'; vy.animate(0, false, lt);
    const hai = pose(W, 'hai', V(6.8, 0.02, -15.0), 0, false, lt); hai.pose = 'sit'; hai.animate(0, false, lt);
    vy.headTurn = lt > 5 ? -0.6 * ease((lt - 5) / 1) : 0; vy.animate(0, false, lt);
    const c = ease(lt / 12);
    cam(W, V(lerp(3.5, 5.0, c), 1.2, lerp(-10, -11.6, c)), V(6.3, 0.9, -15), lerp(42, 34, c));
  },
  bike(W, lt) {
    const A = W.SPOT.alley; W.setDawn(0.55); W.setRain(0);
    const b = W.bike.getWorldPosition(new W.THREE.Vector3());
    const a = 0.6 + lt * 0.05;
    const vy = pose(W, 'vy', V(b.x - Math.sin(a + 1.2) * 1.4, 0, b.z + Math.cos(a + 1.2) * 1.4), 0, false, lt, 'sad');
    vy.faceTo(new W.THREE.Vector3(b.x, 0, b.z));
    cam(W, V(b.x + Math.sin(a) * 4.2, 1.6, b.z - Math.cos(a) * 4.2), V(b.x, 0.6, b.z), 36);
    void A;
  },
  dawnTrio(W, lt) {
    W.setDawn(0.6); W.setRain(0); W.lampOn = false; W.neon = 0.0;
    W.doorOpen = lt < 9 ? ease(lt / 1.2) : 1 - ease((lt - 9) / 1.5);
    const go = (id, delay, xoff) => {
      const k = clamp((lt - delay) / 7, 0, 1);
      const p = k < 0.35 ? along(V(1.8 + xoff, 0, -4.8), V(1.8 + xoff, 0, -8.6), k / 0.35) : along(V(1.8 + xoff, 0, -8.6), V(7 + xoff, 0, -9.4), (k - 0.35) / 0.65);
      const a = pose(W, id, p, k < 0.35 ? PI : PI / 2 + 0.15, k > 0 && k < 1, lt);
      return a;
    };
    go('hai', 0.3, 0); go('vy', 1.4, 0.4); const kh = go('khoa', 2.4, -0.3); kh.setFace('pale');
    if (lt > 10.5) { kh.headTurn = ease((lt - 10.5) / 1.5) * 0.8; kh.group.rotation.y = PI * 0.9; kh.animate(0, false, lt); }
    const c = ease(lt / 16);
    cam(W, V(lerp(5.5, 8.5, c), lerp(1.5, 1.7, c), lerp(-15.5, -14, c)), V(lerp(2, 5.5, c), 1.3, lerp(-6.5, -9, c)), 42);
  },
  busstop(W, lt) {
    W.setDawn(1); W.setRain(0); W.lampOn = false; W.neon = 0;
    const vy = pose(W, 'vy', V(5.8, 0.02, -15.0), 0, false, lt, 'smile'); vy.pose = 'sit'; vy.headTurn = -0.5; vy.animate(0, false, lt);
    const kh = pose(W, 'khoa', V(6.7, 0.02, -15.0), 0, false, lt, 'smile'); kh.pose = 'sit'; kh.headTurn = 0.4; kh.animate(0, false, lt);
    pose(W, 'hai', V(lerp(4.5, -1, lt / 7), 0, -10.0), -PI / 2, true, lt);
    cam(W, V(3.5, 1.4, -10.5 - lt * 0.05), V(6.2, 0.9, -15), 40);
  },
  dawnAlone(W, lt) {
    W.setDawn(0.5); W.setRain(0.25); W.lampOn = false; W.neon = 0.2;
    pose(W, 'hai', V(lerp(3, 12, lt / 14), 0, -9.0), PI / 2, true, lt);
    const vy = pose(W, 'vy', V(1.8, 0, -7.6), 0, false, lt, 'sad');
    vy.headTurn = lt > 6 ? -0.4 : 0; vy.animate(0, false, lt);
    const c = ease(lt / 14);
    cam(W, V(lerp(5, 6, c), 1.5, -16), V(lerp(3, 7, c), 1.3, -8), 40);
  },
  adAgain(W, lt) {
    const A = W.SPOT.alley; W.rainCenter.set(A.x, 0, A.z + 20); W.setRain(0.5); W.setDawn(0.3);
    if (!W.alleyAd.userData.old) W.alleyAd.userData.old = W.alleyAd.material.map;
    W.alleyAd.material.map = W.adFresh;
    const c = ease(lt / 12);
    cam(W, V(A.x + lerp(-1, 0.6, c), 1.6, A.z + lerp(-6, -2.1, c)), V(A.x + 1.48, 1.6, A.z - 2), lerp(45, 26, c));
  },
  counterYear(W, lt) {
    W.hum = 0.9; W.flick = lt > 10 && lt < 11.5 ? 1 : 0;
    const hai = pose(W, 'hai', V(4.4, 0, 0.3), -PI / 2, false, lt, 'pale');
    hai.setFace(lt > 11 ? 'hollow' : 'pale');
    if (lt > 8) { const k = clamp((lt - 8) / 5, 0, 1); pose(W, 'sv', along(V(1.8, 0, -6.5), V(2.4, 0, -1), k), k < 1 ? 0 : PI / 2, k < 1, lt); W.doorOpen = lt < 10 ? ease((lt - 8) / 0.8) : 1 - ease((lt - 10) / 1); }
    const c = ease(lt / 15);
    cam(W, V(lerp(1.0, 2.6, c), lerp(1.5, 1.6, c), lerp(1.8, 0.6, c)), V(4.4, 1.5, 0.3), lerp(42, 28, c));
  },
  blackout(W, lt) {
    W.dark = lt < 1.2 ? 0 : 1; W.flick = lt < 1.2 ? 1 : 0; W.lampOn = lt < 3;
    W.film.dread.value = 0.6; W.film.red.value = clamp((lt - 5) / 3, 0, 0.75);
    W.redLight.intensity = lt > 2.5 ? 4 + 2 * Math.sin(lt * 9) : 0;
    const m = pose(W, 'man', V(lerp(2.0, 3.0, ease((lt - 3) / 4)), 0, 0.3), PI / 2, false, lt, 'blank');
    m.setShadow(false); m.group.visible = lt > 2.5 && lt < 10.4;
    // thứ bò trên trần, ngay trên đầu
    const cr = pose(W, 'crawler', V(2.45, 2.97, 0.45), PI / 2 + 0.3, false, lt, 'grin');
    cr.pose = 'ceiling'; cr.group.rotation.z = PI; cr.animate(0, false, lt); cr.group.visible = lt > 5 && lt < 10.4;
    // cô gái tóc dài lao sát vào mặt
    const wk = ease((lt - 10.4) / 0.35);
    const wm = pose(W, 'wom', V(lerp(1.6, 3.3, wk), 0, 0.3), PI / 2, false, lt, 'hollow');
    if (lt > 10.4) W.dark = lt < 10.75 ? 0.2 : 0.55;
    wm.group.visible = lt > 10.4 && !W.bustMesh; wm.headTilt = 0.5;
    if (W.bustMesh && lt > 10.4) {   // mô hình 3D: khuôn mặt há miệng lao tới sát ống kính
      W.bust.visible = true;
      W.placeBust(V(lerp(1.4, 3.62, wk) + Math.sin(lt * 70) * 0.006, 1.6, 0.3), V(4.3, 1.62, 0.3));
      W.bustLight.intensity = 3 + Math.sin(lt * 40) * 1.5;
    }
    const up = ease((lt - 6.5) / 2.5) * (1 - ease((lt - 10.2) / 0.2));
    const shake = lt > 10.4 ? (Math.sin(lt * 90) * 0.02) : 0;
    cam(W, V(4.3, 1.62, 0.3 + shake), V(lerp(lerp(0, 3.2, ease((lt - 3) / 5)), 2.3, up), (lt > 10.4 ? 1.5 : lerp(lerp(1.3, 1.8, ease((lt - 3) / 5)), 3.1, up)), 0.3 + shake), lt > 10.4 ? 44 : 62);
  },
};

// ---------- cảnh 2D ----------
const FONT = '"Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
const HAND = '"Patrick Hand", "Comic Sans MS", "Segoe Print", cursive';
function txt(g, s, x, y, size, color = '#fff', weight = 700, align = 'center', font = FONT) {
  g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y);
}
function wrap(g, s, maxW) {
  const out = []; let line = '';
  for (const w of s.split(' ')) { if (g.measureText(line + w).width > maxW && line) { out.push(line.trim()); line = ''; } line += w + ' '; }
  if (line.trim()) out.push(line.trim());
  return out;
}
function rainLines(g, t, n, alpha) {
  nseed = 99; g.strokeStyle = `rgba(170,190,220,${alpha})`; g.lineWidth = 1.5; g.beginPath();
  for (let i = 0; i < n; i++) { const x = nr() * VW, sp = 900 + nr() * 700, y = (nr() * VH + t * sp) % (VH + 100) - 50; g.moveTo(x, y); g.lineTo(x - 6, y + 34); }
  g.stroke();
}
function paper(g, x, y, w, h, col = '#efe2a8') {
  g.fillStyle = col; g.fillRect(x, y, w, h);
  nseed = 5; for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(120,90,40,${nr() * 0.06})`; g.beginPath(); g.arc(x + nr() * w, y + nr() * h, nr() * 40, 0, 7); g.fill(); }
}
function bokeh(g, t, n, cols) {
  nseed = 7;
  for (let i = 0; i < n; i++) {
    const x = (nr() * VW * 1.2 - t * 8 * (0.5 + nr())) % VW, y = VH * 0.3 + nr() * VH * 0.5, r = 20 + nr() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = cols[i % cols.length];
    gr.addColorStop(0, c + '55'); gr.addColorStop(0.7, c + '22'); gr.addColorStop(1, c + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}
function neonText(g, s, x, y, size, col, on) {
  g.save(); g.shadowColor = col; g.shadowBlur = 40 * on; txt(g, s, x, y, size, on > 0.5 ? '#eafff5' : '#2a3a33', 900); g.shadowBlur = 80 * on; txt(g, s, x, y, size, on > 0.5 ? col : '#1a2420', 900); g.restore();
}
function chapter(g, lt, big, small, clock) {
  g.fillStyle = '#030405'; g.fillRect(0, 0, VW, VH);
  const a = ease(lt / 1.2) * (1 - ease((lt - 6) / 1));
  g.globalAlpha = a;
  txt(g, clock, VW / 2, VH / 2 - 120, 46, '#ff3b2a', 700, 'center', '"Courier New", monospace');
  neonText(g, big, VW / 2, VH / 2, 120, '#2cff9a', (Math.sin(lt * 37) > -0.85 ? 1 : 0.2));
  txt(g, small, VW / 2, VH / 2 + 110, 34, '#9aa6b3', 500);
  g.globalAlpha = 1;
}

const CARDS = {
  city(g, lt) {
    g.fillStyle = '#05060a'; g.fillRect(0, 0, VW, VH);
    bokeh(g, lt, 28, ['#ffb060', '#ff4b3a', '#7fb6ff', '#2cff9a']);
    rainLines(g, lt, 260, 0.35);
  },
  phone(g, lt) {
    g.fillStyle = '#06070a'; g.fillRect(0, 0, VW, VH);
    bokeh(g, lt + 20, 14, ['#ffb060', '#7fb6ff']);
    const s = 1 + lt * 0.006; g.save(); g.translate(VW / 2, VH / 2 + 20); g.scale(s, s); g.rotate(-0.04);
    g.fillStyle = '#111'; roundRect(g, -230, -470, 460, 940, 50); g.fill();
    g.fillStyle = '#0f1520'; roundRect(g, -210, -440, 420, 880, 34); g.fill();
    g.fillStyle = '#1b2636'; g.fillRect(-210, -400, 420, 90);
    txt(g, 'Số lạ', -60, -355, 30, '#fff', 700, 'left'); txt(g, '+84 9•• ••• 182', -60, -325, 20, '#8aa', 400, 'left');
    g.fillStyle = '#555'; g.beginPath(); g.arc(-130, -355, 30, 0, 7); g.fill();
    const msgs = [[1.2, 'Anh Hải.'], [2.8, 'Hạn chót là thứ Sáu.'], [4.5, '182.000.000đ'], [6.5, 'Bọn em biết nhà bà già với con bé ở đâu.'], [8.6, 'Đừng để bọn em phải lên.']];
    let y = -270;
    for (const [at, m] of msgs) {
      if (lt < at) break;
      const a = ease((lt - at) / 0.3);
      g.globalAlpha = a; g.font = `500 26px ${FONT}`;
      const lines = wrap(g, m, 290); const h = lines.length * 36 + 24;
      g.fillStyle = m.includes('182') ? '#5b1a1a' : '#2a3342'; roundRect(g, -190, y, 330, h, 18); g.fill();
      lines.forEach((l, i) => txt(g, l, -170, y + 30 + i * 36, 26, m.includes('182') ? '#ff8a80' : '#e6edf5', m.includes('182') ? 800 : 500, 'left'));
      y += h + 16; g.globalAlpha = 1;
    }
    g.restore();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, VW, VH);
    const vg = g.createRadialGradient(VW / 2, VH / 2, 200, VW / 2, VH / 2, 1100); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.9)');
    g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
  },
  rules(g, lt) {
    g.fillStyle = '#020203'; g.fillRect(0, 0, VW, VH);
    const sc = lerp(1.0, 1.35, ease(lt / 13));
    g.save(); g.translate(VW / 2, VH / 2 - lerp(0, 260, ease(lt / 13))); g.scale(sc, sc); g.rotate(0.03);
    paper(g, -520, -480, 1040, 1180);
    txt(g, 'QUY ĐỊNH CA ĐÊM', 0, -410, 62, '#5b0f0f', 900);
    txt(g, 'Tiệm 24h Đèn Khuya — dành cho nhân viên trực 23:00 – 05:00', 0, -350, 22, '#5b4a2a', 500);
    let y = -290;
    g.font = `500 25px ${FONT}`;
    D.rules.forEach((r, i) => {
      const hl = Math.floor(lt / 1.3) % D.rules.length === i;
      const lines = wrap(g, r.text, 880);
      if (hl) { g.fillStyle = 'rgba(179,18,27,0.12)'; g.fillRect(-500, y - 22, 1000, lines.length * 34 + 14); }
      txt(g, r.n + '.', -470, y, 28, '#5b0f0f', 900, 'left');
      lines.forEach((l, k) => txt(g, l, -430, y + k * 34, 25, hl ? '#3a0505' : '#222', hl ? 700 : 500, 'left'));
      y += lines.length * 34 + 22;
    });
    g.restore();
    const fx = VW / 2 + Math.sin(lt * 0.7) * 260, fy = VH / 2 + Math.cos(lt * 0.5) * 120;
    const vg = g.createRadialGradient(fx, fy, 150, fx, fy, 900); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.93)');
    g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
  },
  title(g, lt) {
    g.fillStyle = '#020304'; g.fillRect(0, 0, VW, VH);
    rainLines(g, lt, 160, 0.18);
    const on = lt < 1 ? (Math.sin(lt * 50) > 0 ? 1 : 0.1) : (Math.sin(lt * 31) * Math.sin(lt * 7) > 0.92 ? 0.2 : 1);
    neonText(g, 'ĐÈN KHUYA', VW / 2, VH / 2 - 40, 190, '#2cff9a', on);
    g.globalAlpha = ease((lt - 2) / 1.5);
    txt(g, 'CA ĐÊM  ·  23:00 – 05:00', VW / 2, VH / 2 + 110, 40, '#ff3b2a', 700, 'center', '"Courier New", monospace');
    txt(g, 'Chín quy định. Ba đêm. Một cái tên không ai được nhớ.', VW / 2, VH / 2 + 180, 30, '#9aa6b3', 400);
    g.globalAlpha = 1;
  },
  photo(g, lt) {
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, VW, VH);
    g.save(); g.translate(VW / 2, VH / 2); g.rotate(-0.05 + lt * 0.002); const s = 1 + lt * 0.01; g.scale(s, s);
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(-300, -340, 620, 720);
    g.fillStyle = '#f3efe6'; g.fillRect(-310, -360, 620, 720);
    const pc = document.createElement('canvas'); pc.width = pc.height = 540; const pg = pc.getContext('2d');
    const gr = pg.createLinearGradient(0, 0, 0, 540); gr.addColorStop(0, '#2b3b36'); gr.addColorStop(1, '#11201b'); pg.fillStyle = gr; pg.fillRect(0, 0, 540, 540);
    pg.fillStyle = '#9effd2'; pg.globalAlpha = 0.25; pg.fillRect(40, 30, 460, 70); pg.globalAlpha = 1;
    drawPortrait(pg, 'khoa', 60, 80, 460, 'smile', false);
    g.filter = 'sepia(0.45) contrast(1.05)'; g.drawImage(pc, -280, -330, 560, 560); g.filter = 'none';
    txt(g, 'anh Khoa — ngày đầu đi làm', 0, 290, 40, '#2a3a6a', 400, 'center', HAND);
    g.restore();
    const vg = g.createRadialGradient(VW / 2, VH / 2, 300, VW / 2, VH / 2, 1100); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.85)');
    g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
  },
  night2: (g, lt) => chapter(g, lt, 'ĐÊM THỨ HAI', 'Đừng nhấc máy. Đừng mở cửa.', '23:00'),
  night3: (g, lt) => chapter(g, lt, 'ĐÊM CUỐI', 'Mười tiếng đếm là một cánh cửa.', '23:00'),
  call(g, lt) {
    g.fillStyle = '#07080b'; g.fillRect(0, 0, VW, VH);
    g.save(); g.translate(VW / 2, VH / 2);
    g.fillStyle = '#111'; roundRect(g, -250, -480, 500, 960, 54); g.fill();
    const pc = document.createElement('canvas'); pc.width = pc.height = 460; const pg = pc.getContext('2d');
    drawPortrait(pg, 'na', 0, 0, 460, lt > 7 ? 'sad' : 'normal', true);
    g.drawImage(pc, -230, -440, 460, 860);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(-230, -440, 460, 120);
    txt(g, 'Na 🌸', 0, -400, 34, '#fff', 800); txt(g, '00:' + String(Math.floor(lt)).padStart(2, '0'), 0, -360, 24, '#cde', 500);
    g.fillStyle = '#d63031'; g.beginPath(); g.arc(0, 360, 44, 0, 7); g.fill(); txt(g, '✆', 0, 362, 40, '#fff', 700);
    g.restore();
  },
  logbook(g, lt) {
    g.fillStyle = '#0a0806'; g.fillRect(0, 0, VW, VH);
    g.save(); g.translate(VW / 2, VH / 2 + 10); g.rotate(0.02); const s = 1 + lt * 0.006; g.scale(s, s);
    g.fillStyle = '#3a1a12'; g.fillRect(-760, -440, 1520, 900);
    paper(g, -740, -420, 730, 860, '#e9e0c8'); paper(g, 10, -420, 730, 860, '#e6dcc2');
    g.strokeStyle = 'rgba(80,110,160,0.35)'; g.lineWidth = 2;
    for (let y = -340; y < 420; y += 48) { g.beginPath(); g.moveTo(-720, y); g.lineTo(-30, y); g.moveTo(30, y); g.lineTo(720, y); g.stroke(); }
    txt(g, 'SỔ NHIỆT ĐỘ — TỦ 3', -375, -380, 34, '#7b1e1e', 700, 'center', HAND);
    nseed = 3;
    for (let i = 0; i < 14; i++) txt(g, `Đêm ${27 + i}   01:00   4°C    02:00   4°C`, -700, -320 + i * 48, 30, '#26304a', 400, 'left', HAND);
    const entries = [[6, 'Đêm 41. Tủ số 3 lại âm. Tôi ghi 4.', 0], [8.5, 'Tôi luôn ghi 4.', 0], [12, 'Đêm 58. Có người trong gương.', 0.5], [14, 'Tôi không quay lại.', 0.5], [17, 'Nếu ai đọc được:', 1.2], [19, 'tôi là Nguyễn Minh Khoa.', 1.6], [21, 'Tôi đã từng ở đây.', 2.2]];
    let y = -320;
    for (const [at, s2, shake] of entries) {
      if (lt < at) break;
      const n = Math.floor(clamp((lt - at) / 1.6, 0, 1) * s2.length);
      g.save(); g.translate(Math.sin(lt * 40) * shake, 0);
      txt(g, s2.slice(0, n), 60, y, shake > 1 ? 38 : 34, shake > 1 ? '#5b0f0f' : '#1d2440', 400, 'left', HAND);
      g.restore(); y += shake > 1 ? 70 : 56;
    }
    g.restore();
    const vg = g.createRadialGradient(VW / 2 + 300, VH / 2, 200, VW / 2, VH / 2, 1200); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.92)');
    g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
  },
  oneYear(g, lt) { g.fillStyle = '#000'; g.fillRect(0, 0, VW, VH); g.globalAlpha = ease(lt / 1.5) * (1 - ease((lt - 7) / 1.5)); txt(g, 'MỘT NĂM SAU', VW / 2, VH / 2, 90, '#d8d4cc', 300); g.globalAlpha = 1; },
  newRules(g, lt) {
    g.fillStyle = '#020203'; g.fillRect(0, 0, VW, VH);
    g.save(); g.translate(VW / 2, VH / 2 - 40); const s = lerp(1, 1.6, ease(lt / 10)); g.scale(s, s);
    paper(g, -480, -300, 960, 600, '#f2ecc8');
    txt(g, 'QUY ĐỊNH CA ĐÊM (bản mới)', 0, -240, 48, '#5b0f0f', 900);
    txt(g, '7. Gương cầu trên trần chỉ dùng để trông hàng…', -430, -140, 28, '#555', 500, 'left');
    g.fillStyle = 'rgba(179,18,27,0.13)'; g.fillRect(-450, -70, 900, 120);
    txt(g, '8. Không có nhân viên nào tên', -430, -30, 34, '#222', 700, 'left');
    txt(g, 'Hải. Chưa từng có.', -430, 20, 34, '#b3121b', 900, 'left');
    txt(g, '9. Lúc 05:00, tắt đèn cửa trước…', -430, 110, 28, '#555', 500, 'left');
    g.restore();
    const vg = g.createRadialGradient(VW / 2, VH / 2, 200, VW / 2, VH / 2, 1000); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.92)');
    g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
  },
  endTrue: (g, lt) => endCard(g, lt, 'true', '#ffd27a'),
  endNormal: (g, lt) => endCard(g, lt, 'normal', '#9fc4e8'),
  endDark: (g, lt) => endCard(g, lt, 'dark', '#b3121b'),
  endDeath: (g, lt) => endCard(g, lt, 'death', '#ff3b2a'),
};
function endCard(g, lt, k, col) {
  const e = D.endings[k];
  const gr = g.createLinearGradient(0, 0, 0, VH);
  gr.addColorStop(0, k === 'true' ? '#1b1410' : '#020203'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  g.globalAlpha = ease(lt / 1.5);
  txt(g, 'KẾT THÚC', VW / 2, VH / 2 - 130, 36, '#8b95a1', 500);
  g.save(); g.shadowColor = col; g.shadowBlur = 40; txt(g, e.title, VW / 2, VH / 2 - 40, 110, col, 900); g.restore();
  g.globalAlpha = ease((lt - 1.5) / 1.5);
  txt(g, e.text, VW / 2, VH / 2 + 70, 34, '#d8dde3', 400);
  g.globalAlpha = ease((lt - 4) / 1.5) * 0.7;
  txt(g, 'ĐÈN KHUYA — một câu chuyện ca đêm', VW / 2, VH - 120, 24, '#6f7884', 500);
  g.globalAlpha = 1;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ---------- trình chiếu ----------
/**
 * Tạo bộ chiếu phim trên thế giới W và canvas phủ `overlay`.
 *   const P = createCine(W, overlay); P.play('intro', onEnd); P.seek(t); P.skip();
 */
export function createCine(W, overlay, opt = {}) {
  const g = overlay.getContext('2d');
  let film = null, t = 0, playing = false, onEnd = null, ctx = null, bus = null, lastSub = -1, raf = 0, last = 0;
  const sizeOverlay = () => {
    const dpr = opt.record ? 1 : Math.min(devicePixelRatio, 2);
    const w = overlay.clientWidth || VW, h = overlay.clientHeight || VH;
    if (overlay.width !== Math.round(w * dpr)) { overlay.width = Math.round(w * dpr); overlay.height = Math.round(h * dpr); }
  };
  function drawOverlay(tt) {
    sizeOverlay();
    const ow = overlay.width, oh = overlay.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ow, oh);
    const shot = film.shots.find((s) => tt >= s.from && tt < s.to) || film.shots[film.shots.length - 1];
    const lt = tt - shot.from;
    // vùng 16:9 lấp đầy (cover) màn hình
    const k = Math.max(ow / VW, oh / VH);
    const ox = (ow - VW * k) / 2, oy = (oh - VH * k) / 2;
    g.setTransform(k, 0, 0, k, ox, oy);
    if (shot.kind === 'card') CARDS[shot.card](g, lt);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // khung điện ảnh
    if (shot.kind === 'world') { const bar = Math.max(0, (oh - ow / 2.35) / 2); g.fillStyle = '#000'; g.fillRect(0, 0, ow, bar); g.fillRect(0, oh - bar, ow, bar); }
    // mờ dần giữa hai cảnh
    const edge = Math.min(lt, shot.to - tt);
    const fadeA = 1 - ease(edge / 0.6);
    if (fadeA > 0.001) { g.fillStyle = `rgba(0,0,0,${fadeA})`; g.fillRect(0, 0, ow, oh); }
    // phụ đề
    const sub = film.subs.find((s) => tt >= s[0] && tt < s[1]);
    if (sub) {
      const s = Math.min(ow / VW, oh / VH);
      const band = g.createLinearGradient(0, oh * 0.72, 0, oh);
      band.addColorStop(0, 'rgba(0,0,0,0)'); band.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = band; g.fillRect(0, oh * 0.72, ow, oh * 0.28);
      const c = D.characters[sub[2]];
      const a = ease((tt - sub[0]) / 0.25) * (1 - ease((tt - sub[1] + 0.25) / 0.25));
      g.globalAlpha = a;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const fs = Math.round(40 * s), y = oh - Math.max(60 * s, (oh - ow / 2.35) / 2 * 0.5 + 20 * s);
      g.font = `600 ${fs}px ${FONT}`;
      const lines = wrap(g, sub[3], ow * 0.8);
      lines.forEach((l, i) => {
        const yy = y - (lines.length - 1 - i) * fs * 1.25;
        g.lineWidth = fs * 0.16; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(l, ow / 2, yy);
        g.fillStyle = sub[2] === 'voice' ? '#ff8a80' : '#fff'; g.fillText(l, ow / 2, yy);
      });
      if (c && c.name && sub[2] !== 'sys') {
        g.font = `800 ${Math.round(26 * s)}px ${FONT}`; g.fillStyle = sub[2] === 'voice' ? '#ff3b2a' : '#ffd27a';
        g.fillText(c.name.toUpperCase(), ow / 2, y - lines.length * fs * 1.25 - 4 * s);
      }
      g.globalAlpha = 1;
    }
    return shot;
  }
  function frame(tt, dt) {
    const shot = film.shots.find((s) => tt >= s.from && tt < s.to) || film.shots[film.shots.length - 1];
    if (shot.kind === 'world') {
      resetEnv(W);
      SETS[shot.set](W, tt - shot.from);
      W.film.grain.value = 0.09;
      W.render(dt, tt + 100);
    } else {
      // cảnh 2D phủ kín màn hình: không cần vẽ 3D phía sau
    }
    drawOverlay(tt);
  }
  function stopAudio() { if (bus) { try { bus.disconnect(); } catch (e) { /* đã ngắt */ } bus = null; } }
  function startAudio() {
    if (opt.muted) return;
    try {
      ctx = opt.audioCtx || ctx || new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume(); stopAudio();
      bus = scheduleFilm(ctx, opt.audioOut || ctx.destination, film, t, ctx.currentTime + 0.05);
    } catch (e) { /* không có âm thanh vẫn chiếu được */ }
  }
  function loop(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
    if (t >= film.duration) { finish(); return; }
    // giọng đọc phụ đề
    const i = film.subs.findIndex((s) => t >= s[0] && t < s[1]);
    if (i !== lastSub) { lastSub = i; if (i >= 0 && film.subs[i][2] !== 'sys') Voice.say(film.subs[i][2], film.subs[i][3]); }
    frame(t, dt);
    raf = requestAnimationFrame(loop);
  }
  function finish() {
    playing = false; stopAudio(); Voice.stop(); cancelAnimationFrame(raf);
    W.filmMode = false; resetEnv(W);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, overlay.width, overlay.height);
    const cb = onEnd; onEnd = null; film = null;
    if (cb) cb();
  }
  return {
    get playing() { return playing; },
    get time() { return t; },
    get film() { return film; },
    load(id) { film = Object.assign({ id }, D.films[id]); t = 0; lastSub = -1; W.filmMode = true; return film; },
    play(id, cb) { this.load(id); onEnd = cb; playing = true; last = performance.now(); startAudio(); raf = requestAnimationFrame(loop); },
    /** Vẽ đúng khung ở giây s (dùng khi xuất MP4). */
    seek(s) { t = clamp(s, 0, film.duration - 0.001); frame(t, 1 / 30); },
    skip() { if (film) finish(); },
    async renderAudio() {
      const rate = 44100;
      const oc = new OfflineAudioContext(2, Math.ceil(rate * film.duration), rate);
      scheduleFilm(oc, oc.destination, film, 0, 0);
      const bytes = toWav(await oc.startRendering());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(s);
    },
  };
}
