// ĐUỔI BẮT — luật trận đấu, chạy trên máy chủ, không đụng mạng hay đồ hoạ.
// Nhịp trận: lobby → free (chạy tự do) → drop (máy cưa rơi, chờ người nhặt) → hunt (truy sát) → end → free ...
'use strict';
const CONFIG = require('../public/duoibat/config');
const MAPS = { lang: require('../public/duoibat/map'), chungcu: require('../public/duoibat/chungcu') };
const { thinkBot } = require('./bots');

const M = CONFIG.move, SAW = CONFIG.saw, LK = CONFIG.locker, IT = CONFIG.items, SC = CONFIG.scan, TR = CONFIG.trap;
const KINDS = Object.keys(IT).filter((k) => IT[k].count);
/** Trạng thái vật phẩm của một người lúc đầu trận. */
const freshItems = () => ({ inv: new Array(CONFIG.slots).fill(null), heal: null, boostT: 0, blindT: 0, immuneT: 0, scanT: 0, scanCd: 0, trapCd: 0, tripT: 0, slowT: 0, hopT: -9, knows: {} });

/** Bộ sinh số ngẫu nhiên có hạt giống, để kiểm thử luôn cho cùng kết quả. */
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

class Game {
  /** @param {{seed?: number, map?: string}} [opt] */
  constructor(opt = {}) {
    this.rng = makeRng(opt.seed === undefined ? (Math.random() * 2 ** 31) | 0 : opt.seed);
    this.cfg = CONFIG;
    this.t = 0;
    this.round = 0;
    this.phase = 'lobby';
    this.phaseEnd = 0;
    this.useBots = true;
    this.people = new Map(); // id -> người (thật và máy)
    this.saw = null; // máy cưa nằm đất: {x, y, z, landT, autoT}
    this.killerId = null;
    this.items = []; // vật phẩm nằm đất: {id, kind, x, y, z}
    this.itemSeq = 0;
    this.bombs = []; // pháo đã ném, chờ nổ: {x, y, z, t}
    this.traps = []; // dây bẫy đang căng, cũ nhất đứng đầu: {id, x0, z0, x1, z1, y}
    this.coils = []; // cuộn dây thép gai nằm đất, chỉ báo cho sát nhân: {id, x, y, z}
    this.coilT = 0; // giờ rơi cuộn tiếp theo
    this.result = null;
    this.events = [];
    this.version = 0; // tăng khi danh sách người chơi đổi
    this.useMap(opt.map || 'lang');
  }

