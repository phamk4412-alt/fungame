// Bẻ Cua — vòng lặp game, điều khiển, camera, giao diện lái, menu, lưu thành tích.
import * as THREE from 'three';
import { BIKES, TRACKS, RULES, MEDALS } from './data.js';
import { buildTrack, STEP } from './track.js';
import { Bike, makeInput, robotInput } from './physics.js';
import { World } from './world.js';
import { buildBike } from './models.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches || params.has('touch');
if (touch) document.body.classList.add('touch');
const LOW = params.get('q') === 'low' || (touch && params.get('q') !== 'high');

// ---------- lưu ----------
const SAVE_KEY = 'bachcua.save';
function loadSave() {
  try { return { best: {}, ghosts: {}, track: 'may', bike: 'so', ghost: true, sound: true, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; }
  catch { return { best: {}, ghosts: {}, track: 'may', bike: 'so', ghost: true, sound: true }; }
}
const save = loadSave();
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }
  catch { save.ghosts = {}; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* đầy bộ nhớ */ } }
}

// ---------- dựng sẵn các con đèo ----------
const tracks = Object.fromEntries(TRACKS.map((t) => [t.id, buildTrack(t)]));
const medalCache = {};
/** Thời gian huy chương: người lái tự động chạy thử một lượt rồi cộng dư ra. */
function medalTimes(tid, bid) {
  const key = tid + '/' + bid;
  if (medalCache[key]) return medalCache[key];
  const b = new Bike(BIKES.find((x) => x.id === bid), tracks[tid]);
  const inp = makeInput();
  for (let i = 0; i < 60 * 900 && !b.finished; i++) { robotInput(b, inp, 0.95); b.step(1 / 60, inp); }
  const gold = Math.ceil(b.time + 1);
  return (medalCache[key] = { vang: gold, bac: Math.ceil(gold * 1.12), dong: Math.ceil(gold * 1.3) });
}
function medalFor(tid, bid, time) {
  const m = medalTimes(tid, bid);
  return time <= m.vang ? 'vang' : time <= m.bac ? 'bac' : time <= m.dong ? 'dong' : null;
}
const medalIcon = (id) => (MEDALS.find((m) => m.id === id) || {}).icon || '';
function bestMedal(tid) {
  const b = save.best[tid] || {};
  let best = null;
  for (const bid in b) {
    const m = b[bid].medal;
    if (m && (!best || MEDALS.findIndex((x) => x.id === m) < MEDALS.findIndex((x) => x.id === best))) best = m;
  }
  return best;
}
const unlocked = (i) => params.has('all') || i === 0 || !!bestMedal(TRACKS[i - 1].id);
const fmt = (t) => {
  if (!isFinite(t)) return '–';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
};

// ---------- three ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.25 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 12000);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const sound = new Sound();
sound.setOn(save.sound);

// ---------- trạng thái ----------
const G = {
  mode: 'menu', track: null, world: null, bike: null, model: null, ghostModel: null, ghostData: null,
  rec: [], recT: 0, count: 0, finishT: 0, view: 0, cineT: 0, lamp: null, robot: params.has('robot'),
  camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), camInit: false, fov: 62, popT: 0,
};
const inp = makeInput();

/** Dựng thế giới và xe cho con đèo + xe đang chọn. */
function load(tid, bid) {
  const key = tid + '/' + bid + '/' + LOW;
  if (G.key === key) return;
  G.key = key;
  if (G.world) { G.world.dispose(); scene.remove(G.model.root); if (G.ghostModel) scene.remove(G.ghostModel.root); }
  if (G.lamp) { scene.remove(G.lamp, G.lamp.target); G.lamp = null; }
  const track = tracks[tid];
  const spec = BIKES.find((b) => b.id === bid);
  G.track = track; G.spec = spec;
  G.world = new World(scene, track, LOW ? { trees: 1200, terrainStep: 7, shadow: true } : {});
  renderer.toneMappingExposure = G.world.T.exposure;
  G.world.sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
  G.model = buildBike(spec, { lamp: G.world.T.night ? 3 : 1 });
  scene.add(G.model.root);
  G.ghostModel = buildBike(spec, { ghost: true });
  scene.add(G.ghostModel.root);
  G.ghostModel.root.visible = false;
  if (G.world.T.night) {
    const l = new THREE.SpotLight(0xfff1d6, 900, 140, 0.5, 0.5, 1.6);
    l.castShadow = false;
    scene.add(l, l.target);
    G.lamp = l;
  }
  G.bike = new Bike(spec, track);
  G.camInit = false;
}

