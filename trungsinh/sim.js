// Mô phỏng "Trùng Sinh: 30 Giây": bản đồ chung cư, zombie, người chơi máy, ngày đêm, trực thăng,
// lục rương theo ô, tiếng động, chế tạo, sự kiện đêm, liên minh và ký ức trùng sinh.
// Không đụng tới mạng hay đồng hồ thật: server gọi game.step(dt), test gọi trực tiếp.
// Toạ độ tính bằng ô: ô (x, y) phủ [x, x+1) × [y, y+1); y tăng về phía nam (phía camera).
'use strict';
const { CONFIG } = require('./config');

const W = 26;
const H = 15;
// Các "tầng" của bản đồ: toà A (4 tầng + sân thượng có bãi đáp), toà B bên cạnh (3 tầng + mái), cống ngầm.
const LEVELS = [
  { b: 'A', n: 0, name: 'Tầng 1', short: 'T1' }, { b: 'A', n: 1, name: 'Tầng 2', short: 'T2' },
  { b: 'A', n: 2, name: 'Tầng 3', short: 'T3' }, { b: 'A', n: 3, name: 'Tầng 4', short: 'T4' },
  { b: 'A', n: 4, roof: true, name: 'Sân thượng', short: 'ST' },
  { b: 'B', n: 0, name: 'Toà B · Tầng 1', short: 'B1' }, { b: 'B', n: 1, name: 'Toà B · Tầng 2', short: 'B2' },
  { b: 'B', n: 2, name: 'Toà B · Tầng 3', short: 'B3' }, { b: 'B', n: 3, roof: true, name: 'Toà B · Mái', short: 'BM' },
  { b: 'S', n: -1, sewer: true, name: 'Cống ngầm', short: 'CỐNG' },
];
const FLOORS = LEVELS.length;
const ROOF = 4; // sân thượng toà A: trực thăng đáp ở đây
const ROOF_B = 8;
const SEWER = 9;
const isRoof = (f) => !!(LEVELS[f] && LEVELS[f].roof);
const T = { FLOOR: 0, WALL: 1, DOOR: 2, UP: 3, DOWN: 4, SOLID: 5, PAD: 6, WINDOW: 7, HOLE: 8, LINK: 9 };
/** Số phòng toà B lưu là 1000 + số phòng; hiện ra thành "B105". */
const roomName = (r) => (typeof r === 'number' && r >= 1000 ? 'B' + (r - 1000) : String(r));
const UP_TILE = [1, 6];
const DOWN_TILE = [1, 8];
const APT_COLS = [[4, 9], [11, 16], [18, 24]];
const MODE = { SNEAK: 0, WALK: 1, RUN: 2 };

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
const isWeapon = (k) => !!CONFIG.weapons[k];
const tierOf = (k) => (CONFIG.weapons[k] ? CONFIG.weapons[k].tier : -1);
const itemName = (k) => (CONFIG.weapons[k] || CONFIG.items[k] || { name: k }).name;
const KIND_NAME = { fridge: 'tủ lạnh', cabinet: 'tủ bếp', wardrobe: 'tủ quần áo', desk: 'bàn làm việc', toolbox: 'thùng đồ nghề',
  safe: 'két sắt', airdrop: 'thùng tiếp tế', pile: 'đống đồ', stash: 'hộp đồ giấu' };

/**
 * Xếp đồ vào lưới rương (first-fit, từ trái sang phải, trên xuống dưới).
 * @param {{k: string}[]} items
 * @returns {{x: number, y: number, w: number, h: number}[]} vị trí từng món (món không vừa thì xếp chồng ở góc)
 */
function packGrid(items, cfg = CONFIG) {
  const { cols, rows } = cfg.grid;
  const used = new Uint8Array(cols * rows);
  return items.map((it) => {
    const [w, h] = cfg.itemSize[it.k] || [1, 1];
    for (let y = 0; y + h <= rows; y++) {
      for (let x = 0; x + w <= cols; x++) {
        let ok = true;
        for (let dy = 0; dy < h && ok; dy++) for (let dx = 0; dx < w && ok; dx++) if (used[(y + dy) * cols + x + dx]) ok = false;
        if (!ok) continue;
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) used[(y + dy) * cols + x + dx] = 1;
        return { x, y, w, h };
      }
    }
    return { x: 0, y: 0, w, h };
  });
}

/**
 * Dựng bản đồ: toà A 4 tầng x 6 căn + sân thượng có bãi đáp, toà B 3 tầng x 6 căn + mái,
 * cống ngầm bên dưới nối hai toà. Mỗi tầng một két sắt.
 * Cổng (portals) nối các tầng: cầu thang, nắp cống (có cái mọc ngay trong căn hộ), cầu tạm giữa hai mái
 * và ván bắc qua cửa sổ tầng 3 (hai cái này link = true: chỉ mở từ ngày 2).
 * @param {() => number} rng
 * @param {{n: number}} uid bộ đếm mã vật phẩm
 */
