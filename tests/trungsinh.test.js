// Kiểm thử "Trùng Sinh: 30 Giây": bản đồ, nhịp ngày đêm, lục đồ, chặn cửa, đánh nhau, trực thăng, phòng mạng.
const assert = require('assert');
const { Game, buildMap, makeRng, W, H, FLOORS, ROOF, T, UP_TILE } = require('../trungsinh/sim');
const { CONFIG } = require('../trungsinh/config');
const net = require('../trungsinh/server');

function test(name, fn) {
  fn();
  console.log('  ✓ ' + name);
}
/** Game có sẵn một người chơi thật "h" và đã bắt đầu trận. */
function started(seed = 1) {
  const g = new Game({ seed });
  g.addHuman('h', 'Minh', '#ff0000');
  g.start();
  return g;
}
function run(g, sec) {
  for (let t = 0; t < sec; t += 0.05) {
    const h = g.survivors.get('h');
    if (h && h.alive) { h.hp = 1000; h.hunger = 100; h.lastPosT = g.t; }
    g.step(0.05);
  }
}
/** Dời người chơi tới vị trí cho test (bỏ qua kiểm tra tốc độ). */
function place(g, id, f, x, y) {
  Object.assign(g.survivors.get(id), { f, x, y });
}

console.log('Trùng Sinh: 30 Giây:');

test('chung cư có 4 tầng x 6 căn, cầu thang và bãi đáp trực thăng trên sân thượng', () => {
  const m = buildMap(makeRng(5));
  assert.strictEqual(m.tiles.length, FLOORS);
  assert.strictEqual(m.apts.length, 24);
  for (let f = 0; f < ROOF; f++) assert.strictEqual(m.tiles[f][UP_TILE[1] * W + UP_TILE[0]], T.UP);
  assert.ok(m.tiles[ROOF].includes(T.PAD));
  assert.ok(m.containers.every((c) => c.items.length <= CONFIG.lootCount[c.kind][1]));
});

test('mọi tủ đồ đều đi tới được từ cầu thang', () => {
  const g = new Game({ seed: 9 });
  for (let f = 0; f < FLOORS; f++) {
    const start = f === ROOF ? [1, 8] : [2, 7];
    const d = g.field(f, [start], false);
    for (const c of g.containers.filter((q) => q.f === f)) {
      let ok = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (d[(c.y + dy) * W + c.x + dx] >= 0) ok = true;
      assert.ok(ok, `tủ ${c.kind} phòng ${c.room} bị kẹt`);
    }
  }
});

test('bắt đầu: đủ 6 người (thêm hàng xóm máy), mỗi người một căn, ai cũng có ký ức, đếm 30 giây', () => {
  const g = started();
  assert.strictEqual(g.survivors.size, CONFIG.survivors);
  assert.strictEqual(g.phase, 'prologue');
  assert.strictEqual(g.left, CONFIG.prologueSec);
  const apts = new Set([...g.survivors.values()].map((s) => s.apt));
  assert.strictEqual(apts.size, CONFIG.survivors);
  for (const s of g.survivors.values()) {
    assert.ok(s.hint.startsWith('Ký ức kiếp trước'), s.hint);
    assert.ok(!g.hits(s.f, s.x, s.y, CONFIG.radius, false), 'đứng trong tường');
  }
  assert.ok(g.zombies.every((z) => z.npc), 'trước giờ G chỉ có hàng xóm');
});

test('nhịp trận: 30 giây → ngày 1 → đêm 1 → ... → trực thăng sau 5 đêm', () => {
  const g = started(3);
  run(g, CONFIG.prologueSec + 0.1);
  assert.strictEqual(g.phase, 'day');
  assert.strictEqual(g.day, 1);
  assert.ok(g.zombies.every((z) => !z.npc), 'hàng xóm đã hoá zombie');
  run(g, CONFIG.daySec + 0.1);
  assert.strictEqual(g.phase, 'night');
  for (let d = 1; d < CONFIG.days; d++) run(g, CONFIG.nightSec + CONFIG.daySec);
  run(g, CONFIG.nightSec + 0.5);
  assert.strictEqual(g.phase, 'rescue');
  assert.strictEqual(g.seatsLeft, CONFIG.heliSeats);
});

