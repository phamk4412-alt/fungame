// Câu Cá Pixel: vòng chơi trên điện thoại (quăng, chờ, giật, kéo), giao diện và nói chuyện với máy chủ.
import { fishCanvas, drawFisher, drawDecor, FISHER_HAND } from './sprites.js';
import { drawScene, ripple, darkness } from './scene.js';
import { getMap, blocked, spotNear, drawAnimated, drawLighting, drawVehicleSprite, drawWaterFx, drawLeaves, drawAmbient, drawNPCs, T as TILE } from './world.js';

// Trên web gọi cùng máy chủ; trong app iOS (Capacitor, địa chỉ capacitor://) gọi máy chủ Render.
const SERVER = 'https://fungame-xait.onrender.com';
const API = (location.protocol === 'http:' || location.protocol === 'https:' ? '' : SERVER) + '/api/caucapixel/';
const $ = (id) => document.getElementById(id);
const cv = $('stage');
const ctx = cv.getContext('2d');
const qs = new URLSearchParams(location.search);

/** Thông số cảm giác chơi, chỉnh ở đây cho dễ. */
const FEEL = {
  chargePeriod: 1.3, // giây cho thước lực đi từ 0 lên 1 rồi về
  flight: 0.6, // giây phao bay
  biteWindow: 1.05, // giây để giật khi phao chìm (trừ thêm theo độ khó)
  reelUp: 2.7, // gia tốc thanh xanh khi giữ
  reelDown: 2.3, // gia tốc rơi khi thả
  gain: 0.3, // tiến độ mỗi giây khi cá nằm trong thanh
  loss: 0.15, // tiến độ mất mỗi giây khi cá ra ngoài (cộng thêm theo độ khó)
};

let W = 160;
let H = 360;
const G = {
  state: 'boot',
  token: localStorage.getItem('ccp.token') || '',
  me: null,
  cat: null,
  clockOff: 0,
  t: 0,
  holding: false,
  power: 0,
  chargeT: 0,
  cast: null, // { id, wait, diff, rarity, dist, bx, by, sent, biteAt, cancelled }
  flyT: 0,
  biteT: 0,
  nibble: 0,
  reel: null,
  ripples: [],
  splash: [],
  feedSeq: 0,
  hourOverride: qs.has('gio') ? Number(qs.get('gio')) : null,
  muted: localStorage.getItem('ccp.mute') === '1',
};

// ---------- âm thanh tổng hợp, không cần file ----------
let AC = null;
function audio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      AC = null;
    }
  }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  const a = G.muted ? null : audio();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.08, freq = 900) {
  const a = G.muted ? null : audio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource();
  const f = a.createBiquadFilter();
  const g = a.createGain();
  f.type = 'bandpass';
  f.frequency.value = freq;
  g.gain.value = vol;
  s.buffer = buf;
  s.connect(f).connect(g).connect(a.destination);
  s.start();
}
const SFX = {
  cast: () => noise(0.35, 0.1, 1400),
  plop: () => { tone(420, 0.12, 'sine', 0.12, -260); noise(0.15, 0.06, 600); },
  nibble: () => tone(300, 0.05, 'sine', 0.05, -80),
  bite: () => { tone(880, 0.09, 'square', 0.07); tone(1175, 0.14, 'square', 0.07, 0, 0.1); },
  click: () => tone(1500 + Math.random() * 300, 0.02, 'square', 0.025),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.06, 0, i * 0.09)),
  legend: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, 0, i * 0.1)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, 0, i * 0.12)),
  ui: () => tone(660, 0.05, 'square', 0.04),
  boss: () => { tone(110, 0.6, 'sawtooth', 0.09, -40); tone(82, 0.8, 'sawtooth', 0.08, -20, 0.2); noise(0.5, 0.12, 300); },
};

// ---------- máy chủ ----------
async function api(path, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(G.token ? { Authorization: 'Bearer ' + G.token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== 'join') {
    G.token = '';
    localStorage.removeItem('ccp.token');
    showLogin();
  }
  if (!res.ok) throw new Error(data.error || 'Không kết nối được máy chủ.');
  return data;
}
function setMe(state) {
  G.me = state;
  G.clockOff = state.now - Date.now();
  renderHud();
}

// ---------- giờ và thời tiết ----------
function vnHour() {
  if (G.hourOverride != null && !Number.isNaN(G.hourOverride)) return G.hourOverride;
  const ms = Date.now() + G.clockOff + 7 * 3600000;
  return (ms % 86400000) / 3600000;
}
function raining() {
  if (qs.has('mua')) return qs.get('mua') === '1';
  const slot = Math.floor((Date.now() + G.clockOff) / (2 * 3600000));
  const x = Math.sin(slot * 91.7) * 43758.5453;
  return x - Math.floor(x) < 0.18;
}

// ---------- bố cục ----------
function layout() {
  const app = $('app');
  const wide = G.mode === 'world' && window.innerWidth > window.innerHeight * 0.9;
  // máy tính: bản đồ mở rộng ngang, giữ điểm ảnh to cỡ 3 lần; điện thoại: cột dọc
  const aw = wide ? Math.min(window.innerWidth, 1280) : Math.min(window.innerWidth, Math.round(window.innerHeight * 0.62));
  app.style.width = aw + 'px';
  app.classList.toggle('wide', wide);
  W = G.mode === 'world' ? (wide ? Math.max(240, Math.round(aw / 3.2)) : 240) : 160;
  H = wide ? Math.max(200, Math.round((W * window.innerHeight) / aw)) : Math.max(270, Math.min(520, Math.round((W * window.innerHeight) / aw)));
  cv.width = W;
  cv.height = H;
}
window.addEventListener('resize', layout);
layout();

const dockTop = () => H - 56;
const fisherPos = () => ({ x: 59, y: dockTop() - 13 });
function handPos() {
  const f = fisherPos();
  return { x: f.x + FISHER_HAND.x, y: f.y + FISHER_HAND.y };
}
function castTarget(d) {
  const Hy = Math.round(H * 0.4);
  return { x: Math.round(92 + d * (W - 118) + (Math.random() - 0.5) * 8), y: Math.round(H - 64 - d * (H - 64 - (Hy + 12))) };
}

// ---------- hiển thị chữ ----------
let hintTimer = 0;
function hint(text, flash = false, ms = 0) {
  const el = $('hint');
  clearTimeout(hintTimer);
  if (!text) {
    el.classList.add('hidden');
    return;
  }
  el.textContent = text;
  el.classList.remove('hidden', 'flash');
  if (flash) {
    void el.offsetWidth;
    el.classList.add('flash');
  }
  if (ms) hintTimer = setTimeout(() => el.classList.add('hidden'), ms);
}
function toast(text, ms = 4200) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), ms);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
}
function renderHud() {
  if (!G.me || !G.cat) return;
  $('hud-coins').textContent = '🪙 ' + G.me.coins.toLocaleString('vi-VN');
  const mapId = G.mode === 'world' ? G.wd.map : G.me.place;
  const pl = G.cat.places.find((p) => p.id === mapId);
  const h = vnHour();
  const spot = G.mode === 'fish' && G.spotName ? ' · ' + G.spotName : '';
  $('hud-place').textContent = `${mapId === 'hang' ? '🌋' : h >= 18 || h < 6 ? '🌙' : '☀️'} ${mapId === 'hub' ? 'Sảnh Chính' : pl ? pl.name : ''}${spot}`;
  $('hud-bag').textContent = `🧺 ${G.me.bag.length}/${G.me.bagSize}`;
  $('hud-bag').classList.toggle('full', G.me.bag.length >= G.me.bagSize);
  $('hud-week').textContent = '🏆 ' + (G.me.week ? G.me.week.score : 0).toLocaleString('vi-VN');
  const charge = (G.me.boss || {})[mapId] || 0;
  const full = charge >= G.cat.bossCharge;
  $('hud-boss').classList.toggle('hidden', mapId === 'hub');
  const bossAt = G.cat.spots[mapId] ? G.cat.spots[mapId][2].name : '';
  $('hud-boss').innerHTML = `<i style="width:${Math.round((charge / G.cat.bossCharge) * 100)}%"></i><span>${full ? '🐉 Thủy quái chờ ở ' + bossAt + '!' : `🐉 ${charge}/${G.cat.bossCharge}`}</span>`;
  $('hud-boss').classList.toggle('full', full);
  const ev = G.me.events || {};
  const bits = [];
  if (ev.golden) bits.push('⭐ Giờ Vàng: điểm x2');
  if (ev.featured && G.cat.fish[ev.featured]) bits.push(`🎯 Cá của ngày: ${G.cat.fish[ev.featured].name} x3`);
  if (ev.weekend) bits.push('🎉 Cuối tuần: cá quý dễ gặp');
  $('hud-event').textContent = bits.join(' · ');
  const b = G.cat.baits.find((x) => x.id === G.me.bait) || G.cat.baits[0];
  $('bait-chip').textContent = `${b.icon} ${b.name} ${b.id === 'giun' ? '∞' : '×' + (G.me.baits[b.id] || 0)}`;
  const qdone = (G.me.daily ? G.me.daily.quests : []).filter((q) => q.prog >= q.n && !q.claimed).length;
  document.querySelector('#nav [data-panel="quest"]').classList.toggle('dot', qdone > 0);
}
function setPlaying(on) {
  for (const id of ['hud', 'nav', 'mute', 'hud-sub']) $(id).classList.toggle('hidden', !on);
  $('bait-chip').classList.toggle('hidden', !on || G.mode === 'world');
  $('leave').classList.toggle('hidden', !on || G.mode === 'world');
  if (!on) $('act').classList.add('hidden');
}

