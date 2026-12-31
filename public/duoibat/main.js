// ĐUỔI BẮT — vòng chơi phía trình duyệt: mạng, điều khiển góc nhìn thứ nhất, giao diện.
import * as THREE from '../lachan/vendor/three.module.min.js';
import { buildVillage, glow } from './world.js';
import { buildApartment } from './world-chungcu.js';
import { Actor, makeSaw } from './actors.js';
import { Sound } from './audio.js';
import { ITEMS, ItemView, ScentTrail, TrapView } from './items.js';

const { Playback, glide } = window.DB_PLAYBACK;
const CFG = window.DB_CONFIG, MAPS = window.DB_MAPS, MV = CFG.move;
let MAP = MAPS.lang; // bản đồ đang chơi, đổi bằng useMap
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('duoibat.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('duoibat.' + k, JSON.stringify(v)); } catch { /* chế độ ẩn danh */ } } };
const TOUCH = matchMedia('(pointer: coarse)').matches || /[?&]touch=1/.test(location.search);
const opt = { sens: store.get('sens', 1), vol: store.get('vol', 0.8) };

// ---------- Cảnh ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.5;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1, 0.06, 320);
camera.rotation.order = 'YXZ'; scene.add(camera);
const BUILD = { lang: buildVillage, chungcu: buildApartment }, worlds = { lang: buildVillage() }; // bản đồ nào cần mới dựng
let world = worlds.lang; scene.add(world.root); scene.fog = world.fog;
const hand = new THREE.PointLight('#a9c0d8', 3.4, 13, 1.35); camera.add(hand); // chút sáng quanh mình để không tối đen
const items = new ItemView(scene), scent = new ScentTrail(scene), traps = new TrapView(scene);
let ratio = 1; // độ nét, tự hạ khi máy vẽ không kịp (xem autoRes)
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 88 : 74; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// máy cưa nằm đất, cột sáng báo chỗ rơi, và máy cưa cầm tay của mình
const dropSaw = makeSaw(); dropSaw.scale.setScalar(1.5); dropSaw.visible = false; scene.add(dropSaw);
const dropLight = new THREE.PointLight('#ff6a22', 0, 14, 1.4); scene.add(dropLight);
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#ff7a30', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); beam.visible = false; scene.add(beam);
const dropGlow = glow('#ff7a30', 3.4, 0.5); dropGlow.visible = false; scene.add(dropGlow);
const mySaw = makeSaw(); mySaw.visible = false; mySaw.scale.setScalar(0.78); mySaw.traverse((o) => { o.castShadow = o.receiveShadow = false; }); camera.add(mySaw);

const snd = new Sound(); snd.setVolume(opt.vol);

// ---------- Trạng thái ----------
const S = { ws: null, id: null, room: '', list: [], host: null, bots: true, result: null, joined: false, wantOpen: false, phase: 'lobby', left: 0, killer: null, on: false, saw: null, me: { alive: false, locker: -1, act: 0, ready: 0, cd: 0 }, actors: new Map(), ghosts: new Map(), hid: null, corpses: [], watch: null };
const view = new Playback((...a) => MAP.slide(...a), (x, z, y) => MAP.floorAt(x, z, y)), nowS = () => performance.now() / 1000; let frameT = nowS(); // hình ảnh người khác, chiếu trễ một chút cho mượt
const P = { x: 0, y: 0, z: 9, vy: 0, ground: true, climb: null, perch: 0, rest: 0, a: 0, p: 0, crouch: false, eye: MV.eye, st: MV.stamina, tired: false, seq: -1, swim: false, pad: -1, padT: 0, bob: 0, speed: 0, stepD: 0, swing: 0, baseA: 0, setT: 0, stopT: 0, slowT: 0, cut: null };
const keys = {}; let locked = false, paused = false, chatting = false, sendT = 0, bannerT = 0, heartT = 0, lastTick = -1, ambT = 3;
const isKiller = () => S.killer === S.id;
const nameOf = (id) => S.list.find((p) => p.id === id)?.name || '?';
const playing = () => S.joined && S.phase !== 'lobby';

/** Đổi sang bản đồ id: dựng cảnh nếu chưa có và dịch sẵn shader để vào trận không khựng. */
function useMap(id) {
  if (MAP.id === id || !MAPS[id]) return;
  clearActors(); scene.remove(world.root); MAP = MAPS[id]; world = worlds[id] || (worlds[id] = BUILD[id]()); scene.add(world.root); scene.fog = world.fog;
  padK = MAP.pads.map(() => 0); view.reset(); renderer.shadowMap.needsUpdate = true; renderer.compile(scene, camera);
}
/** Mặt sàn hay cầu thang ngay dưới chân mình, không tính đồ vật. */
const baseY = () => MAP.baseAt(P.x, P.z, P.y);
/** Tên tầng ở độ cao y, rỗng nếu bản đồ chỉ có một tầng. */
const floorName = (y) => (MAP.floors ? MAP.floors[clamp(Math.round(y / MAP.storey), 0, MAP.floors.length - 1)] : '');

// ---------- Mạng ----------
const net = { ping: 0, gap: 0, gapT: 0, frames: 0, t: 0 }; // số đo hiện ở góc: hình mỗi giây, trễ mạng, lần đứt lâu nhất trong 10 giây qua
setInterval(() => { if (S.joined && !document.hidden) send({ type: 'db:ping', c: performance.now() }); }, 2000);
const send = (m) => { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(m)); };
function connect() {
  S.heard = nowS();
  const ws = S.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { $('lost').hidden = true; send({ type: 'db:join', v: 2, room: S.room, name: store.get('name', ''), id: sessionId(), key: sessionKey(), q: P.seq, color: store.get('color', CFG.colors[0]) }); };
  ws.onmessage = (e) => { if (S.ws !== ws) return; const m = JSON.parse(e.data); const f = on[m.type]; if (f) f(m); };
  ws.onclose = () => { if (S.ws !== ws || !S.wantOpen) return; $('lost').hidden = false; setTimeout(() => { if (S.wantOpen && S.ws === ws) connect(); }, 700); };
}
// đường truyền treo im lặng (đổi wifi, 4G yếu): không nghe gì 5 giây thì tự nối lại, nhân vật vẫn được giữ
setInterval(() => { if (S.wantOpen && S.joined && !document.hidden && S.ws.readyState === 1 && nowS() - S.heard > 5) { const old = S.ws; $('lost').hidden = false; connect(); old.close(); } }, 1000);
addEventListener('pagehide', () => send({ type: 'db:leave' }));
function sessionKey() { let v = sessionStorage.getItem('duoibat.key'); if (!v) { v = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); sessionStorage.setItem('duoibat.key', v); } return v; }
function sessionId() { let v = sessionStorage.getItem('duoibat.id'); if (!v) { v = 'p' + Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('duoibat.id', v); } return v; }
function leave() { S.wantOpen = false; S.joined = false; send({ type: 'db:leave' }); if (S.ws) S.ws.close(); S.phase = 'lobby'; S.result = null; clearActors(); if (document.pointerLockElement) document.exitPointerLock(); history.replaceState(null, '', location.pathname); items.clear(); itemKey = ''; traps.sync([]); refreshScreens(); }