test('lục đồ: vũ khí mạnh hơn thì cầm, đồ dùng bỏ túi tới khi đầy', () => {
  const g = started();
  const c = g.containers[0];
  c.items = ['gay', 'dao', 'mi', 'hop', 'nuoc', 'bang', 'van', 'mi', 'mi'];
  place(g, 'h', c.f, c.x + 0.5, c.y + 1.5);
  const got = g.loot('h');
  const h = g.survivors.get('h');
  assert.strictEqual(h.wpn, 'gay');
  assert.strictEqual(h.inv.length, CONFIG.invSlots);
  assert.ok(got.includes('gay'));
  assert.deepStrictEqual(c.items.sort(), ['dao', 'mi'].sort());
});

test('ăn uống và băng bó hồi lại chỉ số', () => {
  const g = started();
  const h = g.survivors.get('h');
  h.inv = ['hop', 'bang'];
  h.hunger = 20; h.hp = 30;
  g.use('h', 0);
  assert.strictEqual(h.hunger, 20 + CONFIG.items.hop.food);
  g.use('h', 0);
  assert.strictEqual(h.hp, 30 + CONFIG.items.bang.hp);
  assert.deepStrictEqual(h.inv, []);
});

test('ván gỗ chặn cửa: zombie không đi qua được, phải đập cho tới khi vỡ', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0;
  for (const s of g.survivors.values()) if (s.id !== 'h') s.alive = false;
  const d = g.doors.find((q) => q.f === 0 && q.y === 5);
  place(g, 'h', 0, d.x + 0.5, d.y - 0.6);
  g.survivors.get('h').inv = ['van'];
  assert.ok(g.use('h', 0));
  assert.ok(d.barricaded);
  assert.ok(g.blocked(0, d.x, d.y, true) && !g.blocked(0, d.x, d.y, false));
  const z = g.newZombie(0, d.x + 0.5, d.y + 1.6, false);
  g.zombies.push(z);
  const h = g.survivors.get('h');
  for (let i = 0; i < 40; i++) { h.hp = 100; g.zombieThink(z, 0.1); }
  assert.ok(z.y > d.y + 1, 'zombie chưa lọt qua cửa');
  assert.ok(d.hp < CONFIG.doorHp, 'zombie đã đập cửa');
  for (let i = 0; i < 400 && d.barricaded; i++) { h.hp = 100; g.zombieThink(z, 0.1); }
  assert.ok(!d.barricaded, 'cửa vỡ');
});

test('đánh zombie: đủ đòn thì chết, có khi rơi đồ', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0;
  const h = g.survivors.get('h');
  h.wpn = 'riu';
  const z = g.newZombie(h.f, h.x + 1, h.y, false);
  g.zombies.push(z);
  const hits = Math.ceil(z.hp / CONFIG.weapons.riu.dmg);
  for (let i = 0; i < hits; i++) { h.atkCd = 0; z.x = h.x + 1; z.y = h.y; g.attack('h', 0); }
  assert.ok(!g.zombies.includes(z));
  assert.strictEqual(h.kills, 1);
});

test('trước giờ G không đánh được người, sau đó thì tranh giành được', () => {
  const g = started();
  const h = g.survivors.get('h');
  const o = [...g.survivors.values()].find((s) => s.bot);
  place(g, o.id, h.f, h.x + 0.8, h.y);
  g.attack('h', 0);
  assert.strictEqual(o.hp, CONFIG.hp);
  run(g, CONFIG.prologueSec + 0.1);
  place(g, o.id, h.f, h.x + 0.8, h.y);
  h.atkCd = 0;
  const before = o.hp;
  g.attack('h', 0);
  assert.ok(o.hp < before);
});

test('chết thì rơi hết đồ thành đống, người khác nhặt được', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  const o = [...g.survivors.values()].find((s) => s.bot);
  o.inv = ['hop', 'bang']; o.wpn = 'xa';
  g.kill(o, null, 'test');
  const pile = g.piles.find((p) => p.items.includes('xa'));
  assert.ok(pile);
  place(g, 'h', pile.f, pile.x, pile.y);
  g.survivors.get('h').inv = [];
  g.loot('h');
  assert.strictEqual(g.survivors.get('h').wpn, 'xa');
  assert.ok(!g.piles.includes(pile));
});

