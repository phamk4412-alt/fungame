// Cơ Trưởng — vòng lặp game, điều khiển, giao diện, lưu tiến trình.
import * as THREE from 'three';
import { PLANES, FLIGHTS, DIFFICULTY, DIFF_ORDER, AIRPORTS, TIMES, UNITS, FLAPS, ECONOMY, FUEL, UPGRADES } from './data.js';
import { ACTIONS } from './incidents.js';
import { REAL_FLIGHTS, REAL_PLANES, REAL_RULES } from './real.js';
import { Flight, money, scheduleFor, fuelFor, paxFor } from './flight.js';
import { ensureAirline, newSave, isOldSave, giveStartMoney, upgradedSpec, repairCost, isGrounded, repair, upgradeCost, buyUpgrade, buyBlock, buyPlane, dailyStatus, claimDaily, settle, settleReal } from './economy.js';
import { World } from './world.js';
import { buildAirliner } from './models.js';
import { Cockpit } from './cockpit.js';
import { Systems, CHECKLIST } from './systems.js';
import { drawPFD, drawND } from './hud.js';
import { Sound } from './audio.js';
import { getGrid, runwayLocal, activeRunway } from './terrain.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');

// ---------- Lưu tiến trình ----------
const SAVE_KEY = 'cotruong.save';
/** Đọc bản lưu. Bản thuộc phiên bản cũ thì cất sang khoá .old rồi chơi lại từ đầu. */
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return newSave();
    const old = JSON.parse(raw);
    if (!isOldSave(old)) {
      if (giveStartMoney(old)) localStorage.setItem(SAVE_KEY, JSON.stringify(old));
      return ensureAirline({ ...newSave(), ...old });
    }
    localStorage.setItem(SAVE_KEY + '.old', raw);
    const fresh = newSave();
    localStorage.setItem(SAVE_KEY, JSON.stringify(fresh));
    return fresh;
  } catch { return newSave(); }
}
let save = loadSave();
const writeSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* bỏ qua */ } };
const pref = (k, d) => { try { return localStorage.getItem('cotruong.' + k) ?? d; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem('cotruong.' + k, v); } catch { /* bỏ qua */ } };
const bestStars = (id) => Math.max(0, ...Object.values(save.best[id] || {}));
const totalStars = () => FLIGHTS.reduce((a, f) => a + bestStars(f.id), 0);
/** Lý do chuyến còn khóa ở mức khó đang chọn. Mức Dễ mở hết; chuyến có thật chỉ có ở mức Cơ Trưởng và mở sẵn. */
function lockReason(def) {
  if (def.real || curDiff === 'de') return null;
  if (def.id > 1 && !save.done[def.id - 1]) return 'Hoàn thành chuyến trước để mở';
  return null;
}

// ---------- Kết xuất ----------
const quality = params.get('q') || pref('quality', touch ? 'low' : 'mid');
const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: !!params.get('shot') });
renderer.domElement.className = 'gl';
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'mid' ? 1.5 : 1));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = quality !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.5, 200000);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const sound = new Sound();
sound.setOn(pref('sound', '1') === '1');
sound.voice = pref('voice', '1') === '1';

let sys = null, cockpit = null;
let scene = null, world = null, plane = null, flight = null, curDef = null, curDiff = pref('diff', 'thuong');
if (!DIFFICULTY[curDiff]) curDiff = 'thuong';
const state = { running: false, paused: true, view: pref('view', 'chase'), tscale: 1, hud: true, ndBig: false, look: { yaw: 0, pitch: 0 }, cold: pref('cold', '1') === '1', auto: 0, autoT: 0, everRan: true, warnList: [], orbit: { yaw: 0.6, pitch: 0.2, dist: 1 }, t: 0, flyby: null, calls: {}, resultShown: false };
const ctl = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false, gear: true, flaps: 1, reverse: false, spoiler: false };
const keys = new Set();

// ---------- Menu ----------
function chip(el, label, sel, on, cls = '') {
  const b = document.createElement('button'); b.className = 'chip ' + cls + (sel ? ' sel' : ''); b.textContent = label;
  b.onclick = on; el.appendChild(b); return b;
}
function renderMenu() {
  const ts = totalStars();
  $('career').innerHTML = `
    <div class="st"><small>Tổng sao</small><b>${ts}★ / ${FLIGHTS.length * 3}</b></div>
    <div class="st"><small>Tiền của hãng</small><b class="${save.money < 0 ? 'neg' : ''}">${money(save.money)}</b></div>
    <div class="st"><small>Chuyến đã bay</small><b>${save.flights}</b></div>
    <div class="st"><small>Máy bay</small><b>${Object.keys(save.planes).length} / ${Object.keys(PLANES).length}</b></div>
    <button class="big primary" id="hangarBtn">🔧 Xưởng bay</button>`;
  $('hangarBtn').onclick = () => showHangar(() => { renderMenu(); show('menu'); });
  renderDaily();
  const dc = $('diffChips'); dc.innerHTML = '';
  for (const id of DIFF_ORDER) chip(dc, DIFFICULTY[id].name, id === curDiff, () => { curDiff = id; setPref('diff', id); renderMenu(); }, 'd-' + id);
  $('diffNote').textContent = DIFFICULTY[curDiff].note;
  const grid = $('flightGrid'); grid.innerHTML = '';
  const isAc = curDiff === 'ac';
  $('realNote').innerHTML = isAc ? '' : 'Mức <b>Cơ Trưởng</b> có thêm 10 chuyến bay có thật.';
  $('realRow').hidden = !isAc;
  $('realGrid').innerHTML = '';
  for (const def of isAc ? [...FLIGHTS, ...REAL_FLIGHTS] : FLIGHTS) {
    const lock = lockReason(def);
    const st = (save.best[def.id] || {})[curDiff] || 0;
    const b = document.createElement('button');
    b.className = 'fc' + (lock ? ' locked' : '');
    if (def.real) b.classList.add('real');
    b.innerHTML = def.real ? realCard(def, st) : `<span class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span><div class="code">${def.code} · ${TIMES[def.time].label}</div><h3>${def.id}. ${def.name}</h3>
      <div class="rt">${AIRPORTS[def.from].name} → ${AIRPORTS[def.to].name}</div><div class="pl">Hợp với ${PLANES[def.plane].name}</div>${lock ? `<div class="lock">🔒 ${lock}</div>` : ''}`;
    if (!lock || params.get('all')) b.onclick = () => showBrief(def);
    (def.real ? $('realGrid') : grid).appendChild(b);
  }
  const qc = $('qChips'); qc.innerHTML = '';
  for (const [id, l] of [['low', 'Thấp'], ['mid', 'Vừa'], ['high', 'Cao']]) chip(qc, l, quality === id, () => { setPref('quality', id); location.reload(); });
  const sc = $('sChips'); sc.innerHTML = '';
  chip(sc, sound.on ? '🔊 Tiếng: bật' : '🔇 Tiếng: tắt', sound.on, () => { sound.setOn(!sound.on); setPref('sound', sound.on ? '1' : '0'); renderMenu(); });
  chip(sc, sound.voice ? '🗣 Giọng báo độ cao: bật' : '🗣 Giọng báo độ cao: tắt', sound.voice, () => { sound.voice = !sound.voice; setPref('voice', sound.voice ? '1' : '0'); renderMenu(); });
}
const realCard = (def, st) => `<span class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span><div class="code">${def.code} · ${def.real.date}</div><h3>${def.name}</h3>
      <div class="rt">${def.real.route}</div><div class="pl">${REAL_PLANES[def.plane].name}</div>`;
/** Bảng điểm danh 7 ngày ở menu. */
function renderDaily() {
  const s = dailyStatus(save), el = $('daily');
  el.innerHTML = `<div class="days">${ECONOMY.daily.map((v, i) => {
    const got = i + 1 < s.streak || (i + 1 === s.streak && !s.can);
    return `<div class="day ${got ? 'got' : ''} ${i + 1 === s.streak && s.can ? 'now' : ''}"><small>Ngày ${i + 1}</small><b>${got ? '✔' : v / 1e6 + ' triệu'}</b></div>`;
  }).join('')}</div>
    <button class="buy" id="dailyBtn" ${s.can ? '' : 'disabled'}>${s.can ? `🎁 Điểm danh nhận ${money(s.reward)}` : 'Hôm nay đã nhận, mai quay lại'}</button>`;
  $('dailyBtn').onclick = () => { if (claimDaily(save)) { writeSave(); renderMenu(); } };
}
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id); }