const on = {
  'db:welcome'(m) { S.id = m.id; S.room = m.room; S.joined = true; showVersion(m.ver); $('err').textContent = ''; history.replaceState(null, '', '?room=' + m.room); refreshScreens(); },
  'db:replaced'() { leave(); $('err').textContent = 'Bạn đã vào phòng này ở một cửa sổ khác.'; },
  'db:error'(m) { if (S.joined) $('lobbyErr').textContent = m.message; else { S.wantOpen = false; S.ws.close(); $('err').textContent = m.message; } },
  'db:room'(m) { useMap(m.map); S.next = m.next; S.list = m.list; S.host = m.host; S.bots = m.bots; S.result = m.result; S.items = m.items || []; syncItems(); traps.sync((m.traps || []).filter((w) => !P.cut || w.id !== P.cut.id)); renderRoster(); renderLobby(); },
  'db:snap'(m) {
    const n = nowS(); if (n - S.heard > net.gap) { net.gap = n - S.heard; net.gapT = n; } view.push(m, n); S.heard = n;
    const old = S.phase;
    const oldK = S.killer; S.phase = m.ph; S.left = m.left; S.killer = m.k; if (oldK !== m.k) renderRoster(); S.on = m.on; S.saw = m.saw; S.hid = m.hid || null;
    if (old !== m.ph) { refreshScreens(); if (m.ph === 'free') newRound(); }
    const was = S.me.alive; S.me = m.me; syncItems(); if (was && !m.me.alive && playing()) S.watch = null;
  },
  'db:pong'(m) { net.ping = Math.round(performance.now() - m.c); },
  'db:ev'(m) { for (const e of m.list) event(e); },
  'db:chat'(m) { const p = document.createElement('p'), b = document.createElement('b'); b.textContent = m.name + ': '; b.style.color = m.color; p.append(b, m.text); $('msgs').append(p); while ($('msgs').children.length > 6) $('msgs').firstChild.remove(); },
};

/** Vật phẩm chung cộng với các cuộn dây thép gai chỉ sát nhân được báo. */
let itemKey = '';
function syncItems() {
  const coils = (S.me.trap && S.me.trap.coils) || [], k = JSON.stringify([S.items, coils]); if (k === itemKey) return; itemKey = k;
  items.sync([...(S.items || []), ...coils.map(([id, x, y, z]) => ({ id, kind: 'thep', x, y, z }))]);
}
/** Vướng dây: khựng lại rồi đi chậm một lúc. */
function stumble() { P.stopT = CFG.trap.stopSec; P.slowT = CFG.trap.slowSec; snd.trip(P.x, P.z, true); flash(0.3); }

function event(e) {
  const l = e.i !== undefined ? MAP.lockers[e.i] : null; snd.y = l ? l.y : e.y || 0;
  switch (e.type) {
    case 'fix': P.x = e.x; P.z = e.z; P.y = e.y || 0; P.perch = 0; P.vy = 0; P.ground = true; P.climb = null; P.swim = false; P.pad = -1; P.seq = e.seq; if (e.a !== undefined) { P.a = P.baseA = e.a; P.p = 0; } break;
    case 'start': S.result = null; $('blood').style.opacity = 0; snd.drum(3); banner('Chạy đi!', 'Tìm chỗ nấp có viền sáng. 30 giây nữa máy cưa sẽ rơi xuống.'); break;
    case 'drop': snd.whistle(); setTimeout(() => { snd.y = e.y || 0; if (MAP.inPond(e.x, e.z)) snd.plunge(e.x, e.z); else snd.crash(e.x, e.z); }, CFG.dropFallSec * 1000); banner(MAP.inPond(e.x, e.z) ? 'Máy cưa đang rơi xuống ao!' : 'Máy cưa đang rơi xuống' + (floorName(e.y) ? ' ' + floorName(e.y) : ''), e.why === 'left' ? 'Sát nhân đã rời trận. Ai nhặt sẽ thay chỗ.' : 'Ai nhặt được sẽ thành sát nhân.', true); break;
    case 'reveal': snd.drum(2); banner(`${CFG.revealSec} giây cuối!`, 'Mọi người còn sống đều hiện sáng, kể cả người đang nấp.', true); break;
    case 'killer': {
      const me = e.id === S.id, a = S.actors.get(e.id); snd.sting(); P.setT = P.stopT = P.slowT = 0; S.alarm = null; if (me) { P.st = MV.stamina; P.tired = false; } if (me) snd.pull(P.x, P.z); else if (a) snd.pull(a.x, a.z);
      if (me) banner('Bạn là sát nhân', 'Hạ hết 5 người trước khi hết giờ. Máy đang giật nổ…', true); else banner(e.name + ' là sát nhân!', S.me.alive ? 'Chạy hoặc chui vào chỗ nấp, trốn tới hết giờ.' : '', true); break;
    }
    case 'swing': if (e.id === S.id) break; { const a = S.actors.get(e.id); if (a) a.m.swing = 1; } break;
    case 'hit':
      snd.scream(e.x, e.z);
      if (e.id === S.id) { snd.thud(); flash(0.6); banner('Bạn bị thương', 'Thêm một nhát nữa là bị hạ. Chạy mau!', true); } else if (e.by === S.id) banner('Chém trúng ' + e.name, 'Cần một nhát nữa mới hạ được.'); else banner(e.name + ' bị thương', '');
      break;
    case 'kill': {
      snd.scream(e.x, e.z);
      const a = S.actors.get(e.id); if (a) { S.actors.delete(e.id); a.m.dead = 0.01; a.m.g.position.set(e.x, e.y || 0, e.z); S.corpses.push(a.m); } else { const p = S.list.find((q) => q.id === e.id); if (p && e.id !== S.id) { const m = new Actor(p.name, p.color); m.dead = 0.01; m.g.position.set(e.x, e.y || 0, e.z); m.g.rotation.y = e.a; scene.add(m.g); S.corpses.push(m); } }
      if (e.id === S.id) { snd.thud(); flash(0.85); banner('Bạn đã bị bắt', 'Xem những người còn lại chạy trốn.', true); } else if (e.by === S.id) banner('Đã hạ ' + e.name, `Máy cưa cần ${CFG.saw.cooldown} giây để chém tiếp.`); else banner(e.name + ' đã bị bắt', '');
      break;
    }
    case 'door': world.openLocker(e.i); hideSound(e.i); break;
    case 'check': snd.rattle(l.x, l.z); break;
    case 'open': world.openLocker(e.i); hideSound(e.i); if (isKiller() && !e.found && Math.hypot(P.x - l.sx, P.y - l.y, P.z - l.sz) < 2) note('Không có ai'); break;
    case 'creak': if (l.kind === 'tu') snd.creak(l.x, l.z); else snd.rustle(l.x, l.z); if (S.me.locker === e.i) note('Chỗ nấp phát ra tiếng, hắn có thể nghe thấy'); break;
    case 'full': note('Chỗ này có người rồi'); break;
    case 'jump': snd.sting(); note('Sát nhân nấp trong đó!'); break;
    case 'wait': note(`Chờ ${e.s} giây nữa mới nấp lại được`); break;
    case 'pulled': snd.sting(); banner('Bạn bị lôi ra!', 'Máy cưa của hắn chưa hồi, chạy mau!', true); break;
    case 'no': note(e.why); P.setT = 0; break;
    case 'set': { const a = S.actors.get(e.id); if (e.id !== S.id && a) snd.strain(a.x, a.z); break; }
    case 'wire': snd.wire(e.x, e.z); if (e.id === S.id) note(`Đã căng bẫy, trên map có ${e.n}/${CFG.trap.max}`); break;
    case 'trip':
      if (e.id === S.id) { if (P.cut && P.cut.id === e.w) P.cut = null; else stumble(); banner('Vướng dây thép gai!', `Chậm 30% trong ${CFG.trap.slowSec} giây, hắn biết bạn ở đây.`, true); break; }
      snd.trip(e.x, e.z, false, CFG.trap.hearRange);
      if (isKiller()) { S.alarm = { x: e.x, y: e.y, z: e.z, end: nowS() + 6 }; banner('Bẫy sập!', e.name + ' vừa vướng dây' + (floorName(e.y) ? ' ở ' + floorName(e.y) : '') + '.', true); }
      break;
    case 'scan': snd.scan(); break;
    case 'pick': snd.pick(); note(`Nhặt được ${ITEMS[e.kind].name.toLowerCase()}: ${ITEMS[e.kind].use}`); break;
    case 'healed': snd.heal(); note('Đã băng xong, bạn lành lại rồi'); break;
    case 'drink': { const a = S.actors.get(e.id); if (e.id === S.id) snd.drink(P.x, P.z); else if (a) snd.drink(a.x, a.z); break; }
    case 'throw': items.throwBang(e); snd.whoosh(e.x0, e.z0); snd.fuse(e.x, e.z, CFG.items.phao.fuseSec); break;
    case 'boom': items.boom(e.x, e.z, CFG.items.phao.burnSec, e.y); snd.firecracker(e.x, e.z, CFG.items.phao.burnSec); break;
    case 'ash':
      items.ash(e.x, (e.y || 0) + 1.5, e.z, e.a); snd.whoosh(e.x, e.z);
      if (isKiller()) { if (e.hit) banner('Bạn bị ném tro vào mắt!', '', true); } else if (e.id === S.id) note(e.hit ? `Trúng rồi, hắn mù ${CFG.items.tro.blindSec} giây` : e.immune ? 'Hắn vừa bị mù xong, tro chưa có tác dụng' : 'Ném trượt');
      break;
    case 'end': endScreen(e); break;
    default:
  }
}
function flash(v) { const b = $('blood'); b.style.transition = 'none'; b.style.opacity = v; requestAnimationFrame(() => { b.style.transition = ''; b.style.opacity = 0; }); }
function hideSound(i) { const l = MAP.lockers[i]; if (l.kind === 'tu') snd.door(l.x, l.z); else snd.rustle(l.x, l.z); }
/** Số phiên bản ở góc phải. latest = bản máy chủ đang chạy; khác bản của trang này thì nhắc tải lại. */
function showVersion(latest) { const old = !!latest && latest !== CFG.version; $('ver').textContent = 'v' + CFG.version + (old ? `, đã có bản v${latest}, hãy tải lại trang` : ''); $('ver').classList.toggle('old', old); }
showVersion();
function newRound() { clearActors(); P.st = MV.stamina; P.tired = false; P.crouch = false; P.setT = P.stopT = P.slowT = 0; P.cut = null; S.alarm = null; S.watch = null; $('end').hidden = true; }
function clearActors() { for (const m of S.ghosts.values()) m.dispose(scene); S.ghosts.clear(); for (const a of S.actors.values()) a.m.dispose(scene); S.actors.clear(); for (const c of S.corpses) c.dispose(scene); S.corpses = []; }