// ---------- điều khiển ----------
const keys = {};
const touchK = {};
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (G.mode === 'race' || G.mode === 'count') {
    if (e.code === 'Escape' || e.code === 'KeyP') pause(true);
    if (e.code === 'KeyR') startRace();
    if (e.code === 'KeyV') G.view = (G.view + 1) % 3;
  } else if (G.mode === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) pause(false);
  else if (G.mode === 'result' && (e.code === 'Enter' || e.code === 'KeyR')) startRace();
  else if (G.mode === 'menu' && e.code === 'Enter') startRace();
  if (e.code === 'KeyM') { save.sound = !save.sound; sound.setOn(save.sound); $('optSound').checked = save.sound; persist(); }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (G.mode === 'race') pause(true); });
for (const b of document.querySelectorAll('.touchPad button')) {
  const k = b.dataset.k;
  const on = (e) => { e.preventDefault(); if (k === 'pause') { pause(true); return; } touchK[k] = true; b.classList.add('on'); sound.start(); };
  const off = (e) => { e.preventDefault(); touchK[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
}

let kbLean = 0;
/** Đọc bàn phím, nút cảm ứng, tay cầm thành ga/phanh/góc nghiêng mong muốn. */
function readInput(dt) {
  const b = G.bike;
  const L = keys.KeyA || keys.ArrowLeft || touchK.left, Rt = keys.KeyD || keys.ArrowRight || touchK.right;
  const gas = keys.KeyW || keys.ArrowUp || touchK.gas, brk = keys.KeyS || keys.ArrowDown || keys.Space || touchK.brake;
  const push = keys.ShiftLeft || keys.ShiftRight;
  const dir = (Rt ? 1 : 0) - (L ? 1 : 0);
  // giữ phím: đổ thêm; bấm phím ngược: dựng xe nhanh; thả phím: giữ gần nguyên góc, tự dựng rất chậm
  if (dir) kbLean = clamp(kbLean + dir * dt * (dir * kbLean < 0 ? 4.5 : 3.0), -1, 1);
  else kbLean -= Math.sign(kbLean) * Math.min(Math.abs(kbLean), dt * 0.4);
  const limit = push ? b.spec.maxLean * DEG : b.safeLean() * 0.97;
  inp.leanT = kbLean * limit;
  inp.throttle = gas ? 1 : 0;
  inp.brake = brk ? 1 : 0;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    const ax = p.axes[0] || 0;
    if (Math.abs(ax) > 0.08) inp.leanT = Math.sign(ax) * ((Math.abs(ax) - 0.08) / 0.92) * b.spec.maxLean * DEG;
    const rt = p.buttons[7] ? p.buttons[7].value : 0, lt = p.buttons[6] ? p.buttons[6].value : 0;
    if (rt > 0.05) inp.throttle = rt;
    if (lt > 0.05 || (p.buttons[0] && p.buttons[0].pressed)) inp.brake = Math.max(lt, p.buttons[0] && p.buttons[0].pressed ? 1 : 0);
    if (p.buttons[9] && p.buttons[9].pressed && !G.padStart) pause(G.mode !== 'pause');
    G.padStart = p.buttons[9] && p.buttons[9].pressed;
  }
}

// ---------- vòng đua ----------
function startRace() {
  sound.start();
  load(save.track, save.bike);
  G.bike = new Bike(G.spec, G.track);
  G.mode = 'count';
  G.count = RULES.countdown + 0.6;
  G.lastBeep = 99;
  G.rec = []; G.recT = 0;
  G.finishT = 0;
  G.camInit = false;
  kbLean = 0;
  const gk = save.track;
  G.ghostData = save.ghost && save.ghosts[gk] ? save.ghosts[gk] : null;
  G.ghostModel.root.visible = !!G.ghostData;
  $('popups').innerHTML = '';
  $('banner').classList.add('hidden');
  show('hud');
  document.body.classList.add('racing');
  $('hTrack').textContent = G.track.spec.name + ' · ' + G.spec.name;
  G.medals = medalTimes(save.track, save.bike);
}

function show(which) {
  for (const id of ['menu', 'help', 'pause', 'result']) $(id).classList.toggle('hidden', id !== which);
  $('hud').classList.toggle('hidden', !(which === 'hud' || which === 'pause'));
}

function pause(on) {
  if (on && (G.mode === 'race' || G.mode === 'count')) { G.prevMode = G.mode; G.mode = 'pause'; show('pause'); sound.mute(true); }
  else if (!on && G.mode === 'pause') { G.mode = G.prevMode; show('hud'); sound.mute(false); }
}

function finish() {
  const b = G.bike, tid = save.track, bid = save.bike;
  const time = b.time, medal = medalFor(tid, bid, time);
  const prev = (save.best[tid] || {})[bid];
  const rec = !prev || time < prev.time;
  save.best[tid] = save.best[tid] || {};
  if (rec) save.best[tid][bid] = { time, score: Math.max(b.stats.score, prev ? prev.score : 0), medal: medal || (prev && prev.medal) || null };
  else if (b.stats.score > prev.score) prev.score = b.stats.score;
  if (medal && prev && prev.medal && MEDALS.findIndex((m) => m.id === prev.medal) < MEDALS.findIndex((m) => m.id === medal)) save.best[tid][bid].medal = prev.medal;
  const g = save.ghosts[tid];
  if (!g || time < g.time) save.ghosts[tid] = { time, bike: bid, d: G.rec };
  persist();
  const m = G.medals;
  $('rMedal').textContent = medal ? medalIcon(medal) : '🏁';
  $('rTitle').textContent = (medal ? 'Huy chương ' + MEDALS.find((x) => x.id === medal).name : 'Về đích') + (rec && prev ? ' · Kỷ lục mới!' : '');
  const st = b.stats;
  $('rStats').innerHTML = [
    [fmt(time), 'thời gian'], [st.score.toLocaleString('vi-VN'), 'điểm bẻ cua'], [st.topLean.toFixed(0) + '°', 'nghiêng sâu nhất'],
    [st.clean + '/' + st.corners, 'cua sạch'], ['×' + st.bestCombo, 'chuỗi dài nhất'], [st.crashes, 'lần ngã'],
    [st.kneeTime.toFixed(1) + ' s', 'chạm gối'], [Math.round(st.topSpeed * 3.6) + ' km/h', 'tốc độ cao nhất'],
    [prev ? fmt(Math.min(prev.time, time)) : fmt(time), 'kỷ lục của bạn'],
  ].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  $('rMedals').innerHTML = MEDALS.map((x) => `<span class="${medal && MEDALS.findIndex((y) => y.id === medal) <= MEDALS.indexOf(x) ? 'got' : ''}">${x.icon} ${fmt(m[x.id])}</span>`).join('');
  const ti = TRACKS.findIndex((t) => t.id === tid);
  $('nextBtn').classList.toggle('hidden', !(ti < TRACKS.length - 1 && unlocked(ti + 1)));
  G.mode = 'result';
  show('result');
  document.body.classList.remove('racing');
}

// ---------- hiệu ứng, giao diện ----------
function popup(html, cls = '') {
  const d = document.createElement('div');
  d.className = 'pop ' + cls;
  d.innerHTML = html;
  const box = $('popups');
  while (box.children.length > 2) box.firstChild.remove();
  box.appendChild(d);
  setTimeout(() => d.remove(), 1700);
}

function handleEvents(ev) {
  for (const e of ev) {
    if (e.type === 'corner') {
      if (e.clean) {
        const title = e.peak >= 46 ? 'BẺ CUA THẦN SẦU!' : e.knee ? 'CHẠM GỐI ĐẸP!' : e.peak >= 30 ? 'CUA MƯỢT' : 'QUA CUA';
        popup(`${title}<small>+${e.pts.toLocaleString('vi-VN')} · ${e.peak.toFixed(0)}° · ×${e.mult.toFixed(2).replace('.', ',')}</small>`);
        if (G.mode === 'race') sound.ding(e.combo);
      } else popup(`Ra lề, mất chuỗi<small>+${e.pts.toLocaleString('vi-VN')}</small>`, 'bad');
    } else if (e.type === 'knee') {
      if (G.mode === 'race' && G.bike.time - (G.kneePop || -9) > 4) { G.kneePop = G.bike.time; popup('CHẠM GỐI!', 'knee'); }
    } else if (e.type === 'crash') {
      $('banner').innerHTML = `${e.reason.toUpperCase()}!<small>${Math.round(e.speed * 3.6)} km/h · dựng xe lại sau giây lát</small>`;
      $('banner').classList.remove('hidden');
      if (G.mode === 'race') sound.crash();
    } else if (e.type === 'respawn') {
      $('banner').classList.add('hidden');
    } else if (e.type === 'finish') {
      G.finishT = 0.001;
      $('banner').innerHTML = 'VỀ ĐÍCH!<small>' + fmt(e.time) + '</small>';
      $('banner').style.color = '#ffcf73';
      $('banner').classList.remove('hidden');
      setTimeout(() => { $('banner').style.color = ''; }, 2500);
    }
  }
}

const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
function effects(dt) {
  const b = G.bike, w = G.world, m = G.model;
  const fx = Math.sin(b.h), fz = Math.cos(b.h), rx = -Math.cos(b.h), rz = Math.sin(b.h);
  if (b.knee && b.state === 'ride') {
    m.kneeWorld(b, tmpV);
    tmpV.y = Math.max(b.y + 0.03, tmpV.y - 0.05);
    for (let i = 0; i < 4; i++) {
      tmpV2.set(-fx * b.v * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 2, Math.random() * 2.5, -fz * b.v * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 2);
      w.sparks.spawn(tmpV, tmpV2, 0.25 + Math.random() * 0.35, { r: 1, g: 0.55 + Math.random() * 0.3, b: 0.15 });
    }
  }
  if (b.state === 'crash' && b.v > 1.5) {
    for (let i = 0; i < 6; i++) {
      tmpV.set(b.x + (Math.random() - 0.5), b.y + 0.15, b.z + (Math.random() - 0.5));
      tmpV2.set(-fx * b.v * 0.4 + (Math.random() - 0.5) * 3, Math.random() * 3, -fz * b.v * 0.4 + (Math.random() - 0.5) * 3);
      w.sparks.spawn(tmpV, tmpV2, 0.3 + Math.random() * 0.4, { r: 1, g: 0.6, b: 0.2 });
    }
  }
  const rear = { x: b.x - fx * 0.6, y: b.y + 0.1, z: b.z - fz * 0.6 };
  if (b.surface === 'le' && b.v > 3) {
    for (let i = 0; i < 2; i++) w.dust.spawn(rear, { x: (Math.random() - 0.5) * 2, y: 0.8 + Math.random(), z: (Math.random() - 0.5) * 2 }, 1.4, { r: 0.55, g: 0.48, b: 0.36 });
  }
  if (b.usage > 1 && b.v > 4 && b.state === 'ride') {
    for (let i = 0; i < 2; i++) w.dust.spawn(rear, { x: rx * Math.sign(b.phi) * -2 + (Math.random() - 0.5), y: 0.6, z: rz * Math.sign(b.phi) * -2 + (Math.random() - 0.5) }, 1.2, { r: 0.75, g: 0.75, b: 0.75 });
  }
  w.update(dt);
}

function updateCamera(dt, cine) {
  const b = G.bike, m = G.model;
  const fx = Math.sin(b.h), fz = Math.cos(b.h);
  const rx = -Math.cos(b.h), rz = Math.sin(b.h);
  const pos = tmpV, look = tmpV2;
  let roll = 0, fov = 60 + clamp(b.v, 0, 60) * 0.32;
  const k = 1 - Math.exp(-dt * (cine ? 3 : 7));
  if (cine) {
    // menu: đổi góc máy quay mỗi 7 giây
    G.cineT += dt;
    const shot = Math.floor(G.cineT / 7) % 4;
    const offs = [[-5.5, 1.4, 1.2], [1.5, 0.6, 4.5], [7, 1.0, -3], [-2.5, 2.6, -3.5]][shot];
    pos.set(b.x + fx * offs[0] + rx * offs[2], b.y + offs[1], b.z + fz * offs[0] + rz * offs[2]);
    look.set(b.x + fx * 1.5, b.y + 0.9, b.z + fz * 1.5);
    roll = b.phi * 0.15;
    fov = 50;
    if (shot !== G.lastShot) { G.camInit = false; G.lastShot = shot; }
  } else if (G.view === 1) {
    // góc nhìn người lái
    m.helmet.getWorldPosition(pos);
    pos.x += fx * 0.12; pos.z += fz * 0.12; pos.y += 0.08;
    look.set(pos.x + fx * 20, pos.y - 1.6 + (b.grade || 0) * 20, pos.z + fz * 20);
    roll = b.phi * 0.8;
    fov += 8;
  } else {
    const far = G.view === 2 ? 1.6 : 1;
    const dist = (b.state === 'crash' ? 7 : 4.3 + b.v * 0.03) * far;
    const hgt = (b.state === 'crash' ? 3 : 1.55) * far;
    pos.set(b.x - fx * dist, b.y + hgt, b.z - fz * dist);
    look.set(b.x + fx * 5, b.y + 0.85, b.z + fz * 5);
    roll = b.state === 'crash' ? 0 : b.phi * 0.3;
  }
  const minY = G.world.heightAt(pos.x, pos.z) + 0.5;
  if (pos.y < minY) pos.y = minY;
  const snap = G.view === 1 && !cine;
  if (!G.camInit || snap) { G.camPos.copy(pos); G.camLook.copy(look); G.camInit = true; }
  else { G.camPos.lerp(pos, k); G.camLook.lerp(look, Math.min(1, k * 1.6)); }
  camera.position.copy(G.camPos);
  const ux = rx * Math.sin(roll), uz = rz * Math.sin(roll);
  camera.up.set(ux, Math.cos(roll), uz);
  camera.lookAt(G.camLook);
  G.fov += (fov - G.fov) * Math.min(1, dt * 3);
  camera.fov = G.fov;
  camera.updateProjectionMatrix();
}

function ghostUpdate() {
  const gd = G.ghostData;
  if (!gd || !G.ghostModel.root.visible) return;
  const d = gd.d, f = G.bike.time / 0.1, i = Math.floor(f);
  if (i >= d.length - 1) { G.ghostModel.root.visible = G.mode === 'race' && false; return; }
  const a = d[i], c = d[i + 1], t = f - i;
  const L = (p, q) => p + (q - p) * t;
  const gb = { x: L(a[0], c[0]), y: L(a[1], c[1]), z: L(a[2], c[2]), h: L(a[3], c[3]), phi: L(a[4], c[4]), v: 15, state: 'ride', grade: 0, yawRate: 0 };
  G.ghostModel.update(gb, 1 / 60);
}

function ghostDelta() {
  const gd = G.ghostData;
  if (!gd) return null;
  const s = G.bike.s, d = gd.d;
  // thời điểm bóng mờ ở cùng quãng đường
  let lo = 0, hi = d.length - 1;
  if (s > d[hi][5]) return null;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (d[mid][5] < s) lo = mid; else hi = mid; }
  const t0 = d[lo][5], t1 = d[hi][5];
  const tg = (lo + (t1 > t0 ? (s - t0) / (t1 - t0) : 0)) * 0.1;
  return G.bike.time - tg;
}