const fmtClock = (h) => { h = ((h % 24) + 24) % 24; const m = Math.floor(h * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const CLOCK_SPEED = 10; // 1 giây chơi = 10 giây trên đồng hồ
const gameClock = (def, t) => TIMES[def.time].clock + (t * CLOCK_SPEED) / 3600; // chuyến có thật dùng flight.realClock
const rwNum = (h) => String(Math.round((((h % 360) + 360) % 360) / 10) || 36).padStart(2, '0');

// ---------- Xưởng bay ----------
const condColor = (dmg) => (dmg >= ECONOMY.grounded ? '#ff4d3d' : dmg > 15 ? '#ffd54a' : '#4dff7c');
const condText = (dmg) => (dmg <= 0 ? 'Như mới' : `Hư hại ${Math.ceil(dmg)}%`);
/** Nút sửa máy bay (dùng ở xưởng và ở tóm tắt chuyến); rỗng nếu không hư hại. */
function repairHtml(id) {
  const c = repairCost(save, id);
  if (c <= 0) return '';
  return `<button class="buy fix" data-fix="${id}">🔧 Sửa ${money(c)}${save.money < c ? ' (ghi nợ)' : ''}</button>`;
}
function bindRepair(root, redraw) {
  for (const b of root.querySelectorAll('[data-fix]')) b.onclick = () => { if (repair(save, b.dataset.fix)) { writeSave(); redraw(); } };
}

/** Màn hình Xưởng bay: sửa, nâng cấp, mua máy bay. back: hàm quay lại màn trước. */
function showHangar(back) {
  const redraw = () => showHangar(back), ts = totalStars();
  const card = (p) => {
    const own = save.planes[p.id];
    const head = `<h3>${p.name}</h3><div class="pl">${p.kind} · ${p.seats} ghế · hạ cánh ~${p.vref} kt</div><p>${p.pros}</p>`;
    if (!own) {
      const why = buyBlock(save, p.id, ts);
      return `<div class="hp">${head}<button class="buy" data-plane="${p.id}" ${why ? 'disabled' : ''}>Mua ${money(p.price)}${save.money < p.price ? ' (ghi nợ)' : ''}</button>${why ? `<div class="lock">🔒 ${why}</div>` : ''}</div>`;
    }
    const ups = Object.entries(UPGRADES.items).map(([k, u]) => {
      const lv = own.up[k] || 0, cost = upgradeCost(save, p.id, k), max = UPGRADES.costMul.length;
      return `<div class="up"><div><b>${u.icon} ${u.name}</b> <span class="dots">${'●'.repeat(lv)}${'○'.repeat(max - lv)}</span>
        <small>${lv || k === 'radar' ? u.text(lv) : 'Chưa nâng cấp'}${cost != null ? `<br>Bậc sau: ${u.text(lv + 1)}` : ''}</small></div>
        ${cost == null ? '<span class="max">Tối đa</span>' : `<button class="buy" data-up="${p.id}:${k}" ${save.money < cost ? 'disabled' : ''}>${money(cost)}</button>`}</div>`;
    }).join('');
    return `<div class="hp own">${head}
      <div class="cond1"><div class="bar"><i style="width:${100 - own.damage}%;background:${condColor(own.damage)}"></i></div><span>${condText(own.damage)}</span>${repairHtml(p.id)}</div>
      ${isGrounded(save, p.id) ? '<div class="lock">Hư quá nặng: phải sửa mới được bay.</div>' : ''}${ups}</div>`;
  };
  $('hangarBody').innerHTML = `<div class="bh"><h2>Xưởng bay</h2><span class="cash ${save.money < 0 ? 'neg' : ''}">${money(save.money)}</span></div>
    <p class="sub">${save.money < 0 ? 'Hãng đang nợ. Bạn vẫn bay được, bay có lời thì nợ tự trừ.' : 'Bay có lời để sửa, nâng cấp và mua máy bay lớn hơn.'}</p>
    <div class="hangar">${Object.values(PLANES).map(card).join('')}</div>`;
  const root = $('hangarBody');
  bindRepair(root, redraw);
  for (const b of root.querySelectorAll('[data-up]')) b.onclick = () => { const [id, k] = b.dataset.up.split(':'); if (buyUpgrade(save, id, k)) { writeSave(); redraw(); } };
  for (const b of root.querySelectorAll('[data-plane]')) b.onclick = () => { if (buyPlane(save, b.dataset.plane, ts)) { writeSave(); redraw(); } };
  $('hangarBack').onclick = back;
  show('hangar');
}

// Lựa chọn trước chuyến: mức dầu (null = theo gợi ý của độ khó). Máy bay chọn nằm ở save.sel.
let fuelX = null;
const flightPlan = () => ({ plane: save.sel, up: { ...save.planes[save.sel].up }, damage: save.planes[save.sel].damage, fuelX: fuelX || undefined });

const fateText = (r) => (r.died === 0 ? `Cả ${r.onboard} người sống sót` : r.died === r.onboard ? `Cả ${r.onboard} người thiệt mạng` : `${r.onboard - r.died} trong ${r.onboard} người sống sót`);
const srcHtml = (r) => 'Nguồn: ' + r.src.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(', ');

/** Tóm tắt chuyến có thật: không chọn máy bay hay mua dầu, vì mọi thứ giữ theo chuyến thật. */
function showRealBrief(def) {
  const r = def.real, p = REAL_PLANES[def.plane];
  $('briefBody').innerHTML = `
    <div class="bh"><span class="code">${def.code}</span><h2>${def.name}</h2><span class="chip sel d-ac" style="cursor:default">Chuyến có thật</span></div>
    <p class="sub">${r.blurb}</p>
    <div class="facts">
      <div><small>Ngày</small><b>${r.date}</b></div>
      <div><small>Đường bay</small><b style="font-size:16px">${r.route}</b></div>
      <div><small>Máy bay</small><b>${p.name}</b></div>
      <div><small>Trên máy bay</small><b>${r.onboard} người</b></div>
      <div><small>Cất cánh từ</small><b>${AIRPORTS[def.from].name}</b></div>
      <div><small>Tốc độ kéo mũi</small><b>${p.vr} kt</b></div>
    </div>
    <p class="note"><b>${r.role}.</b> ${r.stand}.</p>
    <div class="cond">
      <div class="w"><h4>BẢNG THAO TÁC (phím 1–6)</h4><ul>${ACTIONS.map((a) => `<li><b>${a.key}</b> ${a.name(null)}</li>`).join('')}</ul></div>
      <div class="l"><h4>LƯU Ý</h4><ul><li>Khi có chuyện, game chỉ báo máy bay đang bị gì. Xử lý thế nào là do bạn</li><li>Bạn cất cánh và leo như bình thường, sự cố xảy ra sau</li><li>Phím <b>Z</b> rồi <b>N</b>: lái tự động leo và tua nhanh, tự dừng trước khi có chuyện</li><li>Không có bảo vệ chống thất tốc, trừ khi có ghi khác</li><li>Bay hỏng không mất tiền và không làm hư máy bay của hãng</li></ul></div>
      <div class="s"><h4>3 SAO</h4><ul>${def.inc.kind === 'upset'
    ? `<li>★ Đưa máy bay về bay bằng</li><li>★ Mất không quá ${def.inc.maxLossFt.toLocaleString('vi-VN')} ft độ cao</li><li>★ Kéo cần không quá ${def.inc.maxG}g</li>`
    : `<li>★ Máy bay hư thêm dưới ${REAL_RULES.maxDamage}%</li><li>★ Khách bình tĩnh ≥ ${REAL_RULES.calmSat}% (bấm K phát thanh)</li><li>★ Chạm đất ≤ ${REAL_RULES.softFpm} ft/phút${def.inc.ditch ? `, chạm nước ≤ ${REAL_RULES.ditchFpm}` : ''}</li>`}</ul></div>
    </div>${COLD_ROW}`;
  coldChips(def);
  $('goBtn').disabled = false;
  $('goBtn').textContent = '✈ Cất cánh';
  $('status').textContent = '';
  show('brief');
}

const COLD_ROW = '<div class="row startopt"><label>Khởi động máy bay</label><div class="chips" id="coldChips"></div><p class="note">Buồng lái lạnh: máy bay tắt hết, bạn tự bật ắc quy, APU, bơm dầu, đèn và khởi động từng động cơ bằng các nút trong buồng lái (có vòng vàng chỉ nút tiếp theo, phím <b>U</b> để tự làm). Đồng hồ lịch bay chờ bạn khởi động xong.</p></div>';
/** Hai lựa chọn khởi động máy bay trong COLD_ROW. */
function coldChips(def) {
  const cc = $('coldChips');
  chip(cc, '🔌 Buồng lái lạnh (tự bấm nút)', state.cold, () => { state.cold = true; setPref('cold', '1'); showBrief(def); });
  chip(cc, '✈ Động cơ chạy sẵn', !state.cold, () => { state.cold = false; setPref('cold', '0'); showBrief(def); });
}
function showBrief(def) {
  if (!$('brief').classList.contains('show')) $('brief').querySelector('.panel').scrollTop = 0;
  if (curDef !== def) fuelX = null;
  curDef = def;
  if (def.real) { curDiff = 'ac'; showRealBrief(def); return; }
  $('goBtn').textContent = '✈ Cất cánh';
  const d = DIFFICULTY[curDiff], p = upgradedSpec(save.sel, save.planes[save.sel].up), a = AIRPORTS[def.from], b = AIRPORTS[def.to];
  const w = def.weather;
  const sched = scheduleFor(def, d, p), fx = fuelX || d.fuel, fuel = fuelFor(def, d, p, fx);
  const fo = FUEL.options.find((o) => o.x === fx), extraT = (fuel - fuelFor(def, DIFFICULTY.thuong, p)) * FUEL.weight / 1000;
  const dmg = save.planes[p.id].damage, grounded = isGrounded(save, p.id);
  const dist = Math.hypot(a.x - b.x, a.z - b.z) / 1000;
  const air = def.start && def.start.air;
  const landHdg = activeRunway(b, w.wind[0]);
  const ev = (def.events || []).length ? '<b style="color:#ff9a7a">Có sự cố đã báo trước</b>' : d.randomEvent ? `Có thể có sự cố bất ngờ (${Math.round(d.randomEvent * 100)}%)` : 'Không';
  $('briefBody').innerHTML = `
    <div class="bh"><span class="code">${def.code}</span><h2>${def.name}</h2><span class="chip sel d-${curDiff}" style="cursor:default">${d.name}</span></div>
    <p class="sub">${def.blurb}</p>
    <div class="route"><div>${a.id}<small>${a.name}</small></div><div class="arr"></div><div>${b.id}<small>${b.name}</small></div></div>
    <div class="row"><label>Máy bay</label><div class="chips" id="planeChips"></div>
      <p class="note">${p.pros} <span style="color:${condColor(dmg)}">${condText(dmg)}.</span> ${repairHtml(p.id)}${grounded ? '<br><b class="neg">Hư quá nặng: phải sửa mới được bay.</b>' : ''}</p></div>
    <div class="row"><label>Mua dầu</label><div class="chips" id="fuelChips"></div>
      <p class="note">${fo.note} <b>${money(fuel * FUEL.price)}</b>${Math.abs(extraT) >= 0.05 ? `, máy bay ${extraT > 0 ? 'nặng thêm' : 'nhẹ bớt'} ${Math.abs(extraT).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tấn` : ''}. Dầu thừa được hoàn ${FUEL.refund * 100}% tiền.</p></div>
    <div class="facts">
      <div><small>Máy bay</small><b>${p.name}</b></div>
      <div><small>Hành khách</small><b>${paxFor(def, p)} người</b></div>
      <div><small>Quãng đường</small><b>${air ? Math.round(air.dist / 1000) + ' km (tiếp cận)' : dist.toFixed(0) + ' km'}</b></div>
      <div><small>Khởi hành</small><b>${fmtClock(TIMES[def.time].clock)} · ${TIMES[def.time].label}</b></div>
      <div><small>Đến dự kiến</small><b>${fmtClock(gameClock(def, sched))}</b></div>
      <div><small>Dầu mua</small><b>${fuel.toLocaleString('vi-VN')} kg</b></div>
      <div><small>Gió</small><b>${String(w.wind[0]).padStart(3, '0')}° / ${Math.round(w.wind[1] * d.wind)} kt${w.gust ? ' giật ' + Math.round((w.wind[1] + w.gust) * d.wind) : ''}</b></div>
      <div><small>Tầm nhìn</small><b>${w.fog ? w.fog + ' m (sương mù)' : (w.storms ? 'Có giông' : 'Tốt')}</b></div>
      <div><small>Đường băng đến</small><b>${rwNum(landHdg)} · ${b.len} m · cao ${Math.round(b.elev * UNITS.FT)} ft</b></div>
      <div><small>Bay bằng</small><b>${def.cruiseFt.toLocaleString('vi-VN')} ft</b></div>
      <div><small>Tốc độ hạ cánh</small><b>~${p.vref} kt (cánh tà FULL)</b></div>
      <div><small>Sự cố</small><b style="font-size:14px">${ev}</b></div>
    </div>
    <div class="cond">
      <div class="w"><h4>ĐIỀU KIỆN HOÀN THÀNH</h4><ul><li>Hạ cánh và dừng hẳn trên đường băng ${b.name}</li><li>Hành khách hài lòng ≥ ${def.minSat + d.minSat}%</li>${def.events.some((e) => e.type === 'medical') ? '<li>Có cấp cứu: hạ cánh ở sân gần nhất kịp giờ</li>' : ''}</ul></div>
      <div class="l"><h4>THẤT BẠI KHI</h4><ul><li>Rơi, va núi, chạm đất quá ${d.crashFpm} ft/phút</li><li>Hạ cánh khi chưa thả càng, trượt khỏi đường băng</li><li>Hạ nhầm sân bay (trừ khi khẩn cấp)</li><li>Khách bất mãn, trễ gấp 2,6 lần lịch</li></ul></div>
      <div class="s"><h4>3 SAO</h4><ul><li>★ Đến trước ${fmtClock(gameClock(def, sched))}</li><li>★ Khách hài lòng ≥ 80%</li><li>★ Chạm đất ≤ 300 ft/phút, không hư hại</li></ul></div>
    </div>
    ${air ? '' : COLD_ROW}`;
  const pc = $('planeChips');
  for (const id of Object.keys(PLANES)) if (save.planes[id]) chip(pc, PLANES[id].name, id === save.sel, () => { save.sel = id; writeSave(); showBrief(def); });
  chip(pc, '🔧 Xưởng bay', false, () => showHangar(() => showBrief(def)));
  const fc = $('fuelChips');
  for (const o of FUEL.options) chip(fc, o.name + (o.x === d.fuel ? ' (gợi ý)' : ''), o.x === fx, () => { fuelX = o.x; showBrief(def); });
  bindRepair($('briefBody'), () => showBrief(def));
  $('goBtn').disabled = grounded;
  if (!air) coldChips(def);
  $('status').textContent = '';
  show('brief');
}

// ---------- Bắt đầu chuyến bay ----------
function disposeScene(sc) {
  sc.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }
  });
}