  /** Đổi hẳn sang bản đồ khác. Chỉ gọi khi không có trận nào đang chạy. */
  useMap(id) { this.map = MAPS[id]; this.nextMap = id; this.botCfg = { ...CONFIG.bots, ...CONFIG.bots.byMap[id] }; this.lockerUser = new Array(this.map.lockers.length).fill(null); }
  /** Chủ phòng chọn bản đồ: ở phòng chờ thì đổi ngay, đang đấu thì để dành cho trận sau. false nếu không có bản đồ đó. */
  pickMap(id) {
    if (!Object.prototype.hasOwnProperty.call(MAPS, id)) return false;
    if (this.phase === 'lobby') this.useMap(id); else this.nextMap = id;
    this.version++;
    return true;
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  get humans() { return [...this.people.values()].filter((p) => !p.bot); }
  get alive() { return [...this.people.values()].filter((p) => p.alive); }
  get killer() { return this.people.get(this.killerId) || null; }
  get survivors() { return this.alive.filter((p) => p.id !== this.killerId); }

  newPerson(id, name, color, bot) {
    return { id, name, color, bot, alive: false, x: 0, y: 0, z: 0, a: 0, p: 0, c: 0, locker: -1, lockT: 0, creakT: 0, noLockT: 0, act: null, readyT: 0, swingT: 0, hist: [], budget: 0, quota: 0, lastT: this.t, trail: [], pathT: 0, up: 0, highT: 0, pt: 0, off: null, swim: false, pad: -1, padN: 0, airN: 0, airY: 0, airFall: false, wins: 0, kills: 0, seq: 0, hp: SAW.hits, ...freshItems(), ai: {} };
  }

  /** Thêm người thật. Vào giữa trận thì xem tới trận sau. Trả về false nếu phòng đủ người. */
  addHuman(id, name, color) {
    if (this.humans.length >= CONFIG.players) return false;
    this.people.set(id, this.newPerson(id, name, color, false));
    this.version++;
    return true;
  }

  removeHuman(id) {
    const p = this.people.get(id);
    if (!p) return;
    if (p.alive) this.spill(p);
    if (p.alive && p.id === this.killerId && this.phase === 'hunt') this.dropSaw(p.x, p.z, 'left', p.y);
    this.freeLocker(p);
    this.people.delete(id);
    this.version++;
    if (!this.humans.length) { this.toLobby(); return; }
    this.checkEnd();
  }

  toLobby() {
    this.useMap(this.nextMap);
    this.phase = 'lobby'; this.phaseEnd = 0; this.saw = null; this.killerId = null; this.result = null; this.items = []; this.bombs = []; this.clearTraps();
    for (const p of [...this.people.values()]) { if (p.bot) this.people.delete(p.id); p.alive = false; p.locker = -1; p.act = null; }
    this.version++;
  }

  /** Bắt đầu trận mới. Trả về câu báo lỗi nếu chưa đủ người. */
  start() {
    if (this.phase !== 'lobby' && this.phase !== 'end') return 'Trận đang diễn ra.';
    const humans = this.humans;
    if (!humans.length) return 'Chưa có ai trong phòng.';
    if (!this.useBots && humans.length < CONFIG.minHumansNoBots) return `Cần ít nhất ${CONFIG.minHumansNoBots} người, hoặc bật người chơi máy.`;
    for (const p of [...this.people.values()]) if (p.bot) this.people.delete(p.id);
    if (this.useBots) {
      const names = CONFIG.bots.names.slice();
      const used = new Set(humans.map((h) => h.color));
      const colors = CONFIG.colors.filter((c) => !used.has(c));
      for (let i = humans.length; i < CONFIG.players; i++) {
        const name = names.splice((this.rng() * names.length) | 0, 1)[0];
        const id = 'bot' + this.round + '-' + i;
        this.people.set(id, this.newPerson(id, name, colors.shift() || '#888888', true));
      }
    }
    this.round++;
    this.saw = null; this.killerId = null; this.result = null; this.useMap(this.nextMap);
    const sp = this.map.spawns.slice();
    for (const p of this.people.values()) {
      const s = sp.splice((this.rng() * sp.length) | 0, 1)[0];
      Object.assign(p, { alive: true, hp: SAW.hits, ...freshItems(), locker: -1, act: null, kills: 0, noLockT: 0, readyT: 0, swingT: 0, hist: [], c: 0, ai: {}, spectator: false });
      this.place(p, s.x, s.z, s.a, s.y);
    }
    this.scatterItems(); this.clearTraps();
    this.phase = 'free'; this.phaseEnd = this.t + CONFIG.freeSec;
    this.version++;
    this.emit('start', { round: this.round });
    return null;
  }

  /** Máy chủ dời người chơi (xuất phát, vào/ra tủ); máy khách phải nhận vị trí này. */
  place(p, x, z, a, y = 0) {
    p.x = x; p.z = z; p.y = y; p.up = 0; if (a !== undefined) p.a = a;
    p.budget = p.quota = 0.5; p.lastT = this.t; p.seq++; p.hist = []; p.trail = []; p.pathT = 0; p.pt = this.t; p.swim = false; p.pad = -1; p.padN = p.airN = p.airY = 0; p.airFall = false;
    if (!p.bot) this.emit('fix', { to: p.id, x, y, z, a: p.a, seq: p.seq });
  }

  /**
   * Đổi giờ ct trên máy người gửi sang giờ máy chủ. Dựa vào gói tới nhanh nhất nên không bị
   * lẫn độ trễ lúc nhanh lúc chậm của mạng; kết quả không bao giờ vượt quá giờ hiện tại.
   */
  sentAt(p, ct) {
    if (!Number.isFinite(ct)) return this.t;
    const lag = this.t - ct;
    p.off = p.off === null || lag < p.off || lag - p.off > 5 ? lag : p.off + Math.min(0.0003, lag - p.off);
    return ct + p.off;
  }

  /**
   * Người thật báo vị trí. Không bao giờ kéo người chơi về: máy chủ ghi lại đường họ đã đi
   * rồi đi theo với tốc độ hợp lệ, nên gian lận chạy nhanh thì trong trận vẫn chỉ nhanh như người thường.
   * false = gói tin hỏng.
   */
  setPos(id, m) {
    const p = this.people.get(id);
    if (!p || !p.alive || p.locker >= 0 || p.act || this.tripped(p) || this.phase === 'lobby') return true;
    if (m.q !== p.seq) return true; // gói tin gửi trước lúc bị dời chỗ
    const v = [m.x, m.y, m.z, m.a, m.p].map(Number);
    if (!v.every(Number.isFinite)) return false;
    p.a = wrap(v[3]); p.p = Math.max(-1.5, Math.min(1.5, v[4])); p.c = m.c ? 1 : 0;
    const x = Math.max(this.map.X0, Math.min(this.map.X1, v[0])), z = Math.max(this.map.Z0, Math.min(this.map.Z1, v[2]));
    p.up = m.k ? 1 : 0;
    // chỉ cao được bằng vật leo được gần đó cộng một cú nhảy, để không ai bay lơ lửng ngoài tầm cưa; và không ai chui xuống dưới sàn
    // sát nhân không leo được: chỉ cao bằng cú nhảy từ vật thấp, trừ khi vừa nhặt cưa lúc đang ở trên cao và còn đang trượt xuống
    const from = p.trail.length ? p.trail[p.trail.length - 1][2] : p.y, base = this.map.baseAt(x, z, from);
    const top = id === this.killerId ? Math.max(from, this.map.floorAt(x, z, base + M.killerStep, 0.9) + 0.9) : this.map.topNear(x, z, 0.9, from, M.climbReach) + 1.2;
    p.trail.push([x, z, Math.max(base, Math.min(top, v[1])), this.sentAt(p, Number(m.t))]);
    if (p.trail.length > M.trailMax) p.trail.splice(0, p.trail.length - M.trailMax);
    this.follow(p);
    return true;
  }

  /** Đi theo đường người chơi đã báo, không nhanh hơn tốc độ cho phép và không xuyên tường. */
  follow(p) {
    const max = M.run * (p.id === this.killerId ? M.killerRunK : 1) * this.boostK(p) * this.pondK(p) * this.slowK(p) * M.slack;
    const dt = this.t - p.lastT; p.lastT = this.t;
    p.budget = Math.min(max * M.stallSec, p.budget + dt * max);
    p.quota = Math.min(max * M.catchUp * 0.1, p.quota + dt * max * M.catchUp); // trong một khoảnh khắc chỉ đi được một đoạn ngắn
    while (p.trail.length && p.budget > 1e-6 && p.quota > 1e-6) {
      const [tx, tz, ty, tt = this.t] = p.trail[0], d = Math.hypot(tx - p.x, tz - p.z), can = Math.min(p.budget, p.quota), k = d > can ? can / d : 1;
      const r = M.radius - 0.05, h = Math.max(ty, p.y), full = this.map.slide(p.x, p.z, tx, tz, r, h);
      if (Math.hypot(full[0] - tx, full[1] - tz) > 0.5) { // vướng tường: tìm đường vòng tới chỗ người chơi đang đứng
        if (this.t < p.pathT) return;
        p.pathT = this.t + 0.5;
        const end = p.trail[p.trail.length - 1], way = this.map.path(p.x, p.z, end[0], end[1], p.y, end[2]);
        p.trail = way ? way.slice(1).map((n) => [n.x, n.z, n.y]) : [];
        continue;
      }
      const from = { x: p.x, y: p.y, z: p.z };
      p.budget -= Math.min(d, can); p.quota = k < 1 ? 0 : p.quota - d; // gán thẳng 0: số lẻ làm tròn có thể lặp mãi không hết
      [p.x, p.z] = k === 1 ? full : this.map.slide(p.x, p.z, p.x + (tx - p.x) * k, p.z + (tz - p.z) * k, r, h);
      p.y += (ty - p.y) * k;
      p.pt = Math.max(p.pt, p.pt + (tt - p.pt) * k);
      if (this.checkTrip(p, from)) return;
      if (k === 1) { p.trail.shift(); this.touchPond(p, ty); }
    }
  }

  /**
   * Người thật tới một điểm đã báo, ở độ cao y: dưới nước, trên lá sen hay đang nhảy.
   * Đếm theo gói tin (20 gói/giây) nên mạng giật không làm lá chìm sớm; nới 0,3 giây so với trình duyệt.
   */
  touchPond(p, y) {
    if (!this.map.inPond(p.x, p.z)) { p.swim = false; p.pad = -1; p.padN = p.airN = p.airY = 0; p.airFall = false; return; }
    if (p.swim) return;
    if (y > 0.01) { // một cú nhảy chỉ dài khoảng 0,7 giây
      const bounce = y > p.airY && p.airFall && this.map.padAt(p.x, p.z, M.padGrace + 0.45) >= 0; // vừa chạm lá vừa bật tiếp giữa hai gói tin
      p.airFall = y < p.airY; p.airY = y; p.airN = bounce ? 1 : p.airN + 1;
      if (p.airN > 20) p.swim = true;
      return;
    }
    p.airN = 0; p.airY = 0; p.airFall = false;
    const i = this.map.padAt(p.x, p.z, M.padGrace + 0.15);
    if (i !== p.pad) { p.pad = i; p.padN = 0; }
    if (i < 0 || ++p.padN > (M.padSec + 0.3) * 20) p.swim = true;
  }

  /** Giờ mà người này thật sự đứng ở vị trí hiện tại. */
  sampleT(p) { return p.bot ? this.t : Math.max(this.t - M.maxAge, Math.min(this.t, p.pt)); }
  /** 30 giây cuối: mọi người còn sống đều lộ. */
  get revealing() { return this.phase === 'hunt' && this.phaseEnd - this.t <= CONFIG.revealSec; }

  eye(p) { return { x: p.x, y: p.y + (p.c ? M.eyeCrouch : M.eye), z: p.z }; }
  canSee(a, b) { return b.locker < 0 && this.map.sees(this.eye(a), this.eye(b)); }

  // ---------- Máy cưa ----------
  /** Chỗ rơi ngẫu nhiên khắp map: ngoài trời (nhà nhiều tầng thì tầng nào cũng được), trống trải, đi tới được, không rơi trúng đầu ai. */
  randomDrop(near = CONFIG.drop.minDist, pond = CONFIG.drop.pondChance) {
    const D = CONFIG.drop, { map } = this, c = map.pois[0];
    const y = map.tall ? ((this.rng() * map.levels) | 0) * map.storey : 0; // chọn tầng trước để tầng nào cũng có phần như nhau
    const wet = map.ponds.length > 0 && this.rng() < pond; // rơi xuống ao thì ai giành cũng phải lội chậm
    for (let i = 0; i < 300; i++) {
      let x = map.X0 + D.edge + this.rng() * (map.X1 - map.X0 - 2 * D.edge), z = map.Z0 + D.edge + this.rng() * (map.Z1 - map.Z0 - 2 * D.edge);
      if (wet) { const o = map.ponds[(this.rng() * map.ponds.length) | 0], a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * (o.r - 1); x = o.x + Math.cos(a) * r; z = o.z + Math.sin(a) * r; }
      const s = map.collide(x, z, D.clear, y);
      if (y && Math.abs(map.baseAt(x, z, y) - y) > 0.01) continue; // không có sàn ở đó
      if (Math.hypot(s[0] - x, s[1] - z) > 0.01 || (!map.dropIndoors && map.indoors(x, z)) || map.inPond(x, z) !== wet) continue;
      if (this.alive.some((p) => map.dist(p, { x, y, z }) < near) || !map.path(c.x, c.z, x, z, 0, y)) continue;
      return { x, y, z };
    }
    return { x: c.x, y: 0, z: c.z };
  }

  dropSaw(x, z, why, y = 0) {
    if (this.killer) this.killer.inv = this.killer.inv.map((v) => (v === 'saw' || v === 'thep' ? null : v));
    this.killerId = null; this.clearTraps();
    const f = this.map.baseAt(x, z, y), s = this.map.collide(x, z, 0.5, f);
    this.saw = { x: s[0], y: f, z: s[1], landT: this.t + CONFIG.dropFallSec, autoT: this.t + CONFIG.dropMaxSec };
    for (const p of this.people.values()) p.ai = {};
    this.emit('drop', { x: s[0], y: f, z: s[1], why });
  }

  becomeKiller(p) {
    this.freeLocker(p, true);
    this.spill(p); // sát nhân không dùng vật phẩm, đồ đang cầm rơi lại cho người khác
    this.killerId = p.id; this.saw = null; p.act = null; p.boostT = 0; p.scanT = p.scanCd = p.trapCd = p.tripT = p.slowT = 0;
    p.inv[0] = 'saw';
    for (let i = 0; i < TR.coils; i++) this.dropCoil();
    p.readyT = this.t + SAW.startSec;
    if (this.phase === 'drop') { this.phase = 'hunt'; this.phaseEnd = this.t + CONFIG.huntSec; this.revealed = false; }
    for (const q of this.people.values()) q.ai = {};
    this.version++;
    this.emit('killer', { id: p.id, name: p.name });
  }

  /** Sát nhân chém. a = hướng nhìn, t = thời điểm hình ảnh mà người chém đang thấy, ts = thời điểm riêng của từng người. */
  swing(id, a, t, ts) {
    const k = this.people.get(id);
    if (!k || !k.alive || id !== this.killerId || this.phase !== 'hunt' || k.locker >= 0 || k.act) return false;
    if (this.t < k.readyT || this.t < k.swingT || !Number.isFinite(a)) return false;
    k.swingT = this.t + SAW.cooldown; k.a = wrap(a);
    this.emit('swing', { id });
    const seenAt = (q) => { const s = Number(ts && ts[q.id]) || t; return Math.max(this.t - SAW.rewindMaxSec, Math.min(this.t, Number.isFinite(s) ? s : this.t)); };
    let best = null, bd = SAW.range;
    for (const q of this.survivors) {
      if (q.locker >= 0) continue;
      const h = this.posAt(q, seenAt(q)), dx = h.x - k.x, dz = h.z - k.z, d = Math.hypot(dx, dz), up = h.y - k.y;
      if ((up > SAW.reachUp && q.highT < M.perchSec + 1) || -up > SAW.reachDown) continue;
      if (d > bd || (d > 0.7 && Math.abs(wrap(Math.atan2(-dx, -dz) - k.a)) > SAW.arc)) continue;
      if (!this.map.sees(this.eye(k), { x: h.x, y: h.y + (h.c ? M.eyeCrouch : M.eye), z: h.z })) continue;
      best = q; bd = d;
    }
    if (best) this.hit(best, k);
    return !!best;
  }

  /** Sát nhân bật dò tìm: khói chỉ hướng trong SC.sec giây, rồi chờ hồi chiêu. */
  scan(id) {
    const k = this.people.get(id);
    if (!k || !k.alive || id !== this.killerId || this.phase !== 'hunt' || k.act || this.t < k.scanCd) return false;
    if (k.locker >= 0) { this.emit('no', { to: id, why: 'Phải chui ra mới dò được' }); return false; }
    k.scanT = this.t + SC.sec; k.scanCd = this.t + SC.cooldown;
    this.emit('scan', { to: id });
    return true;
  }

  /** Người trốn gần sát nhân nhất trong bán kính dò, hoặc null. */
  scanTarget(k) {
    let best = null, bd = SC.range;
    for (const q of this.survivors) {
      const d = Math.hypot(q.x - k.x, q.y - k.y, q.z - k.z);
      if (d <= bd && (SC.hidden || q.locker < 0)) { bd = d; best = q; }
    }
    return best && { p: best, d: bd };
  }

  /** Vị trí của một người ở thời điểm t trong quá khứ gần. */
  posAt(p, t) {
    const h = p.hist;
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= t && t <= h[i].t) {
      const k = (t - h[i - 1].t) / (h[i].t - h[i - 1].t || 1);
      return { x: h[i - 1].x + (h[i].x - h[i - 1].x) * k, y: h[i - 1].y + (h[i].y - h[i - 1].y) * k, z: h[i - 1].z + (h[i].z - h[i - 1].z) * k, c: h[i].c };
    }
    return p;
  }