// ---------- vòng chơi ----------
function toIdle(msg) {
  G.state = 'idle';
  G.cast = null;
  G.reel = null;
  $('nav').classList.remove('hidden');
  $('bait-chip').classList.remove('hidden');
  $('leave').classList.remove('hidden');
  hint(msg || 'Giữ màn hình để lấy đà', false, msg ? 2200 : 0);
  if (msg) setTimeout(() => G.state === 'idle' && hint('Giữ màn hình để lấy đà'), 2300);
}

function press() {
  audio();
  if (G.state === 'idle') {
    G.state = 'charge';
    G.chargeT = 0;
    G.power = 0;
    $('nav').classList.add('hidden');
    $('bait-chip').classList.add('hidden');
    $('leave').classList.add('hidden');
    hint('Thả tay để quăng!');
  } else if (G.state === 'wait') {
    // giật sớm: cá chưa cắn
    cancelCast('Giật sớm quá, cá sợ bỏ đi mất!');
  } else if (G.state === 'bite') {
    startReel();
  }
}

function release() {
  if (G.state === 'charge') doCast();
}

function doCast() {
  const dist = G.power;
  const target = castTarget(dist);
  G.state = 'fly';
  G.flyT = 0;
  G.cast = { dist, bx: target.x, by: target.y, sent: performance.now(), id: null, cancelled: false };
  hint('');
  SFX.cast();
  const c = G.cast;
  api('cast', { place: G.me.place, dist, spot: G.spotId })
    .then((r) => {
      if (c.cancelled) {
        api('land', { castId: r.cast.id, ok: false }).catch(() => {});
        return;
      }
      Object.assign(c, r.cast, { biteAt: performance.now() + r.cast.wait + 150 });
      if (r.state) setMe(r.state);
    })
    .catch((e) => {
      if (G.cast === c) toIdle(e.message);
    });
}

function cancelCast(msg) {
  const c = G.cast;
  if (c) {
    c.cancelled = true;
    if (c.id) api('land', { castId: c.id, ok: false }).catch(() => {});
  }
  SFX.lose();
  toIdle(msg);
}

function startReel() {
  const c = G.cast;
  G.state = 'reel';
  const rod = G.cat.rods.find((r) => r.id === G.me.rod);
  G.reel = {
    bar: rod ? rod.bar : 0.27,
    bp: 0.1,
    bv: 0,
    fp: 0.15,
    fv: 0,
    ft: 0.5,
    retarget: 0.5,
    prog: 0.32,
    t: 0,
    click: 0,
    diff: c.diff,
  };
  SFX.bite();
  if (c.boss) {
    G.reel.prog = 0.25;
    G.shake = 0.8;
    hint('🐉 ' + c.bossName + '! Giữ chặt!', true, 2500);
  } else hint(c.rarity >= 2 ? '⚡ Cá lớn cắn câu! Giữ để kéo' : 'Giữ để nâng thanh xanh theo cá', true, 1800);
}

function stepReel(dt) {
  const r = G.reel;
  const d = r.diff;
  r.t += dt;
  // cá đổi chỗ liên tục, cá khó thì nhanh và hay giật
  r.retarget -= dt;
  if (r.retarget <= 0) {
    const dart = d >= 3 && Math.random() < 0.12 * (d - 2);
    r.ft = dart ? (r.fp > 0.5 ? Math.random() * 0.25 : 0.75 + Math.random() * 0.25) : Math.random();
    r.retarget = (0.5 + Math.random() * 1.3) / (0.6 + d * 0.22);
  }
  const maxV = 0.22 + d * 0.13;
  const want = Math.max(-maxV, Math.min(maxV, (r.ft - r.fp) * (1.2 + d * 0.5)));
  r.fv += (want - r.fv) * Math.min(1, dt * (2.5 + d));
  r.fp = Math.max(0, Math.min(1, r.fp + r.fv * dt + Math.sin(r.t * (4 + d)) * 0.0015 * d));
  // thanh xanh: giữ thì lên, thả thì rơi
  r.bv += (G.holding ? FEEL.reelUp : -FEEL.reelDown) * dt;
  r.bv = Math.max(-1.6, Math.min(1.6, r.bv));
  r.bp += r.bv * dt;
  if (r.bp < 0) {
    r.bp = 0;
    r.bv = -r.bv * 0.3;
  }
  if (r.bp > 1 - r.bar) {
    r.bp = 1 - r.bar;
    r.bv = 0;
  }
  r.inside = r.fp >= r.bp && r.fp <= r.bp + r.bar;
  const up = G.me.up || {};
  const gain = FEEL.gain * (1 + 0.1 * (up.reel || 0)) * (G.cast.boss ? 0.55 : 1);
  const loss = (FEEL.loss + d * 0.025) * (1 - 0.1 * (up.line || 0));
  r.prog += (r.inside ? gain : -loss) * dt;
  if (G.cast.boss && Math.random() < dt * 0.5) {
    // thủy quái quẫy mạnh: rung màn hình và giật cá đi xa
    G.shake = 0.35;
    r.ft = r.fp > 0.5 ? 0.05 : 0.95;
    r.retarget = 0.8;
  }
  if (G.holding) {
    r.click -= dt;
    if (r.click <= 0) {
      SFX.click();
      r.click = r.inside ? 0.07 : 0.13;
    }
  }
  if (r.prog >= 1) finishReel(true);
  else if (r.prog <= 0) finishReel(false);
}

async function finishReel(ok) {
  const c = G.cast;
  G.state = 'landing';
  if (!ok) {
    SFX.lose();
    api('land', { castId: c.id, ok: false }).catch(() => {});
    toIdle('Đứt dây! Cá thoát mất rồi...');
    return;
  }
  splash(c.bx, c.by, 16);
  try {
    const r = await api('land', { castId: c.id, ok: true });
    setMe(r.state);
    if (r.fish) showCatch(r.fish);
    else toIdle('Cá thoát mất rồi...');
  } catch (e) {
    toIdle(e.message);
  }
}

function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    G.splash.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 35, life: 0.6 + Math.random() * 0.4 });
  }
  G.ripples.push({ x, y, r: 1, a: 0.8 });
}

// ---------- vẽ ----------
function plot(x, y, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}
function quad(a, ctrl, b, c, step = 0.5) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(ctrl.x - a.x, ctrl.y - a.y);
  const n = Math.max(4, Math.ceil(len / step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const x = u * u * a.x + 2 * u * t * ctrl.x + t * t * b.x;
    const y = u * u * a.y + 2 * u * t * ctrl.y + t * t * b.y;
    plot(x, y, typeof c === 'function' ? c(t) : c);
  }
}

function rodAngle() {
  switch (G.state) {
    case 'charge': return -0.75 - G.power * 1.55;
    case 'fly': return -2.3 + Math.min(1, G.flyT / 0.15) * 1.85;
    case 'wait': return -0.5 + Math.sin(G.t * 1.2) * 0.02;
    case 'bite': return -0.42;
    case 'reel': case 'landing': return -0.85 + (G.reel && G.holding ? -0.15 : 0);
    default: return -0.78 + Math.sin(G.t * 1.1) * 0.03;
  }
}