let flightPlane = 'prop';
function startFlight(def, diffId) {
  curDef = def; curDiff = def.real ? 'ac' : diffId;
  if (scene) { disposeScene(scene); renderer.renderLists.dispose(); }
  scene = new THREE.Scene();
  flight = new Flight(def, curDiff, Number(params.get('seed')) || undefined, flightPlan());
  flightPlane = save.sel;
  const T = TIMES[def.time];
  renderer.toneMappingExposure = T.night ? 1.0 : 0.95;
  world = new World(scene, flight, T, quality);
  plane = buildAirliner(flight.spec.model);
  scene.add(plane.group);
  plane.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const ground = !(def.start && def.start.air);
  sys = new Systems(flight.sim, { cold: ground && state.cold, jet: flight.spec.model.jet });
  if (cockpit) cockpit.dispose();
  cockpit = new Cockpit(flight.spec, sys, flight, { key: (k) => { if (KEY_ONCE[k]) KEY_ONCE[k](); }, ctl, state, sound }, !!T.night);
  state.auto = 0; state.autoT = 0; state.everRan = !sys.cold; state.warnList = [];
  if (sys.cold) { state.view = 'cockpit'; state.look.yaw = 0; state.look.pitch = 0; }
  Object.assign(ctl, { pitch: 0, roll: 0, yaw: 0, brake: false, reverse: false, spoiler: false });
  ctl.throttle = flight.sim.engines[0].n;
  ctl.gear = flight.sim.gearDown;
  ctl.flaps = Math.round(flight.sim.flap);
  state.t = 0; state.tscale = 1; state.calls = {}; state.resultShown = false; state.flyby = null; state.msgShown = 0;
  state.orbit.dist = flight.spec.model.len * 2.2;
  $('tbCode').textContent = def.code;
  $('tbRoute').textContent = def.real ? def.real.date : `${def.from} → ${def.to}`;
  document.body.classList.toggle('real', !!def.real);
  state.legSeen = 0; state.legHold = 0; $('leg').classList.remove('show');
  buildSeats(); buildActs();
  $('hud').classList.remove('hidden');
  $('msgs').innerHTML = '';
  state.running = true; state.paused = false;
  show(null);
  sound.init(); sound.resume();
  sound.chime();
  camSnap = true;
  window.__ct.flight = flight;
}