// ---------- Giao diện ----------
let noteT = 0, noteTxt = '';
function note(t) { noteTxt = t; noteT = 2.2; }
function banner(t, sub, bad) { const b = $('banner'); b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } b.className = 'on' + (bad ? ' bad' : ''); bannerT = performance.now() + 3600; }
function dot(c) { const d = document.createElement('span'); d.className = 'dot'; d.style.background = c; return d; }
function renderRoster() {
  $('roster').replaceChildren(...S.list.map((p) => { const li = document.createElement('li'), k = p.id === S.killer; li.append(dot(p.color), p.name + (p.id === S.id ? ' (bạn)' : '') + (k ? ', sát nhân' : p.hurt ? ', bị thương' : '')); li.className = (p.alive || S.phase === 'lobby' ? '' : 'dead') + (k ? ' kill' : p.hurt ? ' hurt' : ''); return li; }));
}
// Thanh kho đồ: ô nào có gì do máy chủ báo, hình và tên món nằm trong items.js.
let invKey = '';
function renderInv() {
  const me = S.me, inv = me.inv || [], k = JSON.stringify(inv) + isKiller(); $('inv').hidden = !me.alive || S.phase === 'end';
  if (k !== invKey) {
    invKey = k;
    $('inv').replaceChildren(...Array.from({ length: CFG.slots }, (_, i) => {
      const li = document.createElement('li'), it = ITEMS[inv[i]]; li.dataset.i = i; li.innerHTML = (TOUCH ? '' : `<b>${i + 1}</b>`) + (it ? it.svg : '') + '<span></span>';
      if (it) { li.className = 'on' + (inv[i] === 'saw' ? ' saw' : ''); li.setAttribute('aria-label', it.name); } return li;
    }));
  }
  for (const li of $('inv').children) {
    const kind = inv[li.dataset.i], cd = kind === 'saw' ? Math.max(me.ready, me.cd) : kind === 'thep' && me.trap ? me.trap.cd : 0, txt = cd > 0 ? String(Math.ceil(cd)) : '', sp = li.lastElementChild;
    if (sp.textContent !== txt) sp.textContent = txt; li.classList.toggle('wait', cd > 0); li.classList.toggle('use', kind === 'bang' && me.heal > 0);
  }
}
/** Nút dò tìm của sát nhân: số giây hồi chiêu nằm giữa nút. */
function renderScan() {
  const b = $('scan'), s = S.me.scan; b.hidden = !(s && isKiller() && S.me.alive && S.phase === 'hunt'); if (b.hidden) return;
  const txt = s.cd > 0 && s.left <= 0 ? String(Math.ceil(s.cd)) : '', sp = b.querySelector('span'); if (sp.textContent !== txt) sp.textContent = txt;
  b.classList.toggle('wait', !!txt); b.classList.toggle('use', s.left > 0);
}
function scan() { if (isKiller() && S.me.alive && S.me.scan && S.me.scan.cd <= 0) { push(true); send({ type: 'db:scan' }); } }
/** Dùng món ở ô i theo hướng đang nhìn. */
function useSlot(i) {
  const kind = S.me.inv && S.me.inv[i]; if (!kind || !S.me.alive) return;
  if (kind === 'saw') { swing(); return; }
  if (kind === 'thep') { setTrap(i); return; }
  push(true); send({ type: 'db:use', i, a: P.a });
}
/** Chỗ căng dây được ngay trước mặt lúc này, tính lại 10 lần mỗi giây; null nếu không có hoặc chưa căng được. */
let span = null, spanT = 0;
function updateSpan(dt) {
  if (P.setT > 0) return; spanT -= dt;
  if (!playing() || !isKiller() || !S.me.alive || S.phase !== 'hunt' || S.me.locker >= 0 || S.me.act > 0 || !S.me.trap || S.me.trap.cd > 0 || !S.me.inv.includes('thep')) { span = null; return; }
  if (spanT <= 0) { spanT = 0.1; span = MAP.wireSpan(P.x, baseY(), P.z, P.a, CFG.trap); }
}
/** Sát nhân căng dây bằng cuộn ở ô i; đứng yên một giây. */
function setTrap(i = (S.me.inv || []).indexOf('thep')) {
  if (!isKiller() || !S.me.alive || P.setT > 0 || S.me.act > 0) return;
  if (i < 0) { note('Bạn chưa có cuộn dây thép gai'); return; }
  push(true); send({ type: 'db:use', i, a: P.a }); if (span) { P.setT = CFG.trap.setSec; snd.strain(P.x, P.z); } // không có chỗ căng thì máy chủ sẽ báo lý do
}
function renderLobby() {
  const hs = S.list.filter((p) => !p.bot), rows = [];
  for (let i = 0; i < CFG.players; i++) { const p = hs[i], li = document.createElement('li'); if (p) { li.append(dot(p.color), p.name); const s = document.createElement('small'); s.textContent = [p.id === S.host ? 'chủ phòng' : '', p.id === S.id ? 'bạn' : '', p.wins ? 'thắng ' + p.wins : ''].filter(Boolean).join(', '); li.append(s); } else { li.className = 'none'; li.append(dot('#26313a'), S.bots ? 'Người chơi máy' : 'Còn trống'); } rows.push(li); }
  $('lobbyList').replaceChildren(...rows);
  const host = S.host === S.id; $('start').hidden = !host; $('waitHost').hidden = host; $('bots').checked = S.bots; $('bots').disabled = !host; renderMaps(); $('code').textContent = S.room;
}
/** Nút chọn bản đồ ở phòng chờ và ở màn Tạm dừng (cho trận sau). Chỉ chủ phòng bấm được. */
function renderMaps() {
  const host = S.host === S.id;
  for (const box of document.querySelectorAll('.maps')) box.replaceChildren(...Object.values(MAPS).map((m) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = m.name; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', m.id === S.next); b.disabled = !host; b.onclick = () => send({ type: 'db:map', id: m.id }); return b; }));
}
function refreshScreens() {
  const lobby = S.joined && S.phase === 'lobby', game = playing();
  document.body.classList.toggle('menu', !game); $('menu').hidden = S.joined; $('lobby').hidden = !lobby; $('hud').hidden = !game; $('touch').hidden = !(game && TOUCH);
  if (S.phase !== 'end') $('end').hidden = true; if (!game) { $('pause').hidden = true; paused = false; document.body.classList.remove('hiding'); }
  if (lobby) { renderLobby(); if (document.pointerLockElement) document.exitPointerLock(); }
}
function endScreen(r) {
  const mine = r.side === 'killer' ? r.killer?.id === S.id : r.alive.includes(S.id); if (mine) snd.win(); else snd.sting();
  $('end').hidden = false; $('banner').className = '';
  $('end').querySelector('h2').textContent = r.side === 'killer' ? `${r.killer ? r.killer.name : 'Sát nhân'} đã bắt hết mọi người` : 'Người trốn đã thắng';
  $('end').querySelector('p').textContent = r.side === 'killer' ? `Không ai sống sót qua ${CFG.huntSec / 60} phút truy sát.` : `Còn sống: ${r.alive.map(nameOf).join(', ')}.${r.killer ? ` Sát nhân ${r.killer.name} bắt được ${r.killer.kills} người.` : ''}`;
}

$('name').value = store.get('name', ''); $('room').value = (new URLSearchParams(location.search).get('room') || '').toUpperCase().slice(0, 8);
{ let cur = store.get('color', CFG.colors[Math.floor(Math.random() * CFG.colors.length)]); store.set('color', cur); const names = ['đỏ gạch', 'xanh chàm', 'vàng nghệ', 'xanh lá', 'tím', 'trắng ngà', 'cam', 'xanh tím']; const draw = () => $('colors').replaceChildren(...CFG.colors.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', c === cur); b.setAttribute('aria-label', names[i]); b.onclick = () => { cur = c; store.set('color', c); draw(); }; return b; })); draw(); }
$('joinForm').onsubmit = (e) => { e.preventDefault(); store.set('name', $('name').value.trim()); S.room = $('room').value.trim() || 'LANG1'; $('err').textContent = ''; document.activeElement.blur(); snd.start(); S.wantOpen = true; connect(); };
$('start').onclick = () => { $('lobbyErr').textContent = ''; snd.start(); send({ type: 'db:start' }); if (!TOUCH) lock(); };
$('bots').onchange = (e) => send({ type: 'db:bots', on: e.target.checked });
$('copy').onclick = async () => { const u = location.origin + location.pathname + '?room=' + S.room; try { await navigator.clipboard.writeText(u); $('copy').textContent = 'Đã sao chép'; } catch { $('copy').textContent = u; } setTimeout(() => { $('copy').textContent = 'Sao chép link mời bạn'; }, 4000); };
$('leave1').onclick = $('leave2').onclick = leave;
$('sens').value = opt.sens; $('vol').value = opt.vol;
$('sens').oninput = (e) => { opt.sens = +e.target.value; store.set('sens', opt.sens); };
$('vol').oninput = (e) => { opt.vol = +e.target.value; store.set('vol', opt.vol); snd.setVolume(opt.vol); };
$('resume').onclick = () => { setPause(false); if (!TOUCH) lock(); };
function setPause(v) { paused = v; $('pause').hidden = !v; if (v) for (const k in keys) keys[k] = false; }

// ---------- Điều khiển ----------
// Lấy số đo thô của chuột: kiểu thường đi qua phần tăng tốc của hệ điều hành và đôi khi báo một cú nhảy lớn. Máy không hỗ trợ thì khoá kiểu thường.
function lock() {
  const el = $('gl'), plain = () => { try { const r = el.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* trình duyệt không cho */ } };
  try { const r = el.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch((e) => { if (e.name === 'NotSupportedError') plain(); }); } catch { plain(); }
}
document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === $('gl'); if (locked && !l && playing() && !chatting) setPause(true); locked = l; });
// Chrome trên Windows thỉnh thoảng báo một cú chuột nhảy vài trăm điểm dù tay không động: bỏ cú lẻ đó để góc nhìn không quay loạn
let lastMove = { t: 0, d: 0 };
addEventListener('mousemove', (e) => {
  if (!locked) return; const d = Math.max(Math.abs(e.movementX), Math.abs(e.movementY)), t = performance.now(), spike = d > 220 && t - lastMove.t < 60 && lastMove.d < d / 6;
  lastMove = { t, d: spike ? 0 : d }; if (!spike) look(e.movementX, e.movementY, 0.0022);
});
function look(dx, dy, k) {
  P.a = wrap(P.a - dx * k * opt.sens); P.p = clamp(P.p - dy * k * opt.sens, -1.45, 1.45);
  if (S.me.locker >= 0) { P.a = P.baseA + clamp(wrap(P.a - P.baseA), -0.75, 0.75); P.p = clamp(P.p, -0.5, 0.5); }
}
$('gl').addEventListener('mousedown', (e) => {
  if (!playing() || TOUCH) return; snd.start();
  if (!S.me.alive) { cycleWatch(e.button === 2 ? -1 : 1); if (!locked) lock(); return; }
  if (!locked) { lock(); return; }
  if (e.button === 0) swing();
});
addEventListener('contextmenu', (e) => { if (playing()) e.preventDefault(); });
addEventListener('keydown', (e) => {
  if (!playing()) return;
  if (chatting) { if (e.code === 'Escape') closeChat(); return; }
  if (e.target.matches('input,select')) return;
  if (e.code === 'Enter') { e.preventDefault(); chatting = true; $('chat').classList.add('on'); $('chatIn').focus(); for (const k in keys) keys[k] = false; return; }
  if (e.code === 'Escape' && !locked) { setPause(!paused); return; }
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat || paused) return; keys[e.code] = true;
  { const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (n) useSlot(n[1] - 1); }
  if (e.code === 'KeyQ') scan(); if (e.code === 'KeyR') setTrap(); if (e.code === 'KeyF') act(isKiller() ? 'hide' : 'use'); if (e.code === 'KeyE' && isKiller() && S.me.locker < 0) act('use'); if (e.code === 'KeyC') P.crouch = !P.crouch;
  if (!S.me.alive) { if (e.code === 'ArrowRight' || e.code === 'KeyD') cycleWatch(1); if (e.code === 'ArrowLeft' || e.code === 'KeyA') cycleWatch(-1); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function closeChat() { chatting = false; $('chat').classList.remove('on'); $('chatIn').value = ''; $('chatIn').blur(); }
$('chatForm').onsubmit = (e) => { e.preventDefault(); const t = $('chatIn').value.trim(); if (t) send({ type: 'db:chat', text: t }); closeChat(); };
function act(mode) { if (S.me.alive) send({ type: 'db:locker', mode }); }
function swing() {
  if (!isKiller() || !S.me.alive || S.me.locker >= 0 || S.me.ready > 0 || S.me.act > 0 || P.setT > 0 || S.me.cd > 0 || P.swing > 0.05 || S.phase !== 'hunt') return;
  P.swing = 1; push(true); send({ type: 'db:swing', a: P.a, ts: view.times() });
}
function cycleWatch(d) { const ids = [...S.actors.keys()]; if (!ids.length) return; const i = ids.indexOf(S.watch); S.watch = ids[(i + d + ids.length) % ids.length]; }

const T = { mx: 0, my: 0, sid: null, lid: null, lx: 0, ly: 0, run: false };
if (TOUCH) {
  document.body.classList.add('touch');
  const st = $('stick'), kn = st.firstElementChild;
  addEventListener('touchstart', (e) => { if (!playing() || paused || e.target.closest('button,input,section,#inv,#scan')) return; snd.start(); for (const t of e.changedTouches) { if (t.clientX < innerWidth * 0.42 && T.sid === null) { T.sid = t.identifier; stick(t); } else if (T.lid === null) { T.lid = t.identifier; T.lx = t.clientX; T.ly = t.clientY; if (!S.me.alive) cycleWatch(1); } } }, { passive: true });
  const stick = (t) => { const r = st.getBoundingClientRect(); let dx = (t.clientX - r.left - r.width / 2) / 48, dy = (t.clientY - r.top - r.height / 2) / 48; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } T.mx = dx; T.my = dy; kn.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; };
  addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { if (t.identifier === T.sid) stick(t); if (t.identifier === T.lid) { look(t.clientX - T.lx, t.clientY - T.ly, 0.006); T.lx = t.clientX; T.ly = t.clientY; } } }, { passive: true });
  const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === T.sid) { T.sid = null; T.mx = T.my = 0; kn.style.transform = ''; } if (t.identifier === T.lid) T.lid = null; } }; addEventListener('touchend', end); addEventListener('touchcancel', end);
  const tap = (id, f) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); snd.start(); f(e.currentTarget); });
  $('inv').addEventListener('pointerdown', (e) => { const li = e.target.closest('li'); if (!li) return; e.preventDefault(); snd.start(); useSlot(+li.dataset.i); });
  tap('scan', scan); tap('tAct', () => { if (isKiller() && !nearLocker()) swing(); else act('use'); }); tap('tHide', () => act('hide')); tap('tRun', (b) => { T.run = !T.run; b.classList.toggle('on', T.run); }); tap('tJump', () => jump()); tap('tCrouch', (b) => { P.crouch = !P.crouch; b.classList.toggle('on', P.crouch); }); tap('tMenu', () => setPause(true));
}
/** Vật leo được ngay trước mặt, hoặc null. */
function climbable() {
  if (!P.ground || P.climb || P.swim || !S.me.alive || isKiller() || S.me.locker >= 0 || S.me.act > 0) return null;
  const to = MAP.climbAt(P.x, P.y, P.z, P.a, MV.climbReach, MV.climbAhead);
  return to && to.y - baseY() > CFG.saw.reachUp && P.rest > 0 ? null : to; // vừa trượt khỏi đá, chờ một lúc mới leo lại được
}
/** Độ cao dùng để xét va chạm và chỗ đứng: sát nhân không đứng được trên vật cao nên luôn bị chặn lại. */
const footY = () => (isKiller() ? Math.min(P.y, baseY() + MV.killerStep - 0.1) : P.y);
/** Trượt khỏi chỗ đang đứng xuống đất. */
function slip() { const to = MAP.slipSpot(P.x, P.y, P.z); P.climb = { x0: P.x, y0: P.y, z0: P.z, x1: to.x, y1: to.y, z1: to.z, t: 0, sec: MV.slipSec }; P.vy = 0; P.ground = false; P.perch = 0; snd.step(P.x, P.z, true, true); }
/** Đứng ở chỗ cưa không với tới thì chỉ được một lúc; sát nhân thì không đứng trên cao được. */
function updatePerch(dt) {
  const up = P.y - baseY(); P.rest = Math.max(0, P.rest - dt); if (up < 0.05) P.perch = 0;
  if (!P.ground || P.climb || !S.me.alive || S.me.locker >= 0) return;
  if (isKiller()) { if (up > MV.killerStep) slip(); return; }
  if (up > CFG.saw.reachUp && (P.perch += dt) > MV.perchSec) { slip(); P.rest = MV.perchRest; note('Trơn quá, bạn bị trượt xuống'); }
}
/** Phím nhảy: trước mặt có vật leo được thì leo, không thì nhảy. */
function jump() {
  if (!P.ground || P.climb || !S.me.alive || S.me.locker >= 0 || S.me.act > 0 || P.setT > 0 || P.stopT > 0) return;
  const to = climbable(); P.crouch = false;
  if (to) { P.climb = { x0: P.x, y0: P.y, z0: P.z, x1: to.x, y1: to.y, z1: to.z, t: 0, sec: MV.climbSec + MV.climbPerM * (to.y - P.y) }; P.vy = 0; P.ground = false; keys.Space = false; snd.step(P.x, P.z, false, true); return; }
  P.vy = MV.jump; P.y += 0.001; P.ground = false;
}
/** Lên xuống: đang leo, đang rơi, hay đứng trên mặt đất hoặc trên một vật. */
function updateHeight(dt) {
  const c = P.climb;
  if (c) {
    if (S.me.act > 0 || S.me.locker >= 0) { P.climb = null; return; }
    c.t += dt; const q = MAP.climbPose(c, Math.min(1, c.t / c.sec)); P.x = q.x; P.y = q.y; P.z = q.z;
    if (c.t >= c.sec) { P.climb = null; P.ground = true; snd.step(P.x, P.z, true, true); } return;
  }
  const f = MAP.floorAt(P.x, P.z, footY());
  if (P.ground && P.y - f < (MAP.tall ? 0.4 : 0.05)) { P.y = f; P.vy = 0; return; } // nhà có cầu thang: bước xuống bậc thì vẫn dính sàn
  P.ground = false; P.vy -= MV.gravity * dt; P.y += P.vy * dt;
  { const top = MAP.ceilAt(P.x, P.z, P.y) - 1.75; if (P.vy > 0 && P.y > top) { P.y = top; P.vy = 0; } } // cụng trần
  if (P.vy <= 0 && P.y <= f) { P.y = f; P.vy = 0; P.ground = true; if (P.swim) snd.splash(P.x, P.z, true, true); else if (f > 0 || !MAP.inPond(P.x, P.z)) snd.step(P.x, P.z, true, true); }
}
function nearLocker() { let b = null, bd = CFG.locker.range; for (const l of MAP.lockers) { const d = Math.hypot(P.x - l.sx, P.z - l.sz); if (d < bd && Math.abs(P.y - l.y) < 0.9) { bd = d; b = l; } } return b; }