  /** Trúng một nhát: đủ số nhát thì bị hạ, chưa đủ thì bị thương. */
  hit(p, k) {
    p.hp--; p.heal = null; k.swingT = this.t + SAW.cooldown;
    if (p.hp <= 0) { this.kill(p, k); return; }
    this.version++;
    this.emit('hit', { id: p.id, name: p.name, by: k.id, x: p.x, y: p.y, z: p.z });
  }

  kill(p, k) {
    this.freeLocker(p);
    this.spill(p);
    p.alive = false; p.act = null; k.kills++;
    this.version++;
    this.emit('kill', { id: p.id, name: p.name, by: k.id, x: p.x, y: this.map.floorAt(p.x, p.z, p.y), z: p.z, a: p.a });
    this.checkEnd();
  }

  // ---------- Chỗ nấp ----------
  /** Tủ gần nhất trong tầm với, hoặc -1. */
  lockerNear(p) {
    let best = -1, bd = LK.range;
    for (const l of this.map.lockers) { const d = Math.hypot(p.x - l.sx, p.z - l.sz); if (d < bd && Math.abs(p.y - l.y) < 0.9) { bd = d; best = l.i; } }
    return best;
  }

  /**
   * Bấm vào tủ. mode 'use': người trốn chui vào hoặc chui ra, sát nhân lục tìm.
   * mode 'hide': sát nhân tự chui vào nấp, tối đa killerMaxSec giây.
   */
  locker(id, mode) {
    const p = this.people.get(id);
    if (!p || !p.alive || p.act || this.tripped(p) || !['free', 'drop', 'hunt'].includes(this.phase)) return false;
    if (p.locker >= 0) { this.leaveLocker(p); return true; }
    const i = this.lockerNear(p);
    if (i < 0) return false;
    const isKiller = id === this.killerId, inside = this.people.get(this.lockerUser[i]);
    if (isKiller && (mode !== 'hide' || inside)) { // đang có người trốn thì chui vào cũng là bắt được
      p.act = { i, end: this.t + LK.checkSec };
      this.emit('check', { i, id });
      return true;
    }
    if (inside) {
      if (inside.id === this.killerId) { this.leaveLocker(inside); this.emit('jump', { to: id, i }); } else this.emit('full', { to: id, i });
      return false;
    }
    if (this.t < p.noLockT) { if (isKiller) this.emit('wait', { to: id, s: Math.ceil(p.noLockT - this.t) }); return false; }
    const l = this.map.lockers[i];
    this.lockerUser[i] = id; p.locker = i; p.lockT = this.t; p.creakT = this.t + LK.quietSec; p.c = 0; p.heal = null;
    this.place(p, l.x, l.z, Math.atan2(-l.dx, -l.dz), l.y);
    this.emit('door', { i });
    return true;
  }