function buildMap(rng, uid = { n: 1 }) {
  const tiles = [];
  const containers = [];
  const furniture = [];
  const doors = [];
  const apts = [];
  const portals = [];
  const solid = (f, x, y) => { tiles[f][y * W + x] = T.SOLID; };
  const addC = (f, x, y, kind, room) => {
    solid(f, x, y);
    containers.push({ id: containers.length, f, x, y, kind, room, items: [] });
  };
  for (let f = 0; f < FLOORS; f++) {
    const lv = LEVELS[f];
    const g = new Uint8Array(W * H).fill(T.WALL);
    tiles.push(g);
    const set = (x, y, v) => { g[y * W + x] = v; };
    const rect = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, T.FLOOR); };
    if (lv.sewer) {
      // đường cống chính chạy ngang, bốn hầm góc có thang lên, hai hầm giữa có đồ giấu
      rect(1, 6, 24, 8);
      for (const [x0, x1] of [[2, 6], [10, 15], [19, 23]]) {
        rect(x0, 1, x1, 4); rect(x0, 10, x1, 13);
        const cx = Math.floor((x0 + x1) / 2);
        rect(cx, 5, cx + 1, 5); rect(cx, 9, cx + 1, 9);
      }
      addC(f, 12, 1, 'stash', 'Cống ngầm');
      addC(f, 13, 13, 'stash', 'Cống ngầm');
      furniture.push({ f, kind: 'pipe', x: 8, y: 6, w: 1, h: 1, flat: true }, { f, kind: 'pipe', x: 17, y: 8, w: 1, h: 1, flat: true });
      continue;
    }
    const first = lv.n === 0;
    if (lv.roof) {
      rect(1, 1, W - 2, H - 2);
      set(DOWN_TILE[0], DOWN_TILE[1], T.DOWN);
      const mine = [];
      if (f === ROOF) {
        for (let y = 5; y <= 9; y++) for (let x = 15; x <= 20; x++) set(x, y, T.PAD);
        mine.push({ f, kind: 'tank', x: 5, y: 2, w: 2, h: 2 }, { f, kind: 'tank', x: 5, y: 11, w: 2, h: 2 },
          { f, kind: 'ac', x: 10, y: 1, w: 1, h: 1 }, { f, kind: 'ac', x: 11, y: 1, w: 1, h: 1 },
          { f, kind: 'ac', x: 23, y: 13, w: 1, h: 1 });
      } else {
        mine.push({ f, kind: 'tank', x: 11, y: 2, w: 2, h: 2 }, { f, kind: 'tank', x: 16, y: 11, w: 2, h: 2 },
          { f, kind: 'ac', x: 20, y: 1, w: 1, h: 1 }, { f, kind: 'ac', x: 21, y: 1, w: 1, h: 1 }, { f, kind: 'ac', x: 6, y: 13, w: 1, h: 1 });
      }
      furniture.push(...mine);
      for (const fu of mine) for (let dy = 0; dy < fu.h; dy++) for (let dx = 0; dx < fu.w; dx++) solid(f, fu.x + dx, fu.y + dy);
      addC(f, 23, f === ROOF ? 1 : 13, 'toolbox', f === ROOF ? 'Sân thượng' : 'Mái toà B');
      continue;
    }
    rect(1, 6, 24, 8);
    set(UP_TILE[0], UP_TILE[1], T.UP);
    if (!first) set(DOWN_TILE[0], DOWN_TILE[1], T.DOWN);
    const safeApt = Math.floor(rng() * 6);
    APT_COLS.forEach(([x0, x1], i) => {
      for (const north of [true, false]) {
        const ya = north ? 1 : 10;
        const yb = north ? 4 : 13;
        rect(x0, ya, x1, yb);
        const dx = x0 + 2;
        const dy = north ? 5 : 9;
        set(dx, dy, T.DOOR);
        const n = north ? i + 1 : i + 4;
        const room = (lv.b === 'B' ? 1000 : 0) + (lv.n + 1) * 100 + n;
        doors.push({ id: doors.length, f, x: dx, y: dy, hp: 0, closed: false, owner: null, planks: 0, broken: false, barricaded: false, room });
        const wy = north ? 0 : H - 1;
        for (let x = x0; x <= x1; x++) if ((x - x0) % 2 === 1) set(x, wy, T.WINDOW);
        if (x1 === 24) for (let y = ya; y <= yb; y++) if ((y - ya) % 2 === 1) set(W - 1, y, T.WINDOW);
        const far = north ? ya : yb;
        const near = north ? yb : ya;
        const step = north ? 1 : -1;
        apts.push({ f, room, x0, x1, ya, yb, cx: (x0 + x1 + 1) / 2, cy: (ya + yb + 1) / 2, door: [dx, dy] });
        addC(f, x0, far, 'fridge', room);
        addC(f, x0 + 1, far, 'cabinet', room);
        const by = north ? far : far - 1;
        furniture.push({ f, kind: 'bed', x: x1 - 1, y: by, w: 2, h: 2, room });
        solid(f, x1 - 1, by); solid(f, x1, by); solid(f, x1 - 1, by + 1); solid(f, x1, by + 1);
        addC(f, x1, near, 'wardrobe', room);
        if (n - 1 === safeApt) addC(f, x0 + 1, far + step * 2, 'safe', room);
        if (rng() < 0.7) addC(f, x0, far + step * 2, 'desk', room);
        furniture.push({ f, kind: 'sofa', x: x0 + 3, y: far + step * 2, w: 1, h: 1, room });
        solid(f, x0 + 3, far + step * 2);
        furniture.push({ f, kind: 'rug', x: x0 + 2, y: far + step, w: 2, h: 1, room, flat: true });
        if (x1 - x0 >= 6) furniture.push({ f, kind: 'plant', x: x1 - 2, y: near, w: 1, h: 1, room, flat: true });
      }
    });
    addC(f, 24, 6, 'toolbox', 'Hành lang');
    furniture.push({ f, kind: 'bench', x: 14, y: 8, w: 1, h: 1, flat: true });
    if (first) { set(22, 7, T.HOLE); set(14, 13, T.HOLE); } // nắp cống ở hành lang và trong căn 105
  }
  // cổng nối: cầu thang mỗi toà, nắp cống xuống cống ngầm, cầu tạm giữa mái, ván qua cửa sổ tầng 3
  const pair = (kind, a, b, link) => {
    const pa = { id: portals.length, f: a[0], x: a[1], y: a[2], kind, link: !!link };
    const pb = { id: portals.length + 1, f: b[0], x: b[1], y: b[2], kind, link: !!link };
    pa.to = { f: pb.f, x: pb.x, y: pb.y }; pb.to = { f: pa.f, x: pa.x, y: pa.y };
    portals.push(pa, pb);
  };
  for (const list of [[0, 1, 2, 3, 4], [5, 6, 7, 8]]) {
    for (let i = 0; i + 1 < list.length; i++) pair('stairs', [list[i], UP_TILE[0], UP_TILE[1]], [list[i + 1], DOWN_TILE[0], DOWN_TILE[1]]);
  }
  pair('hole', [0, 22, 7], [SEWER, 3, 2]);
  pair('hole', [0, 14, 13], [SEWER, 3, 12]);
  pair('hole', [5, 22, 7], [SEWER, 22, 2]);
  pair('hole', [5, 14, 13], [SEWER, 22, 12]);
  for (const [x, y] of [[3, 2], [3, 12], [22, 2], [22, 12]]) tiles[SEWER][y * W + x] = T.HOLE;
  pair('bridge', [ROOF, W - 1, 7], [ROOF_B, 0, 7], true);
  pair('plank', [2, W - 1, 7], [7, 0, 7], true);
  for (const p of portals) if (p.link) tiles[p.f][p.y * W + p.x] = T.LINK;
  for (const c of containers) fillContainer(c, rng, uid);
  return { tiles, containers, furniture, doors, apts, portals };
}
function fillContainer(c, rng, uid) {
  const [lo, hi] = CONFIG.lootCount[c.kind];
  const n = lo + Math.floor(rng() * (hi - lo + 1));
  for (let i = 0; i < n; i++) c.items.push({ k: weighted(rng, CONFIG.loot[c.kind]), u: uid.n++ });
}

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

  /** Về phòng chờ, giữ người chơi thật (và ký ức của họ), dựng lại toà nhà. */
  reset() {
    this.rng = makeRng(this.seed++);
    this.uid = { n: 1 };
    const m = buildMap(this.rng, this.uid);
    Object.assign(this, m);
    this.zombies = [];
    this.piles = [];
    this.fires = [];
    this.lures = [];
    this.noises = [];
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
    this.spawnCarry = 0.5; // phần lẻ dồn sang đợt sau (0.5 để làm tròn gần nhất)
    this.event = null;
    this.nightEvents = [];
    this.fieldCache = new Map();
    this.routeCache = null;
    this.mapVersion = (this.mapVersion || 0) + 1;
    for (const [id, s] of [...this.survivors]) {
      if (s.bot) this.survivors.delete(id);
      else Object.assign(s, this.freshSurvivor(s.name, false, s.color), { id, mem: s.mem, gone: s.gone });
    }
  }

  freshSurvivor(name, bot, color) {
    const c = this.cfg;
    return { name, bot, color, f: 0, x: 2.5, y: 7.5, face: 0, hp: c.hp, hunger: c.hungerMax, healT: 0, inv: [], wpn: 'tay',
      alive: true, boarded: false, atkCd: 0, atkT: 0, onStair: false, kills: 0, hints: [], apt: null,
      lastPosT: 0, think: 0, goal: null, aggressive: false, mode: MODE.WALK, noiseR: 0, team: null, ammo: { dan: 0, ten: 0 },
      invites: new Set(), seen: new Set(), search: null, mem: new Set(), newMem: null };
  }

  /** Thêm người chơi thật; mem là ký ức trùng sinh mang theo từ các lần trước. */
  addHuman(id, name, color, mem) {
    if (this.survivors.has(id)) { const s = this.survivors.get(id); s.gone = false; return true; }
    const humans = [...this.survivors.values()].filter((s) => !s.bot && !s.gone).length;
    if (humans >= this.cfg.maxHumans) return false;
    const s = Object.assign(this.freshSurvivor(name, false, color), { id });
    for (const k of mem || []) if (this.cfg.memories[k]) s.mem.add(k);
    if (this.phase !== 'lobby') { s.alive = false; s.spectator = true; }
    this.survivors.set(id, s);
    return true;
  }
  removeHuman(id) {
    const s = this.survivors.get(id);
    if (!s) return;
    if (this.phase === 'lobby') this.survivors.delete(id);
    else if (s.alive && !s.boarded) this.kill(s, null, 'bỏ chạy khỏi trận');
    s.gone = true;
  }

  tile(f, x, y) {
    if (f < 0 || f >= FLOORS || x < 0 || y < 0 || x >= W || y >= H) return T.WALL;
    return this.tiles[f][y * W + x];
  }
  doorAt(f, x, y) {
    return this.doors.find((d) => d.f === f && d.x === x && d.y === y);
  }
  /**
   * Ô có chặn bước đi không. who = true: zombie (và đạn, bom) bị mọi cửa đóng cản;
   * who = một người: cửa đóng chỉ cho chủ cửa và liên minh của chủ đi qua; who = false: tìm đường, coi cửa như mở.
   */
  blocked(f, x, y, who) {
    const t = this.tile(f, x, y);
    if (t === T.WALL || t === T.SOLID || t === T.WINDOW) return true;
    if (t === T.LINK && !this.linksOpen()) return true;
    if (who && t === T.DOOR) { const d = this.doorAt(f, x, y); return !!(d && !this.canPass(d, who)); }
    return false;
  }
  /** Ai được đi qua cửa: cửa mở thì ai cũng qua; cửa đóng chỉ chủ cửa và đồng minh của chủ. */
  canPass(d, who) {
    if (!d.closed) return true;
    if (!who || who === true || !who.id) return false;
    if (d.owner === who.id) return true;
    const o = this.survivors.get(d.owner);
    return !!(o && o.alive && o.team && o.team === who.team);
  }
  /** Hình tròn bán kính r tại (x, y) có chạm ô chặn không. */
  hits(f, x, y, r, who) {
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (this.blocked(f, tx, ty, who)) return true;
      }
    }
    return false;
  }
  /** Dời e một đoạn, trượt dọc tường; zombie = true cho zombie, còn lại tính theo chính người e. */
  move(e, dx, dy, zombie) {
    const r = this.cfg.radius;
    const who = zombie ? true : e;
    if (!this.hits(e.f, e.x + dx, e.y, r, who)) e.x += dx;
    if (!this.hits(e.f, e.x, e.y + dy, r, who)) e.y += dy;
  }

  /** Cầu tạm giữa hai mái và ván qua cửa sổ chỉ bắc xong từ ngày 2. */
  linksOpen() {
    return this.day >= 2 && this.phase !== 'lobby' && this.phase !== 'prologue';
  }
  portalAt(f, x, y) {
    return this.portals.find((p) => p.f === f && p.x === x && p.y === y);
  }
  /**
   * Bước vào ô cổng (cầu thang, nắp cống, cầu tạm, ván) thì sang đầu bên kia;
   * phải bước ra khỏi ô rồi mới đi tiếp được.
   */
  stairs(e) {
    const p = this.portalAt(e.f, Math.floor(e.x), Math.floor(e.y));
    if (!p || (p.link && !this.linksOpen())) { e.onStair = false; return false; }
    if (e.onStair) return false;
    e.onStair = true;
    e.f = p.to.f; e.x = p.to.x + 0.5; e.y = p.to.y + 0.5;
    return true;
  }
  /** Cổng đầu tiên cần đi trên tầng `from` để tới tầng `to` (tìm đường qua các toà và cống), hoặc null. */
  routeTo(from, to) {
    if (from === to) return null;
    const open = this.linksOpen();
    const key = from + '>' + to + (open ? 'o' : 'c');
    this.routeCache = this.routeCache || new Map();
    if (this.routeCache.has(key)) return this.routeCache.get(key);
    const first = new Map([[from, null]]);
    const q = [from];
    for (let h = 0; h < q.length && !first.has(to); h++) {
      const f = q[h];
      for (const p of this.portals) {
        if (p.f !== f || (p.link && !open) || first.has(p.to.f)) continue;
        first.set(p.to.f, first.get(f) || p);
        q.push(p.to.f);
      }
    }
    const r = first.get(to) || null;
    this.routeCache.set(key, r);
    return r;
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
  /** Tiếng động: zombie trong bán kính r sẽ tới xem. */
  noise(f, x, y, r) {
    if (r <= 0) return;
    if (this.event && this.event.k === 'matdien') r *= this.cfg.events.matdien.noiseK;
    this.noises.push({ f, x, y, r, t: this.t });
  }

  /** Bắt đầu trận: thêm người chơi máy, chia căn hộ, đặt hàng xóm, chọn sự kiện đêm, đếm 30 giây. */
  start() {
    if (this.phase !== 'lobby') return false;
    const c = this.cfg;
    for (const [id, s] of [...this.survivors]) if (s.gone) this.survivors.delete(id);
    const names = [...c.botNames];
    let n = 0;
    while (this.survivors.size < c.survivors) {
      const i = Math.floor(this.rng() * names.length);
      const name = names.splice(i, 1)[0] || `Người lạ ${++n}`;
      const id = 'bot' + this.nextId++;
      const s = Object.assign(this.freshSurvivor(name, true, null), { id, aggressive: this.rng() < 0.5 });
      this.survivors.set(id, s);
    }
    const apts = this.apts.filter((a) => LEVELS[a.f].b === 'A'); // ai cũng bắt đầu ở toà A
    for (let i = apts.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [apts[i], apts[j]] = [apts[j], apts[i]]; }
    const kinds = Object.keys(c.events);
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    for (let d = 0; d < c.days; d++) this.nightEvents.push(kinds[d % kinds.length]);
    let ai = 0;
    for (const s of this.survivors.values()) {
      s.spectator = false;
      Object.assign(s, this.freshSurvivor(s.name, s.bot, s.color), { id: s.id, aggressive: s.aggressive, mem: s.mem });
      const a = apts[ai++];
      s.apt = a.room; s.f = a.f; s.x = a.door[0] + 0.5; s.y = (a.ya === 1 ? a.yb : a.ya) + 0.5;
      s.face = a.ya === 1 ? -Math.PI / 2 : Math.PI / 2;
      s.hints = this.makeHints(s, s.mem.has('kho') ? 3 : 1);
      if (s.mem.has('thuoc')) s.inv.push('bang', 'hop');
    }
    for (let f = 0; f < FLOORS; f++) {
      if (isRoof(f)) continue;
      const n = LEVELS[f].b === 'A' ? c.spawn.residentsPerFloor : 1; // toà B và cống: mỗi tầng một con
      for (let i = 0; i < n; i++) {
        this.zombies.push(this.newZombie(f, 4 + this.rng() * 19, 6.5 + this.rng() * 2, true));
      }
    }
    this.phase = 'prologue';
    this.left = c.prologueSec;
    this.day = 0;
    this.msg('Bạn mở mắt. Là ngày hôm ấy, 30 giây trước khi mọi thứ sụp đổ. Bạn nhớ hết.');
    this.emit({ k: 'phase', phase: this.phase });
    return true;
  }

  /** Ký ức kiếp trước: những chỗ cất đồ quý mà người này còn nhớ. */
  makeHints(s, n) {
    const out = [];
    const used = new Set();
    for (let i = 0; i < n; i++) {
      const good = this.containers.filter((c) => !used.has(c.id) && c.items.some((it) => isWeapon(it.k) || it.k === 'bom'));
      const pool = good.length ? good : this.containers.filter((c) => !used.has(c.id) && c.items.length >= 2);
      if (!pool.length) break;
      const c = pick(this.rng, pool);
      used.add(c.id);
      const best = (c.items.find((it) => isWeapon(it.k) || it.k === 'bom') || c.items[0]).k;
      const where = typeof c.room === 'number' ? `phòng ${roomName(c.room)}` : `${c.room}${isRoof(c.f) || c.f === SEWER ? '' : ' ' + LEVELS[c.f].name}`;
      out.push(`${KIND_NAME[c.kind]} ở ${where} có ${itemName(best).toLowerCase()}`);
    }
    return out;
  }

  newZombie(f, x, y, resident, brute) {
    const c = this.cfg.zombie;
    const hp = brute ? this.cfg.brute.hp : c.hp + c.hpPerDay * Math.max(0, this.day - 1);
    return { id: this.nextId++, f, x, y, face: this.rng() * 6.28, hp, maxHp: hp, hitCd: 0, wander: 0, wx: x, wy: y,
      npc: !!resident, brute: !!brute, look: Math.floor(this.rng() * 4), moving: false, inv: null };
  }

  /** Chỗ thả zombie: ô trống ở hành lang hoặc cầu thang, không quá sát người sống. */
  spawnZombie(brute) {
    const c = this.cfg;
    if (!brute && this.zombies.length >= c.zombie.max) return null;
    const alive = this.living();
    const floors = alive.length ? alive.map((s) => s.f) : [0];
    const f = pick(this.rng, floors);
    for (let tries = 0; tries < 30; tries++) {
      const fromStairs = (brute || this.rng() < 0.35) && !isRoof(f);
      const x = fromStairs ? 2.5 : 3 + this.rng() * 21;
      const y = isRoof(f) ? 1.5 + this.rng() * 12 : fromStairs ? 7.5 : 6.3 + this.rng() * 2.4;
      if (this.hits(f, x, y, c.radius, true)) continue;
      if (!brute && alive.some((s) => s.f === f && Math.hypot(s.x - x, s.y - y) < 5)) continue;
      const z = this.newZombie(f, x, y, false, brute);
      this.zombies.push(z);
      return z;
    }
    return null;
  }

  /** Xếp hàng n zombie sắp kéo tới, nhân spawn.rateK; phần lẻ dồn sang đợt sau để cả trận đúng tỉ lệ. */
  queueSpawn(n) {
    const want = n * this.cfg.spawn.rateK + this.spawnCarry;
    this.spawnQueue = Math.floor(want + 1e-9);
    this.spawnCarry = want - this.spawnQueue;
  }

  nextPhase() {
    const c = this.cfg;
    if (this.phase === 'prologue') {
      this.phase = 'day'; this.day = 1; this.left = c.daySec;
      for (const z of this.zombies) z.npc = false;
      this.msg('ĐẠI DỊCH BÙNG PHÁT! Hàng xóm của bạn không còn là người nữa.');
      this.queueSpawn(c.spawn.dayBase + c.spawn.dayPerDay);
    } else if (this.phase === 'day') {
      this.phase = 'night'; this.left = c.nightSec;
      this.queueSpawn(c.spawn.nightBase + c.spawn.nightPerDay * this.day);
      this.msg(`Đêm thứ ${this.day}. Zombie nhanh và đông hơn.`);
      this.startEvent(this.nightEvents[this.day - 1]);
    } else if (this.phase === 'night') {
      this.endEvent();
      if (this.day >= c.days) {
        this.phase = 'rescue'; this.left = c.rescueSec; this.seatsLeft = c.heliSeats;
        this.queueSpawn(c.spawn.nightBase + c.spawn.nightPerDay * this.day);
        this.msg(`Trực thăng cứu hộ đáp xuống sân thượng! Chỉ còn ${c.heliSeats} chỗ.`);
      } else {
        this.phase = 'day'; this.day += 1; this.left = c.daySec;
        const gone = Math.floor(this.zombies.filter((z) => !z.brute).length * c.spawn.dawnLeave);
        for (let i = 0; i < gone; i++) {
          const small = this.zombies.filter((z) => !z.brute);
          this.zombies.splice(this.zombies.indexOf(pick(this.rng, small)), 1);
        }
        this.queueSpawn(c.spawn.dayBase + c.spawn.dayPerDay * this.day);
        this.msg(`Ngày thứ ${this.day}. Đồ ăn cạn dần, zombie kéo tới thêm.`);
        if (this.day === 2) {
          this.msg('🌉 Người toà bên cạnh đã bắc cầu tạm giữa hai mái và ván qua cửa sổ tầng 3. Toà B mở cửa: nhiều đồ, nhiều zombie.');
          this.emit({ k: 'links', open: true });
        }
      }
    } else if (this.phase === 'rescue') {
      this.finish();
      return;
    }
    this.spawnTimer = 0;
    this.emit({ k: 'phase', phase: this.phase, day: this.day });
  }

  /** Sự kiện của đêm: mất điện, cháy, zombie khổng lồ, đài phát thanh, cúp nước. */
  startEvent(k) {
    if (!k) return;
    const c = this.cfg;
    const ev = { k, name: c.events[k].name, desc: c.events[k].desc };
    if (k === 'chay') {
      const f = Math.floor(this.rng() * ROOF);
      ev.f = f;
      for (const x of [5 + this.rng() * 4, 12 + this.rng() * 4, 19 + this.rng() * 4]) {
        this.fires.push({ id: this.nextId++, f, x, y: 6.5 + this.rng() * 2, r: 1.3, left: c.nightSec, dps: c.events.chay.dps, src: 'chay' });
      }
      ev.desc = `Lửa bén ở hành lang tầng ${f + 1}, đứng gần là bỏng.`;
    } else if (k === 'khongl') {
      this.spawnZombie(true);
    } else if (k === 'radio') {
      const a = pick(this.rng, this.apts);
      const spots = [];
      for (let y = a.ya; y <= a.yb; y++) for (let x = a.x0; x <= a.x1; x++) {
        if (this.tile(a.f, x, y) !== T.FLOOR || (x === a.door[0])) continue;
        let free = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!this.blocked(a.f, x + dx, y + dy, false)) free++;
        if (free >= 3) spots.push([x, y]);
      }
      const [x, y] = spots.length ? pick(this.rng, spots) : [a.x0 + 3, a.ya === 1 ? 3 : 11];
      this.tiles[a.f][y * W + x] = T.SOLID;
      const box = { id: this.containers.length, f: a.f, x, y, kind: 'airdrop', room: a.room, items: [] };
      fillContainer(box, this.rng, this.uid);
      this.containers.push(box);
      this.fieldCache.clear();
      this.emit({ k: 'cadd', c: { id: box.id, f: box.f, x, y, kind: box.kind, room: box.room, n: box.items.length } });
      ev.desc = `Thùng tiếp tế đã được thả vào phòng ${roomName(a.room)}.`;
    }
    this.event = ev;
    this.msg(`⚠ ${ev.name}: ${ev.desc}`);
    this.emit({ k: 'event', ev });
  }
  endEvent() {
    if (!this.event) return;
    this.fires = this.fires.filter((f) => f.src !== 'chay');
    this.event = null;
    this.emit({ k: 'event', ev: null });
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

  /** Chết: rơi đồ, rời liên minh; người thật nhớ thêm một ký ức cho lần trùng sinh sau. */
  kill(s, by, how) {
    if (!s.alive) return;
    s.alive = false;
    s.hp = 0;
    s.search = null;
    const items = [...s.inv];
    if (s.wpn !== 'tay') items.push(s.wpn);
    for (const k of ['dan', 'ten']) for (let n = Math.floor((s.ammo[k] || 0) / this.cfg.items[k].ammo); n > 0; n--) items.push(k);
    if (items.length) this.addPile(s.f, s.x, s.y, items);
    s.inv = [];
    s.wpn = 'tay';
    s.ammo = { dan: 0, ten: 0 };
    // cửa của người chết: đồng minh còn sống giữ chìa, không thì cửa vẫn khoá (phải phá)
    const heir = s.team && this.living().find((q) => q !== s && q.team === s.team);
    for (const d of this.doors) if (d.owner === s.id && heir) { d.owner = heir.id; this.emit({ k: 'door', id: d.id, ...this.doorState(d) }); }
    this.leaveTeam(s, false);
    if (by && by.kills != null) by.kills++;
    const text = by && by.name ? `${s.name} bị ${by.name} hạ gục` : `${s.name} ${how || 'đã chết'}`;
    this.emit({ k: 'die', id: s.id, f: s.f, x: s.x, y: s.y, by: by && by.id });
    this.msg(text + '.');
    if (!s.bot) {
      const left = Object.keys(this.cfg.memories).filter((k) => !s.mem.has(k));
      if (left.length) {
        const k = pick(this.rng, left);
        s.mem.add(k);
        s.newMem = k;
        this.emit({ k: 'mem', to: s.id, mem: [...s.mem], gained: k });
        this.msg(`Trước khi mắt khép lại, bạn nhớ thêm một điều: ${this.cfg.memories[k]}`, s.id);
      }
    }
  }
  addPile(f, x, y, codes) {
    const p = { id: 'p' + this.nextId++, f, x, y, kind: 'pile', items: codes.map((k) => ({ k, u: this.uid.n++ })) };
    this.piles.push(p);
    this.emit({ k: 'pile', pile: { id: p.id, f, x, y, n: p.items.length } });
    return p;
  }

  /** Người chơi thật gửi vị trí và kiểu đi (0 rón rén, 1 đi, 2 chạy); server kiểm tra sơ bộ. */
  setPos(id, f, x, y, face, mode = MODE.WALK) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase === 'lobby' || this.phase === 'end') return false;
    if (![f, x, y, face].every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
    const m = mode === MODE.RUN || mode === MODE.SNEAK ? mode : MODE.WALK;
    const sp = m === MODE.RUN ? this.cfg.runSpeed : this.cfg.speed;
    const moved = Math.hypot(x - s.x, y - s.y);
    if (f !== s.f) {
      const via = this.portals.some((p) => p.f === s.f && p.to.f === f && (!p.link || this.linksOpen()) && Math.hypot(s.x - p.x - 0.5, s.y - p.y - 0.5) < 2.6);
      if (!via) return false;
    } else {
      const dt = Math.max(0.05, this.t - s.lastPosT);
      if (moved > sp * dt * 1.6 + 0.6) return false;
    }
    const r = this.cfg.radius * 0.8;
    // đang kẹt trong khung cửa (vừa bị khoá, mất liên minh) thì vẫn cho bước ra
    const stuck = f === s.f && this.hits(s.f, s.x, s.y, r, s) && !this.hits(f, x, y, r, false);
    if (this.hits(f, x, y, r, s) && !stuck) return false;
    s.moving = moved > 0.01;
    s.mode = m;
    s.f = f; s.x = x; s.y = y; s.face = face; s.lastPosT = this.t;
    return true;
  }

  /**
   * Ra đòn theo hướng nhìn. Vũ khí cận chiến trúng zombie, cửa đóng chặn mình, và (sau khi dịch bùng)
   * người ngoài liên minh trong cung vung. Súng và nỏ bắn thẳng, đạn dừng ở tường và cửa đóng; hết đạn thì đập báng.
   */
  attack(id, face) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || s.atkCd > 0) return false;
    if (this.phase === 'lobby' || this.phase === 'end') return false;
    if (typeof face === 'number' && Number.isFinite(face)) s.face = face;
    const c = this.cfg;
    const w = c.weapons[s.wpn];
    s.atkCd = w.cd;
    s.atkT = 0.25;
    if (w.ranged && (s.ammo[w.ammo] || 0) > 0) {
      s.ammo[w.ammo]--;
      this.shoot(s, w);
      return true;
    }
    const melee = w.ranged ? { dmg: c.bashDmg, range: 1.1, door: 0.4 } : w;
    if (w.ranged) this.msg(`Hết ${w.ammo === 'ten' ? 'tên' : 'đạn'}! Đang đập bằng báng ${w.name.toLowerCase()}.`, s.id);
    this.emit({ k: 'swing', id: s.id, f: s.f });
    this.noise(s.f, s.x, s.y, w.ranged ? c.noise.attack : w.noise || c.noise.attack);
    const reach = melee.range + c.radius;
    const arc = melee.arc || 1.0;
    const inArc = (e) => e.f === s.f && dist(e, s) <= reach + (e.brute ? 0.4 : 0) && Math.abs(angDiff(Math.atan2(e.y - s.y, e.x - s.x), s.face)) < arc;
    const targets = [];
    for (const z of this.zombies) if (!z.npc && inArc(z)) targets.push(z);
    if (this.phase !== 'prologue') for (const o of this.living()) if (o !== s && !(s.team && o.team === s.team) && inArc(o)) targets.push(o);
    targets.sort((a, b) => dist(a, s) - dist(b, s));
    for (const e of targets.slice(0, melee.multi || 2)) this.damage(e, melee.dmg, s, true);
    // cửa đóng không cho mình qua: đập cho vỡ
    for (const d of this.doors) {
      if (d.f !== s.f || !d.closed || this.canPass(d, s)) continue;
      const cx = d.x + 0.5, cy = d.y + 0.5;
      const dd = Math.hypot(cx - s.x, cy - s.y);
      if (dd > reach + 0.45 || Math.abs(angDiff(Math.atan2(cy - s.y, cx - s.x), s.face)) > Math.max(arc, 1.1)) continue;
      this.damageDoor(d, melee.dmg * (melee.door == null ? 1 : melee.door), s);
      break;
    }
    return true;
  }
  /** Bắn: mỗi viên đạn đi thẳng từng 0.1 ô, trúng người/zombie gần nhất trên đường, dừng ở tường hoặc cửa đóng. */
  shoot(s, w) {
    const c = this.cfg;
    const rays = [];
    const n = w.pellets || 1;
    for (let i = 0; i < n; i++) {
      const a = s.face + (n > 1 ? (i / (n - 1) - 0.5) * (w.spread || 0) + (this.rng() - 0.5) * 0.06 : (this.rng() - 0.5) * 0.04);
      const dx = Math.cos(a), dy = Math.sin(a);
      let x = s.x, y = s.y, hit = null;
      for (let t = 0.2; t <= w.range; t += 0.1) {
        x = s.x + dx * t; y = s.y + dy * t;
        const tx = Math.floor(x), ty = Math.floor(y);
        const tt = this.tile(s.f, tx, ty);
        if (tt === T.DOOR) {
          const d = this.doorAt(s.f, tx, ty);
          if (d && d.closed && !this.canPass(d, s)) { this.damageDoor(d, w.dmg * w.door, s); break; }
        } else if (tt === T.WALL || tt === T.WINDOW || tt === T.SOLID) break;
        for (const z of this.zombies) if (!z.npc && z.f === s.f && Math.hypot(z.x - x, z.y - y) < (z.brute ? 0.6 : 0.38)) { hit = z; break; }
        if (!hit && this.phase !== 'prologue') {
          for (const o of this.living()) if (o !== s && o.f === s.f && !(s.team && o.team === s.team) && Math.hypot(o.x - x, o.y - y) < 0.38) { hit = o; break; }
        }
        if (hit) break;
      }
      if (hit) this.damage(hit, w.dmg, s, true);
      rays.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    }
    this.emit({ k: 'shot', id: s.id, f: s.f, x: s.x, y: s.y, w: s.wpn, rays });
    this.noise(s.f, s.x, s.y, w.noise == null ? c.noise.attack : w.noise);
  }
  /** Cửa mất máu; hết máu thì vỡ tung: mở toang, mất chủ, phải có ván mới sửa lại được. */
  damageDoor(d, amt, by) {
    if (!d.closed || amt <= 0) return;
    d.hp -= amt;
    if (d.hp <= 0) {
      d.closed = false; d.broken = true; d.hp = 0; d.planks = 0; d.owner = null; d.barricaded = false;
      if (by && by.name) this.msg(`💥 ${by.name} đã phá tung cửa phòng ${roomName(d.room)}!`);
      else this.msg(`💥 Cửa phòng ${roomName(d.room)} đã bị phá tung!`);
    }
    this.noise(d.f, d.x + 0.5, d.y + 0.5, this.cfg.noise.bash);
    this.emit({ k: 'door', id: d.id, ...this.doorState(d), bash: true });
  }
  doorState(d) {
    return { closed: d.closed, owner: d.owner, hp: Math.ceil(d.hp), planks: d.planks, broken: d.broken, barricaded: d.barricaded };
  }
  /** Cửa gần nhất trong tầm tay. */
  nearDoor(s) {
    let best = null, bd = this.cfg.interactRange;
    for (const d of this.doors) {
      if (d.f !== s.f) continue;
      const dd = Math.hypot(d.x + 0.5 - s.x, d.y + 0.5 - s.y);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }
  /**
   * Đóng hoặc mở cửa gần nhất (phím G). Đóng thì mình là chủ cửa: chỉ mình và liên minh đi qua được.
   * Mở cửa đang đóng thì phải là chủ hoặc đồng minh; ván đóng trên cửa bị gỡ bỏ.
   */
  toggleDoor(id) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase === 'lobby' || this.phase === 'end') return false;
    const d = this.nearDoor(s);
    if (!d) return false;
    if (d.closed) {
      if (!this.canPass(d, s)) { this.msg(`Cửa phòng ${roomName(d.room)} đã khoá. Chỉ liên minh của chủ cửa mới vào được, hoặc phá cửa.`, s.id); return false; }
      d.closed = false; d.owner = null; d.hp = 0; d.planks = 0; d.barricaded = false;
    } else {
      if (d.broken) { this.msg('Cửa đã bị phá hỏng. Cần ván gỗ để sửa và chặn lại.', s.id); return false; }
      if (this.doorwayBusy(d, s)) { this.msg('Có ai đó đang đứng chắn ngay cửa.', s.id); return false; }
      d.closed = true; d.owner = s.id; d.hp = this.cfg.door.closeHp; d.planks = 0;
    }
    this.noise(s.f, d.x + 0.5, d.y + 0.5, this.cfg.noise.door);
    this.emit({ k: 'door', id: d.id, ...this.doorState(d), by: s.id });
    return true;
  }
  /** Có zombie hoặc người không được qua đang đứng trong khung cửa không (thì không đóng được). */
  doorwayBusy(d, s) {
    const r = 0.5 + this.cfg.radius - 0.05;
    const cx = d.x + 0.5, cy = d.y + 0.5;
    const inside = (e) => e.f === d.f && Math.abs(e.x - cx) < r && Math.abs(e.y - cy) < r;
    if (this.zombies.some(inside)) return true;
    return this.living().some((o) => o !== s && !(s.team && o.team === s.team) && inside(o));
  }
  /** Gây sát thương cho zombie hoặc người; by là người ra đòn (có thể null). */
  damage(e, dmg, by, knock) {
    e.hp -= dmg;
    if (e.maxHp) {
      if (knock && by && !e.brute) {
        const d = dist(e, by) || 1;
        this.move(e, ((e.x - by.x) / d) * 0.45, ((e.y - by.y) / d) * 0.45, true);
      }
      if (knock) this.emit({ k: 'hit', f: e.f, x: e.x, y: e.y, z: true, id: e.id, by: by && by.id, dmg: Math.round(dmg) });
      if (e.hp <= 0 && this.zombies.includes(e)) {
        this.zombies.splice(this.zombies.indexOf(e), 1);
        if (by) by.kills++;
        this.emit({ k: 'zdie', id: e.id, f: e.f, x: e.x, y: e.y, brute: e.brute });
        if (e.brute) this.addPile(e.f, e.x, e.y, [this.rng() < 0.5 ? 'cua' : 'riu', 'dan', 'bang', 'hop']);
        else if (this.rng() < 0.15) this.addPile(e.f, e.x, e.y, [weighted(this.rng, this.cfg.loot.cabinet)]);
      }
    } else {
      if (knock) this.emit({ k: 'hit', f: e.f, x: e.x, y: e.y, z: false, id: e.id, by: by && by.id, dmg: Math.round(dmg) });
      if (e.hp <= 0) this.kill(e, by && by !== e ? by : null, knock ? 'bị đánh chết' : 'chết cháy');
    }
  }

  /** Thứ lục được gần nhất (tủ hoặc đống đồ) trong tầm tay; empty = tính cả tủ rỗng. */
  nearestLoot(s, empty) {
    let best = null, bd = this.cfg.interactRange;
    for (const c of this.containers) {
      if (c.f !== s.f || (!empty && !c.items.length)) continue;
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
  findBox(cid) {
    return typeof cid === 'string' ? this.piles.find((p) => p.id === cid) : this.containers.find((c) => c.id === cid);
  }
  inReach(s, c) {
    const cx = c.kind === 'pile' ? c.x : c.x + 0.5, cy = c.kind === 'pile' ? c.y : c.y + 0.5;
    return c.f === s.f && Math.hypot(cx - s.x, cy - s.y) < this.cfg.interactRange + 0.3;
  }

  /**
   * Mở rương để lục: đồ hiện ra từng món theo thứ tự, món càng xịn càng lâu.
   * Két sắt phải cạy crackSec giây nếu không nhớ mật mã.
   * @param {string} id
   * @param {number|string} [cid] thứ người chơi đang trỏ tâm vào; ngoài tầm tay hoặc bỏ trống thì mở thứ gần nhất
   */
  open(id, cid) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase === 'lobby' || this.phase === 'end') return null;
    const aimed = cid != null && this.findBox(cid);
    const c = aimed && this.inReach(s, aimed) ? aimed : this.nearestLoot(s) || this.nearestLoot(s, true);
    if (!c) return null;
    const crack = c.kind === 'safe' && !s.mem.has('ket') && !(c.cracked && c.cracked.has(s.id)) ? this.cfg.crackSec : 0;
    s.search = { cid: c.id, start: this.t, crack };
    this.sendOpen(s, c);
    this.noise(s.f, s.x, s.y, crack ? this.cfg.noise.bash : 0);
    return s.search;
  }
  /** Gửi lưới rương cho người đang lục: thời điểm (tính từ lúc mở) từng món hiện ra. */
  sendOpen(s, c) {
    const sr = s.search;
    const pos = packGrid(c.items, this.cfg);
    let at = sr.crack; // giây tính từ lúc mở
    const elapsed = this.t - sr.start;
    const items = c.items.map((it, i) => {
      if (!s.seen.has(it.u)) at += this.cfg.revealSec[it.k];
      const show = s.seen.has(it.u) ? 0 : at;
      it.at = it.at || {};
      it.at[s.id] = sr.start + show;
      return { u: it.u, k: it.k, ...pos[i], at: show - elapsed };
    });
    this.emit({ k: 'open', to: s.id, cid: c.id, kind: c.kind, room: c.room, crack: Math.max(0, sr.crack - elapsed), items });
  }
  /** Lấy một món đã hiện ra khỏi rương đang lục. */
  take(id, cid, u) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || !s.search || s.search.cid !== cid) return false;
    const c = this.findBox(cid);
    if (!c || !this.inReach(s, c)) { s.search = null; return false; }
    const it = c.items.find((q) => q.u === u);
    if (!it || !it.at || it.at[s.id] == null || this.t + 0.05 < it.at[s.id]) return false;
    s.seen.add(u);
    if (!this.giveItem(s, it.k, it.used)) { this.msg(`Túi đã đầy (tối đa ${this.cfg.invSlots} món). Giữ X + số để vứt bớt.`, s.id); return false; }
    c.items.splice(c.items.indexOf(it), 1);
    if (c.kind === 'safe' && s.search.crack) { c.cracked = c.cracked || new Set(); c.cracked.add(s.id); }
    this.afterTake(s, c, [it.k], [u]);
    return true;
  }
  /** Lục ra tới đâu thì ghi nhớ tới đó (để mở lại không phải chờ). */
  markSeen(s) {
    const sr = s.search;
    if (!sr) return;
    const c = this.findBox(sr.cid);
    if (!c) return;
    for (const it of c.items) if (it.at && it.at[s.id] != null && this.t >= it.at[s.id]) s.seen.add(it.u);
    if (c.kind === 'safe' && sr.crack && this.t - sr.start >= sr.crack) { c.cracked = c.cracked || new Set(); c.cracked.add(s.id); }
  }
  closeBox(id) {
    const s = this.survivors.get(id);
    if (!s) return;
    this.markSeen(s);
    s.search = null;
  }
  afterTake(s, c, got, uids) {
    if (c.kind === 'pile' && !c.items.length) this.piles.splice(this.piles.indexOf(c), 1);
    this.emit({ k: 'loot', id: s.id, cid: c.id, pile: c.kind === 'pile', left: c.items.length, got, gone: uids });
  }
  /**
   * Bỏ món vào người: vũ khí xịn hơn (tier cao hơn) thì cầm luôn (vũ khí cũ vào túi), còn lại vào túi.
   * Súng, nỏ nhặt được kèm sẵn vài viên; hộp đạn, bó tên cộng thẳng vào số đạn, không chiếm ô túi.
   * used = món người chơi đã vứt ra: súng không kèm đạn nữa (nếu không, vứt rồi nhặt lại sẽ ra đạn vô hạn).
   */
  giveItem(s, k, used) {
    const c = this.cfg;
    const it = c.items[k];
    if (it && it.ammo) { s.ammo[k] = (s.ammo[k] || 0) + it.ammo; return true; }
    const w = c.weapons[k];
    if (w && w.tier > tierOf(s.wpn)) {
      if (s.wpn !== 'tay') { if (s.inv.length >= c.invSlots) return false; s.inv.push(s.wpn); }
      s.wpn = k;
      if (w.ranged && !used) s.ammo[w.ammo] = (s.ammo[w.ammo] || 0) + w.load;
      return true;
    }
    if (s.inv.length >= c.invSlots) return false;
    s.inv.push(k);
    if (w && w.ranged && !used) s.ammo[w.ammo] = (s.ammo[w.ammo] || 0) + w.load;
    return true;
  }

  /** Lục nhanh (người chơi máy): lấy hết những gì cần, không phải chờ. */
  loot(id, prefer) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase === 'lobby' || this.phase === 'end') return null;
    const near = prefer && this.inReach(s, prefer) && prefer.items.length;
    const c = near ? prefer : this.nearestLoot(s);
    if (!c) return null;
    if (c.kind === 'safe' && !(c.cracked && c.cracked.has(s.id))) {
      s.crackT = (s.crackT || 0) + 0.3;
      if (s.crackT < this.cfg.crackSec) return [];
      c.cracked = c.cracked || new Set(); c.cracked.add(s.id); s.crackT = 0;
    }
    const got = [], uids = [];
    for (const it of [...c.items]) {
      const k = it.k;
      const ammo = !isWeapon(k) && this.cfg.items[k].ammo;
      const want = isWeapon(k) ? tierOf(k) > tierOf(s.wpn)
        : ammo || !(s.bot && s.inv.filter((i) => i === k).length >= 2 && !this.cfg.items[k].food);
      if (!want) continue;
      if (isWeapon(k)) { const w = this.cfg.weapons[k]; s.wpn = k; if (w.ranged && !it.used) s.ammo[w.ammo] = (s.ammo[w.ammo] || 0) + w.load; }
      else if (ammo) this.giveItem(s, k);
      else if (s.inv.length < this.cfg.invSlots) s.inv.push(k); else continue;
      c.items.splice(c.items.indexOf(it), 1);
      got.push(k); uids.push(it.u);
    }
    this.afterTake(s, c, got, uids);
    return got;
  }

  /** Dùng món ở ô túi: ăn uống, băng bó, đóng ván, cầm vũ khí, hoặc ném bom xăng tới (tx, ty). */
  use(id, slot, tx, ty) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded) return false;
    const k = s.inv[slot];
    if (!k) return false;
    if (isWeapon(k)) {
      s.inv[slot] = s.wpn;
      if (s.wpn === 'tay') s.inv.splice(slot, 1);
      s.wpn = k;
      this.emit({ k: 'use', id: s.id, item: k });
      return true;
    }
    const it = this.cfg.items[k];
    if (it.part) { this.msg(`${it.name} dùng để chế tạo (phím C).`, s.id); return false; }
    if (it.throw) {
      if (this.phase === 'lobby' || this.phase === 'prologue') return false;
      const b = this.cfg.bomb;
      let px = Number.isFinite(tx) ? tx : s.x + Math.cos(s.face) * 4, py = Number.isFinite(ty) ? ty : s.y + Math.sin(s.face) * 4;
      const d = Math.hypot(px - s.x, py - s.y);
      if (d > b.range) { px = s.x + ((px - s.x) / d) * b.range; py = s.y + ((py - s.y) / d) * b.range; }
      // bom bay tới khi chạm tường
      let fx = s.x, fy = s.y;
      const n = Math.ceil(Math.hypot(px - s.x, py - s.y) / 0.2);
      for (let i = 1; i <= n; i++) {
        const qx = s.x + ((px - s.x) * i) / n, qy = s.y + ((py - s.y) * i) / n;
        if (this.blocked(s.f, Math.floor(qx), Math.floor(qy), s)) break;
        fx = qx; fy = qy;
      }
      if (it.lure) {
        this.lures.push({ id: this.nextId++, f: s.f, x: fx, y: fy, left: this.cfg.lure.sec });
        this.emit({ k: 'lure', id: s.id, f: s.f, x0: s.x, y0: s.y, x: fx, y: fy });
      } else {
        this.fires.push({ id: this.nextId++, f: s.f, x: fx, y: fy, r: b.radius, left: b.sec, dps: b.dps, src: 'bom', by: s.id });
        this.noise(s.f, fx, fy, this.cfg.noise.bomb);
        this.emit({ k: 'bomb', id: s.id, f: s.f, x0: s.x, y0: s.y, x: fx, y: fy });
      }
    } else if (it.barricade) {
      // đóng ván: cửa đang mở thì đóng lại và mình làm chủ; cửa vỡ thì sửa lại; tối đa maxPlanks lớp ván
      const dc = this.cfg.door;
      const door = this.nearDoor(s);
      if (!door) { this.msg('Không có cửa nào gần để đóng ván.', s.id); return false; }
      if (door.closed && !this.canPass(door, s)) { this.msg('Cửa này người khác đã khoá, không đóng ván từ đây được.', s.id); return false; }
      if (door.planks >= dc.maxPlanks) { this.msg(`Cửa đã đủ ${dc.maxPlanks} lớp ván.`, s.id); return false; }
      if (!door.closed && this.doorwayBusy(door, s)) { this.msg('Có ai đó đang đứng chắn ngay cửa.', s.id); return false; }
      if (!door.closed) { door.closed = true; door.owner = s.id; door.hp = door.broken ? 0 : dc.closeHp; }
      door.broken = false;
      door.planks++;
      door.barricaded = true;
      door.hp += dc.plankHp;
      this.noise(s.f, s.x, s.y, this.cfg.noise.bash);
      this.emit({ k: 'door', id: door.id, ...this.doorState(door), by: s.id });
    } else {
      if (it.food) s.hunger = Math.min(this.cfg.hungerMax, s.hunger + it.food);
      if (it.hp) s.hp = Math.min(this.cfg.hp, s.hp + it.hp);
      this.emit({ k: 'use', id: s.id, item: k });
    }
    s.inv.splice(slot, 1);
    return true;
  }

  /**
   * Vứt một món xuống chân cho người khác (hoặc chính mình) nhặt lại.
   * @param {string} id
   * @param {number} slot ô túi 0-5, hoặc -1 để vứt vũ khí đang cầm
   * @param {string} [k] mã món người chơi thấy ở ô đó; túi vừa đổi nên không khớp thì bỏ qua
   */
  drop(id, slot, k) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase === 'lobby' || this.phase === 'end') return false;
    const code = slot === -1 ? s.wpn : s.inv[slot];
    if (!code || code === 'tay' || (k && k !== code)) return false;
    if (slot === -1) s.wpn = 'tay';
    else s.inv.splice(slot, 1);
    const near = this.piles.filter((p) => p.f === s.f && dist(p, s) < this.cfg.pileMergeRange && this.fitsPile(p, code))
      .sort((a, b) => dist(a, s) - dist(b, s))[0];
    const pile = near || this.addPile(s.f, s.x, s.y, []);
    const it = { k: code, u: this.uid.n++, used: true };
    pile.items.push(it);
    s.seen.add(it.u); // đồ của mình thì nhặt lại không phải lục
    // ai đang lục đống này thì xếp lại lưới cho họ thấy món mới
    for (const q of this.living()) {
      if (!q.search || q.search.cid !== pile.id) continue;
      this.markSeen(q);
      q.search.start = this.t;
      this.sendOpen(q, pile);
    }
    this.emit({ k: 'drop', id: s.id, item: code });
    return true;
  }
  /** Đống đồ còn chỗ trên lưới cho món k không (món không vừa bị packGrid xếp chồng lên góc 0,0). */
  fitsPile(p, k) {
    const pos = packGrid([...p.items, { k }], this.cfg);
    return new Set(pos.map((q) => q.x + ',' + q.y)).size === pos.length;
  }

  /** Chế tạo theo công thức: nguyên liệu lấy từ túi (hoặc vũ khí đang cầm). */
  craft(id, r) {
    const s = this.survivors.get(id);
    const rec = this.cfg.recipes[r];
    if (!s || !s.alive || s.boarded || !rec || this.phase === 'lobby' || this.phase === 'end') return false;
    const inv = [...s.inv];
    let wpn = s.wpn;
    for (const need of rec.need) {
      const i = inv.indexOf(need);
      if (i >= 0) inv.splice(i, 1);
      else if (wpn === need) wpn = 'tay';
      else return false;
    }
    s.inv = inv;
    s.wpn = wpn;
    if (!this.giveItem(s, r)) { s.inv.push(r); }
    this.noise(s.f, s.x, s.y, this.cfg.noise.craft);
    this.emit({ k: 'craft', id: s.id, r });
    this.msg(`Bạn đã chế tạo ${rec.name}.`, s.id);
    return true;
  }

  /** Mời liên minh, hoặc đồng ý lời mời của người kia. Máy tự quyết định có nhận không. */
  ally(id, targetId) {
    const s = this.survivors.get(id), o = this.survivors.get(targetId);
    if (!s || !o || s === o || !s.alive || !o.alive || s.boarded || o.boarded) return false;
    if (this.phase === 'lobby' || this.phase === 'end' || s.f !== o.f || dist(s, o) > this.cfg.allyRange) return false;
    if (s.team && s.team === o.team) return false;
    if (s.invites.has(o.id)) return this.join(s, o);
    if (o.bot) {
      const ok = !o.aggressive || this.rng() < 0.4;
      if (!ok) { this.msg(`${o.name} lắc đầu từ chối liên minh.`, s.id); return false; }
      return this.join(o, s);
    }
    o.invites.add(s.id);
    this.emit({ k: 'invite', to: o.id, from: s.id, name: s.name });
    this.msg(`Đã mời ${o.name} liên minh.`, s.id);
    return true;
  }
  /** s nhận lời o: vào chung nhóm (tối đa teamMax). */
  join(s, o) {
    s.invites.delete(o.id);
    const team = o.team || s.team || 't' + this.nextId++;
    const size = this.living().filter((q) => q.team === team).length + (s.team === team ? 0 : 1) + (o.team === team ? 0 : 1);
    if (size > this.cfg.teamMax) { this.msg(`Liên minh tối đa ${this.cfg.teamMax} người.`, s.id); return false; }
    if (s.team && s.team !== team) this.leaveTeam(s, false);
    if (o.team && o.team !== team) this.leaveTeam(o, false);
    s.team = team; o.team = team;
    this.emit({ k: 'team', team, ids: this.living().filter((q) => q.team === team).map((q) => q.id) });
    this.msg(`${s.name} và ${o.name} đã lập liên minh.`);
    return true;
  }
  /** Rời liên minh; betray = trở mặt (thông báo cho cả toà nhà). */
  leaveTeam(s, betray) {
    if (!s.team) return false;
    const team = s.team;
    s.team = null;
    const rest = [...this.survivors.values()].filter((q) => q.team === team && q.alive);
    if (rest.length === 1) rest[0].team = null;
    if (betray) this.msg(`🗡 ${s.name} đã PHẢN BỘI liên minh!`);
    this.emit({ k: 'team', team, ids: rest.length > 1 ? rest.map((q) => q.id) : [], left: s.id, betray: !!betray });
    return true;
  }
  betray(id) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded) return false;
    return this.leaveTeam(s, true);
  }

  /** Lên trực thăng: đứng trên bãi đáp sân thượng khi còn chỗ. */
  board(id) {
    const s = this.survivors.get(id);
    if (!s || !s.alive || s.boarded || this.phase !== 'rescue' || this.seatsLeft <= 0) return false;
    if (this.tile(s.f, Math.floor(s.x), Math.floor(s.y)) !== T.PAD) return false;
    s.boarded = true;
    s.search = null;
    this.seatsLeft--;
    this.emit({ k: 'board', id: s.id });
    this.msg(`${s.name} đã leo lên trực thăng! Còn ${this.seatsLeft} chỗ.`);
    if (this.seatsLeft <= 0) this.finish();
    return true;
  }

  /** Ăn no (trên wellFed.above) thì cứ wellFed.everySec giây hồi wellFed.hp máu. */
  regen(s, dt) {
    const wf = this.cfg.wellFed;
    if (s.hunger <= wf.above || s.hp >= this.cfg.hp) { s.healT = 0; return; }
    s.healT += dt;
    if (s.healT < wf.everySec - 1e-6) return;
    s.healT = 0;
    s.hp = Math.min(this.cfg.hp, s.hp + wf.hp);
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
    if (this.spawnQueue > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnZombie();
        this.spawnQueue--;
        const span = this.phase === 'night' ? c.nightSec : this.phase === 'rescue' ? c.rescueSec : c.daySec;
        this.spawnTimer = (span * 0.7) / Math.max(1, this.spawnQueue + 1);
      }
    }
    this.noises = this.noises.filter((n) => this.t - n.t < 0.5);
    const hungerK = this.event && this.event.k === 'cupnuoc' ? c.events.cupnuoc.hungerK : 1;
    for (const s of this.survivors.values()) {
      if (!s.alive || s.boarded) continue;
      s.atkCd = Math.max(0, s.atkCd - dt);
      s.atkT = Math.max(0, s.atkT - dt);
      if (s.bot) s.moving = false;
      // tiếng bước chân
      s.noiseR = !s.moving ? 0 : s.mode === MODE.RUN ? c.noise.run : s.mode === MODE.SNEAK ? c.noise.sneak : c.noise.walk;
      if (this.event && this.event.k === 'matdien') s.noiseR *= c.events.matdien.noiseK;
      if (!s.bot) s.moving = false; // client báo lại ở lần gửi vị trí tới
      if (this.phase !== 'prologue') {
        s.hunger = Math.max(0, s.hunger - c.hungerDrainPerSec * hungerK * dt);
        if (s.hunger <= 0) {
          s.hp -= c.starveDmgPerSec * dt;
          if (s.hp <= 0) { this.kill(s, null, 'chết đói'); continue; }
        }
      }
      this.regen(s, dt);
      if (s.search) {
        const box = this.findBox(s.search.cid);
        if (!box || !this.inReach(s, box)) this.closeBox(s.id);
      }
      if (s.bot) this.botThink(s, dt);
    }
    // lửa: cháy hành lang và bom xăng
    for (const fi of this.fires) {
      fi.left -= dt;
      for (const s of this.living()) if (s.f === fi.f && dist(s, fi) < fi.r) this.damage(s, fi.dps * dt, fi.by ? this.survivors.get(fi.by) : null, false);
      for (const z of [...this.zombies]) {
        if (z.npc || z.f !== fi.f || dist(z, fi) >= fi.r) continue;
        this.damage(z, (fi.src === 'bom' ? c.bomb.zombieDps : fi.dps) * dt, fi.by ? this.survivors.get(fi.by) : null, false);
      }
    }
    for (const fi of this.fires) {
      if (fi.src !== 'bom') continue;
      for (const d of this.doors) if (d.closed && d.f === fi.f && Math.hypot(d.x + 0.5 - fi.x, d.y + 0.5 - fi.y) < fi.r + 0.5) {
        d.hp -= c.bomb.doorDps * dt;
        if (d.hp <= 0) this.damageDoor(d, 1, fi.by ? this.survivors.get(fi.by) : null);
      }
    }
    this.fires = this.fires.filter((f) => f.left > 0);
    // pháo nổ: kêu liên tục, kéo zombie tới
    for (const l of this.lures) { l.left -= dt; this.noise(l.f, l.x, l.y, c.lure.noise); }
    this.lures = this.lures.filter((l) => l.left > 0);
    for (const z of [...this.zombies]) this.zombieThink(z, dt);
    for (let i = 0; i < this.zombies.length; i++) {
      const a = this.zombies[i];
      for (let j = i + 1; j < this.zombies.length; j++) {
        const b = this.zombies[j];
        if (a.f !== b.f) continue;
        const rr = (a.brute || b.brute) ? 1.0 : 0.6;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < rr) {
          const p = (rr - d) / 2;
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
      if (dist(z, { x: z.wx, y: z.wy }) < 0.3 || (z.wander -= dt) <= 0) {
        z.wx = 3 + this.rng() * 21; z.wy = 6.4 + this.rng() * 2.2; z.wander = 3 + this.rng() * 4;
      }
      this.walkTo(z, z.wx, z.wy, 0.9, dt, true);
      return;
    }
    const sp = ((night ? zc.speedNight : zc.speedDay) + zc.speedPerDay * (this.day - 1)) * (z.brute ? c.brute.speedK : 1);
    const sight = night ? zc.sightNight : zc.sightDay;
    // thấy người ở gần, hoặc nghe tiếng bước chân của họ
    let tgt = null, td = 1e9;
    for (const s of this.living()) {
      if (s.f !== z.f) continue;
      const d = dist(s, z);
      const aware = d < sight || d < s.noiseR || (z.chase === s.id && d < sight * 2);
      if (aware && d < td) { td = d; tgt = s; }
    }
    if (tgt) {
      z.chase = tgt.id;
      z.inv = null;
      const reach = zc.range + c.radius + (z.brute ? 0.4 : 0);
      if (td < reach) {
        z.face = Math.atan2(tgt.y - z.y, tgt.x - z.x);
        if (z.hitCd <= 0) {
          z.hitCd = zc.hitCd;
          const dmg = z.brute ? c.brute.dmg : zc.dmg + zc.dmgPerDay * (this.day - 1);
          tgt.hp -= dmg;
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
    z.chase = null;
    // nghe tiếng động: đi tới xem
    for (const n of this.noises) {
      if (n.f === z.f && Math.hypot(n.x - z.x, n.y - z.y) < n.r) z.inv = { x: n.x, y: n.y, until: this.t + c.noiseMemorySec };
    }
    if (z.inv && this.t < z.inv.until) {
      const tx = Math.floor(z.inv.x), ty = Math.floor(z.inv.y);
      if (Math.hypot(z.inv.x - z.x, z.inv.y - z.y) < 0.6) { z.inv = null; return; }
      const fld = this.field(z.f, [[tx, ty]], true, 'n' + tx + ',' + ty);
      this.zombieStep(z, fld, sp * 0.8, dt);
      return;
    }
    z.inv = null;
    // đêm xuống thì lùng sang tầng có người
    const others = this.living().filter((s) => s.f !== z.f);
    if (night && others.length && (z.hunt || this.rng() < dt * 0.15)) {
      const s = z.hunt && this.survivors.get(z.hunt);
      const target = s && s.alive && s.f !== z.f ? s : pick(this.rng, others);
      z.hunt = target.id;
      const p = this.routeTo(z.f, target.f);
      if (p) {
        const st = [p.x, p.y];
        const fld = this.field(z.f, [st], true, 'p' + p.x + ',' + p.y);
        this.zombieStep(z, fld, sp * 0.85, dt);
        if (this.stairs(z)) z.hunt = null;
        return;
      }
    }
    const here = this.tile(z.f, Math.floor(z.x), Math.floor(z.y));
    z.onStair = here === T.UP || here === T.DOWN || here === T.HOLE || here === T.LINK;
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
    if (d && d.closed && Math.hypot(n.x - z.x, n.y - z.y) < 1.25) {
      z.face = Math.atan2(n.y - z.y, n.x - z.x);
      if (z.hitCd <= 0) {
        z.hitCd = this.cfg.zombie.hitCd;
        z.bashT = 0.4;
        this.damageDoor(d, this.cfg.zombie.doorDmg * (z.brute ? this.cfg.brute.doorK : 1), null);
      }
      return;
    }
    this.walkTo(z, n.x, n.y, sp, dt, true);
  }

  /** Người chơi máy: ăn khi đói, băng khi đau, đánh zombie gần, tranh đồ, chế bom, cuối cùng lên trực thăng. */
  botThink(s, dt) {
    const c = this.cfg;
    const w0 = c.weapons[s.wpn];
    const loaded = w0.ranged && (s.ammo[w0.ammo] || 0) > 0;
    const w = w0.ranged && !loaded ? { dmg: c.bashDmg, range: 1.1, tier: 1 } : w0;
    s.mode = MODE.WALK;
    if (s.hunger < 45) { const i = s.inv.findIndex((k) => c.items[k] && c.items[k].food); if (i >= 0) this.use(s.id, i); }
    if (s.hp < 55) { const i = s.inv.indexOf('bang'); if (i >= 0) this.use(s.id, i); }
    for (const r of ['giao', 'bom']) if (c.recipes[r].need.every((k) => s.inv.includes(k) || s.wpn === k)) this.craft(s.id, r);
    // đổi sang vũ khí tốt nhất trong túi (súng hết đạn thì thôi)
    const usable = (k) => isWeapon(k) && (!c.weapons[k].ranged || (s.ammo[c.weapons[k].ammo] || 0) > 0);
    const better = s.inv.findIndex((k) => usable(k) && (tierOf(k) > tierOf(s.wpn) || !usable(s.wpn)));
    if (better >= 0) this.use(s.id, better);
    // nhận lời mời liên minh của người thật
    for (const from of [...s.invites]) { s.invites.delete(from); const o = this.survivors.get(from); if (o && (!s.aggressive || this.rng() < 0.4)) this.join(s, o); }
    let z = null, zd = 3.2;
    for (const e of this.zombies) if (!e.npc && e.f === s.f && dist(e, s) < zd) { zd = dist(e, s); z = e; }
    // ném bom vào đám đông hoặc zombie khổng lồ
    const bi = s.inv.indexOf('bom');
    if (z && bi >= 0 && (z.brute || this.zombies.filter((e) => e.f === s.f && dist(e, z) < 2).length >= 3) && zd > 2.2) {
      this.use(s.id, bi, z.x, z.y);
      return;
    }
    const brave = z && !z.brute && (w.dmg >= 20 || loaded ? s.hp > 25 : s.hp > 60 && zd < 1.6);
    if (z && (brave || zd < 1.2)) {
      if (zd > w.range) this.walkTo(s, z.x, z.y, c.speed * 0.9, dt, false);
      else { s.face = Math.atan2(z.y - s.y, z.x - s.x); this.attack(s.id, s.face); }
      return;
    }
    if (z) { s.mode = MODE.RUN; this.walkTo(s, s.x - (z.x - s.x), s.y - (z.y - s.y), c.runSpeed, dt, false); this.stairs(s); return; }
    // tránh lửa
    for (const fi of this.fires) if (fi.f === s.f && dist(fi, s) < fi.r + 0.6) { this.walkTo(s, s.x * 2 - fi.x, s.y * 2 - fi.y, c.speed, dt, false); return; }
    // tranh giành: kẻ hung hăng đánh người yếu, lên sân thượng thì giành ghế; đủ người trên trực thăng thì trở mặt
    if (this.phase !== 'prologue') {
      if (this.phase === 'rescue' && s.team && s.aggressive && s.f === ROOF) {
        const mates = this.living().filter((q) => q.team === s.team).length;
        if (mates > this.seatsLeft) this.betray(s.id);
      }
      for (const o of this.living()) {
        if (o === s || o.f !== s.f || (s.team && o.team === s.team)) continue;
        const d = dist(o, s);
        const fight = (this.phase === 'rescue' && s.f === ROOF && d < 2.2) || (s.aggressive && o.hp < 45 && d < 3);
        if (!fight) continue;
        if (d > w.range) this.walkTo(s, o.x, o.y, c.speed * 0.9, dt, false);
        else { s.face = Math.atan2(o.y - s.y, o.x - s.x); this.attack(s.id, s.face); }
        return;
      }
    }
    if (this.phase === 'rescue') {
      if (s.f !== ROOF) { this.goLevel(s, ROOF, dt); return; }
      if (this.tile(s.f, Math.floor(s.x), Math.floor(s.y)) === T.PAD) { this.board(s.id); return; }
      const fld = this.field(s.f, [[17, 7], [18, 7]], false, 'pad');
      const n = this.nextStep(s, fld);
      if (n) this.walkTo(s, n.x, n.y, c.speed, dt, false);
      return;
    }
    // đêm xuống: trốn vào căn hộ gần nhất, có ván thì chặn cửa, đi rón rén
    if (this.phase === 'night' && !isRoof(s.f)) {
      s.mode = MODE.SNEAK;
      const doorOf = (a) => this.doorAt(a.f, a.door[0], a.door[1]);
      if (!s.hide || s.hide.f !== s.f || !this.canPass(doorOf(s.hide), s)) {
        s.hide = this.apts.filter((a) => a.f === s.f && this.canPass(doorOf(a), s))
          .sort((a, b) => Math.hypot(a.door[0] - s.x, a.door[1] - s.y) - Math.hypot(b.door[0] - s.x, b.door[1] - s.y))[0];
      }
      const a = s.hide;
      if (!a) { this.walkTo(s, 12.5, 7.5, c.speed * 0.4, dt, false); return; }
      const iy = a.ya === 1 ? a.door[1] - 1 : a.door[1] + 1;
      const fld = this.field(s.f, [[a.door[0], iy]], false, 'h' + a.room);
      const n = this.nextStep(s, fld);
      const bd = n && this.tile(s.f, n.tx, n.ty) === T.DOOR && this.doorAt(s.f, n.tx, n.ty);
      if (bd && !this.canPass(bd, s) && Math.hypot(bd.x + 0.5 - s.x, bd.y + 0.5 - s.y) < 1.3) { this.attack(s.id, Math.atan2(bd.y + 0.5 - s.y, bd.x + 0.5 - s.x)); return; }
      if (n) { this.walkTo(s, n.x, n.y, c.speed, dt, false); return; }
      // vào tới nơi: đóng cửa lại (chỉ mình và đồng minh qua được), có ván thì đóng thêm
      const d = doorOf(a);
      if (d && !d.closed && !d.broken) this.toggleDoor(s.id);
      const v = s.inv.indexOf('van');
      if (d && (d.closed || d.broken) && d.planks < c.door.maxPlanks && v >= 0 && this.canPass(d, s)) this.use(s.id, v);
      return;
    }
    s.hide = null;
    s.think -= dt;
    if (!s.goal || s.think <= 0 || !s.goal.items.length || s.goal.f !== s.f) {
      s.think = 1.5;
      const skip = (k) => s.skip && s.skip.get(k) > this.t;
      const here = [...this.containers, ...this.piles].filter((k) => k.f === s.f && k.items.length && !skip(k) && this.wants(s, k));
      if (here.length) s.goal = here.sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
      else {
        s.goal = null;
        const elsewhere = this.containers.filter((k) => k.f !== s.f && k.items.length && this.wants(s, k));
        s.wantFloor = elsewhere.length ? pick(this.rng, elsewhere).f : null;
      }
    }
    if (s.goal) {
      const g = s.goal;
      const gx = g.kind === 'pile' ? g.x : g.x + 0.5, gy = g.kind === 'pile' ? g.y : g.y + 0.5;
      if (Math.hypot(gx - s.x, gy - s.y) < c.interactRange * 0.9) {
        const got = this.loot(s.id, g);
        if (!(g.kind === 'safe' && got && !got.length)) s.goal = null;
        return;
      }
      const src = [];
      const tx = Math.floor(gx), ty = Math.floor(gy);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!this.blocked(s.f, tx + dx, ty + dy, false)) src.push([tx + dx, ty + dy]);
      const fld = this.field(s.f, src, false, 'g' + tx + ',' + ty);
      const n = this.nextStep(s, fld);
      const d = n && this.tile(s.f, n.tx, n.ty) === T.DOOR && this.doorAt(s.f, n.tx, n.ty);
      if (d && !this.canPass(d, s)) {
        // cửa người khác khoá: kẻ hung hăng (hoặc đang bị nhốt bên trong) thì phá, người hiền thì bỏ đi chỗ khác
        const inside = this.apts.some((a) => a.f === s.f && a.door[0] === d.x && a.door[1] === d.y && s.x >= a.x0 && s.x <= a.x1 + 1 && s.y >= a.ya && s.y <= a.yb + 1);
        if (s.aggressive || inside) {
          if (Math.hypot(d.x + 0.5 - s.x, d.y + 0.5 - s.y) > 1.3) this.walkTo(s, n.x, n.y, c.speed * 0.8, dt, false);
          else this.attack(s.id, Math.atan2(d.y + 0.5 - s.y, d.x + 0.5 - s.x));
        } else {
          s.skip = s.skip || new Map();
          s.skip.set(g, this.t + 25);
          s.goal = null;
        }
        return;
      }
      if (n) this.walkTo(s, n.x, n.y, c.speed * 0.8, dt, false);
      else this.walkTo(s, gx, gy, c.speed * 0.8, dt, false);
      return;
    }
    if (s.wantFloor != null && s.wantFloor !== s.f) { this.goLevel(s, s.wantFloor, dt); return; }
    this.walkTo(s, 12.5, 7.5, c.speed * 0.4, dt, false);
  }
  wants(s, k) {
    const c = this.cfg;
    return k.items.some((it) => (isWeapon(it.k) ? tierOf(it.k) > tierOf(s.wpn)
      : c.items[it.k].ammo || (s.inv.length < c.invSlots && (c.items[it.k].food || s.inv.filter((j) => j === it.k).length < 2))));
  }
  /** Người máy đi sang tầng to qua cổng gần nhất trên đường. */
  goLevel(s, to, dt) {
    const p = this.routeTo(s.f, to);
    if (p) this.goStairs(s, [p.x, p.y], dt);
    else s.wantFloor = null;
  }
  goStairs(s, st, dt) {
    const fld = this.field(s.f, [st], false, 'p' + st[0] + ',' + st[1]);
    const n = this.nextStep(s, fld);
    if (n) this.walkTo(s, n.x, n.y, this.cfg.speed, dt, false);
    else this.walkTo(s, st[0] + 0.5, st[1] + 0.5, this.cfg.speed, dt, false);
    this.stairs(s);
  }

  /** Bản đồ tĩnh gửi một lần khi vào phòng / bắt đầu trận. */
  mapInfo() {
    return {
      W, H, FLOORS, ROOF, ROOF_B, SEWER, levels: LEVELS,
      portals: this.portals.map((p) => ({ f: p.f, x: p.x, y: p.y, kind: p.kind, link: p.link, to: p.to })),
      tiles: this.tiles.map((g) => Array.from(g)),
      containers: this.containers.map((c) => ({ id: c.id, f: c.f, x: c.x, y: c.y, kind: c.kind, room: c.room, n: c.items.length })),
      furniture: this.furniture,
      doors: this.doors.map((d) => ({ id: d.id, f: d.f, x: d.x, y: d.y, room: d.room, ...this.doorState(d) })),
      apts: this.apts.map((a) => ({ f: a.f, room: a.room, x0: a.x0, x1: a.x1, ya: a.ya, yb: a.yb })),
      piles: this.piles.map((p) => ({ id: p.id, f: p.f, x: p.x, y: p.y, n: p.items.length })),
    };
  }

  /** Ảnh chụp trạng thái động (gửi ~10 lần/giây). */
  snapshot() {
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      ph: this.phase, day: this.day, left: Math.max(0, Math.ceil(this.left)), seats: this.seatsLeft,
      ev: this.event,
      fires: this.fires.map((f) => [f.id, f.f, r2(f.x), r2(f.y), f.r]),
      s: [...this.survivors.values()].filter((s) => !s.spectator || this.phase === 'lobby').map((s) => ({
        id: s.id, n: s.name, b: s.bot ? 1 : 0, c: s.color, f: s.f, x: r2(s.x), y: r2(s.y), a: r2(s.face),
        hp: Math.ceil(s.hp), w: s.wpn, al: s.alive ? 1 : 0, bd: s.boarded ? 1 : 0, at: s.atkT > 0 ? 1 : 0, mv: s.moving ? 1 : 0,
        k: s.kills, tm: s.team, nr: Math.round(s.noiseR * 10) / 10,
      })),
      z: this.zombies.map((z) => [z.id, z.f, r2(z.x), r2(z.y), r2(z.face), Math.round((z.hp / z.maxHp) * 100), z.npc ? 1 : 0, z.look, z.moving ? 1 : 0, z.brute ? 1 : 0]),
      // cửa đang đóng hoặc đã vỡ: [mã, đóng, chủ, máu, số lớp ván, vỡ]
      dr: this.doors.filter((d) => d.closed || d.broken).map((d) => [d.id, d.closed ? 1 : 0, d.owner, Math.ceil(d.hp), d.planks, d.broken ? 1 : 0]),
      lu: this.lures.map((l) => [l.id, l.f, r2(l.x), r2(l.y)]),
    };
  }
  /** Phần riêng của một người: túi đồ, độ đói, ký ức, lời mời, sự kiện đêm tới (nếu nhớ). */
  private(id) {
    const s = this.survivors.get(id);
    if (!s) return null;
    const out = { inv: s.inv, hunger: Math.ceil(s.hunger), hints: s.hints, apt: s.apt, mem: [...s.mem], invites: [...s.invites], ammo: s.ammo };
    if (s.mem.has('dudoan') && this.phase !== 'lobby') {
      const k = this.nightEvents[Math.max(0, this.day - 1)];
      if (k && this.phase !== 'night' && this.phase !== 'rescue' && this.phase !== 'end') out.forecast = this.cfg.events[k].name;
    }
    if (s.mem.has('phanboi')) out.traitors = [...this.survivors.values()].filter((q) => q.bot && q.aggressive).map((q) => q.id);
    return out;
  }
}

module.exports = { Game, buildMap, packGrid, makeRng, W, H, FLOORS, ROOF, ROOF_B, SEWER, LEVELS, isRoof, roomName, T, MODE, UP_TILE, DOWN_TILE, KIND_NAME, itemName, tierOf };