function push(now) { if (!now && sendT > 0) return; sendT = now ? 0.05 : Math.max(0, sendT + 0.05); send({ type: 'db:s', x: +P.x.toFixed(3), y: +P.y.toFixed(2), z: +P.z.toFixed(3), a: +P.a.toFixed(3), p: +P.p.toFixed(2), c: P.crouch ? 1 : 0, q: P.seq, t: +frameT.toFixed(4), k: P.climb ? 1 : 0 }); }

/** Đang ở trên lá sen hay dưới nước. Rơi xuống nước thì phải lên bờ mới đứng được trên lá lần nữa. */
function updatePond(dt) {
  if (!MAP.inPond(P.x, P.z)) { P.swim = false; P.pad = -1; P.padT = 0; return; }
  if (P.swim || P.y > 0) return;
  const i = MAP.padAt(P.x, P.z, MV.padGrace);
  if (i >= 0) {
    if (i !== P.pad) { P.pad = i; P.padT = 0; snd.leaf(P.x, P.z, true); } // nhảy tại chỗ trên cùng một lá thì vẫn tính giờ tiếp
    P.padT += dt; if (P.padT <= MV.padSec) return;
    note('Lá sen chìm rồi, lên bờ mới nhảy lại được');
  }
  P.swim = true; P.pad = -1; snd.splash(P.x, P.z, true, true);
}