function bobberPos() {
  const c = G.cast;
  if (!c) return null;
  if (G.state === 'fly') {
    const tip = rodTip();
    const u = Math.min(1, G.flyT / FEEL.flight);
    return { x: tip.x + (c.bx - tip.x) * u, y: tip.y + (c.by - tip.y) * u - Math.sin(u * Math.PI) * 42 };
  }
  let y = c.by;
  let x = c.bx;
  if (G.state === 'wait') y += Math.round(Math.sin(G.t * 3) * 0.6) + (G.nibble > 0 ? 1 : 0);
  if (G.state === 'bite') y += 2;
  if (G.state === 'reel' && G.reel) {
    x += Math.round(Math.sin(G.t * 9) * 2 * (G.reel.fv * 3));
    y += 1 + Math.round(Math.sin(G.t * 13));
  }
  return { x, y };
}

function rodTip() {
  const h = handPos();
  const a = rodAngle();
  return { x: h.x + Math.cos(a) * 34, y: h.y + Math.sin(a) * 34 };
}

function drawRodAndLine(dark) {
  const h = handPos();
  const tip = rodTip();
  const b = bobberPos();
  let bend = 0;
  if ((G.state === 'reel' || G.state === 'landing') && b) bend = 7;
  if (G.state === 'bite') bend = 3;
  const mid = { x: (h.x + tip.x) / 2, y: (h.y + tip.y) / 2 + bend * 0.4 };
  const realTip = { x: tip.x + bend * 0.5, y: tip.y + bend };
  const rodCol = dark > 0.6 ? '#8a6a3a' : '#c8a05a';
  quad(h, mid, realTip, (t) => (t < 0.28 ? '#3a2412' : rodCol), 0.4);
  plot(realTip.x, realTip.y, '#e8e0c0');
  if (!b) {
    // dây thả lủng lẳng khi chưa quăng
    const hang = { x: realTip.x + 1, y: realTip.y + 14 };
    quad(realTip, { x: realTip.x + 1, y: realTip.y + 8 }, hang, 'rgba(240,240,240,0.7)');
    drawHook(hang.x, hang.y);
    return;
  }
  const taut = G.state === 'reel' || G.state === 'landing' || G.state === 'bite';
  const sag = taut ? 0 : 12;
  const ctrl = { x: (realTip.x + b.x) / 2, y: Math.max(realTip.y, b.y) + sag - (G.state === 'fly' ? 18 : 0) };
  quad(realTip, ctrl, b, 'rgba(240,240,240,0.75)', 0.7);
  drawBobber(b.x, b.y);
}

function drawHook(x, y) {
  plot(x, y, '#c0c0c8');
  plot(x, y + 1, '#c0c0c8');
  plot(x - 1, y + 2, '#c0c0c8');
}

function drawBobber(x, y) {
  x = Math.round(x);
  y = Math.round(y);
  if (G.state === 'bite' || G.state === 'reel' || G.state === 'landing') {
    plot(x, y - 2, '#ff3b2a');
    plot(x + 1, y - 2, '#ff3b2a');
    return;
  }
  ctx.fillStyle = '#ff3b2a';
  ctx.fillRect(x, y - 4, 2, 2);
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(x, y - 2, 2, 2);
  plot(x, y - 5, '#202020');
}

function drawBiteMark() {
  const b = bobberPos();
  if (!b) return;
  const x = Math.round(b.x) - 3;
  const y = Math.round(b.y) - 18 + (Math.floor(G.t * 8) % 2);
  ctx.fillStyle = '#141018';
  ctx.fillRect(x - 1, y - 1, 9, 13);
  ctx.fillStyle = G.cast && G.cast.rarity >= 2 ? '#ffd23a' : '#ffffff';
  ctx.fillRect(x, y, 7, 11);
  ctx.fillStyle = '#e8321e';
  ctx.fillRect(x + 2, y + 1, 3, 6);
  ctx.fillRect(x + 2, y + 8, 3, 2);
}

function drawPowerMeter() {
  const f = fisherPos();
  const x = f.x - 12;
  const h = 40;
  const y = f.y - 30;
  ctx.fillStyle = '#141018';
  ctx.fillRect(x - 1, y - 1, 7, h + 2);
  ctx.fillStyle = '#2a2244';
  ctx.fillRect(x, y, 5, h);
  const fill = Math.round(G.power * h);
  for (let i = 0; i < fill; i++) {
    const t = i / h;
    ctx.fillStyle = t < 0.45 ? '#5ad06a' : t < 0.75 ? '#ffd23a' : '#ff5a3a';
    ctx.fillRect(x, y + h - 1 - i, 5, 1);
  }
  // vạch gợi ý vùng cá quý
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 2, y + Math.round(h * 0.3), 2, 1);
}

function drawReelMeter() {
  const r = G.reel;
  const mh = Math.round(Math.min(150, H * 0.42));
  const x = W - 24;
  const y = Math.round(H * 0.2);
  // khung
  ctx.fillStyle = '#141018';
  ctx.fillRect(x - 10, y - 3, 30, mh + 6);
  ctx.fillStyle = '#f4f1e6';
  ctx.fillRect(x - 9, y - 2, 28, 1);
  ctx.fillRect(x - 9, y + mh + 1, 28, 1);
  ctx.fillStyle = '#1e3a5a';
  ctx.fillRect(x, y, 14, mh);
  for (let i = 0; i < mh; i += 6) {
    ctx.fillStyle = '#244668';
    ctx.fillRect(x, y + i, 14, 3);
  }
  // thanh xanh của người chơi
  const by = y + Math.round((1 - r.bp - r.bar) * mh);
  const bh = Math.round(r.bar * mh);
  ctx.fillStyle = r.inside ? '#6ef07a' : '#3fae4c';
  ctx.fillRect(x + 1, by, 12, bh);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(x + 1, by, 12, 1);
  ctx.fillRect(x + 1, by + bh - 1, 12, 1);
  // con cá
  const fy = y + Math.round((1 - r.fp) * mh) - 2;
  const col = G.cast.rarity >= 4 ? '#ff4a3a' : G.cast.rarity >= 3 ? '#ffd23a' : G.cast.rarity === 2 ? '#c27bff' : G.cast.rarity === 1 ? '#4fb3ff' : '#d8e2ea';
  ctx.fillStyle = '#141018';
  ctx.fillRect(x + 2, fy - 1, 10, 6);
  ctx.fillStyle = col;
  ctx.fillRect(x + 4, fy, 6, 4);
  ctx.fillRect(x + 3, fy + 1, 1, 2);
  ctx.fillRect(x + 10, fy + 1, 1, 2);
  ctx.fillStyle = '#141018';
  ctx.fillRect(x + 8, fy + 1, 1, 1);
  // tiến độ kéo
  const px = x - 7;
  ctx.fillStyle = '#2a2244';
  ctx.fillRect(px, y, 4, mh);
  const ph = Math.round(Math.max(0, Math.min(1, r.prog)) * mh);
  ctx.fillStyle = r.prog < 0.3 ? '#ff5a3a' : r.prog < 0.7 ? '#ffd23a' : '#5ad06a';
  ctx.fillRect(px, y + mh - ph, 4, ph);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.t += dt;
  if (G.mode === 'world' && G.cat && G.me) {
    updateWorld(dt);
    renderWorld();
  } else {
    update(dt, now);
    render();
  }
  requestAnimationFrame(frame);
}

function update(dt, now) {
  if (G.state === 'charge') {
    G.chargeT += dt;
    const u = (G.chargeT / FEEL.chargePeriod) % 2;
    G.power = u < 1 ? u : 2 - u;
  } else if (G.state === 'fly') {
    G.flyT += dt;
    if (G.flyT >= FEEL.flight) {
      G.state = 'wait';
      SFX.plop();
      splash(G.cast.bx, G.cast.by, 8);
      hint('Chờ phao chìm rồi chạm để giật', false, 2500);
    }
  } else if (G.state === 'wait') {
    G.nibble -= dt;
    if (G.cast.biteAt && now >= G.cast.biteAt) {
      G.state = 'bite';
      G.biteT = 0;
      SFX.bite();
      G.ripples.push({ x: G.cast.bx, y: G.cast.by, r: 1, a: 0.9 });
      if (G.cast.boss) {
        G.shake = 1.2;
        hint('⚠️ THỦY QUÁI! CHẠM NGAY!', true);
        SFX.boss();
      } else hint('CHẠM NGAY!', true);
      if (navigator.vibrate) navigator.vibrate(40);
    } else if (Math.random() < dt * 0.35 && G.nibble < -0.6) {
      // cá rỉa mồi cho hồi hộp
      G.nibble = 0.15;
      SFX.nibble();
      G.ripples.push({ x: G.cast.bx, y: G.cast.by, r: 1, a: 0.4 });
    }
  } else if (G.state === 'bite') {
    G.biteT += dt;
    const win = FEEL.biteWindow - (G.cast.diff || 1) * 0.07 + (G.me.up ? G.me.up.float : 0) * 0.12 + (G.cast.boss ? 0.5 : 0);
    if (G.biteT > win) cancelCast(G.cast.boss ? 'Thủy quái lặn mất rồi! Lần sau nhanh tay hơn.' : 'Chậm quá, cá ăn mất mồi rồi!');
  } else if (G.state === 'reel') {
    stepReel(dt);
    if (Math.random() < dt * 4) G.ripples.push({ x: G.cast.bx, y: G.cast.by, r: 1, a: 0.6 });
  }
  G.shake = Math.max(0, (G.shake || 0) - dt);
  for (const r of G.ripples) {
    r.r += dt * 9;
    r.a -= dt * 0.7;
  }
  G.ripples = G.ripples.filter((r) => r.a > 0);
  for (const s of G.splash) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 120 * dt;
    s.life -= dt;
  }
  G.splash = G.splash.filter((s) => s.life > 0);
}