test('trực thăng: chỉ lên được khi đứng trên bãi đáp, hết 2 chỗ là cất cánh', () => {
  const g = started();
  g.phase = 'night'; g.day = CONFIG.days; g.left = 0;
  g.step(0.05);
  assert.strictEqual(g.phase, 'rescue');
  const h = g.survivors.get('h');
  place(g, 'h', 0, 3, 7.5);
  assert.ok(!g.board('h'));
  place(g, 'h', ROOF, 17.5, 7.5);
  assert.ok(g.board('h'));
  const o = [...g.survivors.values()].find((s) => s.bot && s.alive);
  place(g, o.id, ROOF, 18.5, 7.5);
  assert.ok(g.board(o.id));
  assert.strictEqual(g.phase, 'end');
  assert.deepStrictEqual(g.winners.sort(), ['h', o.id].sort());
  assert.ok(h.boarded);
});

test('server từ chối dịch chuyển và đổi tầng xa cầu thang', () => {
  const g = started();
  const h = g.survivors.get('h');
  h.lastPosT = g.t;
  assert.ok(!g.setPos('h', h.f, h.x + 8, h.y, 0));
  const f = h.f;
  assert.ok(!g.setPos('h', f === 0 ? 1 : f - 1, h.x, h.y, 0));
  place(g, 'h', 1, 1.5, 6.6);
  h.lastPosT = g.t;
  assert.ok(g.setPos('h', 2, 1.5, 8.5, 0));
});

test('hết trận thì về phòng chờ: bỏ máy, giữ người thật, dựng toà nhà mới', () => {
  const g = started();
  const ver = g.mapVersion;
  g.finish();
  g.step(CONFIG.endSec + 0.1);
  assert.strictEqual(g.phase, 'lobby');
  assert.strictEqual(g.survivors.size, 1);
  assert.ok(g.survivors.get('h').alive);
  assert.strictEqual(g.mapVersion, ver + 1);
});

test('người chơi máy tự xoay sở được vài ngày (mô phỏng 3 trận)', () => {
  let maxDay = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const g = new Game({ seed });
    g.start();
    for (let t = 0; t < 900 && g.phase !== 'end'; t += 0.05) g.step(0.05);
    maxDay = Math.max(maxDay, g.day);
  }
  assert.ok(maxDay >= 3, 'máy chết quá sớm: ngày ' + maxDay);
});

// ---------- phòng mạng ----------
function fakeWs() {
  const ws = { OPEN: 1, readyState: 1, got: [], send(s) { ws.got.push(JSON.parse(s)); } };
  ws.last = (type) => [...ws.got].reverse().find((m) => m.type === type);
  return ws;
}

test('phòng mạng: hai người cùng mã vào chung toà nhà, chỉ chủ phòng bắt đầu được', () => {
  const a = fakeWs(), b = fakeWs();
  net.handle(a, { type: 'ts:join', room: 'abc', name: 'An', id: 'A1' });
  net.handle(b, { type: 'ts:join', room: 'ABC', name: 'Bình', id: 'B1' });
  const room = net.rooms.get('ABC');
  assert.ok(room);
  assert.strictEqual(a.last('ts:welcome').map.W, W);
  assert.strictEqual(b.last('ts:welcome').host, 'A1');
  net.handle(b, { type: 'ts:start' });
  assert.strictEqual(room.game.phase, 'lobby');
  net.handle(a, { type: 'ts:start' });
  assert.strictEqual(room.game.phase, 'prologue');
  net.tick(room); net.tick(room);
  const snap = b.last('ts:snap');
  assert.strictEqual(snap.s.length, CONFIG.survivors);
  assert.ok(b.last('ts:me').hint);
  net.close(a); net.close(b);
  assert.ok(!net.rooms.has('ABC'), 'phòng trống thì xoá');
});

console.log(`  (bản đồ ${W}x${H}, ${FLOORS} tầng)`);