function moveMe(dt) {
  const k = isKiller(), max = MV.stamina, wet = P.swim; snd.y = P.y;
  P.setT = Math.max(0, P.setT - dt); if (P.stopT > 0) P.stopT = Math.max(0, P.stopT - dt); else P.slowT = Math.max(0, P.slowT - dt);
  if (P.cut && nowS() > P.cut.end) { P.cut = null; P.stopT = P.slowT = 0; } // máy chủ không xác nhận: dây đã đứt từ trước
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + T.mx, mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + T.my;
  const l = Math.hypot(mx, mz), frozen = S.me.locker >= 0 || S.me.act > 0 || P.setT > 0 || P.stopT > 0 || !!P.climb; if (l > 1) { mx /= l; mz /= l; } if (frozen) mx = mz = 0;
  const want = (keys.ShiftLeft || keys.ShiftRight || T.run) && l > 0.3 && !P.crouch && !frozen, run = want && !P.tired;
  P.st = clamp(P.st + (run ? -dt * (k ? MV.killerDrainK : 1) : dt * MV.staminaRegen * (k ? 1 : MV.hiderRegenK)), 0, max); if (P.st <= 0) P.tired = true; else if (P.st > max * 0.3) P.tired = false;
  const sp = (P.crouch ? MV.crouch : run ? MV.run : MV.walk) * (k ? (run ? MV.killerRunK : MV.killerK) : 1) * (S.me.boost > 0 ? CFG.items.nuoc.speedK : 1) * (wet ? MV.pondK : 1) * (P.slowT > 0 ? CFG.trap.slowK : 1) * (k && P.swing > 0.2 ? 0.7 : 1), s = Math.sin(P.a), c = Math.cos(P.a);
  const ox = P.x, oz = P.z, oy = P.y; if (mx || mz) [P.x, P.z] = MAP.slide(P.x, P.z, P.x + (mx * c + mz * s) * sp * dt, P.z + (mz * c - mx * s) * sp * dt, MV.radius, footY());
  P.speed = Math.hypot(P.x - ox, P.z - oz) / Math.max(dt, 1e-3);
  updatePerch(dt); if (keys.Space) jump(); updateHeight(dt);
  if (!k && S.phase === 'hunt' && S.me.locker < 0 && !P.climb && P.stopT <= 0 && traps.list.length) { // tự khựng ngay, không đợi máy chủ báo về
    const w = traps.list.find((q) => MAP.crosses(q, { x: ox, y: oy, z: oz }, P)); if (w) { P.cut = { id: w.id, end: nowS() + 1.5 }; traps.cut(w.id); push(true); stumble(); }
  }
  updatePond(dt);
  P.eye += ((P.crouch ? MV.eyeCrouch : MV.eye) - (wet ? MV.pondSink : 0) - P.eye) * Math.min(1, dt * 10); P.bob += P.speed * dt * 1.75;
  if (P.ground) { P.stepD += P.speed * dt; if (P.stepD > (run ? 2.1 : 1.5)) { P.stepD = 0; if (wet) snd.splash(P.x, P.z, run, true); else if (!P.crouch) snd.step(P.x, P.z, run, true); } }
  $('stam').className = (P.st < max - 0.05 ? 'on' : '') + (P.tired ? ' low' : ''); $('stam').firstElementChild.style.width = P.st / max * 100 + '%';
  sendT -= dt; push();
}