  freeLocker(p, move) {
    if (p.locker < 0) return;
    const l = this.map.lockers[p.locker];
    this.lockerUser[p.locker] = null; p.locker = -1; p.noLockT = this.t + (p.id === this.killerId ? LK.killerReuseSec : LK.reuseSec);
    if (move) this.place(p, l.sx, l.sz, undefined, l.y);
  }

  leaveLocker(p) {
    const l = this.map.lockers[p.locker];
    this.freeLocker(p, true);
    if (p.id === this.killerId) p.readyT = Math.max(p.readyT, this.t + SAW.restartSec);
    this.emit('door', { i: l.i });
  }

  finishCheck(p) {
    const { i } = p.act, inside = this.people.get(this.lockerUser[i]);
    p.act = null;
    this.emit('open', { i, found: !!inside });
    if (inside && inside !== p) {
      this.freeLocker(inside, true); // lôi ra ngoài; cưa đã hồi thì tính luôn một nhát
      inside.heal = null;
      if (this.t >= p.swingT) this.hit(inside, p); else this.emit('pulled', { to: inside.id });
    }
  }

  // ---------- Dây bẫy ----------
  clearTraps() { this.traps = []; this.coils = []; this.coilT = Infinity; this.version++; }
  /** Vừa vướng dây, đang khựng lại. */
  tripped(p) { return this.t < p.tripT; }
  /** Hệ số tốc độ sau khi vướng dây. */
  slowK(p) { return this.t < p.slowT ? TR.slowK : 1; }