function render() {
  const hour = vnHour();
  const place = G.me ? G.me.place : 'ao';
  const look = (G.me && G.me.look) || {};
  const shake = G.shake > 0 ? Math.round((Math.random() - 0.5) * 3) : 0;
  ctx.save();
  ctx.translate(shake, 0);
  drawScene(ctx, W, H, { place, hour, t: G.t, rain: place !== 'hang' && raining(), lit: !!look.light });
  const dark = place === 'hang' ? 0.55 : darkness(hour);
  drawDecor(ctx, look, dockTop(), G.t, dark, W, H);
  for (const r of G.ripples) ripple(ctx, r.x, r.y, r.r, Math.max(0, r.a));
  const f = fisherPos();
  const bob = G.state === 'reel' ? Math.round(Math.sin(G.t * 10)) : 0;
  drawFisher(ctx, f.x, f.y, bob, look);
  if (G.state !== 'boot') drawRodAndLine(dark);
  for (const s of G.splash) plot(s.x, s.y, '#e8f4ff');
  if (dark > 0.4 && place !== 'hang') {
    ctx.fillStyle = `rgba(10,14,40,${(dark - 0.4) * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (G.cast && G.cast.boss && ['bite', 'reel', 'landing'].includes(G.state)) {
    ctx.fillStyle = `rgba(170,0,0,${0.18 + Math.sin(G.t * 4) * 0.06})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  if (G.state === 'charge') drawPowerMeter();
  if (G.state === 'bite') drawBiteMark();
  if (G.state === 'reel' && G.reel) drawReelMeter();
}

// ---------- chạm ----------
const toLogical = (e) => {
  const r = cv.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
};
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio();
  if (G.mode === 'world') {
    if (G.state !== 'world') return;
    const p = toLogical(e);
    G.joy = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    try { cv.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    return;
  }
  G.holding = true;
  press();
});
cv.addEventListener('pointermove', (e) => {
  if (G.joy && e.pointerId === G.joy.id) {
    const p = toLogical(e);
    G.joy.x = p.x;
    G.joy.y = p.y;
  }
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
  cv.addEventListener(ev, (e) => {
    if (G.joy && e.pointerId === G.joy.id) G.joy = null;
    if (!G.holding) return;
    G.holding = false;
    release();
  });
}
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => {
  if (!e.target.closest('#panel-body')) e.preventDefault();
}, { passive: false });

// ---------- thẻ cá vừa câu ----------
function rarityOf(f) {
  return f.rarity < 0 ? { name: 'Rác', color: '#8a9aa8' } : G.cat.rarity[f.rarity];
}
const BOTTLE_LINES = [
  'Lá thư viết: "Ai nhặt được thì cầm số xu này mà mua mồi nhé!"',
  'Lá thư viết: "Kho báu ở Hang Dung Nham..." phần còn lại bị nhòe.',
  'Lá thư viết: "Gửi người câu cá may mắn nhất hồ." Kèm theo ít xu.',
];
const JUNK_LINES = ['Ai đánh rơi dép ở đây vậy trời...', 'Giữ lại, biết đâu sau này có chiếc còn lại.', 'Ít ra hồ cũng sạch hơn một chút.'];
function showCatch(fish) {
  const f = G.cat.fish[fish.id];
  const rar = rarityOf(f);
  const cc = $('catch-fish').getContext('2d');
  cc.clearRect(0, 0, 216, 120);
  cc.imageSmoothingEnabled = false;
  cc.drawImage(fishCanvas(f.sp, 5), 8, 0);
  $('catch-name').textContent = f.name;
  $('catch-rar').textContent = rar.name;
  $('catch-rar').style.color = rar.color;
  $('catch-kg').textContent = '⚖️ ' + fish.kg.toLocaleString('vi-VN') + ' kg';
  $('catch-pts').textContent = '+' + fish.pts + ' điểm';
  const tags = [];
  if (fish.isNew && f.rarity >= 0) tags.push('LOÀI MỚI');
  if (fish.record) tags.push('KỶ LỤC');
  if (f.boss) tags.unshift('HẠ THỦY QUÁI');
  const ev = G.me.events || {};
  if (fish.mult > 1 && ev.golden) tags.push('GIỜ VÀNG x2');
  if (fish.id === ev.featured) tags.push('CÁ CỦA NGÀY x3');
  $('catch-tags').innerHTML = tags.map((t) => `<span class="tag">${t}</span>`).join('');
  const card = $('catch-card');
  card.classList.toggle('legend', f.rarity >= 3);
  card.classList.toggle('epic', f.rarity === 2);
  card.style.borderColor = rar.color;
  $('catch-note').textContent = fish.id === 'chai' ? BOTTLE_LINES[Math.floor(Math.random() * BOTTLE_LINES.length)]
    : f.rarity < 0 ? JUNK_LINES[Math.floor(Math.random() * JUNK_LINES.length)]
      : f.boss ? 'Huyền thoại của ' + G.cat.places.find((p) => p.id === f.place).name + '! Cả team đã được báo.'
        : f.rarity === 3 ? 'Cả team sẽ được báo tin này!' : fish.isNew ? 'Đã thêm vào Sổ Cá.' : '';
  $('catch-note').textContent += ` Đã cất vào giỏ (${G.me.bag.length}/${G.me.bagSize}), mang về Chợ Cá ở sảnh để bán lấy xu.`;
  $('catch').classList.remove('hidden');
  hint('');
  if (f.rarity >= 3) SFX.legend();
  if (f.boss) G.shake = 0.6;
  else SFX.win();
  G.state = 'result';
}
$('catch-ok').addEventListener('click', () => {
  SFX.ui();
  $('catch').classList.add('hidden');
  toIdle();
  if (G.me.bag.length >= G.me.bagSize) hint('Giỏ đầy! Bấm 🚗 Rời chỗ câu rồi về Chợ Cá bán', true, 4000);
});