/** Bảng thao tác của chuyến có thật: lúc nào cũng đủ mọi nút, không gợi ý nút nào cần bấm. */
function buildActs() {
  const el = $('actBtns'); el.innerHTML = '';
  document.body.classList.toggle('acts', !touch);
  sys.onToggle = null;
  if (!flight.incident) return;
  for (const a of ACTIONS) {
    const b = document.createElement('button');
    b.dataset.act = a.id; b.onclick = () => doAct(a.id);
    el.appendChild(b);
  }
  // Công tắc trong buồng lái cũng làm được các việc này khi đang bay
  sys.onToggle = (id) => {
    if (flight.sim.onGround) return;
    if (id === 'apuStart') doAct('apu');
    const m = /^master(\d)$/.exec(id);
    if (m) doAct(sys.sw.master[m[1]] ? 'relight' : m[1] === '0' ? 'offL' : 'offR');
  };
}
function doAct(id) { if (state.running && !state.paused && state.legHold <= 0 && flight.act(id)) sound.chime(false); }
function updateActs(i) {
  if (!i) return;
  for (const b of $('actBtns').children) { const a = ACTIONS.find((x) => x.id === b.dataset.act), h = `<kbd>${a.key}</kbd>${a.name(i)}`; if (b._h !== h) { b._h = h; b.innerHTML = h; } b.classList.toggle('on', a.on(i)); }
  const st = i.status, h = st.map((x) => `<li>${x}</li>`).join(''), el = $('actStat');
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
  $('actStatBox').hidden = !st.length;
}

function buildSeats() {
  const el = $('seats'); el.innerHTML = '';
  for (let r = 0; r < 10; r++) for (let c = 0; c < 7; c++) {
    const i = document.createElement('i'); if (c === 3) i.className = 'gap'; el.appendChild(i);
  }
  state.seatMood = Array.from({ length: 70 }, () => Math.random());
}

// ---------- Điều khiển ----------
/** Sự cố trong chuyến có thật làm lái tự động không dùng được: báo và trả về true. */
function noAutopilot() {
  const i = flight.incident;
  if (!i || !(i.noAp || i.locked)) return false;
  flight.say(i.locked ? 'Bạn chưa với tới bảng điều khiển.' : 'Lái tự động không dùng được lúc này.', 'warn', 3);
  return true;
}
/** Chuyến có thật được tua nhanh cả khi lái tay, miễn là còn cao và máy bay đang ổn. */
const canWarp = () => { const s = flight.sim, i = flight.incident; if (i.soon) return false; if (!i.stage && s.ap.on) return s.flap < 0.1 && s.gear < 0.1; return !s.onGround && flight.aglFt > 5000 && !s.stall && Math.abs(s.bankDeg) < 40 && !flight.incident.locked && flight.incident.p.kind !== 'upset'; };
const KEY_ONCE = {
  g: () => {
    const s = flight.sim;
    if (s.onGround && ctl.gear) { flight.say('Đang trên đất: không thu càng được.', 'warn', 2); return; }
    ctl.gear = !ctl.gear;
    if (!s.hydraulic && !ctl.gear) { ctl.gear = true; flight.say('Mất thủy lực: không thu được càng.', 'warn', 3); }
  },
  c: () => {
    const max = flight.sim.maxFlap;
    if (ctl.flaps < max) ctl.flaps++;
    else if (flight.def.real && max < 4) flight.say(max ? `Chỉ thả cánh tà tới mức ${max}.` : 'Không có lực để thả cánh tà.', 'warn', 3);
    else if (!flight.sim.hydraulic) flight.say('Cánh tà kẹt ở 1 vì mất thủy lực.', 'warn', 3);
  },
  o: () => { if (flight.incident) document.body.classList.toggle('acts'); },
  x: () => { if (ctl.flaps > 0) ctl.flaps--; },
  b: () => { flight.setBelt(!flight.belt); sound.chime(false); },
  k: () => { if (flight.announce()) sound.chime(); },
  z: () => {
    const s = flight.sim;
    if (noAutopilot()) return;
    if (s.ap.on) { s.setAutopilot(false); flight.say('Lái tự động: TẮT', 'info', 2); sound.warn(); state.tscale = 1; }
    else if (flight.incident && flight.incident.departing) { if (flight.climbAp()) flight.say(`Lái tự động: BẬT, leo tới ${flight.def.climb.alt.toLocaleString('vi-VN')} ft theo đường bay`, 'good', 3); else flight.say('Chỉ bật lái tự động khi đang bay.', 'warn', 2); }
    else if (s.setAutopilot(true)) flight.say(`Lái tự động: BẬT · giữ ${Math.round(s.ap.alt * UNITS.FT)} ft, hướng ${Math.round(s.hdgDeg)}°, ${s.ap.ias} kt`, 'good', 3);
    else flight.say('Chỉ bật lái tự động khi đang bay.', 'warn', 2);
  },
  j: () => {
    if (flight.incident && flight.incident.departing) { if (!flight.sim.ap.on) KEY_ONCE.z(); return; } // chưa tới lúc quay về hạ cánh
    const s = flight.sim; const e = flight.ils.point(15000);
    const brg = Math.atan2(e[0] - s.pos[0], -(e[2] - s.pos[2]));
    if (noAutopilot() || (!s.ap.on && !s.setAutopilot(true))) return;
    s.ap.hdg = brg;
    flight.say(`Lái tự động bay thẳng tới điểm tiếp cận: hướng ${Math.round(((brg / DEG) + 360) % 360)}°`, 'good', 3);
  },
  ',': () => { flight.sim.ap.hdg -= 5 * DEG; }, '.': () => { flight.sim.ap.hdg += 5 * DEG; },
  '[': () => { flight.sim.ap.alt = Math.max(300, flight.sim.ap.alt - 500 / UNITS.FT); }, ']': () => { flight.sim.ap.alt += 500 / UNITS.FT; },
  '-': () => { flight.sim.ap.ias -= 5; }, '=': () => { flight.sim.ap.ias += 5; },
  n: () => {
    const s = flight.sim;
    if (flight.def.real ? !canWarp() : !s.ap.on) { flight.say(flight.def.real ? (flight.incident.departing ? 'Thu càng, thu cánh tà và bật lái tự động (Z) rồi mới tua nhanh được.' : 'Lúc này không tua nhanh được: phải bay êm, trên 5.000 ft.') : 'Tua nhanh chỉ dùng khi bật lái tự động (Z).', 'warn', 3); return; }
    state.tscale = state.tscale >= (flight.def.real ? REAL_RULES.warp : 4) ? 1 : state.tscale * 2;
  },
  v: () => { const order = ['chase', 'cockpit', 'flyby', 'orbit']; state.view = order[(order.indexOf(state.view) + 1) % order.length]; setPref('view', state.view); state.look.yaw = 0; state.look.pitch = 0; camSnap = true; state.flyby = null; },
  l: () => { ctl.spoiler = !ctl.spoiler; flight.say(ctl.spoiler ? 'Phanh khí (spoiler): BẬT' : 'Phanh khí: THU', 'info', 2); },
  m: () => { state.ndBig = !state.ndBig; $('nd').classList.toggle('big', state.ndBig); },
  h: () => { state.hud = !state.hud; document.body.classList.toggle('hidehud', !state.hud); },
  u: () => {
    if (!sys.cold || !sys.nextStep) return;
    state.auto = 1; state.autoT = 0;
    flight.say('Cơ phó tự làm các bước khởi động…', 'info', 3);
  },
  p: () => togglePause(), escape: () => togglePause(),
};
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (!state.running) return;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (keys.has(k)) return;
  keys.add(k);
  if (state.paused && k !== 'p' && k !== 'escape') return;
  if (KEY_ONCE[k]) KEY_ONCE[k]();
  const act = flight.incident && ACTIONS.find((a) => a.key === k);
  if (act) doAct(act.id);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