  /** Một cuộn dây rơi ở chỗ ngẫu nhiên. Chỉ sát nhân biết. */
  dropCoil() {
    const s = this.randomDrop(0, 0);
    this.coils.push({ id: ++this.itemSeq, x: Math.round(s.x * 100) / 100, y: s.y, z: Math.round(s.z * 100) / 100 });
    this.coilT = this.coils.length < TR.coils ? this.t + TR.coilSec : Infinity;
  }

  /** Sát nhân đi ngang cuộn dây thì tự nhặt nếu còn ô trống. */
  pickCoil(k) {
    const slot = k.inv.indexOf(null); if (slot < 0 || k.locker >= 0) return;
    const c = this.coils.find((q) => Math.hypot(k.x - q.x, k.z - q.z) <= IT.pickRange && Math.abs(k.y - q.y) <= 1.6); if (!c) return;
    k.inv[slot] = 'thep'; this.coils = this.coils.filter((q) => q !== c);
    if (this.coilT === Infinity) this.coilT = this.t + TR.coilSec;
    this.emit('pick', { to: k.id, kind: 'thep' });
  }

  /** Bắt đầu căng cuộn dây ở ô slot vào hai bề mặt ngay trước mặt; đứng yên TR.setSec giây mới xong. */
  setTrap(k, slot) {
    const no = (why) => { this.emit('no', { to: k.id, why }); return false; };
    if (k.locker >= 0) return no('Phải chui ra mới căng dây được');
    if (this.t < k.trapCd) return no(`Chờ ${Math.ceil(k.trapCd - this.t)} giây nữa mới căng dây được`);
    const w = this.map.wireSpan(k.x, this.map.baseAt(k.x, k.z, k.y), k.z, k.a, TR);
    if (!w) return no(`Cần hai bề mặt đối diện, cách nhau tối đa ${TR.gap} m`);
    k.act = { set: slot, w, end: this.t + TR.setSec }; k.trail = [];
    this.emit('set', { id: k.id, x: k.x, y: k.y, z: k.z });
    return true;
  }
  finishTrap(k) {
    const { set: slot, w } = k.act, r = (v) => Math.round(v * 1000) / 1000;
    k.act = null; k.inv[slot] = null; k.trapCd = this.t + TR.cooldown;
    this.traps.push({ id: ++this.itemSeq, x0: r(w.x0), z0: r(w.z0), x1: r(w.x1), z1: r(w.z1), y: r(w.y) });
    if (this.traps.length > TR.max) this.traps.shift();
    this.version++;
    this.emit('wire', { id: k.id, x: r((w.x0 + w.x1) / 2), y: r(w.y - TR.height), z: r((w.z0 + w.z1) / 2), n: this.traps.length });
  }