const gauge = $('leanGauge').getContext('2d');
function drawGauge() {
  const b = G.bike, g = gauge, W = 420, H = 210, cx = W / 2, cy = 196, R = 170;
  g.clearRect(0, 0, W, H);
  const span = 62 * DEG;
  const ang = (deg) => -Math.PI / 2 + deg * DEG * (Math.PI / 2 / span) * (span / (Math.PI / 2)); // tuyến tính
  const toA = (rad) => -Math.PI / 2 + rad * (Math.PI / 2) / span * 0.92;
  g.lineCap = 'round';
  g.lineWidth = 16;
  g.strokeStyle = 'rgba(10,12,18,.55)';
  g.beginPath(); g.arc(cx, cy, R, toA(-span), toA(span)); g.stroke();
  const safe = b.safeLean(), maxL = b.spec.maxLean * DEG, knee = b.spec.knee * DEG;
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(80,220,120,.55)';
  g.beginPath(); g.arc(cx, cy, R, toA(-safe), toA(safe)); g.stroke();
  g.strokeStyle = 'rgba(255,170,30,.85)';
  if (knee < safe) {
    g.beginPath(); g.arc(cx, cy, R, toA(knee), toA(safe)); g.stroke();
    g.beginPath(); g.arc(cx, cy, R, toA(-safe), toA(-knee)); g.stroke();
  }
  g.strokeStyle = 'rgba(255,50,40,.9)';
  g.beginPath(); g.arc(cx, cy, R, toA(safe), toA(Math.max(safe, maxL))); g.stroke();
  g.beginPath(); g.arc(cx, cy, R, toA(-Math.max(safe, maxL)), toA(-safe)); g.stroke();
  // vạch độ
  g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '600 15px Barlow, sans-serif'; g.textAlign = 'center';
  for (const d of [-60, -45, -30, -15, 0, 15, 30, 45, 60]) {
    const a = toA(d * DEG);
    g.fillText(Math.abs(d) + '', cx + Math.cos(a) * (R - 26), cy + Math.sin(a) * (R - 26) + 5);
  }
  // kim
  const a = toA(b.phi);
  const hot = b.usage > 1;
  g.strokeStyle = hot ? '#ff3b2f' : b.knee ? '#ffb21e' : '#ffffff';
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 50), cy + Math.sin(a) * (R - 50)); g.lineTo(cx + Math.cos(a) * (R + 12), cy + Math.sin(a) * (R + 12)); g.stroke();
  g.fillStyle = hot ? '#ff3b2f' : '#fff';
  g.font = 'italic 800 46px "Barlow Condensed", sans-serif';
  g.fillText(Math.abs(b.phi / DEG).toFixed(0) + '°', cx, cy - 46);
  g.font = '700 14px Barlow, sans-serif';
  g.fillStyle = 'rgba(255,255,255,.8)';
  g.fillText(hot ? 'TRƯỢT BÁNH!' : b.knee ? 'CHẠM GỐI' : 'GÓC NGHIÊNG', cx, cy - 22);
  void ang;
}