// Chuột / chạm: trong buồng lái bấm được nút, kéo cần; chỗ trống thì kéo để nhìn quanh.
let drag = null, ckDrag = null, ckStick = null, hoverCtl = null;
const tip = $('ckTip');
function ckPick(e) {
  if (state.view !== 'cockpit' || !cockpit) return null;
  const r = renderer.domElement.getBoundingClientRect();
  return cockpit.pick(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}
function showTip(h, e) {
  hoverCtl = h;
  renderer.domElement.style.cursor = h ? (h.c.drag || h.c.stick ? 'grab' : 'pointer') : '';
  if (!h || touch) { tip.classList.remove('show'); return; }
  tip.textContent = h.c.label ? h.c.label() : h.c.id;
  tip.style.left = Math.min(innerWidth - 340, e.clientX + 16) + 'px'; tip.style.top = (e.clientY + 18) + 'px';
  tip.classList.add('show');
}
addEventListener('wheel', (e) => {
  if (!state.running || state.paused) return;
  const d = -Math.sign(e.deltaY);
  if (hoverCtl && hoverCtl.c.wheel && state.view === 'cockpit') { hoverCtl.c.wheel(d); showTip(hoverCtl, e); return; }
  if (state.view === 'orbit') state.orbit.dist = Math.max(15, Math.min(900, state.orbit.dist * (1 - d * 0.1)));
  else ctl.throttle = Math.max(0, Math.min(1, ctl.throttle + d * 0.05));
}, { passive: true });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!state.running || state.paused) return;
  const h = ckPick(e);
  if (h) {
    sound.resume();
    renderer.domElement.setPointerCapture(e.pointerId);
    if (h.c.stick) { ckStick = { x: 0, y: 0, x0: e.clientX, y0: e.clientY }; ckDrag = { h, stick: true }; }
    else if (h.c.drag) ckDrag = { h, x: e.clientX, y: e.clientY, moved: 0, button: e.button };
    else if (h.c.click) { h.c.click(e, h.p); showTip(h, e); }
    return;
  }
  if (!touch || state.view === 'cockpit') drag = { x: e.clientX, y: e.clientY };
});
addEventListener('pointerup', (e) => {
  if (ckDrag) {
    const d = ckDrag; ckDrag = null;
    if (d.stick) ckStick = null;
    else if (d.moved < 4 && d.h.c.click) d.h.c.click(e, d.h.p);
  }
  drag = null;
});
renderer.domElement.addEventListener('dblclick', (e) => { if (state.view === 'cockpit' && !ckPick(e)) { state.look.yaw = 0; state.look.pitch = 0; } });
addEventListener('pointermove', (e) => {
  if (ckDrag) {
    if (ckDrag.stick) {
      ckStick.x = Math.max(-1, Math.min(1, (e.clientX - ckStick.x0) / 90));
      ckStick.y = Math.max(-1, Math.min(1, (e.clientY - ckStick.y0) / 90));
    } else {
      const dx = e.clientX - ckDrag.x, dy = e.clientY - ckDrag.y;
      ckDrag.x = e.clientX; ckDrag.y = e.clientY; ckDrag.moved += Math.abs(dx) + Math.abs(dy);
      if (ckDrag.moved >= 4) ckDrag.h.c.drag(dx, dy);
      showTip(ckDrag.h, e);
    }
    return;
  }
  if (!drag) { if (state.running && !touch) showTip(ckPick(e), e); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
  if (state.view === 'orbit' || state.view === 'chase') { state.orbit.yaw -= dx * 0.006; state.orbit.pitch = Math.max(-0.4, Math.min(1.3, state.orbit.pitch + dy * 0.005)); if (state.view === 'chase') state.view = 'orbit'; }
  else if (state.view === 'cockpit') { state.look.yaw = Math.max(-2.6, Math.min(2.6, state.look.yaw - dx * 0.005)); state.look.pitch = Math.max(-1.0, Math.min(1.35, state.look.pitch - dy * 0.005)); tip.classList.remove('show'); }
});

// Điều khiển cảm ứng
const touchCtl = { x: 0, y: 0, active: false, hold: new Set() };
(function setupTouch() {
  const st = $('stick'), knob = st.querySelector('i');
  const mv = (e) => {
    const r = st.getBoundingClientRect(), t = e.touches ? e.touches[0] : e;
    let x = (t.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    touchCtl.x = x; touchCtl.y = y; touchCtl.active = true;
    knob.style.transform = `translate(${x * 46}px,${y * 46}px)`;
  };
  const end = () => { touchCtl.x = touchCtl.y = 0; touchCtl.active = false; knob.style.transform = ''; };
  st.addEventListener('pointerdown', (e) => { st.setPointerCapture(e.pointerId); mv(e); });
  st.addEventListener('pointermove', (e) => { if (touchCtl.active) mv(e); });
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  const th = $('thrSlider');
  const tmv = (e) => { const r = th.getBoundingClientRect(); ctl.throttle = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); };
  th.addEventListener('pointerdown', (e) => { th.setPointerCapture(e.pointerId); tmv(e); });
  th.addEventListener('pointermove', (e) => { if (e.buttons || e.pressure) tmv(e); });
  for (const b of document.querySelectorAll('#tbtns button')) {
    const k = b.dataset.k;
    if (b.dataset.hold) {
      b.addEventListener('pointerdown', () => touchCtl.hold.add(k));
      b.addEventListener('pointerup', () => touchCtl.hold.delete(k)); b.addEventListener('pointerleave', () => touchCtl.hold.delete(k));
    } else b.addEventListener('click', () => { if (!state.running) return; if (k === 'p') togglePause(); else if (!state.paused && KEY_ONCE[k]) KEY_ONCE[k](); });
  }
})();

function readControls(dt) {
  const s = flight.sim;
  const k = (a, b) => (keys.has(a) || (b && keys.has(b)) ? 1 : 0);
  let pT = k('s', 'arrowdown') - k('w', 'arrowup');
  let rT = k('d', 'arrowright') - k('a', 'arrowleft');
  if (touchCtl.active) { pT = touchCtl.y; rT = touchCtl.x; }
  if (ckStick) { pT = ckStick.y; rT = ckStick.x; }
  if (flight.incident && flight.incident.locked) { pT = 0; rT = 0; }
  const ramp = (cur, tgt, up, down) => { const r = tgt === 0 ? down : up; return cur + Math.max(-r * dt, Math.min(r * dt, tgt - cur)); };
  ctl.pitch = ramp(ctl.pitch, pT, 2.2, 4);
  ctl.roll = ramp(ctl.roll, rT, 2.5, 5);
  ctl.yaw = ramp(ctl.yaw, k('e') - k('q'), 2, 3);
  if (s.ap.on && (Math.abs(pT) > 0.2 || Math.abs(rT) > 0.2)) {
    s.setAutopilot(false); state.tscale = 1;
    flight.say('Lái tự động ngắt vì bạn cầm lái.', 'warn', 3); sound.warn();
  }
  if (keys.has('r')) ctl.throttle = Math.min(1, ctl.throttle + dt * 0.5);
  if (keys.has('f')) ctl.throttle = Math.max(0, ctl.throttle - dt * 0.5);
  if (s.ap.on && s.ap.at) ctl.throttle = s.ap.thr;
  if (keys.has('f') || keys.has('r')) cockpit.reverse = false;
  ctl.reverse = s.onGround && ctl.throttle < 0.05 && (keys.has('f') || touchCtl.hold.has('rev') || cockpit.reverse);
  ctl.brake = keys.has(' ') || touchCtl.hold.has(' ') || (sys.sw.park && s.onGround);
  $('thrSlider').querySelector('i').style.height = (ctl.throttle * 100) + '%';
}

function togglePause() {
  if (!state.running || flight.result) return;
  state.paused = !state.paused;
  show(state.paused ? 'pause' : null);
  if (window.speechSynthesis) speechSynthesis.cancel();
}

// ---------- Máy quay ----------
let camSnap = true;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
function planeQuat(s, out) { tmpE.set(s.theta, -s.psi, -s.phi, 'YXZ'); return out.setFromEuler(tmpE); }
function updateCamera(dt) {
  const s = flight.sim, L = flight.spec.model.len;
  const p = new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]);
  const q = planeQuat(s, tmpQ);
  document.body.classList.toggle('inside', state.view === 'cockpit');
  plane.group.visible = state.view !== 'cockpit';
  camera.near = state.view === 'cockpit' ? 0.3 : 1.5;
  let fov = 60;
  if (state.view === 'cockpit') {
    const off = plane.cockpit.clone().add(cockpit.eye).applyQuaternion(q);
    camera.position.copy(p).add(off);
    const lq = new THREE.Quaternion().setFromEuler(new THREE.Euler(state.look.pitch - 0.2, state.look.yaw, 0, 'YXZ'));
    camera.quaternion.copy(q).multiply(lq);
    fov = 64;
  } else if (state.view === 'flyby') {
    if (!state.flyby || p.distanceTo(state.flyby) > L * 30) {
      const fw = new THREE.Vector3(Math.sin(s.track), 0, -Math.cos(s.track));
      const side = new THREE.Vector3(fw.z, 0, -fw.x);
      state.flyby = p.clone().addScaledVector(fw, L * 14 + s.gs * 4).addScaledVector(side, L * 1.6);
      state.flyby.y = Math.max(state.flyby.y + L * 0.3, flight.env.ground(state.flyby.x, state.flyby.z).h + 4);
    }
    camera.position.copy(state.flyby);
    camera.lookAt(p.x, p.y + plane.gearH, p.z);
    fov = Math.max(12, Math.min(60, 2 * Math.atan((L * 1.6) / camera.position.distanceTo(p)) / DEG));
  } else {
    const o = state.orbit;
    const yaw = state.view === 'chase' ? -s.psi : -s.psi + o.yaw;
    const pitch = state.view === 'chase' ? 0.2 : o.pitch;
    const dist = state.view === 'chase' ? L * 1.3 + 10 : o.dist;
    tmpV.set(Math.sin(-yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(-yaw) * Math.cos(pitch)).multiplyScalar(dist);
    // sin(-yaw) với yaw=-psi: sau đuôi là ngược hướng mũi
    tmpV.x = -Math.sin(-yaw) * Math.cos(pitch) * dist * -1;
    const back = new THREE.Vector3(-Math.sin(s.psi + (state.view === 'chase' ? 0 : o.yaw)), 0, Math.cos(s.psi + (state.view === 'chase' ? 0 : o.yaw)));
    const target = p.clone().addScaledVector(back, dist * Math.cos(pitch));
    target.y += dist * Math.sin(pitch) + plane.gearH;
    const gnd = flight.env.ground(target.x, target.z).h + 3;
    if (target.y < gnd) target.y = gnd;
    const k = camSnap ? 1 : 1 - Math.exp(-dt * (state.view === 'chase' ? 5 : 12));
    camPos.lerp(target, k);
    const look = p.clone(); look.y += plane.gearH + L * 0.08;
    if (state.view === 'chase') look.add(new THREE.Vector3(Math.sin(s.track), 0, -Math.cos(s.track)).multiplyScalar(L * 1.2));
    camLook.lerp(look, camSnap ? 1 : 1 - Math.exp(-dt * 14));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    if (state.view === 'chase') { camera.rotateZ(-s.phi * 0.25); }
  }
  camSnap = false;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  // Rung máy quay khi xóc
  const sh = s.turb * 0.002 * (state.view === 'cockpit' ? 3 : 1);
  if (sh > 0) { camera.rotateX((Math.random() - 0.5) * sh); camera.rotateY((Math.random() - 0.5) * sh); }
}