  /** Máy sắp đi qua dây: để ý thấy thì nhảy qua, không thì vướng. Mỗi dây chỉ quyết định một lần. */
  botHop(p, from) {
    const dx = p.x - from.x, dz = p.z - from.z, d = Math.hypot(dx, dz); if (!this.traps.length || d < 1e-3 || p.id === this.killerId) return;
    const to = { x: p.x + dx / d * 0.9, y: p.y, z: p.z + dz / d * 0.9 };
    for (const w of this.traps) if (p.knows[w.id] !== false && this.t > p.hopT + 0.6 && this.map.crosses(w, p, to)) { if (p.knows[w.id] === undefined) p.knows[w.id] = this.rng() < TR.botSee; if (p.knows[w.id]) p.hopT = this.t; }
  }
  /** Độ cao đang nhảy của máy, chỉ để vẽ. */
  hopY(p) { const u = (this.t - p.hopT) / 0.5; return u > 0 && u < 1 ? 3.2 * u * (1 - u) : 0; }

  /** Người trốn vừa đi từ from tới chỗ đang đứng: vướng dây thì khựng lại rồi đi chậm một lúc. Trả về true nếu vướng. */
  checkTrip(p, from) {
    if (!this.traps.length || p.id === this.killerId || this.phase !== 'hunt' || this.tripped(p)) return false;
    const w = this.traps.find((q) => this.map.crosses(q, from, p) && !(p.bot && p.knows[q.id])); if (!w) return false;
    this.traps = this.traps.filter((q) => q !== w); this.version++;
    p.tripT = this.t + TR.stopSec; p.slowT = p.tripT + TR.slowSec; p.trail = []; p.heal = null; p.y = this.map.baseAt(p.x, p.z, p.y); p.budget = p.quota = 0; p.lastT = p.tripT;
    this.emit('trip', { id: p.id, name: p.name, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, z: Math.round(p.z * 100) / 100, w: w.id });
    const k = this.killer;
    if (k && k.bot && this.t >= k.blindT && !(k.ai.lastT > this.t - 0.5)) { k.ai.last = { x: p.x, y: p.y, z: p.z }; k.ai.lastT = this.t + 5; k.ai.checkI = undefined; }
    return true;
  }

  // ---------- Vật phẩm ----------
  /** Đang lội nước: máy không biết nhảy lá sen nên cứ vào ao là lội. */
  wading(p) { return p.bot ? this.map.inPond(p.x, p.z) : p.swim; }
  pondK(p) { return this.wading(p) ? M.pondK : 1; }
  boostK(p) { return this.t < p.boostT ? IT.nuoc.speedK : 1; }

  /** Rải vật phẩm đầu trận, mỗi món một chỗ khác nhau. */
  scatterItems() {
    this.items = []; this.bombs = [];
    const spots = this.map.pois.slice();
    for (const kind of KINDS) for (let i = 0; i < IT[kind].count; i++) {
      const s = spots.splice((this.rng() * spots.length) | 0, 1)[0], a = this.rng() * Math.PI * 2;
      this.putItem(kind, s, Math.cos(a) * 1.2, Math.sin(a) * 1.2);
    }
  }

  /** Đặt một món cạnh chỗ o ({x, y, z}), lệch (dx, dz). Lệch ra ngoài mép sàn hay qua bên kia tường thì đặt ngay tại o. */
  putItem(kind, o, dx, dz) {
    const y0 = this.map.baseAt(o.x, o.z, o.y || 0); let s = this.map.collide(o.x + dx, o.z + dz, 0.45, y0), y = this.map.baseAt(s[0], s[1], y0);
    if (this.map.tall && (Math.abs(y - y0) > 0.6 || !this.map.sees({ x: o.x, y: y0 + 1, z: o.z }, { x: s[0], y: y + 1, z: s[1] }))) { s = this.map.collide(o.x, o.z, 0.45, y0); y = this.map.baseAt(s[0], s[1], y0); }
    this.items.push({ id: ++this.itemSeq, kind, x: Math.round(s[0] * 100) / 100, y: Math.round(y * 100) / 100, z: Math.round(s[1] * 100) / 100 });
    this.version++;
  }

  /** Mọi món đang cầm (trừ đồ của sát nhân) rơi xuống quanh chỗ đứng. */
  spill(p) {
    p.inv.forEach((kind, i) => { if (kind && kind !== 'saw' && kind !== 'thep') this.putItem(kind, p, Math.cos(i * 1.26) * 0.7, Math.sin(i * 1.26) * 0.7); });
    p.inv = new Array(CONFIG.slots).fill(null); p.heal = null;
  }

  /** Người trốn đi ngang vật phẩm thì tự nhặt nếu còn ô trống. */
  pickItems(p) {
    if (p.id === this.killerId) { this.pickCoil(p); return; }
    if (p.locker >= 0) return;
    for (const it of this.items) {
      if (Math.hypot(p.x - it.x, p.z - it.z) > IT.pickRange || Math.abs(p.y - it.y) > 1.6) continue;
      const slot = p.inv.indexOf(null);
      if (slot < 0 || (p.bot && p.inv.filter(Boolean).length >= CONFIG.bots.maxItems)) return;
      p.inv[slot] = it.kind; this.items = this.items.filter((q) => q !== it); this.version++;
      this.emit('pick', { to: p.id, kind: it.kind });
      return;
    }
  }