const mini = $('minimap').getContext('2d');
function drawMini() {
  const b = G.bike, t = G.track, g = mini, W = 220, sc = W / 2 / 320;
  g.clearRect(0, 0, W, W);
  g.save();
  g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.clip();
  g.translate(W / 2, W / 2 + 30);
  g.rotate(b.h + Math.PI);
  g.scale(-sc, sc);
  g.translate(-b.x, -b.z);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 9 / sc * 0.1 * 9;
  g.lineWidth = 2.6 / sc;
  g.beginPath();
  for (let i = 0; i < t.n; i += 3) { if (i === 0) g.moveTo(t.xs[i], t.zs[i]); else g.lineTo(t.xs[i], t.zs[i]); }
  g.stroke();
  g.strokeStyle = '#ffb21e'; g.lineWidth = 3 / sc;
  g.beginPath();
  const i1 = Math.round(b.s / STEP);
  for (let i = 0; i <= i1; i += 3) { if (i === 0) g.moveTo(t.xs[i], t.zs[i]); else g.lineTo(t.xs[i], t.zs[i]); }
  g.stroke();
  if (G.ghostData && G.ghostModel.root.visible) {
    const p = G.ghostModel.root.position;
    g.fillStyle = '#9fe0ff'; g.beginPath(); g.arc(p.x, p.z, 5 / sc, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  g.fillStyle = '#ff3b2f';
  g.beginPath(); g.moveTo(W / 2, W / 2 + 30 - 9); g.lineTo(W / 2 - 6, W / 2 + 30 + 7); g.lineTo(W / 2 + 6, W / 2 + 30 + 7); g.closePath(); g.fill();
}

let hudT = 0;
function updateHud(dt) {
  const b = G.bike;
  hudT += dt;
  drawGauge();
  $('slideFx').classList.toggle('on', b.usage > 1 && b.state === 'ride' && b.v > 3);
  if (hudT < 0.05) return;
  hudT = 0;
  drawMini();
  $('hTime').textContent = fmt(b.time);
  $('hSpd').textContent = Math.round(b.v * 3.6);
  $('hGear').textContent = b.gear;
  $('hRpm').style.width = clamp((b.rpm || 0) / b.spec.redline * 100, 0, 100) + '%';
  $('hScore').textContent = b.stats.score.toLocaleString('vi-VN');
  $('hCombo').textContent = b.combo > 0 ? `CHUỖI ×${(1 + RULES.comboStep * Math.min(b.combo, RULES.comboMax)).toFixed(2).replace('.', ',')} · ${b.combo} cua` : '';
  $('hProg').style.width = (b.s / G.track.length * 100) + '%';
  const dl = ghostDelta();
  const de = $('hDelta');
  if (dl == null || b.time < 1) { de.textContent = ''; }
  else { de.textContent = (dl > 0 ? '+' : '−') + Math.abs(dl).toFixed(1).replace('.', ',') + ' s so với bóng mờ'; de.className = 'delta ' + (dl > 0 ? 'up' : 'down'); }
  if (G.ghostData) {
    const gp = G.ghostModel.root.position, pr = G.track.project(gp.x, gp.z);
    $('hGhostMark').style.left = (pr.s / G.track.length * 100) + '%';
    $('hGhostMark').style.display = '';
  } else $('hGhostMark').style.display = 'none';
  // biển báo cua sắp tới
  const nc = b.nextCorner();
  const cs = $('cornerSign');
  if (nc && nc.dist < 220) {
    const c = nc.corner;
    cs.classList.remove('hidden');
    $('csArrow').textContent = c.deg > 140 ? (c.sign > 0 ? '↶' : '↷') : c.sign > 0 ? '↰' : '↱';
    $('csKind').textContent = `${c.kind} ${c.dir}`;
    $('csInfo').textContent = nc.dist > 1 ? `${Math.round(nc.dist)} m · nên vào ${c.adv} km/h` : `đang vào cua · ${Math.round(c.deg)}°`;
    cs.classList.toggle('hot', nc.dist > 1 && nc.dist < 120 && b.v * 3.6 > c.adv + 12);
  } else cs.classList.add('hidden');
}

// ---------- vòng lặp ----------
let last = performance.now();
const FIXED = 1 / 120;
let acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
  if (!window.__bcManual) requestAnimationFrame(frame);
}

/** Một khung hình: mô phỏng (bước cố định), hiệu ứng, camera, vẽ. */
function tick(dt) {
  if (!G.world) return;
  const b = G.bike;
  if (G.mode === 'menu') {
    robotInput(b, inp, 0.9);
    acc += dt;
    while (acc >= FIXED) { acc -= FIXED; b.step(FIXED, inp); if (b.finished) { b.place(0, 8); b.finished = false; b.time = 0; } }
    G.model.root.visible = true;
  } else if (G.mode === 'count') {
    readInput(dt);
    G.count -= dt;
    const n = Math.ceil(G.count - 0.6);
    if (n !== G.lastBeep && n >= 0) {
      G.lastBeep = n;
      $('count').textContent = n > 0 ? n : 'BẺ!';
      $('count').classList.remove('hidden');
      sound.beep(n === 0);
    }
    if (G.count <= 0.6) { G.mode = 'race'; setTimeout(() => $('count').classList.add('hidden'), 600); }
    b.rpm = b.spec.idle + inp.throttle * (b.spec.redline - b.spec.idle) * 0.7;
  } else if (G.mode === 'race') {
    if (G.robot) robotInput(b, inp, 0.93); else readInput(dt);
    acc += dt;
    while (acc >= FIXED) {
      acc -= FIXED;
      handleEvents(b.step(FIXED, inp));
      G.recT += FIXED;
      if (G.recT >= 0.1 && !b.finished) {
        G.recT -= 0.1;
        G.rec.push([+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), +b.h.toFixed(4), +b.phi.toFixed(3), +b.s.toFixed(1)]);
      }
    }
    if (G.finishT > 0) { G.finishT += dt; if (G.finishT > 2.2) finish(); }
  }
  if (G.mode === 'pause' || G.mode === 'result') { render(); return; }
  b.grade = G.track.gradeAt(b.s);
  b.brakeIn = inp.brake;
  G.model.update(b, dt);
  ghostUpdate();
  effects(dt);
  if (G.lamp) {
    G.model.steer.getWorldPosition(tmpV);
    G.lamp.position.copy(tmpV);
    const fx = Math.sin(b.h), fz = Math.cos(b.h);
    G.lamp.target.position.set(tmpV.x + fx * 30, tmpV.y - 2.2, tmpV.z + fz * 30);
  }
  updateCamera(dt, G.mode === 'menu');
  G.world.follow(b);
  if (G.mode !== 'menu') { sound.update(b, inp, !!G.track.spec.wet); updateHud(dt); }
  else sound.update({ ...b, state: 'crash', v: 0, usage: 0, knee: false, surface: 'road', spec: b.spec }, { throttle: 0 }, false);
  render();
}