// ---------- Người khác ----------
function updateActors(dt, t) {
  const seen = new Set(), reveal = !!S.hid;
  for (const [id, q] of view.sample(frameT)) {
    if (id === S.id) continue; const inf = S.list.find((p) => p.id === id); if (!inf) continue; seen.add(id); if (!inf.alive) continue;
    let o = S.actors.get(id);
    if (!o) { o = { m: new Actor(inf.name, inf.color), sd: 0, v: 0, y: 0, sink: 0, seq: null }; S.actors.set(id, o); scene.add(o.m.g); }
    if (o.seq !== q.seq) { o.seq = q.seq; o.x = q.x; o.z = q.z; } // máy chủ dời chỗ thật (đầu trận, chui ra): đứng luôn ở đó
    const ox = o.x, oz = o.z; glide(o, q.x, q.z, dt); snd.y = q.y;
    const x = o.x, z = o.z, v = Math.hypot(x - ox, z - oz) / Math.max(dt, 1e-3), wet = !!q.wet; o.sink += ((wet ? MV.pondSink : 0) - o.sink) * Math.min(1, dt * 8);
    o.v += (Math.min(v, 8) - o.v) * Math.min(1, dt * 10); o.sd += Math.min(v, 8) * dt; if (o.sd > (o.v > 4 ? 2.1 : 1.5) && (wet || !q.c)) { o.sd = 0; if (o.v > 1 && (MAP.tall || Math.abs(q.y - o.y) < 0.004)) { if (wet) snd.splash(x, z, o.v > 3, false); else snd.step(x, z, o.v > 4.2, false); } }
    o.y = q.y; o.a = q.a; o.p = q.p; o.c = q.c;
    o.m.setKiller(id === S.killer); o.m.setReveal(reveal); o.m.g.position.set(o.x, o.y - o.sink, o.z); o.m.g.rotation.y = o.a; o.m.update(dt, o.v, o.p, o.c, q.act, t);
    const d = Math.hypot(x - camera.position.x, z - camera.position.z); o.m.label.material.opacity = clamp((15 - d) / 4, 0, 1) * (o.c ? 0 : 1); if (id === S.watch) o.m.label.material.opacity = 0;
  }
  // người đang nấp chỉ lộ ra trong những giây cuối
  const hid = new Map(S.hid || []); hid.delete(S.id);
  for (const [id, m] of S.ghosts) if (!hid.has(id)) { m.dispose(scene); S.ghosts.delete(id); }
  for (const [id, i] of hid) if (!S.ghosts.has(id)) { const inf = S.list.find((p) => p.id === id), l = MAP.lockers[i]; if (!inf) continue; const m = new Actor(inf.name, inf.color); m.setKiller(id === S.killer); m.setReveal(true); m.label.visible = false; m.g.position.set(l.x, l.y, l.z); m.g.rotation.y = Math.atan2(-l.dx, -l.dz); scene.add(m.g); S.ghosts.set(id, m); }
  for (const [id, o] of S.actors) if (!seen.has(id)) { o.m.dispose(scene); S.actors.delete(id); }
  for (const c of S.corpses) c.update(dt, 0, 0, 0, 0, t);
}

// lá sen lún dần dưới chân người đứng, kể cả người khác
let padK = MAP.pads.map(() => 0);
function updatePads(dt) {
  MAP.pads.forEach((o, i) => {
    let on = S.me.alive && P.pad === i && P.y <= 0 && !P.swim; for (const a of S.actors.values()) if (a.y < 0.05 && a.sink < 0.1 && Math.hypot(a.x - o.x, a.z - o.z) < o.r) on = true;
    padK[i] = clamp(padK[i] + (on ? dt / MV.padSec : -dt * 1.2), 0, 1); world.sinkPad(i, padK[i]);
  });
}

function updateCamera(dt, t) {
  world.lockers.forEach((l, i) => { l.g.visible = !(S.me.alive && i === S.me.locker); });
  const inside = S.me.alive && S.me.locker >= 0; document.body.classList.toggle('hiding', inside && playing()); if (inside) drawNook(MAP.lockers[S.me.locker].kind);
  world.highlight(playing() && !(isKiller() && S.me.alive), t);
  if (!playing()) { world.menu(camera, t, TOUCH); return; }
  if (S.me.alive) {
    const m = Math.min(1, P.speed / 4), l = inside ? MAP.lockers[S.me.locker] : null;
    if (l) camera.position.set(l.x + l.dx * l.eye, l.y + l.look, l.z + l.dz * l.eye); else camera.position.set(P.x, P.y + P.eye + Math.sin(P.bob * 2) * 0.035 * m, P.z);
    camera.rotation.set(P.p, P.a, Math.sin(P.bob) * 0.004 * m); return;
  }
  if (!S.actors.has(S.watch)) S.watch = S.actors.has(S.killer) ? S.killer : [...S.actors.keys()][0] || null;
  const o = S.actors.get(S.watch); if (!o) return;
  let d = 3; const h = { x: o.x, y: o.y + 2, z: o.z }; const fx = Math.sin(o.a), fz = Math.cos(o.a); while (d > 0.8 && !MAP.sees(h, { x: o.x + fx * d, y: o.y + 2.3, z: o.z + fz * d })) d -= 0.3;
  const g = new THREE.Vector3(o.x + fx * d, o.y + 2.3, o.z + fz * d); if (camera.position.distanceTo(g) > 8) camera.position.copy(g); else camera.position.lerp(g, Math.min(1, dt * 7)); camera.lookAt(o.x - fx * 2, o.y + 1.4, o.z - fz * 2);
}