  /** Dùng món ở ô slot. a = hướng nhìn, để ném. Trả về true nếu dùng được. */
  useItem(id, slot, a) {
    const p = this.people.get(id), kind = p && p.inv[slot];
    if (!kind || kind === 'saw' || !p.alive || p.act || !['free', 'drop', 'hunt'].includes(this.phase)) return false;
    const no = (why) => { this.emit('no', { to: id, why }); return false; };
    if (Number.isFinite(a)) p.a = wrap(a);
    if (kind === 'thep') return this.phase === 'hunt' && id === this.killerId && this.setTrap(p, slot);
    if (kind === 'bang') {
      if (p.heal) { p.heal = null; return true; } // bấm lần nữa để thôi
      if (p.hp >= SAW.hits) return no('Bạn chưa bị thương');
      p.heal = { slot, end: this.t + IT.bang.useSec, x: p.x, z: p.z };
      return true;
    }
    if (p.locker >= 0 && kind !== 'nuoc') return no('Phải chui ra mới dùng được');
    if (kind === 'tro' && this.phase !== 'hunt') return no('Chưa có sát nhân để ném');
    p.inv[slot] = null;
    if (kind === 'nuoc') { p.boostT = this.t + IT.nuoc.sec; this.emit('drink', { id }); } else if (kind === 'phao') this.throwBang(p); else this.throwAsh(p);
    return true;
  }

  throwBang(p) {
    let x = p.x, z = p.z;
    for (let d = 0; d < IT.phao.range; d += 0.4) { // chạm vật cản thì rơi tại đó
      const nx = x - Math.sin(p.a) * 0.4, nz = z - Math.cos(p.a) * 0.4, s = this.map.collide(nx, nz, 0.15, p.y);
      if (Math.hypot(s[0] - nx, s[1] - nz) > 0.01) break;
      x = nx; z = nz;
    }
    const y = this.map.baseAt(x, z, p.y); [x, z] = this.map.collide(x, z, 0.15, y); // rơi xuống đất cạnh vật cản
    this.bombs.push({ x, y, z, t: this.t + IT.phao.fuseSec });
    this.emit('throw', { id: p.id, x0: p.x, y0: p.y, z0: p.z, x, y, z });
  }

  throwAsh(p) {
    const k = this.killer, d = k ? Math.hypot(k.x - p.x, k.z - p.z) : Infinity;
    const aimed = d <= IT.tro.range && k.locker < 0 && (d < 0.7 || Math.abs(wrap(Math.atan2(p.x - k.x, p.z - k.z) - p.a)) <= IT.tro.arc) && this.canSee(p, k);
    const hit = aimed && this.t >= k.immuneT;
    if (hit) { k.blindT = this.t + IT.tro.blindSec; k.immuneT = k.blindT + IT.tro.immuneSec; }
    this.emit('ash', { id: p.id, x: p.x, y: p.y, z: p.z, a: p.a, hit, immune: aimed && !hit });
  }

  stepItems(p) {
    this.pickItems(p);
    if (!p.heal) return;
    if (Math.hypot(p.x - p.heal.x, p.z - p.heal.z) > IT.bang.moveTol) { p.heal = null; this.emit('no', { to: p.id, why: 'Bạn đã di chuyển, chưa băng xong' }); return; }
    if (this.t < p.heal.end) return;
    p.inv[p.heal.slot] = null; p.heal = null; p.hp = Math.min(SAW.hits, p.hp + 1); this.version++;
    this.emit('healed', { to: p.id });
  }

  stepBombs() {
    for (const b of this.bombs) if (this.t >= b.t) {
      this.emit('boom', { x: b.x, y: b.y, z: b.z });
      const k = this.killer;
      if (k && k.bot && this.t >= k.blindT && this.map.dist(k, b) < IT.phao.botHear && !(k.ai.lastT > this.t - 0.5)) { k.ai.last = { x: b.x, y: b.y, z: b.z }; k.ai.lastT = this.t + 4; k.ai.checkI = undefined; }
    }
    this.bombs = this.bombs.filter((b) => this.t < b.t);
  }

  // ---------- Kết thúc ----------
  checkEnd() {
    if (!['free', 'drop', 'hunt'].includes(this.phase)) return;
    if (this.phase === 'hunt' && !this.survivors.length) this.finish('killer');
    else if (this.alive.length < 2) this.finish('survivors');
  }

  finish(side) {
    this.phase = 'end'; this.phaseEnd = this.t + CONFIG.endSec;
    const k = this.killer;
    const winners = side === 'killer' ? [k] : this.survivors;
    winners.forEach((p) => { if (p) p.wins++; });
    this.result = { side, killer: k ? { id: k.id, name: k.name, kills: k.kills } : null, alive: this.survivors.map((p) => p.id) };
    for (const p of this.people.values()) { p.act = null; p.heal = null; }
    this.saw = null; this.bombs = []; this.clearTraps();
    this.emit('end', this.result);
  }

