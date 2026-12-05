// ĐÈN KHUYA — vòng chơi: đồng hồ ca đêm, sự kiện theo giờ, khách, hội thoại có lựa chọn, quy định và hậu quả.
import { createWorld, SPOT } from './world.js';
import { createCine } from './cine.js';
import { makeSfx, makeAmbience } from './audio.js';
import { drawPortrait } from './portrait.js';
import { portrait } from './rig.js';
import { Voice } from './voice.js';
import { makeScare, drawScare } from './scare.js';
import { createRedDress, redPortrait } from './reddress.js';

const D = window.CADEM_DATA, L = window.CADEM_LOGIC, S = D.settings;
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PI = Math.PI;
const store = { get(k, d) { try { const v = localStorage.getItem('cadem.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('cadem.' + k, JSON.stringify(v)); } catch (e) { /* trình duyệt chặn */ } } };

// ---------- khởi tạo ----------
const params = new URLSearchParams(location.search);
const quality = Number(store.get('q', 1.5));
const W = createWorld($('gl'), { pixelRatio: quality });
const cine = createCine(W, $('overlay'));
let actx = null, master = null, sfx = null, amb = null;
function audio() {
  if (actx) { actx.resume(); return; }
  actx = new (window.AudioContext || window.webkitAudioContext)();
  master = actx.createGain(); master.gain.value = Number(store.get('vol', 0.8)); master.connect(actx.destination);
  sfx = makeSfx(actx, master); amb = makeAmbience(actx, master); amb.set({ rainK: 0.6, hum: 0.6 });
}
const now = () => (actx ? actx.currentTime + 0.01 : 0);
const play = (name, ...a) => { if (sfx) sfx[name](now(), ...a); };
Voice.enabled = store.get('voice', true);
const scare = makeScare($('scare'), (n, ...a) => play(n, ...a));
scare.enabled = store.get('scare', true);
// cô gái tóc dài có mô hình 3D thật: lao thẳng vào ống kính thay cho hình vẽ 2D
const scare2D = scare.play;
scare.play = (kind, ms) => {
  if (!scare.enabled || scare.busy) return scare2D(kind, ms);
  if (kind === 'wom' && W.bustMesh) return bustLunge();
  if (kind === 'reddress' && red.ready) return redLunge();
  if (LUNGE[kind] && W.actorAs('lunge_' + kind, LUNGE[kind]).rig) return modelLunge(kind);
  return scare2D(kind, ms);
};
// ma dựng bằng Blender lao thẳng vào mặt: Vy giả mắt đen cười toác, thứ bò trần, người áo mưa, Khoa
const LUNGE = { vy: 'vy', crawler: 'crawler', man: 'man', khoa: 'khoa' };
const lungeLight = new W.THREE.PointLight('#ff3a2a', 0, 2.5, 1.5); W.scene.add(lungeLight);
for (const k in LUNGE) W.actorAs('lunge_' + k, LUNGE[k]);   // tải trước mô hình để cú hù không bị trễ
async function modelLunge(kind) {
  scare.busy = true;
  play('scream', kind);
  const a = W.actorAs('lunge_' + kind, LUNGE[kind]);
  const T = W.THREE, cam = W.camera, fwd = new T.Vector3();
  let t = 0, last = performance.now();
  a.group.visible = true; a.setOpacity(1); a.setShadow(false); a.pose = 'stand'; a.wave = 0; a.reach = 1; a.headTurn = 0; a.headTilt = kind === 'crawler' ? 0.5 : 0.15;
  a.rig.face('scream');
  const headY = a.st.h - 0.13;
  await new Promise((res) => {
    const f = () => {
      const nowT = performance.now(); t += Math.min(0.05, (nowT - last) / 1000); last = nowT;   // máy chậm vẫn thấy đủ cú lao
      cam.getWorldDirection(fwd);
      const d = t < 0.42 ? 2.4 - 1.95 * (t / 0.42) ** 2 : 0.45 + Math.sin(t * 60) * 0.012;
      const p = cam.position.clone().addScaledVector(fwd, d);
      a.group.position.set(p.x, p.y - headY, p.z);
      a.group.rotation.set(0, Math.atan2(cam.position.x - p.x, cam.position.z - p.z), 0);
      a.animate(0.016, false, t * 3);
      lungeLight.position.copy(cam.position).addScaledVector(fwd, d * 0.4); lungeLight.position.y -= 0.25;
      lungeLight.intensity = 3 + Math.sin(t * 50) * 2;
      W.flick = 0.2; G.dreadPulse = 1;
      if (t < 1.05) requestAnimationFrame(f); else res();
    };
    f();
  });
  a.group.visible = false; lungeLight.intensity = 0; a.reach = 0;
  scare.busy = false;
}
async function bustLunge() {
  scare.busy = true;
  play('scream', 'wom');
  const cam = W.camera, fwd = new W.THREE.Vector3(), t0 = performance.now();
  W.bust.visible = true;
  await new Promise((res) => {
    const f = () => {
      const t = (performance.now() - t0) / 1000;
      cam.getWorldDirection(fwd);
      const d = t < 0.45 ? 1.6 - 1.32 * (t / 0.45) ** 2 : 0.28 + Math.sin(t * 60) * 0.01;
      const p = cam.position.clone().addScaledVector(fwd, d); p.y -= 0.02;
      W.placeBust(p, cam.position);
      W.bustLight.intensity = 4 + Math.sin(t * 50) * 2;
      W.flick = 0.2; G.dreadPulse = 1;
      if (t < 1.05) requestAnimationFrame(f); else res();
    };
    f();
  });
  W.bust.visible = false; W.bustLight.intensity = 0;
  scare.busy = false;
}
// ma váy đỏ (đêm 1): mô hình có xương và 4 chuyển động làm trong Blender
const red = createRedDress(W.scene);
async function redLunge() {
  scare.busy = true;
  play('scream', 'wom');
  const T = W.THREE, cam = W.camera, fwd = new T.Vector3();
  const was = { v: red.group.visible, p: red.group.position.clone(), r: red.group.rotation.y };
  red.manual = true; red.group.visible = true; red.glow.intensity = 0;
  const fov0 = G.tfov; G.fov = G.tfov = 60; cam.fov = 60; cam.updateProjectionMatrix();   // nhìn rộng để thấy cả hai tay vươn tới
  red.play('lao_toi', { loop: false, speed: 1.6, fade: 0.05 });
  let t = 0, last = performance.now();
  await new Promise((res) => {
    const f = () => {
      const nowT = performance.now(); const dt = Math.min(0.05, (nowT - last) / 1000); t += dt; last = nowT;
      red.mixer.update(dt);
      cam.getWorldDirection(fwd);
      const d = t < 0.42 ? 2.8 - 1.95 * (t / 0.42) ** 2 : 0.85 + Math.sin(t * 60) * 0.012;
      const p = cam.position.clone().addScaledVector(fwd, d); p.y -= 0.1;
      red.group.position.set(p.x, 0, p.z); red.faceTo(cam.position);
      red.headTo(p);
      lungeLight.position.copy(cam.position).addScaledVector(fwd, d * 0.4); lungeLight.position.y -= 0.25;
      lungeLight.intensity = 3 + Math.sin(t * 50) * 2;
      W.flick = 0.2; G.dreadPulse = 1;
      if (t < 1.05) requestAnimationFrame(f); else res();
    };
    f();
  });
  lungeLight.intensity = 0; red.manual = false; G.tfov = fov0;
  red.group.position.copy(was.p); red.group.rotation.set(0, was.r, 0);
  if (was.v) red.play('dung_tho'); else red.hide();
  scare.busy = false;
}
/** Xoay máy quay về điểm p (Vector3) theo cách W.look tính góc. */
function lookToward(p, fov = 40) {
  const e = SPOT.eye;
  G.tyaw = Math.atan2(-(p.x - e.x), -(p.z - e.z)) - PI / 2;
  G.tpitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
  G.tfov = fov;
}
/** Ma nào hiện ra khi phạm quy định số n. */
const ruleGhost = (n) => ({ 1: 'vy', 2: G.run.night === 2 ? 'wom' : 'man', 3: 'ba', 4: 'crawler', 5: 'man', 6: 'child', 7: 'khoa', 9: 'man' }[n] || 'crawler');

function resize() { W.resize(innerWidth, innerHeight); }
addEventListener('resize', resize); resize();

const LABEL = { rules: 'Tờ quy định', logbook: 'Sổ nhiệt độ', fridge3: 'Tủ mát số 3', fridge1: 'Tủ mát số 1', fridge2: 'Tủ mát số 2', fridge4: 'Tủ mát số 4', phone: 'Điện thoại bàn', lamp: 'Công tắc đèn cửa', lock: 'Khoá cửa', cctv: 'Camera an ninh', mirror: 'Gương cầu', door: 'Cửa ra vào', storage: 'Cửa kho', register: 'Máy tính tiền', ghostmoney: 'Giấy tiền vàng mã' };

// ---------- trạng thái ----------
const G = {
  mode: 'menu',        // menu | night | film | paused
  run: L.createRun(),
  start: null,         // ảnh chụp trạng thái đầu đêm (để chơi lại)
  min: S.shiftStart,
  queue: [],
  busy: false,
  pendingLog: null,
  logged: {},
  closing: null,       // thứ tự thao tác lúc 05:00
  yaw: 0, pitch: -0.2, tyaw: null, tpitch: null, fov: 62, tfov: 62,
  phoneRinging: false,
  mirror: null,
  scanning: null,
  hits: new Set(),
  t: 0,
};
window.__cadem = { G, W, L, D };

// ---------- HUD ----------
function hud() {
  $('time').textContent = L.fmtClock(G.min);
  $('night').textContent = D.nights[G.run.night - 1].title;
  $('money').textContent = (G.run.money >= 0 ? '+' : '') + L.fmtMoney(G.run.money);
  const c = $('candles');
  if (c.children.length !== S.amMax) { c.innerHTML = ''; for (let i = 0; i < S.amMax; i++) c.appendChild(Object.assign(document.createElement('div'), { className: 'candle' })); }
  [...c.children].forEach((el, i) => { const out = i >= S.amMax - G.run.am; if (out && !el.classList.contains('out')) { el.classList.add('lose'); setTimeout(() => { el.classList.add('out'); el.classList.remove('lose'); }, 900); } if (!out) el.classList.remove('out', 'lose'); });
  const tasks = [];
  if (G.pendingLog) {
    const late = G.min > G.pendingLog.deadline - 10;
    tasks.push([`Ghi sổ nhiệt độ ${L.fmtClock(G.pendingLog.min)} — bấm vào tủ mát số 3 hoặc cuốn sổ đỏ (hạn ${L.fmtClock(G.pendingLog.deadline)})`, late]);
  }
  if (G.closing) tasks.push(['05:00 — Hết ca. Làm theo quy định số 9 (bảng công tắc bên phải quầy).', true]);
  if (G.scanning) tasks.push([G.scanning.left ? `Bấm vào từng món trên quầy để quét (${G.scanning.left} món)` : 'Đã quét xong', false]);
  if (G.mirror) tasks.push(['ĐỪNG QUAY LẠI. Đếm chậm đến mười.', true]);
  if (G.phoneRinging) tasks.push(['Điện thoại bàn đang reo.', true]);
  if (G.run.flags.thread) tasks.push(['🧵 Sợi chỉ đỏ trên cổ tay (đỡ được một lần phạm quy)', false]);
  $('task').innerHTML = tasks.map(([s, w]) => `<div class="${w ? 'warn' : ''}">${s}</div>`).join('');
}
/** Chân dung cô gái tóc dài chụp từ mô hình 3D (một lần, sau khi tải xong). */
let bustPortrait = null;
W.bustReady.then((ok) => {
  if (!ok) return;
  const T = W.THREE, sc = new T.Scene(), rt = new T.WebGLRenderTarget(256, 256); rt.texture.colorSpace = T.SRGBColorSpace;
  sc.background = new T.Color('#0b0c0e');
  sc.add(new T.HemisphereLight('#9aa6a0', '#100808', 0.6));
  const key = new T.PointLight('#ffffff', 2.5, 3, 1.2); key.position.set(0.2, -0.25, 0.6); sc.add(key);
  const parent = W.bust.parent; sc.add(W.bust); W.bust.visible = true; W.placeBust(new T.Vector3(0, 0, 0), new T.Vector3(0, 0, 1));
  const cam = new T.PerspectiveCamera(30, 1, 0.05, 10); cam.position.set(0, 0.01, 0.62); cam.lookAt(0, -0.01, 0);
  const r = W.renderer, prev = r.getRenderTarget();
  r.setRenderTarget(rt); r.render(sc, cam); r.setRenderTarget(prev);
  const px = new Uint8Array(256 * 256 * 4); r.readRenderTargetPixels(rt, 0, 0, 256, 256, px);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) im.data.set(px.subarray((255 - y) * 1024, (256 - y) * 1024), y * 1024);
  g.putImageData(im, 0, 0);
  bustPortrait = c; W.bust.visible = false; parent.add(W.bust); rt.dispose();
});
let toastT = 0;
function toast(s, bad, ms = 2600) { const el = $('toast'); el.textContent = s; el.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => (el.className = ''), ms); }
let whisperT = 0;
function whisper(s, ms = 3200) { const el = $('whisper'); el.textContent = s; el.classList.add('on'); clearTimeout(whisperT); whisperT = setTimeout(() => el.classList.remove('on'), ms); play('whisper', 1.5); }

// ---------- quy định ----------
function renderRules() {
  $('ruleList').innerHTML = D.rules.map((r) => `<li class="${G.hits.has(r.n) ? 'hit' : ''}">${r.text}</li>`).join('');
}
function toggleRules(on) {
  const el = $('rules');
  const show = on === undefined ? el.classList.contains('hide') : on;
  renderRules(); el.classList.toggle('hide', !show);
  if (show) play('click');
}
$('rules').querySelector('.close').onclick = () => toggleRules(false);
$('btnRules').onclick = () => toggleRules(true);

// ---------- hội thoại ----------
let advance = null;
const txtSpeed = () => Number(store.get('txt', 45));
function face(who, mood) {
  const g = $('face').getContext('2d');
  g.clearRect(0, 0, 200, 200);
  if (who === 'wom' && bustPortrait) return g.drawImage(bustPortrait, 0, 0, 200, 200);
  if (who === 'mado') { const s = redPortrait(red, W.renderer); if (s) return g.drawImage(s, 0, 0, 200, 200); }
  const shot = portrait(who, mood || (W.actors[who] && W.actors[who].face0) || 'normal', W.renderer);
  if (shot) return g.drawImage(shot, 0, 0, 200, 200);
  if (who === 'wom' || who === 'crawler') return drawScare(g, 200, 200, who, 0.12);
  drawPortrait(g, who, 0, 0, 200, mood);
}
const MOODS = { man: 'blank', voice: 'normal', khoa: 'pale' };
/** Hiện một câu; xong khi người chơi bấm. */
async function line(who, text) {
  const dlg = $('dlg'); dlg.classList.remove('hide');
  dlg.className = who === 'sys' ? 'sys' : who === 'voice' ? 'voice' : '';
  const c = D.characters[who];
  $('who').textContent = c ? c.name : '';
  if (who !== 'sys') face(who, G.mood && G.mood[who] ? G.mood[who] : MOODS[who] || (/\(cười|oà khóc/.test(text) ? 'smile' : 'normal'));
  $('choices').innerHTML = '';
  $('next').classList.remove('hide');
  const say = $('say'); say.textContent = '';
  if (who !== 'sys') Voice.say(who, text);
  const sp = txtSpeed();
  let shown = 0, skip = false;
  advance = () => { if (shown < text.length) skip = true; else if (done) done(); };
  let done = null;
  const t0 = performance.now();
  await new Promise((res) => {
    const tick = () => {
      if (skip) shown = text.length;
      else shown = Math.min(text.length, Math.floor((performance.now() - t0) / 1000 * sp));
      say.textContent = text.slice(0, shown);
      if (shown % 3 === 0 && who !== 'sys' && !Voice.available && shown < text.length) play('blip', (D.characters[who].voice || { pitch: 1 }).pitch);
      if (shown < text.length) requestAnimationFrame(tick); else done = res;
    };
    tick();
  });
  advance = null;
}
async function choose(choices) {
  $('next').classList.add('hide');
  const box = $('choices'); box.innerHTML = '';
  return new Promise((res) => {
    choices.forEach((c, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<i>${i + 1}</i>${c.text.replace(/</g, '&lt;')}`;
      b.onclick = (e) => { e.stopPropagation(); Voice.stop(); play('click'); box.innerHTML = ''; G.choiceKeys = null; res(c); };
      box.appendChild(b);
    });
    G.choiceKeys = choices.map((c, i) => () => box.children[i] && box.children[i].click());
  });
}
function hideDlg() { $('dlg').classList.add('hide'); Voice.stop(); }

/** Chạy một nút hội thoại (và các nút tiếp theo). Trả về danh sách act đã gặp. */
async function dialog(id) {
  const acts = [];
  let nodeId = id;
  while (nodeId) {
    const node = D.dialogues[nodeId];
    if (!node) throw new Error('Thiếu hội thoại ' + nodeId);
    for (const [who, s] of node.lines || []) await line(who, s);
    if (node.checkout) { hideDlg(); await checkout(node.checkout, node.pay, node.payGhost); }
    for (const [who, s] of node.after || []) await line(who, s);
    if (node.fx) { const r = await consequence(node.fx, node.rule); if (r.act) acts.push(r.act); if (r.dead) { hideDlg(); return { acts, dead: r.dead }; } }
    let next = node.next;
    const vis = L.visibleChoices(G.run, node);
    if (vis.length) {
      const c = await choose(vis);
      G.run.history.push(nodeId + '>' + D.dialogues[nodeId].choices.indexOf(c));
      if (c.look && G.onLook) await G.onLook(c.look);
      if (c.face && G.faceTarget) { G.faceTarget.setFace(c.face); G.mood = Object.assign(G.mood || {}, { [G.faceWho]: c.face }); }
      if (c.scare) { hideDlg(); G.justScared = true; await scare.play(c.scare); }
      if (c.fx) { const r = await consequence(c.fx, node.rule); if (r.act) acts.push(r.act); if (r.dead) { hideDlg(); if (c.next) { for (const [who, s] of D.dialogues[c.next].lines || []) await line(who, s); hideDlg(); } return { acts, dead: r.dead }; } }
      next = c.next;
    }
    nodeId = next;
  }
  hideDlg();
  return { acts, dead: null };
}

/** Áp hiệu ứng, diễn hậu quả khi phạm quy. */
async function consequence(fx, rule) {
  const r = L.applyFx(G.run, fx);
  if (r.threadUsed) { toast('🧵 Sợi chỉ đỏ đứt — nó vừa đỡ cho anh một lần.', false, 3500); play('flicker'); }
  if (r.am > 0) {
    if (rule) G.hits.add(rule);
    punish(r.am, rule);
  }
  hud();
  return r;
}
function punish(n, rule) {
  if (!G.justScared) scare.play(ruleGhost(rule));
  G.justScared = false;
  play('sting', 0.25 + n * 0.1);
  W.flick = 1.2 + n * 0.6;
  G.dreadPulse = 1;
  toast(rule ? `Phạm quy định số ${rule}` : 'Phạm quy định', true, 3000);
  if (amb) amb.set({ rainK: 1, hum: 1, dreadK: Math.min(1, G.run.am / (S.amMax - 1)) });
}

// ---------- tính tiền ----------
async function checkout(items, pay, ghost) {
  W.putItems(items);
  const total = L.total(items);
  const lines = ['ĐÈN KHUYA 24H'];
  W.setRegister(lines);
  G.scanning = { left: items.length };
  hud();
  await new Promise((res) => { G.scanning.res = res; G.scanning.items = items; G.scanning.lines = lines; });
  W.setRegister([...lines, '--------', 'TỔNG  ' + total.toLocaleString('vi-VN')]);
  G.scanning = null; hud();
  await sleep(400);
  W.clearItems();
  if (ghost) { W.putGhostMoney(true); return; }
  const opts = L.changeOptions(total, pay, G.run.night * 100 + Math.floor(G.min));
  $('paid').textContent = L.fmtMoney(pay); $('sum').textContent = L.fmtMoney(total);
  $('changeOpts').innerHTML = '';
  $('change').classList.remove('hide');
  const pick = await new Promise((res) => {
    opts.forEach((o) => { const b = document.createElement('button'); b.textContent = L.fmtMoney(o); b.onclick = (e) => { e.stopPropagation(); res(o); }; $('changeOpts').appendChild(b); });
  });
  $('change').classList.add('hide');
  play('drawer');
  const right = pay - total;
  if (pick !== right) {
    const loss = Math.abs(pick - right);
    G.run.money -= loss;
    toast(`Thối sai ${L.fmtMoney(loss)} — trừ vào lương`, true);
  } else toast('Thối đúng ✓');
  W.setRegister(['ĐÈN KHUYA 24H', 'TỔNG  ' + total.toLocaleString('vi-VN'), 'KHÁCH ĐƯA ' + pay.toLocaleString('vi-VN'), 'THỐI  ' + pick.toLocaleString('vi-VN'), 'CẢM ƠN QUÝ KHÁCH']);
  hud();
}
function scanItem(i) {
  const sc = G.scanning; if (!sc) return;
  const m = W.items[i]; if (!m || m.userData.scanned) return;
  m.userData.scanned = true; m.visible = false;
  play('beep');
  const p = D.products[sc.items[i]];
  sc.lines.push(p.name.slice(0, 14).padEnd(14) + ' ' + (p.price / 1000) + 'k');
  W.setRegister(sc.lines);
  W.scanner.material.emissiveIntensity = 3; setTimeout(() => (W.scanner.material.emissiveIntensity = 0.5), 120);
  sc.left--; hud();
  if (!sc.left) sc.res();
}

// ---------- nhân vật đi lại ----------
const walk = (a, pts, speed) => new Promise((res) => a.walk(pts.map((p) => new W.THREE.Vector3(p.x, 0, p.z)), res, speed));
const V3 = (x, z) => new W.THREE.Vector3(x, 0, z);
async function enter(id, opt = {}) {
  const a = W.actors[id] || W.actor(id);
  a.group.visible = true; a.setOpacity(1); a.setShadow(opt.shadow !== false); a.pose = 'stand'; a.wave = 0; a.reach = 0;
  a.setFace(opt.face || a.defaultFace || 'normal');
  const from = opt.from || SPOT.street;
  a.place(from, 0);
  await walk(a, [V3(4.5, -8.6), SPOT.doorOut], 1.3);
  W.doorOpen = 1; play('chime');
  await walk(a, [SPOT.doorIn, V3(1.9, -1.2), SPOT.customer], 1.25);
  setTimeout(() => { W.doorOpen = 0; }, 400);
  a.faceTo(new W.THREE.Vector3(SPOT.eye.x, 0, SPOT.eye.z));
  return a;
}
async function leave(id) {
  const a = W.actors[id]; if (!a || !a.group.visible) return;
  await walk(a, [V3(1.9, -1.2), SPOT.doorIn], 1.4);
  W.doorOpen = 1; play('chime');
  await walk(a, [SPOT.doorOut, V3(4.5, -8.6), V3(14, -9)], 1.5);
  W.doorOpen = 0; a.group.visible = false;
}
function vyAt(where) {
  const vy = W.actor('vy'); vy.group.visible = true; vy.setFace('normal');
  if (where === 'work') { vy.place(SPOT.vyWork, PI); }
  return vy;
}
async function vyCome() { const vy = vyAt(); if (!vy.group.visible || vy.group.position.distanceTo(SPOT.vyChat) > 0.3) { vy.group.visible = true; await walk(vy, [V3(-0.5, 5.5), V3(1.5, 2.2), SPOT.vyChat], 1.6); } vy.faceTo(new W.THREE.Vector3(SPOT.eye.x, 0, SPOT.eye.z)); }
function vyBack() { const vy = W.actor('vy'); walk(vy, [V3(1.5, 2.6), V3(-0.5, 5.5), SPOT.vyWork], 1.3).then(() => vy.faceTo(V3(-2.2, 8))); }

// ---------- sự kiện theo giờ ----------
const EVENTS = {
  async talk(ev) {
    const who = ev.who;
    if (who.includes('bay')) { const b = W.actor('bay'); b.group.visible = true; b.setFace('normal'); b.place(SPOT.customer, PI / 2); }
    if (who.includes('vy')) {
      if (who.includes('bay')) { const vy = vyAt(); vy.place(V3(2.6, 1.6), PI / 2); vy.faceTo(V3(SPOT.eye.x, SPOT.eye.z)); }
      else await vyCome();
    }
    const r = await dialog(ev.d);
    if (r.dead) return r;
    if (W.actors.bay && W.actors.bay.group.visible) leave('bay');
    if (W.actors.vy && W.actors.vy.group.visible) vyBack();
    return r;
  },
  async tip(ev) { await dialog(ev.d); },
  async customer(ev) {
    await enter(ev.who, { shadow: true });
    const r = await dialog(ev.d);
    leave(ev.who);
    return r;
  },
  async grandma(ev) {
    const a = await enter('ba', { shadow: true });
    a.setFace('normal');
    G.mood = {};
    const r = await dialog(ev.d);
    W.putGhostMoney(false);
    const lastPick = G.run.history.filter((h) => h.startsWith(ev.d + '>')).pop() || '';
    if (/>[12]$/.test(lastPick)) a.setFace('black');
    leave('ba');
    return r;
  },
  async man(ev) {
    W.film.dread.value = 0.2;
    await enter('man', { shadow: false, face: 'blank' });
    play('heart', 4, 72);
    const r = await dialog(ev.d);
    leave('man');
    return r;
  },
  async phone(ev) {
    G.phoneRinging = true; W.phoneRing = true; hud();
    let picked = false;
    const ringT = setInterval(() => play('ring'), 3000); play('ring');
    await new Promise((res) => { G.onPhone = () => { picked = true; res(); }; setTimeout(res, 15000); });
    clearInterval(ringT); G.onPhone = null; G.phoneRinging = false; W.phoneRing = false; hud();
    if (!picked) return dialog('phone_ignored');
    play('click');
    const r0 = await consequence({ am: 1 }, 5);
    if (r0.dead) return { dead: r0.dead };
    return dialog(ev.d);
  },
  async child(ev) {
    const c = W.actor('child'); c.group.visible = true; c.setShadow(true); c.setFace('sad');
    c.place(SPOT.busStop, 0);
    await walk(c, [V3(5, -10), SPOT.glassKnock], 1.0);
    c.faceTo(V3(1.8, 0)); c.reach = 0.6;
    play('glassKnock', 3);
    const knock = setInterval(() => play('glassKnock', 3), 2600);
    G.mood = { child: 'sad' };
    const r = await dialog(ev.d);
    clearInterval(knock); c.reach = 0;
    if (r.acts.includes('child_busstop')) { walk(c, [V3(5, -10), SPOT.busStop], 0.8).then(() => c.faceTo(V3(1.8, -6))); }
    if (r.acts.includes('child_gone')) { W.dark = 1; play('hit'); await sleep(1600); W.dark = 0; c.group.visible = false; }
    G.mood = null;
    return r;
  },
  async fridgeEvent(ev) {
    play('knock', 3, 0.35, 0.8);
    await sleep(900);
    const vy = vyAt(); vy.group.visible = true;
    await walk(vy, [V3(-0.5, 2.4), V3(-0.5, -0.8), V3(-4.5, -0.8)], 2.4);
    vy.faceTo(V3(-6, -0.8)); vy.reach = 1;
    const knock = setInterval(() => play('knock', 3, 0.3, 0.7), 3000);
    G.mood = { vy: 'sad' };
    const r = await dialog(ev.d);
    clearInterval(knock); vy.reach = 0; G.mood = null;
    return r;
  },
  async mirror(ev) {
    // cái bóng sau lưng
    W.hum = 0.6; W.flick = 1.2; play('flicker');
    const k = W.actor('khoa'); k.group.visible = true; k.setShadow(true); k.setFace('hollow'); k.place(SPOT.behind, -PI / 2);
    await sleep(1200);
    toast('Trong gương cầu… có người đứng sau lưng anh.', true, 4000);
    play('breath');
    G.mirror = { count: 0, acc: 0, turned: false };
    hud();
    const lines = { 2: 'Hải… quay lại đi…', 4: 'Na đang đứng ngoài cửa kia kìa…', 6: 'Chỉ một cái nhìn thôi mà…', 8: 'QUAY LẠI.' };
    const res = await new Promise((resolve) => { G.mirror.done = resolve; G.mirror.lines = lines; });
    $('count').classList.add('hide');
    G.mirror = null; hud();
    if (res === 'turned') {
      k.setFace('grin'); play('hit', 0.7);
      await sleep(400);
      const r = await consequence({ am: 2 }, 7);
      if (r.dead) { k.group.visible = false; W.hum = 1; return r; }
      await dialog('mirror_turn');
      k.group.visible = false; W.hum = 1;
      return { acts: [] };
    }
    k.setFace('pale');
    const r = await dialog(ev.d);
    if (G.run.flags.khoa_freed) { W.flick = 3; play('sting', 0.5); }
    k.group.visible = false; W.hum = 1;
    return r;
  },
  async reddress(ev) {
    // bên kia đường, dưới cột đèn: người phụ nữ váy đỏ đứng giữa mưa
    if (!(await red.loaded)) return dialog(ev.d);
    const far = V3(0.4, -11.3), eye = V3(SPOT.eye.x, SPOT.eye.z);
    W.flick = 1.6; play('flicker'); await sleep(450);
    red.show(far).faceTo(eye).play('dung_tho'); red.glow.intensity = 0.9;
    lookToward(new W.THREE.Vector3(far.x, 0.8, far.z), 24);
    play('breath');
    await dialog('n1_red_far');
    // co giật, rồi biến mất
    red.play('co_giat', { speed: 1.2, fade: 0.1 }); play('hit', 0.3);
    await sleep(1500);
    W.flick = 1.4; play('flicker'); await sleep(260);
    red.hide(); await sleep(900);
    // …và đã đứng sát cửa kính
    const near = V3(1.25, -6.95);
    red.show(V3(0.6, -8.6)).faceTo(eye).play('buoc_le'); red.glow.intensity = 0.7;
    lookToward(new W.THREE.Vector3(1.2, 1.0, -7.4), 28);
    await new Promise((res) => {
      const t0 = performance.now(), a = red.group.position.clone();
      const f = () => { const k = Math.min(1, (performance.now() - t0) / 2600); red.group.position.lerpVectors(a, near, k); red.faceTo(eye); if (k < 1) requestAnimationFrame(f); else res(); };
      f();
    });
    red.play('dung_tho'); W.hands = 0.7;
    play('glassKnock', 3);
    const knock = setInterval(() => play('glassKnock', 3), 2800);
    const r = await dialog(ev.d);
    clearInterval(knock);
    W.flick = 1.2; play('flicker'); await sleep(240);
    red.hide(); unfocus();
    setTimeout(() => { W.hands = 0; }, r.dead ? 0 : 9000);
    return r;
  },
  async woman(ev) {
    W.flick = 2.4; play('flicker'); await sleep(700); W.lampOn = false; await sleep(250); W.lampOn = true; play('flicker');
    const a = await enter('wom', { shadow: false, face: 'hollow' });
    play('breath');
    const r = await dialog(ev.d);
    if (r.dead) return r;
    a.headTurn = 0;
    const out = leave('wom');
    setTimeout(() => { a.headTurn = PI; }, 300);   // thân đi ra, đầu vẫn ngoái nhìn
    out.then(() => { a.headTurn = 0; });
    return r;
  },
  async fakevy(ev) {
    // Vy thật đang trong kho; "Vy" bước vào từ ngoài mưa, không có bóng
    if (W.actors.vy) W.actors.vy.group.visible = false;
    const f = W.actorAs('vyFake', 'vy');
    await enter('vyFake', { shadow: false, face: 'normal' });
    const knock = setInterval(() => play('knock', 3, 0.3, 0.35), 4200); play('knock', 3, 0.3, 0.35);
    G.faceTarget = f; G.faceWho = 'vy';
    const r = await dialog(ev.d);
    clearInterval(knock); G.faceTarget = null; G.mood = null;
    if (r.dead) return r;
    if (r.acts.includes('fake_leave') && G.run.history[G.run.history.length - 1] === ev.d + '>2') {
      await walk(f, [V3(1.9, -1.2), V3(1.5, 2.2), V3(-0.5, 5.5)], 1.6); W.storageOpen = 1; f.group.visible = false; await sleep(600); W.storageOpen = 0;
    } else await leave('vyFake');
    f.setFace('normal');
    vyAt('work');
    return r;
  },
  async crawler(ev) {
    if (W.actors.vy) W.actors.vy.group.visible = false;   // Vy đang trong kho
    for (let i = 0; i < 4; i++) setTimeout(() => play('drip'), i * 700);
    play('scratch', 2);
    const c = W.actor('crawler'); c.group.visible = true; c.setShadow(false); c.setFace('grin');
    c.place(V3(2.7, 0.95), PI / 2); c.group.position.y = 2.97; c.group.rotation.z = PI; c.pose = 'ceiling';
    W.hum = 0.4; W.flick = 1.5; play('flicker');
    const drip = setInterval(() => play('drip'), 1400);
    G.onLook = async (where) => {
      if (where === 'up') { G.tyaw = G.yaw; G.tpitch = 0.75; G.tfov = 70; await sleep(900); }
      if (where === 'mirror') { focus('mirror'); await sleep(1600); }
    };
    const r = await dialog(ev.d);
    clearInterval(drip); G.onLook = null; W.hum = 1;
    if (r.dead) { unfocus(); return r; }
    await new Promise((res) => walk(c, [V3(1.5, 2.2), V3(-0.5, 6)], 1.6).then(res));
    unfocus();
    c.group.visible = false; c.group.rotation.z = 0; c.group.position.y = 0; c.pose = 'stand';
    setTimeout(() => vyAt('work'), 1500);
    return r;
  },
  async khoa(ev) {
    play('thud'); W.storageOpen = 1;
    const k = W.actor('khoa'); k.group.visible = true; k.setFace('pale'); k.place(V3(-1, 7.6), PI);
    await walk(k, [V3(-1, 5), V3(1.6, 2.2)], 0.9);
    await vyCome();
    k.faceTo(V3(SPOT.eye.x, SPOT.eye.z));
    const r = await dialog(ev.d);
    W.storageOpen = 0;
    return r;
  },
};

async function runEvent(ev) {
  G.busy = true; hud();
  let r = null;
  try { r = await EVENTS[ev.type](ev); } catch (e) { console.error(e); }
  for (const a of (r && r.acts) || []) if (a === 'vy_back' && W.actors.vy && W.actors.vy.group.visible && W.actors.vy.group.position.distanceTo(SPOT.vyWork) > 0.5) vyBack();
  G.busy = false; hud();
  if (r && r.dead) await die(r.dead);
}

// ---------- ghi sổ nhiệt độ ----------
async function doLog() {
  if (!G.pendingLog) {
    toast(G.closing ? 'Hết ca rồi.' : `Đã ghi đủ. Giờ ghi tiếp theo: ${L.fmtClock(Math.ceil((G.min + 1) / 60) * 60)}`);
    return;
  }
  if (G.busy) { toast('Xong việc trước mắt đã.'); return; }
  G.busy = true;
  const reading = L.fridgeReading(G.run.night, G.pendingLog.hour);
  focus('fridge3');
  await sleep(700);
  await line('sys', `Tủ mát số 3 đang hiện ${reading}°C.`);
  const opts = [
    { text: 'Ghi vào sổ: 4°C', a: 'write4' },
    { text: `Ghi đúng con số đang hiện: ${reading}°C`, a: 'writeTrue' },
    { text: 'Ra mở tủ kiểm tra', a: 'open' },
  ];
  if (reading >= 0) opts.splice(1, 1);
  const c = await choose(opts);
  const res = L.logAction(reading, c.a);
  G.logged[G.pendingLog.hour] = c.a; G.pendingLog = null; hud();
  if (c.a === 'open' && reading < 0) { play('hit', 0.6); W.flick = 2; }
  if (res.fx) { const r = await consequence(res.fx, 4); if (r.dead) { hideDlg(); unfocus(); G.busy = false; return die(r.dead); } }
  await dialog(res.d);
  unfocus();
  G.busy = false;
}

// ---------- hết ca ----------
async function closeAction(what) {
  if (!G.closing) {
    if (what === 'lamp') {
      if (G.busy) return;
      G.busy = true;
      W.lampOn = false; play('click');
      const crowd = [];
      for (let i = 0; i < 9; i++) { const a = W.actorAs('crowd' + i, 'shade'); a.group.visible = true; a.setShadow(false); a.place(V3(-5.2 + i * 1.15 + (i % 2) * 0.3, -6.35 - (i % 3) * 0.25), PI); a.headTilt = (i % 3 - 1) * 0.3; a.reach = 0.9; crowd.push(a); }
      play('glassKnock', 9);
      const r = await consequence({ am: 1 }, 2);
      if (!r.dead) await dialog('lamp_off_early');
      W.lampOn = true; G.busy = false; W.hands = 1;
      crowd.forEach((a) => { a.group.visible = false; a.reach = 0; });
      if (r.dead) die(r.dead);
    } else toast('Quy định 1: không rời khỏi tiệm trước 05:00.', true);
    return;
  }
  if (G.closing.includes(what)) return;
  G.closing.push(what); play('click');
  if (what === 'lamp') W.lampOn = false;
  if (what === 'unlock') { W.setLock(false); if (!G.closing.includes('lamp')) { G.busy = true; play('chime'); const r = await consequence({ am: 2 }, 9); if (!r.dead) await dialog('lamp_wrong'); G.busy = false; if (r.dead) return die(r.dead); } }
  hud();
  if (G.closing.includes('lamp') && G.closing.includes('unlock')) endNight();
}

async function endNight() {
  G.mode = 'end';
  const n = G.run.night;
  if (n === 3) {
    G.busy = true;
    const b = W.actor('bay'); b.group.visible = true; b.setFace('smile'); b.place(SPOT.glassKnock, PI);
    const r = await dialog(D.nights[2].contract);
    G.busy = false;
    const end = L.ending(G.run);
    return playEnding(end);
  }
  G.run.money += S.wage;
  G.run.night = n + 1;
  store.set('save', { run: G.run, hits: [...G.hits] });
  await fade(1);
  cleanupNight();
  summary(`<h2>Hết ca — ${D.nights[n - 1].title}</h2>
    <p class="big">+${L.fmtMoney(S.wage)}</p>
    <p>Phạm quy: <b>${G.run.am}</b> / ${S.amMax} · Tin tưởng của Vy: <b>${G.run.trust}</b></p>
    <p>Còn nợ: ${L.fmtMoney(S.debt - Math.max(0, G.run.money))}</p>`, [['Tiếp tục', () => { hideSummary(); playFilm(n === 1 ? 'morning1' : 'morning2', () => startNight()); }]]);
}

async function die(kind) {
  if (G.mode === 'dying') return;
  G.mode = 'dying';
  hideDlg();
  G.run.dead = kind;
  if (kind === 'leave') { W.lampOn = true; W.doorOpen = 1; play('chime'); await sleep(900); }
  playEnding('death');
}

function playEnding(k) {
  const seen = store.get('endings', {}); seen[k] = true; store.set('endings', seen);
  cleanupNight();
  playFilm(D.endings[k].film, () => {
    const e = D.endings[k];
    const retry = k === 'death';
    if (!retry) store.set('save', null);
    summary(`<h2>${e.title}</h2><p>${e.text}</p>
      <p style="color:var(--dim);font-size:13px">Kết thúc đã mở: ${Object.keys(store.get('endings', {})).length} / 4</p>`,
      retry ? [['Chơi lại đêm này', () => { hideSummary(); restartNight(); }], ['Về menu', () => { hideSummary(); toMenu(); }]]
        : [['Chơi lại từ đầu', () => { hideSummary(); newGame(); }], ['Về menu', () => { hideSummary(); toMenu(); }]]);
  });
}

function summary(html, btns) {
  $('sumBody').innerHTML = html;
  const row = $('sumBtns'); row.innerHTML = '';
  for (const [t, f] of btns) { const b = document.createElement('button'); b.textContent = t; b.onclick = f; row.appendChild(b); }
  $('summary').classList.remove('hide'); $('hud').classList.add('hide');
}
function hideSummary() { $('summary').classList.add('hide'); }

// ---------- vòng đời một đêm ----------
function cleanupNight() {
  clearHaunt();
  for (const a of Object.values(W.actors)) { a.group.visible = false; a.path = null; }
  W.clearItems(); W.putGhostMoney(false);
  W.phoneRing = false; W.lampOn = true; W.setLock(true); W.dark = 0; W.flick = 0; W.hum = 1; W.storageOpen = 0; W.doorOpen = 0;
  W.hands = 0; W.alarm = 0; W.bust.visible = false; W.bustLight.intensity = 0; red.hide(); G.haunt = { t: 25, last: null, timers: [] }; G.heartT = 0; G.onLook = null; G.faceTarget = null;
  for (const a of Object.values(W.actors)) { a.group.rotation.z = 0; a.group.position.y = 0; a.headTurn = 0; }
  W.film.dread.value = 0; W.film.red.value = 0; W.film.fade.value = 0;
  G.pendingLog = null; G.closing = null; G.mirror = null; G.scanning = null; G.phoneRinging = false;
  hideDlg(); $('change').classList.add('hide'); $('count').classList.add('hide');
}
function clearHaunt() { if (G.haunt) G.haunt.timers.forEach(clearTimeout); }
function startNight() {
  cleanupNight();
  G.start = L.snapshot(G.run);
  G.startHits = [...G.hits];
  G.min = S.shiftStart;
  G.queue = L.schedule(G.run.night, G.run);
  G.logged = {};
  G.mode = 'night';
  G.yaw = 0; G.pitch = -0.2; G.tyaw = null; G.tpitch = null; G.tfov = 62;
  for (let i = 0; i < 4; i++) W.setFridge(i, 4);
  vyAt('work');
  W.setRegister(['ĐÈN KHUYA 24H', 'CA ĐÊM ' + G.run.night, 'SẴN SÀNG']);
  $('hud').classList.remove('hide'); $('menu').classList.add('hide');
  if (amb) amb.set({ rainK: 1, hum: 1, dreadK: Math.min(1, G.run.am / (S.amMax - 1)) });
  toast(D.nights[G.run.night - 1].title.toUpperCase(), false, 3000);
  hud();
}
function restartNight() { G.run = L.snapshot(G.start); G.hits = new Set(G.startHits); startNight(); }
function newGame() { G.run = L.createRun(); G.hits = new Set(); store.set('save', null); playFilm('intro', () => startNight()); }
function toMenu() { cleanupNight(); G.mode = 'menu'; $('hud').classList.add('hide'); $('menu').classList.remove('hide'); $('pause').classList.add('hide'); refreshMenu(); }

// ---------- phim ----------
let skipHold = 0;
function playFilm(id, cb) {
  audio();
  G.mode = 'film';
  $('menu').classList.add('hide'); $('hud').classList.add('hide'); $('skip').classList.remove('hide');
  if (amb) amb.set({ rainK: 0, hum: 0 });
  cine.play(id, () => {
    $('skip').classList.add('hide');
    W.look(G.yaw, G.pitch); W.camera.fov = 62; W.camera.updateProjectionMatrix();
    if (amb) amb.set({ rainK: 1, hum: 1 });
    cb && cb();
  });
}
const fade = (to) => new Promise((res) => { const t0 = performance.now(); const f = () => { const k = Math.min(1, (performance.now() - t0) / 900); W.film.fade.value = to ? k : 1 - k; if (k < 1) requestAnimationFrame(f); else res(); }; f(); });

// ---------- nhìn & bấm ----------
function focus(name) {
  const map = { fridge3: [-0.115, 0.0, 22], cctv: [-1.355, -0.16, 26], mirror: [0.39, 0.15, 13], phone: [1.18, -0.35, 40] };
  const f = map[name]; if (!f) return;
  G.tyaw = f[0]; G.tpitch = f[1]; G.tfov = f[2];
}
function unfocus() { G.tyaw = null; G.tpitch = null; G.tfov = 62; }

let drag = null;
const cv = $('gl');
cv.addEventListener('pointerdown', (e) => { audio(); drag = { x: e.clientX, y: e.clientY, moved: 0, yaw: G.yaw, pitch: G.pitch }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => {
  G.px = e.clientX; G.py = e.clientY;
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
  if (drag.moved > 6 && G.mode === 'night') {
    G.tyaw = null; G.tpitch = null; if (G.tfov !== 62) G.tfov = 62;
    G.yaw = drag.yaw - dx * 0.005; G.pitch = Math.max(-0.75, Math.min(0.75, drag.pitch - dy * 0.004));
  }
});
cv.addEventListener('pointerup', (e) => {
  const d = drag; drag = null;
  if (advance && d && d.moved < 6) { advance(); return; }
  if (!d || d.moved > 6 || G.mode !== 'night') return;
  click(e.clientX, e.clientY);
});
$('dlg').addEventListener('click', () => advance && advance());

function pickAt(x, y) { return W.raycast((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); }
function click(x, y) {
  const name = pickAt(x, y);
  if (!name) { if (G.tfov !== 62) unfocus(); return; }
  if (name.startsWith('item:')) return scanItem(Number(name.slice(5)));
  if (name === 'rules') return toggleRules(true);
  if (name === 'logbook' || name === 'fridge3') return doLog();
  if (/^fridge/.test(name)) return toast('Tủ này bình thường. Quy định chỉ nói về tủ số 3.');
  if (name === 'phone') { if (G.onPhone) return G.onPhone(); return toast('Máy bàn im lặng.'); }
  if (name === 'lamp') return closeAction('lamp');
  if (name === 'lock') return closeAction('unlock');
  if (name === 'cctv' || name === 'mirror') { if (G.tfov !== 62) return unfocus(); return focus(name); }
  if (name === 'door') return askLeave();
  if (name === 'storage') return toast(G.run.night === 3 && G.run.flags.khoa_freed ? 'Cửa kho lạnh ngắt.' : 'Vy đang xếp hàng trong kho.');
  if (name === 'register') return toast('Máy tính tiền.');
  if (name === 'ghostmoney') return toast('Giấy tiền vàng mã. Còn ấm, như vừa được ai cầm lâu trong tay.');
}
async function askLeave() {
  if (G.busy || G.closing) return;
  G.busy = true;
  await line('sys', 'Bên ngoài mưa vẫn rơi. Anh có muốn bước ra ngoài một chút?');
  const c = await choose([{ text: 'Ra ngoài hít thở một chút', a: 1 }, { text: 'Ở lại sau quầy', a: 0 }]);
  hideDlg(); G.busy = false;
  if (c.a) { const r = await consequence({ fatal: 'leave' }, 1); if (r.dead) die('leave'); }
}

// bàn phím
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Tab') { e.preventDefault(); if (G.mode === 'night') toggleRules(); }
  if (e.code === 'Escape') { if (!$('rules').classList.contains('hide')) toggleRules(false); else if (G.mode === 'night') pause(true); else if (G.mode === 'paused') pause(false); }
  if ((e.code === 'Space' || e.code === 'Enter') && advance) { e.preventDefault(); advance(); }
  const n = Number(e.key); if (G.choiceKeys && n >= 1 && n <= G.choiceKeys.length) G.choiceKeys[n - 1]();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
// giữ để bỏ qua phim
let skipDown = false;
addEventListener('keydown', (e) => { if (e.code === 'Space' && cine.playing) skipDown = true; });
addEventListener('keyup', (e) => { if (e.code === 'Space') skipDown = false; });
$('overlay').style.pointerEvents = 'none';
cv.addEventListener('pointerdown', () => { if (cine.playing) skipDown = true; });
addEventListener('pointerup', () => { skipDown = false; });

function pause(on) {
  if (on) { G.mode = 'paused'; $('pause').classList.remove('hide'); Voice.stop(); }
  else { G.mode = 'night'; $('pause').classList.add('hide'); }
}
$('btnMenu').onclick = () => pause(true);
$('pResume').onclick = () => pause(false);
$('pRestart').onclick = () => { $('pause').classList.add('hide'); restartNight(); };
$('pQuit').onclick = () => toMenu();
$('pSet').onclick = () => $('settings').classList.remove('hide');

// ---------- menu ----------
function refreshMenu() {
  const save = store.get('save', null);
  $('mCont').classList.toggle('hide', !save);
  if (save) $('mCont').textContent = 'Chơi tiếp — ' + D.nights[save.run.night - 1].title;
  $('voiceNote').textContent = Voice.available ? `🗣️ Giọng đọc: ${Voice.name}` : 'Máy chưa có giọng đọc tiếng Việt: nhân vật nói bằng phụ đề.';
}
$('mNew').onclick = () => { audio(); newGame(); };
$('mCont').onclick = () => { audio(); const s = store.get('save', null); G.run = s.run; G.hits = new Set(s.hits || []); startNight(); };
$('mFilms').onclick = () => {
  const seen = store.get('endings', {});
  const list = [['intro', true], ['morning1', true], ['morning2', true], ['end_true', seen.true], ['end_normal', seen.normal], ['end_dark', seen.dark], ['end_death', seen.death]];
  $('filmList').innerHTML = '';
  for (const [id, ok] of list) {
    const f = D.films[id]; const b = document.createElement('button');
    b.innerHTML = `🎬 ${ok ? f.title : '??? (chưa mở)'} <small>${Math.floor(f.duration / 60)}:${String(f.duration % 60).padStart(2, '0')}</small>`;
    b.disabled = !ok;
    b.onclick = () => { $('films').classList.add('hide'); playFilm(id, () => toMenu()); };
    $('filmList').appendChild(b);
  }
  $('films').classList.remove('hide');
};
$('films').querySelector('.close').onclick = () => $('films').classList.add('hide');
$('mSet').onclick = () => $('settings').classList.remove('hide');
$('settings').querySelector('.close').onclick = () => $('settings').classList.add('hide');
$('sVoice').checked = Voice.enabled; $('sVoice').onchange = (e) => { Voice.enabled = e.target.checked; store.set('voice', Voice.enabled); };
$('sScare').checked = scare.enabled; $('sScare').onchange = (e) => { scare.enabled = e.target.checked; store.set('scare', scare.enabled); };
$('sVol').value = store.get('vol', 0.8); $('sVol').oninput = (e) => { store.set('vol', Number(e.target.value)); if (master) master.gain.value = Number(e.target.value); };
$('sQ').value = String(quality); $('sQ').onchange = (e) => { store.set('q', Number(e.target.value)); W.renderer.setPixelRatio(Math.min(devicePixelRatio, Number(e.target.value))); resize(); };
$('sTxt').value = String(store.get('txt', 45)); $('sTxt').onchange = (e) => store.set('txt', Number(e.target.value));
setTimeout(refreshMenu, 600);

// ---------- vòng lặp ----------
let last = performance.now(), lastClockMin = -1;
function tick(nowMs) {
  const dt = Math.min(0.1, (nowMs - last) / 1000); last = nowMs; G.t += dt;
  if (cine.playing) {
    if (skipDown) { skipHold += dt; if (skipHold > 0.8) { skipHold = 0; skipDown = false; cine.skip(); } } else skipHold = Math.max(0, skipHold - dt * 2);
    $('skip').querySelector('i').style.width = Math.min(100, skipHold / 0.8 * 100) + '%';
    requestAnimationFrame(tick); return;
  }
  if (G.mode === 'menu') {
    // nền menu: máy quay lượn ngoài phố mưa
    const a = G.t * 0.05;
    W.camera.position.set(2 + Math.sin(a) * 6, 1.7 + Math.sin(a * 0.7) * 0.3, -16 + Math.cos(a) * 1.5);
    W.camera.lookAt(0.5, 1.8, -6);
    W.camera.fov = 50; W.camera.updateProjectionMatrix();
  } else if (G.mode === 'night' || G.mode === 'end' || G.mode === 'dying') {
    updateNight(dt);
    // nhìn
    if (!G.busy || G.tyaw === null) { const ks = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0); if (ks) { G.yaw += ks * dt * 1.6; G.tyaw = null; } const kp = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0); if (kp) G.pitch = Math.max(-0.75, Math.min(0.75, G.pitch + kp * dt * 1.2)); }
    if (G.tyaw !== null) { let d = G.tyaw - G.yaw; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; G.yaw += d * Math.min(1, dt * 5); G.pitch += (G.tpitch - G.pitch) * Math.min(1, dt * 5); }
    G.fov += (G.tfov - G.fov) * Math.min(1, dt * 5);
    W.camera.fov = G.fov; W.camera.updateProjectionMatrix();
    const sway = Math.sin(G.t * 0.7) * 0.004;
    W.look(G.yaw + sway, G.pitch + Math.sin(G.t * 0.9) * 0.003);
    // nhãn khi rê chuột
    if (G.px !== undefined && !drag) { const n = pickAt(G.px, G.py); const lb = n ? (n.startsWith('item:') ? 'Bấm để quét' : LABEL[n]) : ''; $('hover').textContent = lb || ''; $('hover').classList.toggle('on', !!lb); $('hover').style.left = G.px + 'px'; $('hover').style.top = (G.py + 22) + 'px'; }
    // sợ hãi
    G.dreadPulse = Math.max(0, (G.dreadPulse || 0) - dt * 0.5);
    W.film.dread.value = Math.min(1, G.run.am * 0.12 + (G.dreadPulse || 0) * 0.8 + (G.mirror ? 0.4 : 0));
  }
  red.update(dt);
  W.render(dt, G.t);
  requestAnimationFrame(tick);
}

function updateNight(dt) {
  if (G.mode !== 'night') return;
  // gương
  if (G.mirror) {
    let y = ((G.yaw % (2 * PI)) + 3 * PI) % (2 * PI) - PI;
    if (Math.abs(y) > S.turnBackDeg * PI / 180 && !G.mirror.turned) { G.mirror.turned = true; G.mirror.done('turned'); return; }
    G.mirror.acc += dt;
    if (G.mirror.acc > 1.25) {
      G.mirror.acc = 0; G.mirror.count++;
      const c = $('count'); c.classList.remove('hide'); c.textContent = G.mirror.count;
      play('heart', 1, 60);
      if (G.mirror.lines[G.mirror.count]) whisper(G.mirror.lines[G.mirror.count]);
      if (G.mirror.count >= S.mirrorCount) { G.mirror.done('counted'); }
    }
    return;
  }
  if (G.closing) return;
  const busy = G.busy || !$('rules').classList.contains('hide');
  if (!busy) G.min = Math.min(S.shiftEnd, G.min + dt * 60 / S.secondsPerGameHour * (G.speed || 1));
  // đồng hồ treo tường
  if (Math.floor(G.min) !== lastClockMin) { lastClockMin = Math.floor(G.min); W.setClock(G.min); hud(); }
  // ghi sổ: quá hạn
  if (G.pendingLog && G.min >= G.pendingLog.deadline && !busy) {
    G.pendingLog = null; G.busy = true;
    play('thud');
    consequence({ am: 1 }, 4).then(async (r) => { if (!r.dead) await dialog('log_missed'); G.busy = false; if (r.dead) die(r.dead); });
    return;
  }
  // sự kiện
  if (!busy && G.queue.length && G.queue[0].min <= G.min) {
    const ev = G.queue.shift();
    if (ev.type === 'log') {
      W.setFridge(2, L.fridgeReading(G.run.night, ev.hour));
      G.pendingLog = { hour: ev.hour, min: ev.min, deadline: ev.min + S.logGraceMinutes };
      toast(`${ev.at} — ghi nhiệt độ tủ mát số 3`);
      play('click'); hud();
      if (L.fridgeReading(G.run.night, ev.hour) < 0) { play('knock', 3, 0.35, 0.25); }
    } else {
      if (ev.if && !L.check(G.run, ev.if)) return;
      runEvent(ev);
    }
    return;
  }
  if (!busy) haunt(dt);
  heartbeat(dt);
  // hết ca
  if (!busy && G.min >= S.shiftEnd && !G.queue.length) {
    G.closing = []; G.pendingLog = null;
    play('chime'); toast('05:00 — HẾT CA', false, 3500); hud();
    focusClose();
  }
}
// ---------- ám: những điều nhỏ xảy ra giữa các sự kiện, dày dần theo đêm và số lần phạm quy ----------
const WHISPERS = ['Hải…', 'Đằng sau anh…', 'Mở cửa cho em…', 'Anh có nghe không?', 'Tủ số ba lạnh lắm…', 'Đừng nhìn gương…', 'Na đang đợi bố ngoài kia…'];
const HAUNTS = {
  street() {   // bóng đen đứng bên kia đường, dưới cột đèn
    const a = W.actorAs('watcher', 'shade'); a.group.visible = true; a.setShadow(false); a.place(V3(-2.5 + Math.random() * 6, -11.2), 0); a.faceTo(V3(SPOT.eye.x, SPOT.eye.z));
    later(9000, () => { W.flick = 0.6; play('flicker'); later(250, () => { a.group.visible = false; }); });
  },
  hands() { play('glassKnock', 5); W.hands = 1; toast('Có tiếng gì vừa áp vào kính.', true); later(16000, () => { W.hands = 0; }); },
  knock() { play('knock', 3, 0.4, 0.5); later(1800, () => play('knock', 3, 0.4, 0.5)); toast('Ba tiếng gõ trong kho. Rồi ba tiếng nữa.'); },
  whisper() { whisper(WHISPERS[Math.floor(Math.random() * WHISPERS.length)]); },
  blink() {    // đèn chớp, trong một khoảnh khắc có ai đứng ngay trước quầy
    W.flick = 1.4; play('flicker');
    if (G.run.night === 1 && red.ready && !red.group.visible) {
      later(420, () => { red.show(SPOT.customer).faceTo(V3(SPOT.eye.x, SPOT.eye.z)).play('co_giat', { fade: 0 }); red.glow.intensity = 0.5; play('hit', 0.25); G.dreadPulse = 1; });
      later(800, () => red.hide());
      return;
    }
    const a = W.actorAs('blinker', G.run.night === 1 ? 'shade' : G.run.night === 2 ? 'wom' : 'crawler');
    if (a.st.ghost === 'crawler') a.pose = 'stand';
    later(420, () => { a.group.visible = true; a.setShadow(false); a.setFace(a.defaultFace); a.place(SPOT.customer, 0); a.faceTo(V3(SPOT.eye.x, SPOT.eye.z)); play('hit', 0.25); G.dreadPulse = 1; });
    later(780, () => { a.group.visible = false; });
  },
  cctv() {     // chỉ hiện trên màn hình camera an ninh
    const a = W.actorAs('cctvGhost', G.run.night === 3 ? 'khoa' : 'wom');
    a.group.traverse((o) => o.layers.set(3));
    a.group.visible = true; a.setShadow(false); a.setFace(G.run.night === 3 ? 'hollow' : 'hollow'); a.place(V3(2.1, -5.3), 0); a.faceTo(V3(4.6, -4.6));
    play('flicker');
    later(22000, () => { a.group.visible = false; });
  },
  fridge() {   // khuôn mặt áp vào kính tủ số 3 từ bên trong
    if (!W.bustMesh || G.run.night < 2) return HAUNTS.knock();
    W.placeBust(new W.THREE.Vector3(-5.12, 1.4, -0.8), new W.THREE.Vector3(SPOT.eye.x, 1.4, SPOT.eye.z), 0.9);
    W.bust.visible = true; W.bustLight.intensity = 0.35; play('knock', 3, 0.3, 0.3);
    later(7000, () => { W.flick = 0.5; play('flicker'); later(200, () => { W.bust.visible = false; W.bustLight.intensity = 0; }); });
  },
  window() {   // khuôn mặt ngoài cửa kính, nhìn vào
    if (!W.bustMesh || G.run.night < 2) return HAUNTS.hands();
    W.placeBust(new W.THREE.Vector3(-0.1 + Math.random() * 0.8, 1.72, -6.3), new W.THREE.Vector3(SPOT.eye.x, 1.5, SPOT.eye.z));
    W.bust.visible = true; W.bustLight.intensity = 1.3; W.hands = 0.5; play('glassKnock', 2);
    later(8000, () => { W.flick = 0.6; play('flicker'); later(220, () => { W.bust.visible = false; W.bustLight.intensity = 0; }); });
  },
  busstop() {  // thằng bé vẫn đứng ở trạm xe buýt
    if (G.run.night < 2) return HAUNTS.whisper();
    const a = W.actor('child'); if (a.group.visible) return;
    a.group.visible = true; a.setFace('black'); a.place(SPOT.busStop, 0); a.faceTo(V3(SPOT.eye.x, SPOT.eye.z));
    later(14000, () => { a.group.visible = false; a.setFace('sad'); });
  },
};
function later(ms, f) { const id = setTimeout(f, ms); G.haunt.timers.push(id); }
function haunt(dt) {
  const h = G.haunt; if (!h) return;
  h.t -= dt * Math.min(G.speed || 1, 3);
  if (h.t > 0) return;
  const k = 1 + 0.6 * (G.run.night - 1) + 0.35 * G.run.am;
  h.t = (35 + Math.random() * 45) / k;
  const pool = Object.keys(HAUNTS).filter((n) => n !== h.last && (G.run.night > 1 || n !== 'cctv'));
  const n = pool[Math.floor(Math.random() * pool.length)];
  h.last = n; HAUNTS[n]();
}
function heartbeat(dt) {
  const am = G.run.am;
  W.alarm = am >= 2 ? (am - 1) / (S.amMax - 2) : 0;
  if (am < 2) return;
  G.heartT -= dt;
  if (G.heartT <= 0) { const bpm = 64 + am * 14; play('heart', 2, bpm); G.heartT = 120 / bpm + 1.2; }
}
function focusClose() { G.tyaw = -1.571; G.tpitch = -0.14; G.tfov = 40; }

// gỡ lỗi / test tự động
window.__cadem.api = { red, lookToward, scare, haunts: HAUNTS, startNight, newGame, playFilm, dialog, doLog, closeAction, click, pickAt, focus, unfocus, toMenu, scan: scanItem, cine, skipFilm: () => cine.skip() };
if (params.has('night')) { G.run.night = Number(params.get('night')); }

$('loading').classList.add('hide');
requestAnimationFrame(tick);