// ---------- bảng điều khiển ----------
let dexTab = 'ao';
const PANELS = {
  dex: { title: '📖 Sổ Cá', render: renderDex },
  board: { title: '🏆 Bảng Tin: Thi Đấu Tuần', render: renderBoard },
  shop: { title: '🎣 Tiệm Đồ Câu', render: renderShop },
  quest: { title: '📜 Nhiệm Vụ & Sự Kiện', render: renderQuest },
  bag: { title: '🧺 Giỏ Cá', render: (b) => renderBag(b, false) },
  market: { title: '🐟 Chợ Cá', render: (b) => renderBag(b, true) },
  garage: { title: '🛵 Tiệm Xe', render: renderGarage },
  map: { title: '🗺️ Chọn Chỗ Câu', render: renderMap },
};
let openPanel = null;
function showPanel(id) {
  if (G.state !== 'idle' && G.state !== 'world') return;
  G.joy = null;
  $('act').classList.add('hidden');
  SFX.ui();
  openPanel = id;
  $('panel-title').textContent = PANELS[id].title;
  $('panel').classList.remove('hidden');
  $('nav').classList.add('hidden');
  $('bait-chip').classList.add('hidden');
  hint('');
  PANELS[id].render($('panel-body'));
  G.state = 'menu';
}
function closePanel() {
  openPanel = null;
  $('panel').classList.add('hidden');
  if (G.mode === 'world') {
    G.state = 'world';
    $('nav').classList.remove('hidden');
    showAction();
  } else toIdle();
}
document.querySelectorAll('#nav button').forEach((b) => b.addEventListener('click', () => showPanel(b.dataset.panel)));
$('panel-close').addEventListener('click', closePanel);

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderDex(body) {
  body.innerHTML = '';
  const tabs = el('div', 'tabs');
  for (const pl of G.cat.places) {
    const b = el('button', pl.id === dexTab ? 'on' : '', esc(pl.name));
    b.addEventListener('click', () => {
      dexTab = pl.id;
      renderDex(body);
    });
    tabs.appendChild(b);
  }
  body.appendChild(tabs);
  const list = Object.entries(G.cat.fish).filter(([, f]) => f.place === dexTab || (f.place === '*' && dexTab === 'ao'));
  const real = list.filter(([, f]) => f.rarity >= 0 && !f.boss);
  const got = real.filter(([id]) => G.me.dex[id]).length;
  body.appendChild(el('p', 'count', `Đã câu được ${got}/${real.length} loài ở đây · Tổng cộng ${G.me.caught} con`));
  const grid = el('div', 'grid');
  for (const [id, f] of list) {
    const mine = G.me.dex[id];
    const rar = rarityOf(f);
    const cell = el('div', 'cell' + (f.boss ? ' boss' : '') + (id === (G.me.events || {}).featured ? ' feat' : ''));
    cell.style.borderColor = mine ? rar.color : '#3d3470';
    const img = fishCanvas(f.sp, 3, !mine).cloneNode();
    img.getContext('2d').drawImage(fishCanvas(f.sp, 3, !mine), 0, 0);
    cell.appendChild(img);
    if (mine) {
      cell.appendChild(el('b', '', esc(f.name)));
      cell.appendChild(el('span', '', `${mine.n} con · ${mine.best.toLocaleString('vi-VN')} kg`));
    } else {
      cell.appendChild(el('b', 'q', '???'));
      const tips = [rar.name];
      if (f.time === 'night') tips.push('🌙 đêm');
      if (f.time === 'day') tips.push('☀️ ngày');
      if (f.far >= 0.5) tips.push('quăng xa');
      if (f.boss) tips.splice(0, 1, `🐉 câu ${G.cat.bossCharge} con để gọi`);
      cell.appendChild(el('span', 'q', tips.join(' · ')));
    }
    grid.appendChild(cell);
  }
  body.appendChild(grid);
}