  /** Một nhịp mô phỏng dt giây. */
  step(dt) {
    if (this.phase === 'lobby') { this.t += dt; return; }
    this.t += dt;
    if (this.phase !== 'end') for (const p of this.people.values()) if (p.bot && p.alive && !this.tripped(p)) { const from = { x: p.x, y: p.y, z: p.z }; thinkBot(this, p, dt); if (p.alive && p.locker < 0) { this.checkTrip(p, from); this.botHop(p, from); } }
    for (const p of this.people.values()) {
      if (!p.alive) continue;
      if (p.trail.length && p.locker < 0 && !p.act) this.follow(p);
      { const t = this.sampleT(p), h = p.hist[p.hist.length - 1]; if (!h || t > h.t) p.hist.push({ t, x: p.x, y: p.y, z: p.z, c: p.c }); }
      if (p.hist.length > 16) p.hist.shift();
      { const up = p.y - this.map.baseAt(p.x, p.z, p.y); if (up > SAW.reachUp) p.highT += dt; else if (up < 0.05) p.highT = 0; } // trình duyệt tự cho trượt xuống; ai cố ở lại thì cưa vẫn chém tới
      if (p.act && this.t >= p.act.end) { if (p.act.w) this.finishTrap(p); else this.finishCheck(p); }
      if (this.phase !== 'end') this.stepItems(p);
      if (p.alive && p.locker >= 0 && p.id === this.killerId && this.t - p.lockT >= LK.killerMaxSec) this.leaveLocker(p);
      if (p.alive && p.locker >= 0 && p.id !== this.killerId && this.phase === 'hunt' && this.t >= p.creakT) {
        const l = this.map.lockers[p.locker];
        p.creakT = this.t + LK.creakEverySec;
        this.emit('creak', { i: l.i });
        const k = this.killer;
        if (k && k.bot && this.map.dist(k, l) < LK.creakRange) k.ai.checkI = l.i;
      }
    }
    this.stepBombs();
    if (this.phase === 'hunt' && this.t >= this.coilT) this.dropCoil();
    if (this.phase === 'free' && this.t >= this.phaseEnd) {
      this.phase = 'drop'; this.phaseEnd = 0;
      const d = this.randomDrop();
      this.dropSaw(d.x, d.z, 'first', d.y);
    }
    if (this.saw && this.t >= this.saw.landT) {
      let best = null, bd = this.t >= this.saw.autoT ? Infinity : CONFIG.pickRange;
      for (const p of this.alive) {
        if (p.locker >= 0 && bd !== Infinity) continue;
        const d = this.map.dist(p, this.saw);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) this.becomeKiller(best);
    }
    if (this.revealing && !this.revealed) { this.revealed = true; this.emit('reveal'); }
    if (this.phase === 'hunt' && this.t >= this.phaseEnd) this.finish('survivors');
    if (this.phase === 'end' && this.t >= this.phaseEnd) { if (this.start()) this.toLobby(); }
  }

  // ---------- Gói tin ----------
  /** Danh sách người chơi (chỉ gửi khi đổi). */
  roster() {
    return [...this.people.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, alive: p.alive, hurt: p.alive && p.hp < SAW.hits, wins: p.wins }));
  }

  /** Ảnh chụp gửi cho mọi người. Người đang nấp không có vị trí, để không ai dò được; chỉ khi lộ diện cuối trận mới có hid = [id, chỗ nấp]. */
  snapshot() {
    const r = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, k = this.killer;
    return {
      t: Math.round(this.t * 1000) / 1000, ph: this.phase, left: this.phaseEnd ? Math.max(0, r(this.phaseEnd - this.t)) : 0,
      k: this.killerId, on: !!(k && k.locker < 0),
      saw: this.saw ? { x: r(this.saw.x), y: r(this.saw.y), z: r(this.saw.z), fall: Math.max(0, r(this.saw.landT - this.t)) } : null,
      hid: this.revealing ? this.alive.filter((p) => p.locker >= 0).map((p) => [p.id, p.locker]) : undefined,
      pl: this.alive.filter((p) => p.locker < 0).map((p) => [p.id, r3(p.x), r(p.y + this.hopY(p)), r3(p.z), r3(p.a), r(p.p), p.c, this.tripped(p) ? 3 : p.act || p.heal ? 1 : p.up ? 2 : 0, p.locker < 0 && this.wading(p) ? 1 : 0, r3(this.t - this.sampleT(p)), p.seq]),
    };
  }

  /** Trạng thái riêng của một người. */
  private(id) {
    const p = this.people.get(id);
    if (!p) return { alive: false };
    const left = (t) => Math.max(0, t - this.t);
    let scan, trap;
    if (id === this.killerId) { // chỉ báo hướng và khoảng cách, chỉ cho sát nhân
      scan = { left: left(p.scanT), cd: left(p.scanCd), d: -1, a: 0 };
      const s = scan.left > 0 && this.scanTarget(p);
      if (s) { scan.v = Math.round((s.p.y - p.y) * 10) / 10; scan.d = Math.round(s.d * 10) / 10; scan.a = Math.round(Math.atan2(p.x - s.p.x, p.z - s.p.z) * 1000) / 1000; }
    }
    if (id === this.killerId && this.phase === 'hunt') trap = { cd: Math.round(left(p.trapCd) * 10) / 10, coils: this.coils.map((c) => [c.id, c.x, c.y, c.z]) };
    return { scan, trap, slow: left(p.slowT), hp: p.hp, inv: p.inv, heal: p.heal ? left(p.heal.end) : 0, boost: left(p.boostT), blind: left(p.blindT), alive: p.alive, locker: p.locker, lockT: p.locker >= 0 ? this.t - p.lockT : 0, act: p.act && !p.act.w ? Math.max(0, p.act.end - this.t) : 0, ready: Math.max(0, p.readyT - this.t), cd: Math.max(0, p.swingT - this.t), seq: p.seq };
  }
}

module.exports = { Game, MAPS, makeRng, wrap };
