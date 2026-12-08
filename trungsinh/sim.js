// Mô phỏng "Trùng Sinh: 30 Giây": bản đồ chung cư, zombie, người chơi máy, ngày đêm, trực thăng.
// Không đụng tới mạng hay đồng hồ thật: server gọi game.step(dt), test gọi trực tiếp.
// Toạ độ tính bằng ô: ô (x, y) phủ [x, x+1) × [y, y+1); y tăng về phía nam (phía camera).
'use strict';
const { CONFIG } = require('./config');

const W = 26;
const H = 15;
const FLOORS = 5; // 0..3 là tầng 1..4, 4 là sân thượng
const ROOF = 4;
const T = { FLOOR: 0, WALL: 1, DOOR: 2, UP: 3, DOWN: 4, SOLID: 5, PAD: 6, WINDOW: 7 };
const UP_TILE = [1, 6];
const DOWN_TILE = [1, 8];
const APT_COLS = [[4, 9], [11, 16], [18, 24]];

/** Số ngẫu nhiên có hạt giống (mulberry32), để test lặp lại được. */
function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function weighted(rng, table) {
  let sum = 0;
  for (const [, w] of table) sum += w;
  let r = rng() * sum;
  for (const [k, w] of table) if ((r -= w) < 0) return k;
  return table[table.length - 1][0];
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Dựng chung cư: 4 tầng căn hộ (mỗi tầng 6 căn hai bên hành lang) và sân thượng có bãi đáp.
 * @param {() => number} rng
 * @returns {{tiles: Uint8Array[], containers: object[], furniture: object[], doors: object[], apts: object[]}}
 */
function buildMap(rng) {
  const tiles = [];
  const containers = [];
  const furniture = [];
  const doors = [];
  const apts = [];
  const solid = (f, x, y) => { tiles[f][y * W + x] = T.SOLID; };
  const addC = (f, x, y, kind, room) => {
    solid(f, x, y);
    containers.push({ id: containers.length, f, x, y, kind, room, items: [] });
  };
  for (let f = 0; f < FLOORS; f++) {
    const g = new Uint8Array(W * H).fill(T.WALL);
    tiles.push(g);
    const set = (x, y, v) => { g[y * W + x] = v; };
    if (f === ROOF) {
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) set(x, y, T.FLOOR);
      set(DOWN_TILE[0], DOWN_TILE[1], T.DOWN);
      for (let y = 5; y <= 9; y++) for (let x = 15; x <= 20; x++) set(x, y, T.PAD);
      furniture.push({ f, kind: 'tank', x: 5, y: 2, w: 2, h: 2 }, { f, kind: 'tank', x: 5, y: 11, w: 2, h: 2 },
        { f, kind: 'ac', x: 10, y: 1, w: 1, h: 1 }, { f, kind: 'ac', x: 11, y: 1, w: 1, h: 1 },
        { f, kind: 'ac', x: 23, y: 13, w: 1, h: 1 });
      for (const fu of furniture) if (fu.f === f) for (let dy = 0; dy < fu.h; dy++) for (let dx = 0; dx < fu.w; dx++) solid(f, fu.x + dx, fu.y + dy);
      addC(f, 23, 1, 'toolbox', 'Sân thượng');
      continue;
    }
    for (let y = 6; y <= 8; y++) for (let x = 1; x <= 24; x++) set(x, y, T.FLOOR);
    if (f < ROOF) set(UP_TILE[0], UP_TILE[1], T.UP);
    if (f > 0) set(DOWN_TILE[0], DOWN_TILE[1], T.DOWN);
    APT_COLS.forEach(([x0, x1], i) => {
      for (const north of [true, false]) {
        const ya = north ? 1 : 10;
        const yb = north ? 4 : 13;
        for (let y = ya; y <= yb; y++) for (let x = x0; x <= x1; x++) set(x, y, T.FLOOR);
        const dx = x0 + 2;
        const dy = north ? 5 : 9;
        set(dx, dy, T.DOOR);
        const n = north ? i + 1 : i + 4;
        const room = (f + 1) * 100 + n;
        doors.push({ id: doors.length, f, x: dx, y: dy, hp: 0, barricaded: false, room });
        // cửa sổ trên tường ngoài
        const wy = north ? 0 : H - 1;
        for (let x = x0; x <= x1; x++) if ((x - x0) % 2 === 1) set(x, wy, T.WINDOW);
        if (x1 === 24) for (let y = ya; y <= yb; y++) if ((y - ya) % 2 === 1) set(W - 1, y, T.WINDOW);
        const far = north ? ya : yb;
        const near = north ? yb : ya;
        const step = north ? 1 : -1;
        apts.push({ f, room, x0, x1, ya, yb, cx: (x0 + x1 + 1) / 2, cy: (ya + yb + 1) / 2, door: [dx, dy] });
        // bếp ở góc trong cùng, giường góc kia, tủ áo và bàn sát tường
        addC(f, x0, far, 'fridge', room);
        addC(f, x0 + 1, far, 'cabinet', room);
        const by = north ? far : far - 1;
        furniture.push({ f, kind: 'bed', x: x1 - 1, y: by, w: 2, h: 2, room });
        solid(f, x1 - 1, by); solid(f, x1, by); solid(f, x1 - 1, by + 1); solid(f, x1, by + 1);
        addC(f, x1, near, 'wardrobe', room);
        if (rng() < 0.7) addC(f, x0, far + step * 2, 'desk', room);
        furniture.push({ f, kind: 'sofa', x: x0 + 3, y: far + step * 2, w: 1, h: 1, room });
        solid(f, x0 + 3, far + step * 2);
        furniture.push({ f, kind: 'rug', x: x0 + 2, y: far + step, w: 2, h: 1, room, flat: true });
        if (x1 - x0 >= 6) furniture.push({ f, kind: 'plant', x: x1 - 2, y: near, w: 1, h: 1, room, flat: true });
      }
    });
    addC(f, 24, 6, 'toolbox', 'Hành lang');
    furniture.push({ f, kind: 'bench', x: 14, y: 8, w: 1, h: 1, flat: true });
  }
  for (const c of containers) {
    const [lo, hi] = CONFIG.lootCount[c.kind];
    const n = lo + Math.floor(rng() * (hi - lo + 1));
    for (let i = 0; i < n; i++) c.items.push(weighted(rng, CONFIG.loot[c.kind]));
  }
  return { tiles, containers, furniture, doors, apts };
}