// ---------- Giao diện khi bay ----------
const pfdG = $('pfd').getContext('2d'), ndG = $('nd').getContext('2d');
function warnings() {
  const s = flight.sim, f = flight, out = [];
  if (sys.sw.park && s.onGround && ctl.throttle > 0.3) out.push(['PHANH ĐỖ ĐANG KÉO', 'amber']);
  if (s.onGround && !s.landed) return out;
  if (f.incident && s.fuel <= 0 && !s.onGround) out.push(['TẮT CẢ HAI ĐỘNG CƠ', 'red']);
  if (!s.onGround && sys.eng.every((e) => e.state !== 'run')) out.push(['TẮT CẢ HAI ĐỘNG CƠ!', 'red']);
  const agl = f.aglFt;
  if (s.stall || (!s.onGround && s.ias < s.stallKt() * 1.03)) { out.push(['THẤT TỐC', 'red']); sound.say('Stall', 'stall', 1.5); }
  else if (s.opts.ditch && f.incident.stage) { /* đang đáp xuống nước: không báo địa hình */ }
  else if (!s.onGround && agl < 1500 && s.vs < -3 && agl / (-s.fpm / 60) < 18 && (s.gear < 0.9 || !f.ils.dev(s.pos).ok || Math.abs(f.ils.dev(s.pos).gs) > 1.2)) { out.push(['KÉO LÊN! ĐỊA HÌNH', 'red']); sound.say('Terrain, pull up', 'pull', 2); }
  else if (!s.onGround && agl < 1500 && s.fpm < -1900) { out.push(['TỐC ĐỘ HẠ QUÁ NHANH', 'amber']); sound.say('Sink rate', 'sink', 3); }
  if (!s.onGround && agl < 700 && s.gear < 0.9 && s.vs < 0 && !s.opts.ditch) { out.push(['CÀNG CHƯA THẢ', 'red']); sound.say('Too low, gear', 'gear', 3); }
  const vfe = f.spec.vfe[Math.round(s.flap)] || 999;
  if (s.ias > Math.min(f.spec.vmo, s.flap > 0.5 ? vfe : 999) + 3) { out.push(['VƯỢT TỐC', 'red']); sound.say('Overspeed', 'ovs', 3); }
  if (Math.abs(s.bankDeg) > 45) { out.push(['NGHIÊNG QUÁ NHIỀU', 'amber']); sound.say('Bank angle', 'bank', 3); }
  if (!f.incident && s.fuel / s.fuel0 < 0.12) out.push([s.fuel <= 0 ? 'HẾT NHIÊN LIỆU' : 'SẮP HẾT DẦU', 'amber']);
  const dead = s.engines.map((e, i) => (e.failed ? i + 1 : 0)).filter(Boolean);
  if (dead.length && dead.length < s.engines.length && s.fuel > 0) out.push([`ĐỘNG CƠ ${dead.join(', ')} HỎNG`, 'amber']);
  if (f.incident) out.push(...f.incident.warnings);
  if (!s.hydraulic && !(f.incident && f.incident.rat)) out.push(['MẤT THỦY LỰC', 'amber']);
  if (s.turb > 0.35 && !f.belt) out.push([f.incident ? 'XÓC MẠNH' : 'XÓC MẠNH! BẬT ĐÈN THẮT DÂY (B)', 'amber']);
  if (f.emergency === 'medical' && !s.landed) {
    const left = Math.max(0, f.medicalDeadline - f.t);
    out.push([`CẤP CỨU: còn ${Math.ceil(left * CLOCK_SPEED / 60)} phút để hạ cánh`, 'amber']);
  }
  return out;
}

function callouts() {
  const s = flight.sim, c = state.calls, agl = flight.aglFt, spec = flight.spec;
  if (s.onGround && !s.landed) {
    if (s.ias > spec.vr - 6 && !c.v1) { c.v1 = 1; sound.say('V one'); }
    if (s.ias > spec.vr && !c.rot) { c.rot = 1; sound.say('Rotate'); }
    return;
  }
  if (!s.onGround && agl > 1200) { c.armed = 1; }
  if (!c.armed || s.onGround) return;
  for (const [h, txt] of [[1000, 'One thousand'], [500, 'Five hundred'], [100, 'One hundred'], [50, 'Fifty'], [40, 'Forty'], [30, 'Thirty'], [20, 'Twenty'], [10, 'Ten']]) {
    if (agl < h && s.vs < 0 && !c['a' + h]) { c['a' + h] = 1; sound.say(txt, 'alt' + h, 0); if (h === 20 && ctl.throttle > 0.15) setTimeout(() => sound.say('Retard', 'ret', 0), 450); }
  }
}

function hintText() {
  const f = flight, s = f.sim, sp = f.spec;
  if (sys.cold && s.onGround && !s.landed && f.phase === 'ground' && sys.nextStep) {
    const st = sys.nextStep, i = CHECKLIST.indexOf(st);
    const look = state.view === 'cockpit' ? 'Nút cần bấm có <b>vòng vàng</b>.' : 'Bấm <b>V</b> vào buồng lái để thấy nút.';
    return `Khởi động ${i + 1}/${CHECKLIST.length}: <b>${st.text}</b><br><small>${look} Phím <b>U</b>: cơ phó làm giúp.</small>`;
  }
  if (f.incident) return '';
  if (!(f.def.tutorial || f.diff.id === 'de')) return '';
  const ph = f.phase;
  if (ph === 'ground') {
    if (ctl.throttle < 0.95) return 'Giữ <b>R</b> (hoặc lăn chuột lên) để đẩy ga tối đa.';
    if (s.ias < sp.vr - 8) return `Đang tăng tốc trên đường băng… tới <b>${sp.vr} kt</b> thì kéo <b>S</b>.`;
    return 'Kéo <b>S</b> nhẹ để ngóc mũi lên khoảng 8°!';
  }
  if (ph === 'landed') return s.stopped ? '' : 'Đã chạm đất! Phanh tự động đang hãm. Giữ <b>F</b> để đảo chiều lực đẩy, <b>Space</b> để phanh mạnh.';
  if (f.aglFt < 60 && s.vs < 0 && f.distDest < 6000) return 'Sắp chạm đất: giảm ga về 0 (giữ <b>F</b>) và kéo nhẹ <b>S</b> để chạm êm.';
  if (ph === 'climb') {
    if (s.gear > 0.5 && f.aglFt > 150) return 'Bấm <b>G</b> để thu càng.';
    if (ctl.flaps > 0 && s.ias > (sp.vfe[1] - 30)) return 'Bấm <b>X</b> thu cánh tà về 0 trước khi bay quá nhanh.';
    return `Leo lên khoảng <b>${f.def.cruiseFt.toLocaleString('vi-VN')} ft</b>: mũi 5–8°, đừng nghiêng quá 30° kẻo khách chóng mặt.`;
  }
  if (ph === 'cruise') {
    if (f.belt && f.quiet) return 'Trời êm: bấm <b>B</b> tắt đèn thắt dây để tiếp viên phục vụ (khách vui hơn).';
    if (!s.ap.on) return 'Bấm <b>Z</b> bật lái tự động, rồi <b>J</b> để bay thẳng tới chấm xanh (điểm tiếp cận) trên bản đồ.';
    return 'Lái tự động đang bay. Bấm <b>N</b> để tua nhanh, <b>[</b> <b>]</b> để chỉnh độ cao.';
  }
  if (ph === 'approach') {
    if (!f.belt) return 'Bấm <b>B</b> bật đèn thắt dây trước khi hạ cánh!';
    const dev = f.ils.dev(s.pos);
    if (!dev.ok || dev.dist > 16500) return 'Bay về chấm xanh trên bản đồ, hạ dần xuống khoảng <b>3.000 ft</b> rồi chui vào các vòng dẫn đường.';
    if (ctl.flaps < 3 && dev.dist < 12000) return `Bấm <b>C</b> thả cánh tà dần tới FULL, giảm tốc về khoảng <b>${sp.vref + 10} kt</b>.`;
    if (s.gear < 0.5 && dev.dist < 9000) return 'Bấm <b>G</b> thả càng!';
    if (s.ap.on && dev.dist < 9000) return 'Bấm <b>Z</b> tắt lái tự động và tự hạ cánh theo vòng vàng.';
    return `Chui qua vòng vàng, giữ khoảng <b>${sp.vref} kt</b>. Đèn PAPI bên trái: 2 trắng 2 đỏ là đúng dốc.`;
  }
  return '';
}