function render() { if (!G.noRender) renderer.render(scene, camera); }

// ---------- menu ----------
function buildMenu() {
  const tc = $('trackCards');
  tc.innerHTML = '';
  TRACKS.forEach((t, i) => {
    const tr = tracks[t.id];
    const open = unlocked(i);
    const bm = bestMedal(t.id);
    const best = save.best[t.id] && save.best[t.id][save.bike];
    const el = document.createElement('button');
    el.className = 'card' + (save.track === t.id ? ' sel' : '') + (open ? '' : ' locked');
    el.innerHTML = `<b>${t.name} ${bm ? medalIcon(bm) : ''}</b><small>${t.sub}</small>
      <div class="meta"><span>${(tr.length / 1000).toFixed(1).replace('.', ',')} km</span><span>${tr.corners.length} khúc cua</span>${t.wet ? '<span>đường trơn</span>' : ''}</div>
      <div class="stat">${best ? 'Kỷ lục xe này: ' + fmt(best.time) + ' · ' + best.score.toLocaleString('vi-VN') + ' điểm' : 'Chưa chạy bằng xe này'}</div>
      ${open ? '' : '<span class="lock">🔒 Cần một huy chương ở đèo trước</span>'}`;
    el.onclick = () => { if (!open) return; save.track = t.id; persist(); buildMenu(); pickPreview(); };
    tc.appendChild(el);
  });
  const bc = $('bikeCards');
  bc.innerHTML = '';
  const vmax = Math.max(...BIKES.map((b) => b.vmax));
  for (const b of BIKES) {
    const el = document.createElement('button');
    el.className = 'card' + (save.bike === b.id ? ' sel' : '');
    const bar = (l, v) => `<div class="stat">${l}</div><div class="bar"><i style="width:${Math.round(v * 100)}%"></i></div>`;
    el.innerHTML = `<b>${b.name}</b><small>${b.tag}</small>
      ${bar('Tốc độ ' + Math.round(b.vmax * 3.6) + ' km/h', b.vmax / vmax)}
      ${bar('Nghiêng tối đa ' + b.maxLean + '°', b.maxLean / 60)}
      ${bar('Bám đường', (b.grip - 0.8) / 0.4)}`;
    el.onclick = () => { save.bike = b.id; persist(); buildMenu(); pickPreview(); };
    bc.appendChild(el);
  }
}