const KIND_NAME = { fridge: 'tủ lạnh', cabinet: 'tủ bếp', wardrobe: 'tủ quần áo', desk: 'bàn làm việc', toolbox: 'thùng đồ nghề', pile: 'đống đồ' };
const isWeapon = (k) => !!CONFIG.weapons[k];
const itemName = (k) => (CONFIG.weapons[k] || CONFIG.items[k] || { name: k }).name;

class Game {
  /**
   * @param {{seed?: number, cfg?: object}} [opts]
   */
  constructor(opts = {}) {
    this.cfg = opts.cfg || CONFIG;
    this.seed = opts.seed == null ? (Math.random() * 2 ** 31) | 0 : opts.seed;
    this.survivors = new Map();
    this.phase = 'lobby';
    this.reset();
  }

  /** Về phòng chờ, giữ người chơi thật, dựng lại toà nhà. */
  reset() {
    this.rng = makeRng(this.seed++);
    const m = buildMap(this.rng);
    Object.assign(this, m);
    this.zombies = [];
    this.piles = [];
    this.events = [];
    this.phase = 'lobby';
    this.day = 0;
    this.left = 0;
    this.t = 0;
    this.nextId = 1;
    this.seatsLeft = 0;
    this.winners = [];
    this.spawnQueue = 0;
    this.spawnTimer = 0;
    this.fieldCache = new Map();
    this.mapVersion = (this.mapVersion || 0) + 1;
    for (const [id, s] of [...this.survivors]) {
      if (s.bot) this.survivors.delete(id);
      else Object.assign(s, this.freshSurvivor(s.name, false, s.color), { id });
    }
  }

  freshSurvivor(name, bot, color) {
    const c = this.cfg;
    return { name, bot, color, f: 0, x: 2.5, y: 7.5, face: 0, hp: c.hp, hunger: 100, inv: [], wpn: 'tay',
      alive: true, boarded: false, atkCd: 0, atkT: 0, onStair: false, kills: 0, hint: '', apt: null,
      lastPosT: 0, think: 0, goal: null, aggressive: false };
  }

  /** Thêm người chơi thật; trả về false nếu trận đang chạy hoặc đã đủ người. */
  addHuman(id, name, color) {
    if (this.survivors.has(id)) return true;
    const humans = [...this.survivors.values()].filter((s) => !s.bot).length;
    if (humans >= this.cfg.maxHumans) return false;
    const s = Object.assign(this.freshSurvivor(name, false, color), { id });
    if (this.phase !== 'lobby') { s.alive = false; s.spectator = true; }
    this.survivors.set(id, s);
    return true;
  }
  removeHuman(id) {
    const s = this.survivors.get(id);
    if (!s) return;
    if (this.phase === 'lobby') this.survivors.delete(id);
    else if (s.alive) this.kill(s, null, 'bỏ chạy khỏi trận');
    s.gone = true;
  }