/** Lớp phủ của chuyến có thật: kính mờ vì tro, mắt tối dần vì thiếu oxy, ánh sáng lạ quanh kính, mất điện. */
function updateRealFx(i) {
  const inside = state.view === 'cockpit';
  $('haze').style.opacity = i && !inside ? i.haze * (world.night ? 0.25 : 0.45) : 0;
  $('elmo').style.opacity = i && inside ? i.elmo * (0.55 + 0.45 * Math.sin(state.t * 23) * Math.sin(state.t * 7)) : 0;
  $('dim').style.opacity = i ? Math.min(0.96, (1 - i.o2) * 1.15) : 0;
  $('nd').style.visibility = i && i.dark ? 'hidden' : '';
}

function satFace(v) { return v >= 85 ? '😄' : v >= 70 ? '🙂' : v >= 55 ? '😐' : v >= 40 ? '😟' : v >= 25 ? '😠' : '🤬'; }
let hudT = 0;
function updateHUD(dt) {
  const f = flight, s = f.sim, def = f.def;
  drawPFD(pfdG, 380, 270, f);
  drawND(ndG, 250, 250, f, state.ndBig ? 30000 : f.distDest < 14000 ? 8000 : def.real ? Math.max(18000, f.distDest * 1.25) : 18000);
  updateRealFx(f.incident); updateActs(f.incident);
  hudT += dt;
  if (hudT < 0.15) return;
  hudT = 0;
  $('tbClockBox').hidden = !!def.real && f.realClock == null;
  $('tbClock').textContent = fmtClock(def.real ? f.realClock || 0 : gameClock(def, f.t));
  $('tbEta').textContent = fmtClock(gameClock(def, f.sched));
  const late = f.late;
  const lateEl = $('tbLate');
  if (f.emergency === 'medical') { lateEl.textContent = 'Cấp cứu'; lateEl.className = 'bad'; }
  else if (late > 0) { lateEl.textContent = 'Trễ ' + Math.ceil(late * CLOCK_SPEED / 60) + ' phút'; lateEl.className = 'bad'; }
  else { lateEl.textContent = 'Còn ' + Math.floor(-late * CLOCK_SPEED / 60) + ' phút'; lateEl.className = 'ok'; }
  const sat = f.sat;
  $('tbFace').textContent = satFace(sat);
  const si = $('tbSat'); si.style.width = sat + '%'; si.style.background = sat >= 80 ? '#4dff7c' : sat >= f.minSat ? '#ffd54a' : '#ff4d3d';
  $('tbMin').style.left = f.minSat + '%';
  $('tbSatN').textContent = Math.round(sat) + '%';
  const fr = s.fuel / s.fuel0;
  const fi = $('tbFuel'); fi.style.width = (fr * 100) + '%'; fi.style.background = fr < 0.15 ? '#ff4d3d' : fr < 0.3 ? '#ffd54a' : '#4fc3ff';
  if (def.noGauge) fi.style.width = '0';
  $('tbFuelN').textContent = def.noGauge ? 'đồng hồ hỏng' : Math.round(s.fuel).toLocaleString('vi-VN') + ' kg';
  const hi = $('tbHull'); hi.style.width = (100 - s.damage) + '%'; hi.style.background = s.damage > 50 ? '#ff4d3d' : s.damage > 15 ? '#ffd54a' : '#4dff7c';
  $('belt').classList.toggle('on', f.belt);
  // Ghế khách đổi màu theo tâm trạng
  const seats = $('seats').children; let k = 0;
  for (const el of seats) {
    if (el.className === 'gap') continue;
    const m = sat + (state.seatMood[k++] - 0.5) * 30 - (s.turb > 0.3 && !f.belt ? 25 : 0);
    el.style.background = m >= 75 ? '#4dff7c' : m >= 55 ? '#c8f04a' : m >= 40 ? '#ffd54a' : m >= 25 ? '#ff8a3d' : '#ff3d3d';
  }
  // Thông báo
  const box = $('msgs');
  while (state.msgShown < f.msgs.length) {
    const m = f.msgs[state.msgShown++];
    const el = document.createElement('div'); el.className = m.kind; el.textContent = m.text;
    box.prepend(el);
    setTimeout(() => el.remove(), m.dur * 1000);
    if (m.kind === 'bad') sound.warn();
    while (box.children.length > 4) box.lastChild.remove();
  }
  const w = warnings();
  state.warnList = w;
  $('warn').innerHTML = w.map(([t, c]) => `<div class="${c === 'amber' ? 'amber' : ''}">${t}</div>`).join('');
  const h = hintText();
  const he = $('hint'); he.innerHTML = h; he.classList.toggle('show', !!h);
  if (def.real) { if (state.tscale > 1 && (!canWarp() || (f.incident.stage !== state.warpStage))) state.tscale = 1; state.warpStage = f.incident.stage; } else if (state.tscale > 1 && (!s.ap.on || w.length || f.phase === 'approach' || s.turb > 0.3)) state.tscale = 1;
  $('tscale').textContent = state.tscale > 1 ? '▶▶ ×' + state.tscale : '';
}

// ---------- Kết quả ----------
function showResult() {
  const r = flight.result, def = flight.def;
  $('nextBtn').textContent = 'Chuyến tiếp theo';
  if (def.real) { showRealResult(r, def); return; }
  state.resultShown = true;
  if (r.ok) {
    save.done[def.id] = true;
    save.best[def.id] = save.best[def.id] || {};
    save.best[def.id][curDiff] = Math.max(save.best[def.id][curDiff] || 0, r.nStars);
  }
  settle(save, flightPlane, r);
  writeSave();
  const m = r.money;
  const row = (l, v) => `<span>${l}</span><span class="${v < 0 ? 'neg' : 'pos'}">${money(v)}</span>`;
  const mm = (t) => Math.round(t * CLOCK_SPEED / 60);
  const starL = [
    [r.stars[0], r.emergency ? 'Xử lý sự cố gọn gàng' + (r.emergency === 'medical' ? ', kịp giờ cấp cứu' : '') : `Đúng giờ (bay ${mm(r.time)} / ${mm(r.sched)} phút)`],
    [r.stars[1], `Khách hài lòng ${r.sat}% (cần 80%)`],
    [r.stars[2], r.fpm != null ? `Chạm đất ${r.fpm} ft/phút — ${r.grade}${r.damage ? ', hư hại ' + Math.ceil(r.damage) + '%' : ''}` : 'Chạm đất êm'],
  ];
  const next = FLIGHTS.find((x) => x.id === def.id + 1);
  $('resultBody').innerHTML = `<div class="res">
    <h2 class="${r.ok ? 'ok' : 'fail'}">${r.ok ? 'CHUYẾN BAY HOÀN THÀNH' : 'CHUYẾN BAY THẤT BẠI'}</h2>
    <div class="why">${r.reason}</div>
    <div class="bigstars">${r.stars.map((x) => (x ? '★' : '<i>★</i>')).join('')}</div>
    <div class="starl">${starL.map(([ok, t]) => `<span>${ok ? '✅' : '▫️'}</span><span>${t}</span>`).join('')}</div>
    ${r.injuries ? `<p class="neg">${r.injuries} hành khách bị thương vì không thắt dây khi xóc.</p>` : ''}
    <div class="money">${row('Doanh thu vé', m.revenue)}${m.bonus ? row('Thưởng đúng giờ', m.bonus) : ''}${m.lateFine ? row('Bồi thường trễ giờ', -m.lateFine) : ''}${row('Mua dầu', -m.fuelCost)}${m.fuelBack >= 1 ? row('Hoàn tiền dầu thừa', m.fuelBack) : ''}${m.injury ? row('Bồi thường khách bị thương', -m.injury) : ''}
      <span class="tot">Lợi nhuận</span><span class="tot ${m.profit < 0 ? 'neg' : 'pos'}">${money(m.profit)}</span>
      <span>Tiền của hãng</span><span class="${save.money < 0 ? 'neg' : ''}">${money(save.money)}</span></div>
    <p class="note" id="resFix"></p>
  </div>`;
  drawResultRepair();
  const nb = $('nextBtn');
  const nextLock = next ? lockReason(next) : 'Hết chuyến';
  nb.style.display = next && !nextLock ? '' : 'none';
  nb.onclick = () => showBrief(next);
  if (next && nextLock && r.ok) $('resultBody').insertAdjacentHTML('beforeend', `<p class="note">Chuyến tiếp theo: 🔒 ${nextLock}</p>`);
  setTimeout(() => show('result'), r.ok ? 1800 : 1400);
}