// khung nhìn ra từ chỗ nấp: viền rơm, vỏ cây, lá hoặc đá quanh một khe hở
let nookKey = '';
function drawNook(kind) {
  const c = $('nook'), k = kind + innerWidth + 'x' + innerHeight; document.body.classList.toggle('nook', kind !== 'tu'); if (k === nookKey || kind === 'tu') return; nookKey = k;
  const w = c.width = innerWidth, h = c.height = innerHeight, g = c.getContext('2d'), pal = { rom: ['#1a1206', '#6e5521', '#9a7a34'], goc: ['#0c0805', '#2d2117', '#3d2e20'], bui: ['#050c06', '#1d3a1c', '#2f5a2b'], hang: ['#070809', '#23272a', '#34393a'], bon: ['#05070a', '#1d2429', '#39444a'], thung: ['#040806', '#142a1f', '#214332'] }[kind];
  const at = (a, m) => [w / 2 + Math.cos(a) * w * 0.41 * m, h * 0.52 + Math.sin(a) * h * 0.37 * m]; g.fillStyle = pal[0]; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; g.beginPath();
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, p = at(a, 0.93 + Math.random() * 0.12); if (i) g.lineTo(...p); else g.moveTo(...p); } g.fill(); g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 420; i++) { const a = Math.random() * 6.283, m = 0.98 + Math.random() * 0.55, [x, y] = at(a, m), L = (kind === 'hang' ? 0.05 : 0.09) * h * (0.6 + Math.random()), q = kind === 'goc' ? 1.57 + (Math.random() - 0.5) * 0.3 : Math.random() * 6.283; g.fillStyle = g.strokeStyle = pal[1 + (Math.random() * 2 | 0)]; g.globalAlpha = 0.45 + Math.random() * 0.5;
    if (kind === 'rom') { g.lineWidth = 2 + Math.random() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * L * 1.5, y + Math.sin(q) * L * 1.5); g.stroke(); } else { const b = q + 1.57, t = L * (kind === 'bui' ? 0.32 : 0.45); g.beginPath(); g.moveTo(x - Math.cos(q) * L, y - Math.sin(q) * L); g.lineTo(x + Math.cos(b) * t, y + Math.sin(b) * t); g.lineTo(x + Math.cos(q) * L, y + Math.sin(q) * L); g.lineTo(x - Math.cos(b) * t, y - Math.sin(b) * t); g.fill(); } }
  g.globalAlpha = 1;
}

const v3 = new THREE.Vector3();
function updateHud(dt, t) {
  const sec = Math.ceil(S.left); $('clock').textContent = S.phase === 'drop' ? '!' : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  $('phase').textContent = S.phase === 'free' ? 'Chạy tự do' : S.phase === 'drop' ? 'Máy cưa đã rơi' : S.phase === 'hunt' ? (!S.me.alive ? 'Sát nhân đang lùng' : isKiller() ? 'Bạn đang truy sát' : 'Trốn tới hết giờ') : 'Trận mới bắt đầu sau';
  if (MAP.floors && S.me.alive && S.phase !== 'end') $('phase').textContent += ', ' + floorName(baseY());
  $('top').className = S.phase === 'drop' || (S.phase === 'free' && sec <= 5) || (S.phase === 'hunt' && sec <= 20) ? 'hot' : '';
  if (S.phase === 'end') $('end').querySelector('small').textContent = `Trận mới sau ${sec} giây`;
  if (sec !== lastTick) { lastTick = sec; if ((S.phase === 'free' && sec <= 5 && sec > 0) || (S.phase === 'hunt' && sec <= 10 && sec > 0)) snd.tick(); }
  if (bannerT && performance.now() > bannerT) { bannerT = 0; $('banner').classList.remove('on'); }
  // dấu chỉ chỗ máy cưa
  const mk = $('mark'), mo = S.saw || (S.alarm && nowS() < S.alarm.end && isKiller() ? S.alarm : null); if (mo) {
    v3.set(mo.x, mo.y + 1.6, mo.z); const d = Math.round(Math.hypot(mo.x - camera.position.x, mo.z - camera.position.z)), at = floorName(mo.y); v3.project(camera); let x = v3.x, y = v3.y; if (v3.z > 1) { x = -x; y = -1; } const e = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.72, 1); x /= e; y /= e;
    mk.style.display = 'block'; mk.style.transform = `translate(${(x * 0.5 + 0.5) * innerWidth}px,${(-y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`; mk.lastElementChild.textContent = `${S.saw ? 'Máy cưa' : 'Bẫy sập'}, ${d} m` + (at ? ', ' + at : '');
  } else mk.style.display = 'none';
  renderInv(); renderScan(); { const b = S.me.alive ? S.me.blind || 0 : 0; $('ash').style.opacity = Math.min(1, b * 2.5); }
  $('hurt').style.opacity = S.me.alive && S.me.hp < CFG.saw.hits ? 1 : 0;
  // nhắc phím
  let html = ''; const key = (k) => (TOUCH ? '' : `<kbd>${k}</kbd>`); noteT -= dt;
  const canClimb = !!climbable(); if (TOUCH) $('tJump').textContent = canClimb ? 'Leo' : 'Nhảy';
  if (noteT > 0) html = noteTxt; else if (S.me.alive && S.phase !== 'end') {
    const l = nearLocker(); if (S.me.locker >= 0) html = key('F') + 'Chui ra' + (isKiller() ? `, còn ${Math.max(0, Math.ceil(CFG.locker.killerMaxSec - S.me.lockT))} giây` : ''); else if (S.me.act > 0) html = 'Đang lục tìm…'; else if (P.setT > 0) html = 'Đang căng dây…'; else if (isKiller() && S.me.scan && S.me.scan.left > 0 && S.me.scan.d < 0) html = `Không có ai trong ${CFG.scan.range} m`; else if (isKiller() && S.me.scan && S.me.scan.left > 0 && Math.abs(wrap(S.me.scan.a - P.a)) > 0.7) { const w = wrap(S.me.scan.a - P.a); html = 'Khói đỏ ở ' + (Math.abs(w) > 2.3 ? 'sau lưng' : w > 0 ? 'bên trái' : 'bên phải') + (Math.abs(S.me.scan.v) > 2 ? ', tầng ' + (S.me.scan.v > 0 ? 'trên' : 'dưới') : ''); } else if (isKiller() && S.me.scan && S.me.scan.left > 0 && Math.abs(S.me.scan.v) > 2) html = 'Người đó ở tầng ' + (S.me.scan.v > 0 ? 'trên' : 'dưới'); else if (l) html = isKiller() ? key('E') + 'Lục tìm' + (TOUCH ? '' : ' &nbsp; ' + key('F') + 'Tự nấp') : key('F') + 'Chui vào nấp'; else if (isKiller() && S.me.ready > 0) html = 'Máy cưa đang nổ máy ' + S.me.ready.toFixed(1);
    else if (span) html = TOUCH ? 'Chạm cuộn dây để căng bẫy' : key('R') + 'Căng dây bẫy'; else if (P.stopT > 0 || P.slowT > 0) html = 'Vướng dây, đang đi chậm';
    else if (S.me.heal > 0) html = `Đang băng bó, đứng yên ${Math.ceil(S.me.heal)} giây`; else if (S.me.boost > 0) html = `Tăng tốc ${Math.ceil(S.me.boost)} giây`; else if (P.perch > 0.5) html = `Chỗ này trơn, trượt xuống sau ${Math.max(1, Math.ceil(MV.perchSec - P.perch))} giây`; else if (canClimb) html = key('Space') + 'Leo lên';
  }
  if ($('prompt').innerHTML !== html) $('prompt').innerHTML = html;
  document.body.classList.toggle('dead', !S.me.alive);
  if (TOUCH) { $('tAct').textContent = S.me.locker >= 0 ? 'Ra' : isKiller() && !nearLocker() ? 'Chém' : isKiller() ? 'Lục' : 'Nấp'; $('tHide').hidden = !isKiller() || S.me.locker >= 0; }
  $('cross').hidden = !S.me.alive || S.me.locker >= 0;
  const w = $('watch'); if (!S.me.alive && S.phase !== 'end') { const n = S.watch ? 'Đang xem ' + nameOf(S.watch) : 'Những người còn lại đang trốn trong tủ', key2 = n + S.phase; if (w.dataset.k !== key2) { w.dataset.k = key2; w.textContent = n; const s = document.createElement('small'); s.textContent = S.list.find((p) => p.id === S.id && p.alive === false) ? (TOUCH ? 'Chạm để đổi người' : 'Chuột trái hoặc phải để đổi người') : ''; w.append(s); } } else if (w.dataset.k) { w.dataset.k = ''; w.textContent = ''; }
  // sát nhân tới gần: tim đập, viền đỏ
  const ko = S.actors.get(S.killer); let near = 0; if (S.phase === 'hunt' && S.me.alive && !isKiller() && ko) near = clamp(1 - (Math.hypot(ko.x - camera.position.x, ko.z - camera.position.z, S.me.locker >= 0 ? 0 : (ko.y - P.y) * 2.5) - 2) / 13, 0, 1);
  $('danger').style.opacity = near * 0.75; heartT -= dt; if (near > 0.05 && heartT <= 0) { snd.heart(0.4 + near * 0.6); heartT = 1.05 - near * 0.6; }
}