  tile(f, x, y) {
    if (f < 0 || f >= FLOORS || x < 0 || y < 0 || x >= W || y >= H) return T.WALL;
    return this.tiles[f][y * W + x];
  }
  doorAt(f, x, y) {
    return this.doors.find((d) => d.f === f && d.x === x && d.y === y);
  }
  /** Ô có chặn bước đi không (zombie còn bị cửa chặn ván cản). */
  blocked(f, x, y, zombie) {
    const t = this.tile(f, x, y);
    if (t === T.WALL || t === T.SOLID || t === T.WINDOW) return true;
    if (zombie && t === T.DOOR) { const d = this.doorAt(f, x, y); return !!(d && d.barricaded); }
    return false;
  }
  /** Hình tròn bán kính r tại (x, y) có chạm ô chặn không. */
  hits(f, x, y, r, zombie) {
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (this.blocked(f, tx, ty, zombie)) return true;
      }
    }
    return false;
  }
  move(e, dx, dy, zombie) {
    const r = this.cfg.radius;
    if (!this.hits(e.f, e.x + dx, e.y, r, zombie)) e.x += dx;
    if (!this.hits(e.f, e.x, e.y + dy, r, zombie)) e.y += dy;
  }

  /** Lên xuống cầu thang khi bước vào ô thang (phải bước ra rồi mới đi tiếp được). */
  stairs(e) {
    const t = this.tile(e.f, Math.floor(e.x), Math.floor(e.y));
    if (t !== T.UP && t !== T.DOWN) { e.onStair = false; return false; }
    if (e.onStair) return false;
    e.onStair = true;
    if (t === T.UP) { e.f += 1; e.x = DOWN_TILE[0] + 0.5; e.y = DOWN_TILE[1] + 0.5; }
    else { e.f -= 1; e.x = UP_TILE[0] + 0.5; e.y = UP_TILE[1] + 0.5; }
    return true;
  }

  /** Bản đồ khoảng cách BFS (8 hướng) từ các ô nguồn, cache theo khoá trong 0.4 giây. */
  field(f, sources, zombie, key) {
    const k = key && `${f}|${zombie ? 1 : 0}|${key}`;
    if (k) {
      const c = this.fieldCache.get(k);
      if (c && this.t - c.t < 0.4) return c.d;
    }
    const d = new Int16Array(W * H).fill(-1);
    const q = [];
    for (const [x, y] of sources) {
      const i = y * W + x;
      if (d[i] === -1) { d[i] = 0; q.push(i); }
    }
    // zombie đi xuyên cửa chặn ván trong tính toán để tới đập cửa
    const pass = (x, y) => !this.blocked(f, x, y, false);
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!pass(nx, ny)) continue;
        if (dx && dy && (!pass(x + dx, y) || !pass(x, y + dy))) continue;
        const j = ny * W + nx;
        if (d[j] === -1) { d[j] = d[i] + 1; q.push(j); }
      }
    }
    if (k) this.fieldCache.set(k, { t: this.t, d });
    return d;
  }
  /** Bước tiếp theo theo bản đồ khoảng cách: trả về tâm ô kế tiếp, hoặc null nếu đã tới. */
  nextStep(e, d) {
    const x = Math.floor(e.x), y = Math.floor(e.y);
    const here = d[y * W + x];
    if (here === 0) return null;
    let best = null, bv = here < 0 ? 1e9 : here;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const v = d[ny * W + nx];
      if (v < 0 || v >= bv) continue;
      if (dx && dy && (this.blocked(e.f, x + dx, y, false) || this.blocked(e.f, x, y + dy, false))) continue;
      bv = v; best = { x: nx + 0.5, y: ny + 0.5, tx: nx, ty: ny };
    }
    return best;
  }
  /** Đi về phía (tx, ty) với tốc độ sp trong dt, cập nhật hướng nhìn. */
  walkTo(e, tx, ty, sp, dt, zombie) {
    const dx = tx - e.x, dy = ty - e.y;
    const l = Math.hypot(dx, dy);
    if (l < 1e-3) return;
    const s = Math.min(l, sp * dt);
    e.face = Math.atan2(dy, dx);
    this.move(e, (dx / l) * s, (dy / l) * s, zombie);
    e.moving = true;
  }

  living() {
    return [...this.survivors.values()].filter((s) => s.alive && !s.boarded);
  }
  emit(ev) {
    this.events.push(ev);
  }
  msg(text, to) {
    this.emit({ k: 'msg', text, to });
  }

  /** Bắt đầu trận: thêm người chơi máy, chia căn hộ, đặt hàng xóm, đếm 30 giây. */
  start() {
    if (this.phase !== 'lobby') return false;
    const c = this.cfg;
    const names = [...c.botNames];
    let n = 0;
    while (this.survivors.size < c.survivors) {
      const i = Math.floor(this.rng() * names.length);
      const name = names.splice(i, 1)[0] || `Người lạ ${++n}`;
      const id = 'bot' + this.nextId++;
      const s = Object.assign(this.freshSurvivor(name, true, null), { id, aggressive: this.rng() < 0.5 });
      this.survivors.set(id, s);
    }
    const apts = [...this.apts];
    for (let i = apts.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [apts[i], apts[j]] = [apts[j], apts[i]]; }
    let ai = 0;
    for (const s of this.survivors.values()) {
      if (s.spectator) { s.spectator = false; }
      Object.assign(s, this.freshSurvivor(s.name, s.bot, s.color), { id: s.id, aggressive: s.aggressive });
      const a = apts[ai++];
      s.apt = a.room; s.f = a.f; s.x = a.door[0] + 0.5; s.y = (a.ya === 1 ? a.yb : a.ya) + 0.5; s.face = a.ya === 1 ? -Math.PI / 2 : Math.PI / 2;
      s.hint = this.makeHint(s);
    }
    // hàng xóm đi lại ngoài hành lang, sẽ hoá zombie khi dịch bùng
    for (let f = 0; f < ROOF; f++) {
      for (let i = 0; i < c.spawn.residentsPerFloor; i++) {
        const x = 4 + this.rng() * 19;
        this.zombies.push(this.newZombie(f, x, 6.5 + this.rng() * 2, true));
      }
    }
    this.phase = 'prologue';
    this.left = c.prologueSec;
    this.day = 0;
    this.msg('Bạn mở mắt. Là ngày hôm ấy, 30 giây trước khi mọi thứ sụp đổ. Bạn nhớ hết.');
    this.emit({ k: 'phase', phase: this.phase });
    return true;
  }

  /** Ký ức kiếp trước: một chỗ cất đồ quý mà người này còn nhớ. */
  makeHint(s) {
    const good = this.containers.filter((c) => c.items.some((k) => k === 'riu' || k === 'gay' || k === 'xa'));
    const pool = good.length ? good : this.containers.filter((c) => c.items.length >= 2);
    if (!pool.length) return '';
    const c = pick(this.rng, pool);
    const best = c.items.find(isWeapon) || c.items[0];
    const where = typeof c.room === 'number' ? `phòng ${c.room}` : `${c.room} ${c.f === ROOF ? '' : 'tầng ' + (c.f + 1)}`.trim();
    return `Ký ức kiếp trước: ${KIND_NAME[c.kind]} ở ${where} có ${itemName(best).toLowerCase()}.`;
  }

  newZombie(f, x, y, resident) {
    const c = this.cfg.zombie;
    const hp = c.hp + c.hpPerDay * Math.max(0, this.day - 1);
    return { id: this.nextId++, f, x, y, face: this.rng() * 6.28, hp, maxHp: hp, hitCd: 0, wander: 0, wx: x, wy: y,
      npc: !!resident, look: Math.floor(this.rng() * 4), moving: false, think: 0 };
  }

  /** Chỗ thả zombie: ô trống ở hành lang hoặc cầu thang, không quá sát người sống. */
  spawnZombie() {
    const c = this.cfg;
    if (this.zombies.length >= c.zombie.max) return null;
    const alive = this.living();
    const floors = alive.length ? alive.map((s) => s.f) : [0];
    const f = pick(this.rng, floors);
    for (let tries = 0; tries < 30; tries++) {
      const fromStairs = this.rng() < 0.35 && f !== ROOF;
      const x = fromStairs ? 2.5 : 3 + this.rng() * 21;
      const y = f === ROOF ? 1.5 + this.rng() * 12 : 6.3 + this.rng() * 2.4;
      if (this.hits(f, x, y, c.radius, true)) continue;
      if (alive.some((s) => s.f === f && Math.hypot(s.x - x, s.y - y) < 5)) continue;
      const z = this.newZombie(f, x, y, false);
      this.zombies.push(z);
      return z;
    }
    return null;
  }

  nextPhase() {
    const c = this.cfg;
    if (this.phase === 'prologue') {
      this.phase = 'day'; this.day = 1; this.left = c.daySec;
      for (const z of this.zombies) z.npc = false;
      this.msg('ĐẠI DỊCH BÙNG PHÁT! Hàng xóm của bạn không còn là người nữa.');
      this.spawnQueue = c.spawn.dayBase + c.spawn.dayPerDay;
    } else if (this.phase === 'day') {
      this.phase = 'night'; this.left = c.nightSec;
      this.spawnQueue = c.spawn.nightBase + c.spawn.nightPerDay * this.day;
      this.msg(`Đêm thứ ${this.day}. Điện chập chờn, zombie nhanh và đông hơn.`);
    } else if (this.phase === 'night') {
      if (this.day >= c.days) {
        this.phase = 'rescue'; this.left = c.rescueSec; this.seatsLeft = c.heliSeats;
        this.spawnQueue = c.spawn.nightBase + c.spawn.nightPerDay * this.day;
        this.msg(`Trực thăng cứu hộ đáp xuống sân thượng! Chỉ còn ${c.heliSeats} chỗ.`);
      } else {
        this.phase = 'day'; this.day += 1; this.left = c.daySec;
        // nắng lên, một phần zombie tản ra đường
        const gone = Math.floor(this.zombies.length * c.spawn.dawnLeave);
        for (let i = 0; i < gone; i++) this.zombies.splice(Math.floor(this.rng() * this.zombies.length), 1);
        this.spawnQueue = c.spawn.dayBase + c.spawn.dayPerDay * this.day;
        this.msg(`Ngày thứ ${this.day}. Đồ ăn cạn dần, zombie kéo tới thêm.`);
      }
    } else if (this.phase === 'rescue') {
      this.finish();
      return;
    }
    this.spawnTimer = 0;
    this.emit({ k: 'phase', phase: this.phase, day: this.day });
  }

  finish() {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.left = this.cfg.endSec;
    this.winners = [...this.survivors.values()].filter((s) => s.boarded).map((s) => s.id);
    this.emit({ k: 'phase', phase: 'end', winners: this.winners });
    this.msg(this.winners.length
      ? 'Trực thăng cất cánh. ' + this.winners.map((id) => this.survivors.get(id).name).join(', ') + ' đã sống sót.'
      : 'Không ai thoát khỏi toà nhà.');
  }

  kill(s, by, how) {
    if (!s.alive) return;
    s.alive = false;
    s.hp = 0;
    const items = [...s.inv];
    if (s.wpn !== 'tay') items.push(s.wpn);
    if (items.length) this.addPile(s.f, s.x, s.y, items);
    s.inv = [];
    s.wpn = 'tay';
    if (by && by.kills != null) by.kills++;
    const text = by && by.name ? `${s.name} bị ${by.name} hạ gục` : `${s.name} ${how || 'đã chết'}`;
    this.emit({ k: 'die', id: s.id, f: s.f, x: s.x, y: s.y, by: by && by.id });
    this.msg(text + '.');
  }
  addPile(f, x, y, items) {
    const p = { id: 'p' + this.nextId++, f, x, y, kind: 'pile', items };
    this.piles.push(p);
    this.emit({ k: 'pile', pile: p });
  }

  /** Người chơi thật gửi vị trí (client tự đi); server kiểm tra sơ bộ để chống dịch chuyển. */
  setPos(id, f, x, y, face) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase === 'lobby' || this.phase === 'end') return false;
    if (![f, x, y, face].every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
    if (f !== s.f) {
      if (Math.abs(f - s.f) !== 1 || f < 0 || f >= FLOORS || Math.hypot(s.x - 1.5, s.y - 7.5) > 2.6) return false;
    } else {
      const dt = Math.max(0.05, this.t - s.lastPosT);
      if (Math.hypot(x - s.x, y - s.y) > this.cfg.speed * dt * 1.6 + 0.6) return false;
    }
    if (this.hits(f, x, y, this.cfg.radius * 0.8, false)) return false;
    s.f = f; s.x = x; s.y = y; s.face = face; s.lastPosT = this.t;
    s.moving = true;
    return true;
  }

  /** Vung vũ khí theo hướng nhìn; trúng zombie và (sau khi dịch bùng) cả người khác. */
  attack(id, face) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || s.atkCd > 0) return false;
    if (this.phase === 'lobby' || this.phase === 'end') return false;
    if (typeof face === 'number' && Number.isFinite(face)) s.face = face;
    const w = this.cfg.weapons[s.wpn];
    s.atkCd = w.cd;
    s.atkT = 0.25;
    this.emit({ k: 'swing', id: s.id, f: s.f });
    const reach = w.range + this.cfg.radius;
    const inArc = (e) => e.f === s.f && dist(e, s) <= reach && Math.abs(angDiff(Math.atan2(e.y - s.y, e.x - s.x), s.face)) < 1.0;
    const targets = [];
    for (const z of this.zombies) if (!z.npc && inArc(z)) targets.push(z);
    if (this.phase !== 'prologue') for (const o of this.living()) if (o !== s && inArc(o)) targets.push(o);
    targets.sort((a, b) => dist(a, s) - dist(b, s));
    for (const e of targets.slice(0, 2)) {
      e.hp -= w.dmg;
      const kx = (e.x - s.x) / (dist(e, s) || 1), ky = (e.y - s.y) / (dist(e, s) || 1);
      if (e.maxHp) this.move(e, kx * 0.45, ky * 0.45, true); // đẩy lùi zombie
      this.emit({ k: 'hit', f: e.f, x: e.x, y: e.y, z: !!e.maxHp, id: e.id, by: s.id });
      if (e.maxHp) {
        if (e.hp <= 0) {
          this.zombies.splice(this.zombies.indexOf(e), 1);
          s.kills++;
          this.emit({ k: 'zdie', id: e.id, f: e.f, x: e.x, y: e.y });
          if (this.rng() < 0.15) this.addPile(e.f, e.x, e.y, [weighted(this.rng, this.cfg.loot.cabinet)]);
        }
      } else if (e.hp <= 0) this.kill(e, s);
    }
    return true;
  }

  /** Thứ lục được gần nhất (tủ hoặc đống đồ) trong tầm tay. */
  nearestLoot(s) {
    let best = null, bd = this.cfg.interactRange;
    for (const c of this.containers) {
      if (c.f !== s.f || !c.items.length) continue;
      const d = Math.hypot(c.x + 0.5 - s.x, c.y + 0.5 - s.y);
      if (d < bd) { bd = d; best = c; }
    }
    for (const p of this.piles) {
      if (p.f !== s.f) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** Lục đồ: vũ khí tốt hơn thì cầm luôn, đồ dùng thì bỏ túi tới khi đầy. */
  loot(id, prefer) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase === 'lobby' || this.phase === 'end') return null;
    const near = prefer && prefer.f === s.f && Math.hypot((prefer.kind === 'pile' ? prefer.x : prefer.x + 0.5) - s.x,
      (prefer.kind === 'pile' ? prefer.y : prefer.y + 0.5) - s.y) < this.cfg.interactRange;
    const c = near ? prefer : this.nearestLoot(s);
    if (!c) return null;
    const got = [];
    const keep = [];
    for (const k of c.items) {
      if (isWeapon(k)) {
        if (this.cfg.weapons[k].dmg > this.cfg.weapons[s.wpn].dmg) {
          if (s.wpn !== 'tay') keep.push(s.wpn);
          s.wpn = k; got.push(k);
        } else keep.push(k);
      } else if (s.inv.length < this.cfg.invSlots && !(s.bot && s.inv.filter((i) => i === k).length >= 2 && !this.cfg.items[k].food)) {
        s.inv.push(k); got.push(k);
      } else keep.push(k);
    }
    c.items = keep;
    if (c.kind === 'pile' && !keep.length) this.piles.splice(this.piles.indexOf(c), 1);
    this.emit({ k: 'loot', id: s.id, cid: c.id, pile: c.kind === 'pile', left: keep.length, got });
    return got;
  }

  /** Dùng món ở ô túi: ăn uống, băng bó, hoặc đóng ván chặn cửa gần nhất. */
  use(id, slot) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded) return false;
    const k = s.inv[slot];
    const it = k && this.cfg.items[k];
    if (!it) return false;
    if (it.barricade) {
      let door = null, bd = this.cfg.interactRange;
      for (const d of this.doors) {
        if (d.f !== s.f || d.barricaded) continue;
        const dd = Math.hypot(d.x + 0.5 - s.x, d.y + 0.5 - s.y);
        if (dd < bd) { bd = dd; door = d; }
      }
      if (!door) { this.msg('Không có cửa nào gần để đóng ván.', s.id); return false; }
      door.barricaded = true;
      door.hp = this.cfg.doorHp;
      this.emit({ k: 'door', id: door.id, barricaded: true, hp: door.hp });
    } else {
      if (it.food) s.hunger = Math.min(100, s.hunger + it.food);
      if (it.hp) s.hp = Math.min(this.cfg.hp, s.hp + it.hp);
      this.emit({ k: 'use', id: s.id, item: k });
    }
    s.inv.splice(slot, 1);
    return true;
  }

  /** Lên trực thăng: đứng trên bãi đáp sân thượng khi còn chỗ. */
  board(id) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase !== 'rescue' || this.seatsLeft <= 0) return false;
    if (this.tile(s.f, Math.floor(s.x), Math.floor(s.y)) !== T.PAD) return false;
    s.boarded = true;
    this.seatsLeft--;
    this.emit({ k: 'board', id: s.id });
    this.msg(`${s.name} đã leo lên trực thăng! Còn ${this.seatsLeft} chỗ.`);
    if (this.seatsLeft <= 0) this.finish();
    return true;
  }

  /** Một bước mô phỏng dt giây. */
  step(dt) {
    if (this.phase === 'lobby') return;
    this.t += dt;
    this.left -= dt;
    if (this.phase === 'end') {
      if (this.left <= 0) this.reset();
      return;
    }
    if (this.left <= 0) this.nextPhase();
    if (this.phase === 'end') return;
    const c = this.cfg;
    // zombie mới kéo tới rải rác trong pha
    if (this.spawnQueue > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnZombie();
        this.spawnQueue--;
        const span = this.phase === 'night' ? c.nightSec : this.phase === 'rescue' ? c.rescueSec : c.daySec;
        this.spawnTimer = (span * 0.7) / Math.max(1, this.spawnQueue + 1);
      }
    }
    for (const s of this.survivors.values()) {
      if (!s.alive || s.boarded) continue;
      s.atkCd = Math.max(0, s.atkCd - dt);
      s.atkT = Math.max(0, s.atkT - dt);
      s.moving = false;
      if (this.phase !== 'prologue') {
        s.hunger = Math.max(0, s.hunger - c.hungerDrainPerSec * dt);
        if (s.hunger <= 0) {
          s.hp -= c.starveDmgPerSec * dt;
          if (s.hp <= 0) { this.kill(s, null, 'chết đói'); continue; }
        }
      }
      if (s.bot) this.botThink(s, dt);
    }
    for (const z of [...this.zombies]) this.zombieThink(z, dt);
    // zombie không chồng lên nhau
    for (let i = 0; i < this.zombies.length; i++) {
      const a = this.zombies[i];
      for (let j = i + 1; j < this.zombies.length; j++) {
        const b = this.zombies[j];
        if (a.f !== b.f) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 0.6) {
          const p = (0.6 - d) / 2;
          this.move(a, (-dx / d) * p, (-dy / d) * p, true);
          this.move(b, (dx / d) * p, (dy / d) * p, true);
        }
      }
    }
    const humans = [...this.survivors.values()].filter((s) => !s.bot && !s.gone);
    if (humans.length && this.phase !== 'prologue' && humans.every((s) => !s.alive || s.boarded) && this.phase !== 'rescue') this.finish();
    else if (this.living().length === 0) this.finish();
  }

  zombieThink(z, dt) {
    const c = this.cfg;
    const zc = c.zombie;
    z.hitCd = Math.max(0, z.hitCd - dt);
    z.moving = false;
    const night = this.phase === 'night' || this.phase === 'rescue';
    if (z.npc) {
      // hàng xóm đi dạo trước giờ G
      if (dist(z, { x: z.wx, y: z.wy }) < 0.3 || (z.wander -= dt) <= 0) {
        z.wx = 3 + this.rng() * 21; z.wy = 6.4 + this.rng() * 2.2; z.wander = 3 + this.rng() * 4;
      }
      this.walkTo(z, z.wx, z.wy, 0.9, dt, true);
      return;
    }
    const sp = (night ? zc.speedNight : zc.speedDay) + zc.speedPerDay * (this.day - 1);
    const sight = night ? zc.sightNight : zc.sightDay;
    let tgt = null, td = sight;
    for (const s of this.living()) {
      if (s.f !== z.f) continue;
      const d = dist(s, z);
      if (d < td) { td = d; tgt = s; }
    }
    if (tgt) {
      if (td < zc.range + c.radius) {
        z.face = Math.atan2(tgt.y - z.y, tgt.x - z.x);
        if (z.hitCd <= 0) {
          z.hitCd = zc.hitCd;
          tgt.hp -= zc.dmg + zc.dmgPerDay * (this.day - 1);
          this.emit({ k: 'bite', id: z.id, tgt: tgt.id, f: z.f, x: tgt.x, y: tgt.y });
          if (tgt.hp <= 0) this.kill(tgt, null, 'bị zombie cắn chết');
        }
        return;
      }
      if (td < 1.4) { this.walkTo(z, tgt.x, tgt.y, sp, dt, true); return; }
      const fld = this.field(z.f, [[Math.floor(tgt.x), Math.floor(tgt.y)]], true, 's' + tgt.id + ':' + Math.floor(tgt.x) + ',' + Math.floor(tgt.y));
      this.zombieStep(z, fld, sp, dt);
      return;
    }
    // đêm xuống thì lùng sang tầng có người
    const others = this.living().filter((s) => s.f !== z.f);
    if (night && others.length && (z.hunt || this.rng() < dt * 0.15)) {
      const s = z.hunt && this.survivors.get(z.hunt);
      const target = s && s.alive && s.f !== z.f ? s : pick(this.rng, others);
      z.hunt = target.id;
      const st = target.f > z.f ? UP_TILE : DOWN_TILE;
      if (this.tile(z.f, st[0], st[1]) === (target.f > z.f ? T.UP : T.DOWN)) {
        const fld = this.field(z.f, [st], true, 'st' + st[1]);
        this.zombieStep(z, fld, sp * 0.85, dt);
        if (this.stairs(z)) z.hunt = null;
        return;
      }
    }
    z.onStair = this.tile(z.f, Math.floor(z.x), Math.floor(z.y)) === T.UP || this.tile(z.f, Math.floor(z.x), Math.floor(z.y)) === T.DOWN;
    if (dist(z, { x: z.wx, y: z.wy }) < 0.3 || (z.wander -= dt) <= 0) {
      z.wx = z.x + (this.rng() - 0.5) * 6; z.wy = z.y + (this.rng() - 0.5) * 6; z.wander = 2 + this.rng() * 4;
    }
    this.walkTo(z, z.wx, z.wy, sp * 0.4, dt, true);
  }

  /** Zombie đi theo bản đồ khoảng cách; gặp cửa chặn ván thì đập. */
  zombieStep(z, fld, sp, dt) {
    const n = this.nextStep(z, fld);
    if (!n) return;
    const d = this.tile(z.f, n.tx, n.ty) === T.DOOR && this.doorAt(z.f, n.tx, n.ty);
    if (d && d.barricaded && Math.hypot(n.x - z.x, n.y - z.y) < 1.25) {
      z.face = Math.atan2(n.y - z.y, n.x - z.x);
      if (z.hitCd <= 0) {
        z.hitCd = this.cfg.zombie.hitCd;
        d.hp -= this.cfg.zombie.doorDmg;
        if (d.hp <= 0) { d.barricaded = false; d.hp = 0; }
        this.emit({ k: 'door', id: d.id, barricaded: d.barricaded, hp: d.hp, bash: true });
      }
      return;
    }
    this.walkTo(z, n.x, n.y, sp, dt, true);
  }

  /** Người chơi máy: ăn khi đói, băng khi đau, đánh zombie gần, tranh đồ, cuối cùng lên trực thăng. */
  botThink(s, dt) {
    const c = this.cfg;
    const w = c.weapons[s.wpn];
    if (s.hunger < 45) { const i = s.inv.findIndex((k) => c.items[k] && c.items[k].food); if (i >= 0) this.use(s.id, i); }
    if (s.hp < 55) { const i = s.inv.indexOf('bang'); if (i >= 0) this.use(s.id, i); }
    // mối nguy gần nhất
    let z = null, zd = 3.2;
    for (const e of this.zombies) if (!e.npc && e.f === s.f && dist(e, s) < zd) { zd = dist(e, s); z = e; }
    const brave = w.dmg >= 20 ? s.hp > 25 : s.hp > 60 && zd < 1.6;
    if (z && (brave || zd < 1.2)) {
      if (zd > w.range) this.walkTo(s, z.x, z.y, c.speed * 0.9, dt, false);
      else { s.face = Math.atan2(z.y - s.y, z.x - s.x); this.attack(s.id, s.face); }
      return;
    }
    if (z) { this.walkTo(s, s.x - (z.x - s.x), s.y - (z.y - s.y), c.speed, dt, false); this.stairs(s); return; }
    // tranh giành: kẻ hung hăng đánh người yếu, ai cũng đánh nhau giành ghế trực thăng
    if (this.phase !== 'prologue') {
      for (const o of this.living()) {
        if (o === s || o.f !== s.f) continue;
        const d = dist(o, s);
        const fight = (this.phase === 'rescue' && s.f === ROOF && d < 2.2) || (s.aggressive && o.hp < 45 && d < 3);
        if (!fight) continue;
        if (d > w.range) this.walkTo(s, o.x, o.y, c.speed * 0.9, dt, false);
        else { s.face = Math.atan2(o.y - s.y, o.x - s.x); this.attack(s.id, s.face); }
        return;
      }
    }
    // lên sân thượng khi trực thăng tới
    if (this.phase === 'rescue') {
      if (s.f < ROOF) { this.goStairs(s, UP_TILE, dt); return; }
      if (this.tile(s.f, Math.floor(s.x), Math.floor(s.y)) === T.PAD) { this.board(s.id); return; }
      const fld = this.field(s.f, [[17, 7], [18, 7]], false, 'pad');
      const n = this.nextStep(s, fld);
      if (n) this.walkTo(s, n.x, n.y, c.speed, dt, false);
      return;
    }
    // đêm xuống: trốn vào căn hộ gần nhất, có ván thì chặn cửa
    if (this.phase === 'night' && s.f !== ROOF) {
      if (!s.hide || s.hide.f !== s.f) {
        s.hide = this.apts.filter((a) => a.f === s.f).sort((a, b) => Math.hypot(a.door[0] - s.x, a.door[1] - s.y) - Math.hypot(b.door[0] - s.x, b.door[1] - s.y))[0];
      }
      const a = s.hide;
      const iy = a.ya === 1 ? a.door[1] - 1 : a.door[1] + 1;
      const fld = this.field(s.f, [[a.door[0], iy]], false, 'h' + a.room);
      const n = this.nextStep(s, fld);
      if (n) { this.walkTo(s, n.x, n.y, c.speed, dt, false); return; }
      const d = this.doorAt(s.f, a.door[0], a.door[1]);
      const v = s.inv.indexOf('van');
      if (d && !d.barricaded && v >= 0) this.use(s.id, v);
      return;
    }
    s.hide = null;
    // đi lục đồ: tủ còn đồ gần nhất trên tầng, hết thì đổi tầng
    s.think -= dt;
    if (!s.goal || s.think <= 0 || !s.goal.items.length || s.goal.f !== s.f) {
      s.think = 1.5;
      const here = [...this.containers, ...this.piles].filter((k) => k.f === s.f && k.items.length && this.wants(s, k));
      if (here.length) s.goal = here.sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
      else {
        s.goal = null;
        const elsewhere = this.containers.filter((k) => k.f !== s.f && k.items.length && this.wants(s, k));
        if (elsewhere.length) s.wantFloor = pick(this.rng, elsewhere).f;
        else s.wantFloor = null;
      }
    }
    if (s.goal) {
      const g = s.goal;
      const gx = g.kind === 'pile' ? g.x : g.x + 0.5, gy = g.kind === 'pile' ? g.y : g.y + 0.5;
      if (Math.hypot(gx - s.x, gy - s.y) < c.interactRange * 0.9) { this.loot(s.id, g); s.goal = null; return; }
      const src = [];
      const tx = Math.floor(gx), ty = Math.floor(gy);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!this.blocked(s.f, tx + dx, ty + dy, false)) src.push([tx + dx, ty + dy]);
      const fld = this.field(s.f, src, false, 'g' + tx + ',' + ty);
      const n = this.nextStep(s, fld);
      if (n) this.walkTo(s, n.x, n.y, c.speed * 0.8, dt, false);
      else this.walkTo(s, gx, gy, c.speed * 0.8, dt, false);
      return;
    }
    if (s.wantFloor != null && s.wantFloor !== s.f) { this.goStairs(s, s.wantFloor > s.f ? UP_TILE : DOWN_TILE, dt); return; }
    // không còn gì: đứng canh giữa hành lang
    this.walkTo(s, 12.5, 7.5, c.speed * 0.4, dt, false);
  }
  wants(s, k) {
    const c = this.cfg;
    return k.items.some((i) => (isWeapon(i) ? c.weapons[i].dmg > c.weapons[s.wpn].dmg
      : s.inv.length < c.invSlots && (c.items[i].food || s.inv.filter((j) => j === i).length < 2)));
  }
  goStairs(s, st, dt) {
    const fld = this.field(s.f, [st], false, 'st' + st[1]);
    const n = this.nextStep(s, fld);
    if (n) this.walkTo(s, n.x, n.y, this.cfg.speed, dt, false);
    else this.walkTo(s, st[0] + 0.5, st[1] + 0.5, this.cfg.speed, dt, false);
    this.stairs(s);
  }

  /** Bản đồ tĩnh gửi một lần khi vào phòng / bắt đầu trận. */
  mapInfo() {
    return {
      W, H, FLOORS, ROOF,
      tiles: this.tiles.map((g) => Array.from(g)),
      containers: this.containers.map((c) => ({ id: c.id, f: c.f, x: c.x, y: c.y, kind: c.kind, n: c.items.length })),
      furniture: this.furniture,
      doors: this.doors.map((d) => ({ id: d.id, f: d.f, x: d.x, y: d.y, room: d.room, barricaded: d.barricaded, hp: d.hp })),
      apts: this.apts.map((a) => ({ f: a.f, room: a.room, x0: a.x0, x1: a.x1, ya: a.ya, yb: a.yb })),
      piles: this.piles.map((p) => ({ id: p.id, f: p.f, x: p.x, y: p.y, n: p.items.length })),
    };
  }

  /** Ảnh chụp trạng thái động (gửi ~10 lần/giây). */
  snapshot() {
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      ph: this.phase, day: this.day, left: Math.max(0, Math.ceil(this.left)), seats: this.seatsLeft,
      s: [...this.survivors.values()].filter((s) => !s.spectator || this.phase === 'lobby').map((s) => ({
        id: s.id, n: s.name, b: s.bot ? 1 : 0, c: s.color, f: s.f, x: r2(s.x), y: r2(s.y), a: r2(s.face),
        hp: Math.ceil(s.hp), w: s.wpn, al: s.alive ? 1 : 0, bd: s.boarded ? 1 : 0, at: s.atkT > 0 ? 1 : 0, mv: s.moving ? 1 : 0, k: s.kills,
      })),
      z: this.zombies.map((z) => [z.id, z.f, r2(z.x), r2(z.y), r2(z.face), Math.round((z.hp / z.maxHp) * 100), z.npc ? 1 : 0, z.look, z.moving ? 1 : 0]),
    };
  }
  /** Phần riêng của một người: túi đồ, độ đói, ký ức. */
  private(id) {
    const s = this.survivors.get(id);
    if (!s) return null;
    return { inv: s.inv, hunger: Math.ceil(s.hunger), hint: s.hint, apt: s.apt };
  }
}

module.exports = { Game, buildMap, makeRng, W, H, FLOORS, ROOF, T, UP_TILE, DOWN_TILE, KIND_NAME, itemName };