/** Kết quả chuyến có thật, kèm chuyện đã xảy ra ngoài đời và nguồn. */
function showRealResult(r, def) {
  state.resultShown = true;
  const best = (save.best[def.id] || {}).ac || 0, gain = settleReal(save, r, best), R = def.real;
  if (r.ok) { save.done[def.id] = true; save.best[def.id] = { ac: Math.max(best, r.nStars) }; }
  writeSave();
  $('resultBody').innerHTML = `<div class="res">
    <h2 class="${r.ok ? 'ok' : 'fail'}">${r.ok ? 'HOÀN THÀNH' : 'CHƯA THÀNH CÔNG'}</h2>
    <div class="why">${r.reason}</div>
    <div class="bigstars">${r.stars.map((x) => (x ? '★' : '<i>★</i>')).join('')}</div>
    <div class="starl">${r.starText.map((t, i) => `<span>${r.stars[i] ? '✅' : '▫️'}</span><span>${t}</span>`).join('')}</div>
    <div class="truth"><h4>NGOÀI ĐỜI · ${R.date} · ${fateText(R)}</h4><p>${R.after}</p><p class="src">${srcHtml(R)}</p></div>
    <p class="note">${gain ? `Phụ cấp huấn luyện: <b>${money(gain)}</b>.` : r.ok ? 'Phụ cấp chỉ trả cho số sao cao hơn lần trước.' : 'Bay lại không mất tiền.'} Tiền của hãng: ${money(save.money)}.</p>
  </div>`;
  const next = REAL_FLIGHTS[REAL_FLIGHTS.indexOf(def) + 1], nb = $('nextBtn');
  nb.style.display = next ? '' : 'none';
  nb.textContent = 'Chuyến có thật tiếp theo';
  nb.onclick = () => { leaveFlight(); showBrief(next); };
  setTimeout(() => show('result'), r.ok ? 1800 : 1400);
}

/** Dòng tiền sửa ở bảng kết quả: hư hại đang chờ sửa của máy bay vừa bay. */
function drawResultRepair() {
  const id = flightPlane, dmg = save.planes[id].damage;
  $('resFix').innerHTML = dmg > 0
    ? `${PLANES[id].name} đang hư hại <b style="color:${condColor(dmg)}">${Math.ceil(dmg)}%</b>${isGrounded(save, id) ? ', phải sửa mới được bay' : ''}. ${repairHtml(id)}`
    : `${PLANES[id].name} không hư hại gì. Còn ${money(save.money)}.`;
  bindRepair($('resFix'), drawResultRepair);
}

/** Bỏ chuyến đang bay: đã rời đất thì vẫn tính tiền dầu và hư hại. */
function abandonFlight() {
  const r = flight && flight.abandon();
  if (r) { settle(save, flightPlane, r); writeSave(); }
}
/** Bay lại ngay, hoặc về tóm tắt chuyến nếu máy bay phải sửa trước. */
function flyAgain() {
  if (curDef.real || !isGrounded(save, save.sel)) { startFlight(curDef, curDiff); return; }
  leaveFlight(); showBrief(curDef);
}
function leaveFlight() { state.running = false; $('leg').classList.remove('show'); updateRealFx(null); $('hud').classList.add('hidden'); }

// ---------- Vòng lặp ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!window.__ctManual) step(dt);
  if (!window.__ctManual) requestAnimationFrame(frame);
}
function step(dt) {
  if (!state.running) return;
  // Chuyển chặng: màn đen có chữ, mô phỏng đứng yên cho tới khi mở lại
  if (flight.leg !== state.legSeen) {
    const L = flight.def.legs[flight.leg - 1];
    state.legSeen = flight.leg; state.legHold = 3; state.tscale = 1; camSnap = true;
    $('leg').innerHTML = `<b>${L.title}</b><span>${L.text}</span>`; $('leg').classList.add('show');
    state.flyby = null;
  }
  if (state.legHold > 0 && !state.paused) { state.legHold -= dt; if (state.legHold <= 0) $('leg').classList.remove('show'); }
  else if (!state.paused && !flight.result) {
    readControls(dt);
    flight.update(dt * state.tscale, ctl);
    sys.update(dt * state.tscale);
    for (const [t, k] of sys.msgs.splice(0)) flight.say(t, k, 3.5);
    if (!state.everRan) {
      if (sys.allRunning) state.everRan = true;
      else if (flight.sim.onGround) flight.holdClock(dt * state.tscale);
    }
    if (state.auto) {
      state.autoT -= dt;
      if (state.autoT <= 0) { const r = sys.autoStep(); state.autoT = r === 'wait' ? 0.4 : 0.75; if (r) sound.click(); if (r === null) state.auto = 0; }
    }
    state.t += dt;
    callouts();
    for (const e of flight.flashes) sound.thunder(e.hit);
  }
  if (flight.result && !state.resultShown) {
    if (flight.sim.crashed) sound.crash();
    showResult();
  }
  render(dt);
}
function render(dt) {
  if (!scene) return;
  const s = flight.sim;
  plane.group.position.set(s.pos[0], s.pos[1], s.pos[2]);
  planeQuat(s, plane.group.quaternion);
  plane.update(s, dt, world.night, sys);
  if (flight.incident) plane.setRoofOpen(!!flight.incident.roofOpen);
  updateCamera(dt);
  world.update(dt, camera, state.t);
  renderer.render(scene, camera);
  if (state.view === 'cockpit') {
    const q = planeQuat(s, new THREE.Quaternion());
    const wl = state.warnList;
    cockpit.update(dt, {
      t: state.t, haze: flight.incident ? flight.incident.haze : 0, dark: !!(flight.incident && flight.incident.dark), night: world.night, light: world.T.light ?? 1, rain: world.rain.visible,
      sunLocal: world.sunDir.clone().applyQuaternion(q.clone().invert()),
      warnList: wl, warnRed: wl.some((x) => x[1] === 'red'), warnAmber: wl.some((x) => x[1] === 'amber'), warnKey: wl.map((x) => x[0]).join('|'),
    });
    cockpit.render(renderer, camera, q);
  }
  updateHUD(dt);
  sound.update(s, flight.spec.model.jet, world.rain.visible, state.view === 'cockpit', !!(flight.incident && flight.incident.openAir));
}

// ---------- Nút ----------
$('goBtn').onclick = () => { $('status').textContent = 'Đang chuẩn bị máy bay…'; $('goBtn').disabled = true; setTimeout(() => { $('goBtn').disabled = false; startFlight(curDef, curDiff); }, 30); };
$('briefBack').onclick = () => { renderMenu(); show('menu'); };
$('resumeBtn').onclick = () => togglePause();
$('restartBtn').onclick = () => { abandonFlight(); flyAgain(); };
$('quitBtn').onclick = () => { abandonFlight(); leaveFlight(); renderMenu(); show('menu'); };
$('retryBtn').onclick = () => flyAgain();
$('resHangarBtn').onclick = () => { leaveFlight(); showHangar(() => { renderMenu(); show('menu'); }); };
$('listBtn').onclick = () => { leaveFlight(); renderMenu(); show('menu'); };

const findFlight = (id) => [...FLIGHTS, ...REAL_FLIGHTS].find((x) => x.id === id);
// Móc kiểm thử: __ctManual = true dừng vòng lặp; gọi __ct.step(dt) và __ct.render().
window.__ct = { state, ctl, keys, KEY_ONCE, get sys() { return sys; }, get cockpit() { return cockpit; }, start: (id, d) => startFlight(findFlight(id), d || curDiff), step: (dt) => step(dt), render: () => render(0.016), get flight() { return flight; }, set flight(v) { /* chỉ đọc */ } };

// Dựng lưới địa hình trước (vài trăm ms) rồi mở menu
setTimeout(() => {
  getGrid();
  $('loading').classList.add('gone');
  renderMenu();
  const f = Number(params.get('f'));
  if (params.get('d') && DIFFICULTY[params.get('d')]) curDiff = params.get('d');
  if (f && params.get('go')) { curDiff = params.get('d') || curDiff; startFlight(findFlight(f), curDiff); }
  else if (f) showBrief(findFlight(f));
  else show('menu');
  requestAnimationFrame(frame);
}, 20);