function pickPreview() {
  $('loading').classList.remove('hidden');
  $('loadTxt').textContent = 'Đang trải nhựa ' + TRACKS.find((t) => t.id === save.track).name + '…';
  setTimeout(() => {
    load(save.track, save.bike);
    G.bike.place(Math.random() * G.track.length * 0.5, 12);
    $('loading').classList.add('hidden');
  }, 30);
}

function toMenu() {
  G.mode = 'menu';
  document.body.classList.remove('racing');
  show('menu');
  buildMenu();
  G.ghostModel.root.visible = false;
  G.bike = new Bike(G.spec, G.track);
  G.bike.place(G.track.length * 0.2, 12);
  G.camInit = false;
  sound.mute(false);
}

$('playBtn').onclick = startRace;
$('helpBtn').onclick = () => show('help');
$('helpClose').onclick = () => { if (G.mode === 'menu') show('menu'); };
$('resumeBtn').onclick = () => pause(false);
$('restartBtn').onclick = () => { G.mode = G.prevMode; startRace(); };
$('quitBtn').onclick = toMenu;
$('againBtn').onclick = startRace;
$('menuBtn').onclick = toMenu;
$('nextBtn').onclick = () => {
  const i = TRACKS.findIndex((t) => t.id === save.track);
  save.track = TRACKS[i + 1].id; persist();
  startRace();
};
$('optGhost').checked = save.ghost;
$('optGhost').onchange = (e) => { save.ghost = e.target.checked; persist(); };
$('optSound').checked = save.sound;
$('optSound').onchange = (e) => { save.sound = e.target.checked; sound.setOn(save.sound); persist(); };

// ---------- khởi động ----------
if (params.get('t') && tracks[params.get('t')]) save.track = params.get('t');
if (params.get('b') && BIKES.some((b) => b.id === params.get('b'))) save.bike = params.get('b');
if (!tracks[save.track]) save.track = 'may';
buildMenu();
setTimeout(() => {
  load(save.track, save.bike);
  G.bike.place(G.track.length * 0.15, 12);
  $('loading').classList.add('hidden');
  if (params.has('go')) startRace();
  requestAnimationFrame(frame);
}, 30);

// móc cho kiểm thử và chụp ảnh
window.__bc = {
  G, scene, tracks, inp, keys, startRace, toMenu, tick, medalTimes, camera, renderer,
  step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) tick(dt); },
};