async function renderBoard(body) {
  body.innerHTML = '<p class="count">Đang tải...</p>';
  try {
    const b = await api('board');
    if (openPanel !== 'board') return;
    body.innerHTML = '';
    const left = Math.max(0, b.ends - (Date.now() + G.clockOff));
    const d = Math.floor(left / 86400000);
    const h = Math.floor((left % 86400000) / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    let info = `⏳ Tuần này kết thúc sau <b>${d ? d + ' ngày ' : ''}${h} giờ ${m} phút</b> (0h thứ Hai). Điểm = tổng xu từ cá câu được trong tuần.`;
    if (b.champ) info += `<br>👑 Vua câu tuần trước: <b>${esc(b.champ.name)}</b> (${b.champ.score.toLocaleString('vi-VN')} điểm)`;
    if (b.big) info += `<br>🐋 Cá giá trị nhất tuần: <b>${esc(G.cat.fish[b.big.f].name)}</b> ${b.big.kg.toLocaleString('vi-VN')} kg của ${esc(b.big.name)}`;
    body.appendChild(el('div', 'banner', info));
    if (!b.rows.length) body.appendChild(el('p', 'count', 'Tuần này chưa ai câu được con nào. Làm người đầu tiên đi!'));
    for (const r of b.rows) {
      const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank;
      const row = el('div', 'row' + (r.me ? ' me' : ''));
      row.innerHTML = `<div class="rank">${medal}</div><div class="grow"><b>${esc(r.name)}${r.me ? ' (bạn)' : ''}</b><small>${r.n} con cá</small></div><div class="score">${r.score.toLocaleString('vi-VN')}</div>`;
      body.appendChild(row);
    }
  } catch (e) {
    body.innerHTML = `<p class="err">${esc(e.message)}</p>`;
  }
}

let shopTab = 'rod';
/** Gọi API mua/đổi đồ rồi vẽ lại cửa hàng. */
async function shopAction(path, body, rerender) {
  try {
    const res = await api(path, body);
    setMe(res.state);
    SFX.win();
    rerender();
  } catch (e) {
    toast(e.message);
  }
}
function shopRow(title, desc, label, disabled, on, onClick, icon) {
  const row = el('div', 'row' + (on ? ' me' : ''));
  row.innerHTML = (icon ? `<div class="ico">${icon}</div>` : '') + `<div class="grow"><b>${esc(title)}</b><small>${esc(desc)}</small></div>`;
  const btn = el('button', '', label);
  btn.disabled = disabled;
  btn.addEventListener('click', onClick);
  row.appendChild(btn);
  return row;
}
const coins = (n) => '🪙 ' + n.toLocaleString('vi-VN');
const SLOT_NAMES = { hat: '🎩 Mũ', shirt: '👕 Áo', pet: '🐾 Thú cưng', light: '🏮 Đèn', deco: '🪴 Trang trí' };
const COS_ICON = { meo: '🐈', cho: '🐕', vit: '🦆', denlong: '🏮', dayden: '💡', chauhoa: '🌺', odu: '⛱️', radio: '📻' };

function renderShop(body) {
  const again = () => renderShop(body);
  body.innerHTML = '';
  const tabs = el('div', 'tabs');
  for (const [id, name] of [['rod', 'Cần'], ['bait', 'Mồi'], ['up', 'Nâng Cấp'], ['cos', 'Trang Trí']]) {
    const b = el('button', id === shopTab ? 'on' : '', name);
    b.addEventListener('click', () => {
      shopTab = id;
      again();
    });
    tabs.appendChild(b);
  }
  body.appendChild(tabs);
  body.appendChild(el('p', 'count', `Bạn có ${coins(G.me.coins)}.`));
  if (shopTab === 'rod') {
    for (const r of G.cat.rods) {
      const owned = G.me.rods.includes(r.id);
      const using = G.me.rod === r.id;
      body.appendChild(shopRow(r.name, `${r.desc} Thanh kéo ${Math.round(r.bar * 100)}% · may mắn x${r.luck}`,
        using ? 'Đang dùng' : owned ? 'Dùng' : coins(r.price), using || (!owned && G.me.coins < r.price), using,
        () => shopAction('rod', { id: r.id }, again), '🎣'));
    }
  } else if (shopTab === 'bait') {
    body.appendChild(el('p', 'count', 'Mỗi lần quăng tốn 1 mồi (trừ giun). Chạm nút mồi trên màn hình câu để đổi nhanh.'));
    for (const b of G.cat.baits) {
      const have = b.id === 'giun' ? '∞' : G.me.baits[b.id] || 0;
      const using = G.me.bait === b.id;
      const row = shopRow(`${b.name} (còn ${have})`, b.desc, b.price ? `${coins(b.price)} / ${b.pack}` : 'Miễn phí',
        b.price ? G.me.coins < b.price : true, using, () => shopAction('bait', { id: b.id, buy: true }, again), b.icon);
      if (!using && (b.id === 'giun' || G.me.baits[b.id] > 0)) {
        const use = el('button', '', 'Dùng');
        use.addEventListener('click', () => shopAction('bait', { id: b.id }, again));
        row.insertBefore(use, row.lastChild);
      }
      body.appendChild(row);
    }
  } else if (shopTab === 'up') {
    for (const u of G.cat.upgrades) {
      const lv = G.me.up[u.id] || 0;
      const max = lv >= u.cost.length;
      const stars = '★'.repeat(lv) + '☆'.repeat(u.cost.length - lv);
      body.appendChild(shopRow(`${u.name} ${stars}`, `${u.desc}. Mỗi cấp +${Math.round(u.per * 100)}%.`,
        max ? 'Tối đa' : coins(u.cost[lv]), max || G.me.coins < u.cost[lv], false,
        () => shopAction('upgrade', { id: u.id }, again), u.icon));
    }
  } else {
    for (const slot of Object.keys(SLOT_NAMES)) {
      body.appendChild(el('h3', 'slot', SLOT_NAMES[slot]));
      for (const c of G.cat.cosmetics.filter((x) => x.slot === slot)) {
        const owned = G.me.owned.includes(c.id);
        const on = G.me.look[c.slot] === c.id;
        const canOff = ['pet', 'light', 'deco'].includes(slot);
        const label = on ? (canOff ? 'Cất đi' : 'Đang dùng') : owned ? 'Dùng' : coins(c.price);
        body.appendChild(shopRow(c.name, owned ? 'Đã có' : 'Chưa có', label, (on && !canOff) || (!owned && G.me.coins < c.price), on,
          () => shopAction('cosmetic', { id: c.id }, again), COS_ICON[c.id] || (slot === 'hat' ? '👒' : '👕')));
      }
    }
  }
}

function renderQuest(body) {
  const again = () => renderQuest(body);
  body.innerHTML = '';
  const ev = G.me.events || {};
  const f = ev.featured && G.cat.fish[ev.featured];
  let info = `🎯 <b>Cá của ngày:</b> ${f ? esc(f.name) + ' (' + esc(G.cat.places.find((p) => p.id === f.place)?.name || '') + ')' : '?'}, điểm x${G.cat.events.featuredMult}`;
  info += `<br>⭐ <b>Giờ Vàng</b> ${G.cat.events.goldenHours.map((h) => `${h}h-${h + 1}h`).join(' và ')} mỗi ngày: điểm x${G.cat.events.goldenMult}${ev.golden ? ' <b>(đang diễn ra!)</b>' : ''}`;
  info += `<br>🎉 <b>Lễ hội cuối tuần</b> thứ Bảy, Chủ nhật: cá Quý, Huyền thoại dễ gặp hơn${ev.weekend ? ' <b>(đang diễn ra!)</b>' : ''}`;
  info += `<br>🐉 <b>Thủy quái:</b> câu đủ ${G.cat.bossCharge} con ở một chỗ thì thủy quái chỗ đó cắn câu.`;
  body.appendChild(el('div', 'banner', info));
  body.appendChild(el('h3', 'slot', '📜 Nhiệm vụ hôm nay'));
  (G.me.daily ? G.me.daily.quests : []).forEach((q, i) => {
    const done = q.prog >= q.n;
    const row = el('div', 'row' + (done && !q.claimed ? ' me' : ''));
    row.innerHTML = `<div class="grow"><b>${esc(q.text)}</b><div class="bar"><i style="width:${Math.min(100, (q.prog / q.n) * 100)}%"></i></div><small>${Math.min(q.prog, q.n)}/${q.n} · thưởng ${coins(q.reward)}</small></div>`;
    const btn = el('button', '', q.claimed ? 'Đã nhận' : 'Nhận');
    btn.disabled = q.claimed || !done;
    btn.addEventListener('click', () => shopAction('quest', { i }, again));
    row.appendChild(btn);
    body.appendChild(row);
  });
  body.appendChild(el('p', 'count', 'Nhiệm vụ mới mỗi ngày lúc 0h.'));
}

function renderMap(body) {
  body.innerHTML = '';
  for (const pl of G.cat.places) {
    const owned = G.me.places.includes(pl.id);
    const here = G.me.place === pl.id;
    const real = Object.values(G.cat.fish).filter((f) => f.place === pl.id && !f.boss);
    const got = Object.keys(G.me.dex).filter((id) => G.cat.fish[id] && G.cat.fish[id].place === pl.id && !G.cat.fish[id].boss).length;
    const row = el('div', 'row' + (here ? ' me' : ''));
    const wins = (G.me.bossWins || {})[pl.id] || 0;
    const charge = (G.me.boss || {})[pl.id] || 0;
    row.innerHTML = `<div class="grow"><b>${esc(pl.name)}</b><small>${esc(pl.desc)} Đã gặp ${got}/${real.length} loài · 🐉 ${charge}/${G.cat.bossCharge}${wins ? ` · đã hạ ${wins} lần` : ''}</small></div>`;
    const btn = el('button', '', here ? 'Đang ở đây' : owned ? 'Đi' : `🔒 🪙 ${pl.price.toLocaleString('vi-VN')}`);
    btn.disabled = here || (!owned && G.me.coins < pl.price);
    btn.addEventListener('click', async () => {
      try {
        const res = await api('place', { id: pl.id });
        setMe(res.state);
        SFX.ui();
        closePanel();
        hint('Đã tới ' + pl.name, true, 1800);
      } catch (e) {
        toast(e.message);
      }
    });
    row.appendChild(btn);
    body.appendChild(row);
  }
}

// chạm nút mồi để đổi sang mồi tiếp theo còn trong túi
$('bait-chip').addEventListener('click', async () => {
  if (G.state !== 'idle') return;
  const have = G.cat.baits.filter((b) => b.id === 'giun' || G.me.baits[b.id] > 0);
  const i = have.findIndex((b) => b.id === G.me.bait);
  const next = have[(i + 1) % have.length];
  if (!next || next.id === G.me.bait) return toast('Bạn chỉ có giun. Mua thêm mồi ở Cửa Hàng nhé!');
  try {
    const r = await api('bait', { id: next.id });
    setMe(r.state);
    SFX.ui();
  } catch (e) {
    toast(e.message);
  }
});

$('mute').textContent = G.muted ? '🔇' : '🔊';
$('mute').addEventListener('click', () => {
  G.muted = !G.muted;
  localStorage.setItem('ccp.mute', G.muted ? '1' : '0');
  $('mute').textContent = G.muted ? '🔇' : '🔊';
});

// ---------- vào game ----------
function showLogin() {
  G.state = 'login';
  setPlaying(false);
  hint('');
  $('login').classList.remove('hidden');
  const lc = $('logo-fish').getContext('2d');
  lc.imageSmoothingEnabled = false;
  lc.clearRect(0, 0, 216, 120);
  if (G.cat) lc.drawImage(fishCanvas(G.cat.fish.chepvang.sp, 5), 8, 0);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('ios-tip').classList.toggle('hidden', !!standalone);
  $('in-name').value = localStorage.getItem('ccp.name') || '';
}
async function join() {
  const name = $('in-name').value.trim();
  const pin = $('in-pin').value.trim();
  $('login-err').textContent = '';
  try {
    const r = await api('join', { name, pin });
    G.token = r.token;
    localStorage.setItem('ccp.token', r.token);
    localStorage.setItem('ccp.name', name);
    $('in-pin').value = '';
    $('login').classList.add('hidden');
    start(r.state);
  } catch (e) {
    $('login-err').textContent = e.message;
  }
}
$('btn-join').addEventListener('click', join);
$('in-pin').addEventListener('keydown', (e) => e.key === 'Enter' && join());

function start(state) {
  setMe(state);
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem('ccp.pos') || 'null');
  } catch {
    saved = null;
  }
  if (saved && (saved.map === 'hub' || G.me.places.includes(saved.map))) enterWorld(saved.map, saved);
  else enterWorld('hub');
  setPlaying(true);
  if (G.me.caught === 0) setTimeout(() => toast('🕹️ Chạm và kéo trên màn hình để đi. Ra cổng để tới chỗ câu, tới sát mép nước rồi bấm 🎣 Câu cá!', 7000), 400);
  pollFeed();
}

async function pollFeed() {
  try {
    const r = await api('feed?since=' + G.feedSeq);
    if (G.feedSeq) {
      for (const it of r.items) {
        const f = G.cat.fish[it.f];
        if (f) toast(f.boss ? `🐉 ${it.name} vừa hạ ${f.name}!` : `🎉 ${it.name} vừa câu được ${f.name} ${it.kg.toLocaleString('vi-VN')} kg!`);
      }
    }
    G.feedSeq = r.seq;
  } catch {
    // mạng chập chờn thì thử lại lần sau
  }
  renderHud();
  setTimeout(pollFeed, 15000);
}

// ---------- thế giới nhìn từ trên xuống ----------
G.mode = 'fish'; // trước khi đăng nhập thì vẽ cảnh câu làm nền
G.wd = { map: 'hub', x: 0, y: 0, ang: -Math.PI / 2, vx: 0, vy: 0, walk: 0, trail: [] };
G.joy = null;
let zone = null;

/** Vào một bản đồ (sảnh hoặc chỗ câu). pos: vị trí đã lưu, from: bản đồ vừa rời để đặt ở cổng tương ứng. */
function enterWorld(mapId, pos, from) {
  G.mode = 'world';
  G.state = 'world';
  G.cast = null;
  G.reel = null;
  layout();
  const m = getMap(mapId, G.cat.spots);
  G.wd.map = mapId;
  let p = m.spawn;
  if (pos && typeof pos.x === 'number' && !blocked(m, pos.x, pos.y)) p = pos;
  else if (from && m.gates[from]) {
    const g = m.gates[from];
    const off = { w: [26, 0], e: [-26, 0], n: [0, 26], s: [0, -26] }[g.side];
    p = { x: g.x + off[0], y: g.y + off[1] };
  }
  G.wd.x = p.x;
  G.wd.y = p.y;
  G.wd.vx = 0;
  G.wd.vy = 0;
  G.wd.ang = Math.PI / 2;
  G.wd.trail = [];
  G.fade = 1;
  zone = null;
  showAction();
  hint('');
  $('catch').classList.add('hidden');
  setPlaying(true);
  $('nav').classList.remove('hidden');
  saveWorldPos();
  renderHud();
}