let revK = 0;
function updateSaw(dt, t) {
  const s = S.saw, vis = !!s && playing(); dropSaw.visible = beam.visible = dropGlow.visible = vis; dropLight.intensity = 0;
  if (vis) { S.fall = Math.max(0, s.fall); const y = 0.35 + S.fall * S.fall * 11; dropSaw.position.set(s.x, s.y + y + (S.fall ? 0 : Math.sin(t * 2.4) * 0.05), s.z); dropSaw.rotation.set(S.fall ? t * 9 : 0.25, t * (S.fall ? 7 : 0.8), 0); beam.position.set(s.x, s.y + 13, s.z); beam.material.opacity = 0.12 + 0.05 * Math.sin(t * 5); dropGlow.position.set(s.x, s.y + y + 0.2, s.z); dropLight.position.set(s.x, s.y + y + 1, s.z); dropLight.intensity = 14; }
  const mine = isKiller() && S.me.alive && S.me.locker < 0 && playing(); mySaw.visible = mine; P.swing = Math.max(0, P.swing - dt * 2.1);
  const ko = S.actors.get(S.killer), run = S.on && S.phase === 'hunt', sw = mine ? P.swing : ko ? ko.m.swing : 0; revK += (((sw > 0.05 ? 1 : 0) + (mine ? P.speed > 4 : ko && ko.v > 4 ? 1 : 0) * 0.45) - revK) * Math.min(1, dt * 9);
  if (mine) { const w = Math.sin(P.swing * Math.PI), sh = 0.0025 + revK * 0.004, m = Math.min(1, P.speed / 5), ready = S.me.ready > 0 ? 0.13 : 0; mySaw.position.set(0.29 - w * 0.3 + Math.sin(P.bob) * 0.016 * m + Math.sin(t * 95) * sh, -0.3 - ready + w * 0.14 + Math.abs(Math.cos(P.bob)) * 0.016 * m + Math.sin(t * 77) * sh, -0.52 - w * 0.2); mySaw.rotation.set(0.1 + w * 0.15, 0.16 + w * 0.75, -0.12 + w * 0.9); }
  if (mine) snd.engine(run && S.me.ready < 1.2, P.x, P.z, revK, true, P.y); else snd.engine(run && !!ko, ko ? ko.x : 0, ko ? ko.z : 0, revK, false, ko ? ko.y : 0);
}

// Dịch sẵn mọi shader lúc mở trang: để tới khi sát nhân hay khói hiện ra lần đầu mới dịch thì khung hình khựng lại
{
  const k = new Actor('', '#fff'), g = new THREE.Group(), was = [scent.g, dropSaw, beam, dropGlow, mySaw, traps.ghost].map((o) => [o, o.visible]); k.setKiller(true); k.setReveal(true); k.label.visible = true;
  g.add(k.g); items.warm(g); scene.add(g); for (const [o] of was) o.visible = true;
  renderer.compile(scene, camera);
  for (const [o, v] of was) o.visible = v; scene.remove(g);
}

/** Khung hình trung bình dài quá thì giảm độ nét một nấc. Giảm mà không nhanh hơn (nghẽn ở chỗ khác) thì trả lại và thôi. */
const res = { t: 0, n: 0, prev: 0, stop: false };
function autoRes(ms) {
  if (res.stop || document.hidden || !playing() || ms > 250) { res.t = res.n = 0; return; }
  res.t += ms; res.n++; if (res.t < 2000) return;
  const avg = res.t / res.n; res.t = res.n = 0;
  if (res.prev && avg > res.prev * 0.93) { ratio = Math.min(1, ratio / 0.8); res.stop = true; resize(); return; }
  res.prev = 0; if (avg < 21 || ratio < 0.7) return;
  res.prev = avg; ratio *= 0.8; resize();
}
function updateNet(now) {
  net.frames++; if (now - net.t < 1000) return;
  const fps = Math.round(net.frames * 1000 / (now - net.t)); net.t = now; net.frames = 0; if (now / 1000 - net.gapT > 10) net.gap = 0;
  $('net').textContent = `${fps} hình/giây, mạng ${net.ping} ms` + (net.gap > 0.25 ? `, đứt ${net.gap.toFixed(1)} giây` : '');
}
let last = performance.now(), T0 = 0;
function frame(now) { requestAnimationFrame(frame); if (S.manual) return; frameT = now / 1000; tick(Math.min(0.1, (now - last) / 1000)); autoRes(now - last); updateNet(now); last = now; renderer.render(scene, camera); }
/** Một khung hình (tách riêng để kiểm thử gọi được). */
function tick(dt) {
  T0 += dt;
  if (playing()) { if (S.me.alive) moveMe(dt); updateActors(dt, T0); updatePads(dt); }
  updateCamera(dt, T0); world.update(T0, dt, camera); updateSaw(dt, T0); items.update(dt, T0); updateSpan(dt); traps.update(isKiller() && S.me.alive, P.setT > 0 ? null : span, T0); { const s = S.me.scan; scent.update(dt, T0, !!s && s.left > 0 && s.d >= 0 && playing() && S.me.alive && S.me.locker < 0, P.x, P.z, s ? s.a : 0, s ? s.d : 0, CFG.scan.range, P.y); } if (playing()) updateHud(dt, T0);
  snd.listen(camera.position, S.me.alive ? P.a : camera.rotation.y);
  ambT -= dt; if (ambT <= 0 && snd.ctx) { ambT = 0.7 + Math.random() * 1.6; const a = Math.random() * 6.28; snd.y = 0; if (Math.random() < 0.8 || !MAP.ponds.length) snd.cricket(camera.position.x + Math.cos(a) * 22, camera.position.z + Math.sin(a) * 22); else snd.frog(12, 22); }
}
if (/[?&]debug=1/.test(location.search)) window.__db = { get MAP() { return MAP; }, get world() { return world; }, useMap, S, P, keys, move: moveMe, camera, renderer, scene, tick, look, send, view, swing, act, scan, scent, useSlot, setTrap, traps, get span() { return span; }, items, render: () => renderer.render(scene, camera) };
if (TOUCH) document.body.classList.add('touch');
refreshScreens(); requestAnimationFrame(frame);