function saveWorldPos() {
  localStorage.setItem('ccp.pos', JSON.stringify({ map: G.wd.map, x: Math.round(G.wd.x), y: Math.round(G.wd.y) }));
}

/** Ngồi xuống câu ở vũng nước thứ i của bản đồ hiện tại. */
function enterFishing(i) {
  const sp = G.cat.spots[G.wd.map][i];
  G.spotId = sp.id;
  G.spotName = sp.name;
  G.mode = 'fish';
  G.joy = null;
  $('act').classList.add('hidden');
  layout();
  if (G.me.place !== G.wd.map) G.me.place = G.wd.map;
  setPlaying(true);
  toIdle();
  renderHud();
  if (G.me.bag.length >= G.me.bagSize) hint('Giỏ đầy! Về Chợ Cá ở sảnh bán bớt đã', true, 4000);
}

function leaveFishing() {
  if (G.state !== 'idle') return;
  SFX.ui();
  enterWorld(G.wd.map, { x: G.wd.x, y: G.wd.y });
}
$('leave').addEventListener('click', leaveFishing);

const vehicleOf = () => G.cat.vehicles.find((v) => v.id === G.me.vehicle) || G.cat.vehicles[0];

const KEYS = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  KEYS.add(e.code);
  if (G.mode === 'world' && G.state === 'world' && (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') && !$('act').classList.contains('hidden')) {
    e.preventDefault();
    $('act').click();
  }
  if (e.code === 'Escape' && openPanel) closePanel();
});
window.addEventListener('keyup', (e) => KEYS.delete(e.code));
window.addEventListener('blur', () => KEYS.clear());

function updateWorld(dt) {
  const m = getMap(G.wd.map, G.cat.spots);
  const w = G.wd;
  const v = vehicleOf();
  let jx = 0;
  let jy = 0;
  if (G.joy && G.state === 'world') {
    const dx = G.joy.x - G.joy.ox;
    const dy = G.joy.y - G.joy.oy;
    const len = Math.hypot(dx, dy);
    if (len > 3) {
      const k = Math.min(1, len / 24);
      jx = (dx / len) * k;
      jy = (dy / len) * k;
    }
  }
  // bàn phím trên máy tính: WASD hoặc phím mũi tên
  if (G.state === 'world' && !jx && !jy) {
    const kx = (KEYS.has('ArrowRight') || KEYS.has('KeyD') ? 1 : 0) - (KEYS.has('ArrowLeft') || KEYS.has('KeyA') ? 1 : 0);
    const ky = (KEYS.has('ArrowDown') || KEYS.has('KeyS') ? 1 : 0) - (KEYS.has('ArrowUp') || KEYS.has('KeyW') ? 1 : 0);
    if (kx || ky) {
      const l = Math.hypot(kx, ky);
      jx = kx / l;
      jy = ky / l;
    }
  }
  const acc = Math.min(1, dt * (w.vx || w.vy ? 6 : 9));
  w.vx += (jx * v.speed - w.vx) * acc;
  w.vy += (jy * v.speed - w.vy) * acc;
  const r = G.me.vehicle === 'dibo' ? 4 : G.me.vehicle === 'xedap' || G.me.vehicle === 'cub' ? 5 : 7;
  const hit = (x, y) => blocked(m, x, y) || blocked(m, x + r, y) || blocked(m, x - r, y) || blocked(m, x, y + r) || blocked(m, x, y - r);
  const nx = w.x + w.vx * dt;
  if (!hit(nx, w.y)) w.x = nx;
  else w.vx *= -0.2;
  const ny = w.y + w.vy * dt;
  if (!hit(w.x, ny)) w.y = ny;
  else w.vy *= -0.2;
  const sp = Math.hypot(w.vx, w.vy);
  if (sp > 4) {
    const target = Math.atan2(w.vy, w.vx);
    let d = target - w.ang;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    w.ang += d * Math.min(1, dt * 10);
    w.walk += dt * sp * 0.4;
    w.trail.push({ x: w.x, y: w.y });
    if (w.trail.length > 40) w.trail.shift();
  }
  G.fade = Math.max(0, (G.fade || 0) - dt * 2.5);
  // tìm việc có thể làm ở chỗ đang đứng
  let z = null;
  for (const zz of m.zones) if (Math.hypot(zz.x - w.x, zz.y - w.y) < zz.r) z = zz;
  if (!z && G.wd.map !== 'hub') {
    const s = spotNear(m, w.x, w.y, 22);
    if (s >= 0) z = { kind: 'fish', spot: s, label: G.cat.spots[G.wd.map][s].name };
  }
  const key = z ? z.kind + (z.to || z.shop || z.spot) : '';
  if (key !== (zone ? zone.key : '')) {
    zone = z ? { ...z, key } : null;
    showAction();
  }
  if (Math.floor(G.t) % 3 === 0 && sp > 1) saveWorldPos();
}

function showAction() {
  const b = $('act');
  if (!zone || G.state !== 'world') {
    b.classList.add('hidden');
    return;
  }
  let text = '';
  if (zone.kind === 'fish') text = `🎣 Câu ở ${zone.label}`;
  else if (zone.kind === 'shop') text = { market: '🐟 Vào Chợ Cá bán cá', garage: '🛵 Vào Tiệm Xe', tackle: '🎣 Vào Tiệm Đồ Câu', board: '📜 Xem Bảng Tin' }[zone.shop];
  else if (zone.kind === 'gate') {
    if (zone.to === 'hub') text = '🏠 Về Sảnh Chính';
    else {
      const pl = G.cat.places.find((p) => p.id === zone.to);
      text = G.me.places.includes(zone.to) ? `🚪 Tới ${pl.name}` : `🔒 Mở ${pl.name} (🪙 ${pl.price.toLocaleString('vi-VN')})`;
    }
  }
  b.textContent = text;
  b.classList.remove('hidden');
}

async function doAction() {
  if (!zone || G.state !== 'world') return;
  SFX.ui();
  if (zone.kind === 'fish') return enterFishing(zone.spot);
  if (zone.kind === 'shop') {
    const id = { market: 'market', garage: 'garage', tackle: 'shop', board: 'board' }[zone.shop];
    return showPanel(id);
  }
  if (zone.kind === 'gate') {
    const from = G.wd.map;
    if (zone.to === 'hub') return enterWorld('hub', null, from);
    try {
      const r = await api('place', { id: zone.to });
      setMe(r.state);
      enterWorld(zone.to);
      SFX.win();
    } catch (e) {
      toast(e.message);
    }
  }
}
$('act').addEventListener('click', doAction);

function renderWorld() {
  const m = getMap(G.wd.map, G.cat.spots);
  const w = G.wd;
  const cam = {
    x: Math.round(Math.max(0, Math.min(m.w * TILE - W, w.x - W / 2))),
    y: Math.round(Math.max(-30, Math.min(m.h * TILE - H + 56, w.y - H * 0.5))),
  };
  ctx.fillStyle = m.theme === 'hang' ? '#140c12' : m.theme === 'bang' ? '#9fb4c8' : m.theme === 'bien' ? '#c8b07a' : '#2f5a26';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(m.ground, cam.x, cam.y, W, H, 0, 0, W, H);
  drawAnimated(ctx, m, G.t, cam, W, H);
  drawWaterFx(ctx, m, G.t, cam, W, H);
  const npcDt = Math.min(0.05, Math.max(0, G.t - (G.npcT || G.t)));
  G.npcT = G.t;
  drawNPCs(ctx, m, cam, G.t, npcDt, W, H);
  const look = G.me.look || {};
  // thú cưng chạy theo sau
  if (look.pet && w.trail.length > 12) {
    const p = w.trail[w.trail.length - 12];
    const hop = Math.abs(Math.sin(G.t * 10)) * (Math.hypot(w.vx, w.vy) > 5 ? 1 : 0);
    const col = { meo: '#d88a3a', cho: '#e0b060', vit: '#ffd83a' }[look.pet];
    ctx.fillStyle = 'rgba(10,20,20,0.3)';
    ctx.fillRect(Math.round(p.x - cam.x - 2), Math.round(p.y - cam.y + 2), 6, 2);
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(p.x - cam.x - 2), Math.round(p.y - cam.y - 2 - hop), 5, 4);
    ctx.fillRect(Math.round(p.x - cam.x + 2), Math.round(p.y - cam.y - 4 - hop), 3, 3);
  }
  const bagFill = G.me.bag.length / Math.max(1, G.me.bagSize);
  drawVehicleSprite(ctx, G.me.vehicle, w.x - cam.x, w.y - cam.y, w.ang, Math.hypot(w.vx, w.vy) > 4 ? w.walk : 0, look, bagFill, 1.5);
  ctx.drawImage(m.top, cam.x, cam.y, W, H, 0, 0, W, H);
  drawLeaves(ctx, m, cam, W, H, G.t);
  // nhân vật đi sau tán cây, mái nhà vẫn thấy được bóng mờ
  ctx.globalAlpha = 0.42;
  drawVehicleSprite(ctx, G.me.vehicle, w.x - cam.x, w.y - cam.y, w.ang, Math.hypot(w.vx, w.vy) > 4 ? w.walk : 0, look, bagFill, 1.5);
  ctx.globalAlpha = 1;
  // tuyết, tàn lửa, mưa
  const hour = vnHour();
  if (m.theme === 'bang' || m.theme === 'hang' || (raining() && m.theme !== 'hang')) {
    for (let i = 0; i < 60; i++) {
      const a = Math.sin(i * 91.3) * 43758.5;
      const b = Math.sin(i * 57.1) * 23421.6;
      const fx = (a - Math.floor(a)) * W;
      const fy = (b - Math.floor(b)) * H;
      if (m.theme === 'bang') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(Math.round((fx + G.t * 6 + Math.sin(G.t + i) * 4) % W), Math.round((fy + G.t * 18) % H), 1, 1);
      } else if (m.theme === 'hang') {
        ctx.fillStyle = i % 3 ? '#ff8a2a' : '#ffd23a';
        ctx.fillRect(Math.round((fx + Math.sin(G.t + i) * 5 + W) % W), Math.round(H - ((fy + G.t * 14) % H)), 1, 1);
      } else {
        ctx.fillStyle = 'rgba(200,215,235,0.55)';
        ctx.fillRect(Math.round((fx + G.t * 30) % W), Math.round((fy + G.t * 150) % H), 1, 3);
      }
    }
  }
  const dark = m.theme === 'hang' ? 0.75 : darkness(hour);
  const head = Math.hypot(w.vx, w.vy) > 0 && G.me.vehicle !== 'dibo' && G.me.vehicle !== 'xedap'
    ? [{ x: w.x + Math.cos(w.ang) * 22, y: w.y + Math.sin(w.ang) * 22, r: 26, c: [255, 240, 190] }] : [];
  drawLighting(ctx, m, cam, W, H, dark, G.t, [...head, { x: w.x, y: w.y, r: 22, c: [255, 220, 170] }]);
  drawAmbient(ctx, m, cam, W, H, G.t, { dark, hour, rain: raining() && m.theme !== 'hang' });
  // tên các nơi
  ctx.font = 'bold 7px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labels = [...m.labels, ...m.zones.filter((z) => z.kind === 'gate').map((z) => {
    const locked = z.to !== 'hub' && !G.me.places.includes(z.to);
    const g = m.gates[z.to];
    const off = { w: [26, -10], e: [-26, -10], n: [0, 20], s: [0, -24] }[g.side];
    return { x: z.x + off[0], y: z.y + off[1], text: (locked ? '🔒 ' : '➜ ') + z.label };
  })];
  for (const l of labels) {
    const x = Math.round(l.x - cam.x);
    const y = Math.round(l.y - cam.y);
    if (x < -60 || x > W + 60 || y < -10 || y > H + 10) continue;
    const tw = ctx.measureText(l.text).width + 6;
    ctx.fillStyle = 'rgba(14,10,30,0.75)';
    ctx.fillRect(Math.round(x - tw / 2), y - 5, Math.round(tw), 10);
    ctx.fillStyle = l.spot === 2 ? '#ffd23a' : '#ffffff';
    ctx.fillText(l.text, x, y + 0.5);
  }
  // cần điều khiển ảo
  if (G.joy) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(G.joy.ox, G.joy.oy, 18, 0, Math.PI * 2);
    ctx.stroke();
    const dx = G.joy.x - G.joy.ox;
    const dy = G.joy.y - G.joy.oy;
    const len = Math.min(18, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(G.joy.ox + Math.cos(a) * len, G.joy.oy + Math.sin(a) * len, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (G.fade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${G.fade})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function renderBag(body, market) {
  const again = () => renderBag(body, market);
  body.innerHTML = '';
  const bag = G.me.bag;
  const total = bag.reduce((s, x) => s + x.pts, 0);
  body.appendChild(el('p', 'count', `Giỏ có ${bag.length}/${G.me.bagSize} con, trị giá ${coins(total)}. ` + (market ? 'Bà chủ chợ mua hết, giá theo điểm của từng con.' : 'Mang về Chợ Cá ở sảnh chính để bán.')));
  if (market && bag.length) {
    const all = el('button', 'big', `Bán tất cả · +${total.toLocaleString('vi-VN')} 🪙`);
    all.addEventListener('click', async () => {
      try {
        const r = await api('sell', { all: true });
        setMe(r.state);
        SFX.legend();
        toast(`💰 Bán ${r.n} con, được ${r.coins.toLocaleString('vi-VN')} xu!`);
        again();
      } catch (e) {
        toast(e.message);
      }
    });
    body.appendChild(all);
  }
  if (!bag.length) body.appendChild(el('p', 'count', 'Giỏ trống trơn. Ra chỗ câu kiếm vài con đi!'));
  bag.forEach((it, i) => {
    const f = G.cat.fish[it.f];
    const row = el('div', 'row');
    const img = fishCanvas(f.sp, 2).cloneNode();
    img.getContext('2d').drawImage(fishCanvas(f.sp, 2), 0, 0);
    img.className = 'thumb';
    row.appendChild(img);
    const info = el('div', 'grow', `<b style="color:${rarityOf(f).color}">${esc(f.name)}</b><small>${it.kg.toLocaleString('vi-VN')} kg · ${it.pts} điểm</small>`);
    row.appendChild(info);
    if (market) {
      const btn = el('button', '', `+${it.pts} 🪙`);
      btn.addEventListener('click', async () => {
        try {
          const r = await api('sell', { index: i });
          setMe(r.state);
          SFX.win();
          again();
        } catch (e) {
          toast(e.message);
        }
      });
      row.appendChild(btn);
    }
    body.appendChild(row);
  });
}

function renderGarage(body) {
  const again = () => renderGarage(body);
  body.innerHTML = '';
  body.appendChild(el('p', 'count', `Bạn có ${coins(G.me.coins)}. Xe nhanh giúp đi lại lẹ, xe to chở được nhiều cá hơn trước khi phải về chợ.`));
  for (const v of G.cat.vehicles) {
    const owned = G.me.vehicles.includes(v.id);
    const using = G.me.vehicle === v.id;
    const row = shopRow(v.name, `${v.desc} Tốc độ ${v.speed} · giỏ ${v.bag} con`, using ? 'Đang đi' : owned ? 'Dùng' : coins(v.price),
      using || (!owned && G.me.coins < v.price), using, () => shopAction('vehicle', { id: v.id }, again));
    const cvs = document.createElement('canvas');
    cvs.width = 34;
    cvs.height = 20;
    cvs.className = 'thumb';
    const g = cvs.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (v.id === 'dibo') drawVehicleSprite(g, v.id, 17, 19, Math.PI / 2, 0, G.me.look || {}, 0.7, 0.8);
    else drawVehicleSprite(g, v.id, 17, 10, 0, 1, G.me.look || {}, 0.7);
    row.insertBefore(cvs, row.firstChild);
    body.appendChild(row);
  }
}

async function boot() {
  requestAnimationFrame(frame);
  try {
    G.cat = await (await fetch(API + 'catalog')).json();
  } catch {
    hint('Không kết nối được máy chủ. Kiểm tra mạng rồi mở lại.');
    return;
  }
  if (!G.token) return showLogin();
  try {
    const r = await api('me');
    start(r.state);
  } catch {
    showLogin();
  }
}

// cho test tự động điều khiển
window.__ccp = { getMap: (id) => getMap(id, G.cat.spots), G, FEEL, win: () => G.reel && (G.reel.prog = 5), showPanel, closePanel, setMe, renderHud, enterWorld, enterFishing, doAction };
boot();
