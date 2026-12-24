// Kiểm thử "Trùng Sinh: 30 Giây": bản đồ, nhịp ngày đêm, lục đồ, chặn cửa, đánh nhau, trực thăng, phòng mạng.
const assert = require('assert');
const { Game, buildMap, packGrid, makeRng, W, H, FLOORS, ROOF, ROOF_B, SEWER, LEVELS, isRoof, T, MODE, UP_TILE } = require('../trungsinh/sim');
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

test('toà A 4 tầng + toà B 3 tầng (6 căn mỗi tầng), cầu thang, cống ngầm, bãi đáp trên sân thượng A', () => {
  const m = buildMap(makeRng(5));
  assert.strictEqual(m.tiles.length, FLOORS);
  assert.strictEqual(m.apts.length, 42);
  for (let f = 0; f < FLOORS; f++) if (!isRoof(f) && f !== SEWER && f !== 3 && f !== 7) assert.strictEqual(m.tiles[f][UP_TILE[1] * W + UP_TILE[0]], T.UP);
  assert.ok(!m.tiles[ROOF_B].includes(T.PAD));
  assert.ok(m.containers.some((c) => c.f === SEWER && c.kind === 'stash'));
  // cổng nào cũng có đầu bên kia trỏ ngược lại
  for (const p of m.portals) assert.ok(m.portals.some((q) => q.f === p.to.f && q.x === p.to.x && q.y === p.to.y && q.to.f === p.f));
  assert.ok(m.tiles[ROOF].includes(T.PAD));
  assert.ok(m.containers.every((c) => c.items.length <= CONFIG.lootCount[c.kind][1]));
});

test('mọi tủ đồ đều đi tới được từ cầu thang', () => {
  const g = new Game({ seed: 9 });
  for (let f = 0; f < FLOORS; f++) {
    const start = isRoof(f) ? [1, 8] : [2, 7];
    const d = g.field(f, [start], false);
    for (const c of g.containers.filter((q) => q.f === f)) {
      let ok = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (d[(c.y + dy) * W + c.x + dx] >= 0) ok = true;
      assert.ok(ok, `tủ ${c.kind} phòng ${c.room} bị kẹt`);
    }
  }
});

test('cầu tạm giữa hai mái và ván qua cửa sổ chỉ mở từ ngày 2; cống ngầm thì đi được ngay', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  assert.strictEqual(g.day, 1);
  const bridge = g.portals.find((p) => p.kind === 'bridge' && p.f === ROOF);
  assert.ok(g.blocked(ROOF, bridge.x, bridge.y, false), 'ngày 1 chưa có cầu');
  // ngày 1 sang toà B phải chui cống: từ tầng 1 toà A xuống cống rồi lên toà B
  assert.strictEqual(g.routeTo(0, 5).kind, 'hole');
  assert.strictEqual(g.routeTo(ROOF, ROOF_B).kind, 'stairs');
  g.day = 2; g.phase = 'day'; g.routeCache = null;
  assert.ok(!g.blocked(ROOF, bridge.x, bridge.y, false));
  assert.strictEqual(g.routeTo(ROOF, ROOF_B).kind, 'bridge');
  assert.strictEqual(g.routeTo(2, 7).kind, 'plank');
  // đi qua cầu
  const h = g.survivors.get('h');
  place(g, 'h', ROOF, bridge.x + 0.5, bridge.y + 0.5);
  h.onStair = false;
  assert.ok(g.stairs(h));
  assert.strictEqual(h.f, ROOF_B);
});

test('nắp cống trong căn hộ: chui lên từ cống là vào thẳng nhà, không cần qua cửa đã khoá', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  const hole = g.portals.find((p) => p.kind === 'hole' && p.f === SEWER && p.to.f === 0 && p.to.y === 13);
  const apt = g.apts.find((a) => a.f === 0 && hole.to.x >= a.x0 && hole.to.x <= a.x1 && hole.to.y >= a.ya && hole.to.y <= a.yb);
  assert.ok(apt, 'nắp cống nằm trong một căn hộ');
  const d = g.doors.find((q) => q.f === 0 && q.room === apt.room);
  const o = [...g.survivors.values()].find((s) => s.bot);
  d.closed = true; d.owner = o.id; d.hp = 60;
  const h = g.survivors.get('h');
  place(g, 'h', SEWER, hole.x + 0.5, hole.y + 0.5);
  h.onStair = false;
  assert.ok(g.stairs(h));
  assert.strictEqual(h.f, 0);
  assert.ok(h.x >= apt.x0 && h.x <= apt.x1 + 1 && h.y >= apt.ya && h.y <= apt.yb + 1, 'đã ở trong căn hộ');
  // server chấp nhận người chơi đổi tầng qua nắp cống
  const g2 = started(3);
  run(g2, CONFIG.prologueSec + 0.1);
  const h2 = g2.survivors.get('h');
  const top = g2.portals.find((p) => p.kind === 'hole' && p.f === 0 && p.y === 7);
  place(g2, 'h', 0, top.x + 0.5, top.y + 0.5);
  h2.lastPosT = g2.t;
  assert.ok(g2.setPos('h', SEWER, top.to.x + 0.5, top.to.y + 0.5, 0, MODE.WALK));
});

test('zombie lùng người qua cống sang toà B', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0;
  for (const s of g.survivors.values()) if (s.id !== 'h') s.alive = false;
  g.phase = 'night';
  place(g, 'h', 6, 12.5, 7.5);
  const z = g.newZombie(0, 18.5, 7.5, false);
  z.hunt = 'h';
  g.zombies.push(z);
  const seen = new Set();
  g.noises.length = 0;
  for (let i = 0; i < 2400 && z.f !== 6; i++) { g.t += 0.05; g.survivors.get('h').hp = 1000; g.zombieThink(z, 0.05); seen.add(z.f); }
  assert.ok(seen.has(SEWER), 'đi qua cống');
  assert.strictEqual(z.f, 6, 'tới tầng 2 toà B');
});

test('bắt đầu: đủ 6 người (thêm hàng xóm máy), mỗi người một căn, ai cũng có ký ức, đếm 30 giây', () => {
  const g = started();
  assert.strictEqual(g.survivors.size, CONFIG.survivors);
  assert.strictEqual(g.phase, 'prologue');
  assert.strictEqual(g.left, CONFIG.prologueSec);
  const apts = new Set([...g.survivors.values()].map((s) => s.apt));
  assert.strictEqual(apts.size, CONFIG.survivors);
  for (const s of g.survivors.values()) {
    assert.strictEqual(s.hints.length, 1);
    assert.ok(/ có /.test(s.hints[0]), s.hints[0]);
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

const items = (g, codes) => codes.map((k) => ({ k, u: g.uid.n++ }));
/** Mở tủ c cho người h, trả về sự kiện 'open' gửi riêng cho h. */
function openBox(g, c) {
  place(g, 'h', c.f, c.x + 0.5, c.y + (c.y < 7 ? 1.5 : -0.5));
  g.events.length = 0;
  g.open('h');
  return g.events.find((e) => e.k === 'open' && e.to === 'h');
}

test('lục rương: đồ hiện ra từng món, chưa hiện thì không lấy được, đồ xịn chờ lâu hơn', () => {
  const g = started();
  const c = g.containers.find((q) => q.kind === 'cabinet');
  c.items = items(g, ['mi', 'riu']);
  const ev = openBox(g, c);
  assert.strictEqual(ev.items.length, 2);
  const [mi, riu] = ev.items;
  assert.strictEqual(mi.at, CONFIG.revealSec.mi);
  assert.strictEqual(riu.at, CONFIG.revealSec.mi + CONFIG.revealSec.riu);
  assert.ok(CONFIG.revealSec.riu > CONFIG.revealSec.mi * 3, 'rìu phải chờ lâu hơn hẳn mì');
  assert.deepStrictEqual([riu.w, riu.h], CONFIG.itemSize.riu);
  assert.ok(!g.take('h', c.id, riu.u), 'chưa hiện mà lấy được');
  run(g, CONFIG.revealSec.mi + 0.1);
  assert.ok(g.take('h', c.id, mi.u));
  assert.ok(!g.take('h', c.id, riu.u));
  run(g, CONFIG.revealSec.riu);
  assert.ok(g.take('h', c.id, riu.u));
  assert.strictEqual(g.survivors.get('h').wpn, 'riu');
  assert.strictEqual(c.items.length, 0);
});

test('lục rương: mở lại thì món đã thấy hiện ngay, món mới vẫn phải chờ', () => {
  const g = started();
  const c = g.containers.find((q) => q.kind === 'fridge');
  c.items = items(g, ['hop', 'nuoc']);
  openBox(g, c);
  run(g, CONFIG.revealSec.hop + 0.1);
  g.closeBox('h');
  const ev = openBox(g, c);
  assert.strictEqual(ev.items[0].at, 0);
  assert.ok(ev.items[1].at > 0);
});

test('lưới rương xếp đồ không chồng lên nhau', () => {
  const pos = packGrid([{ k: 'riu' }, { k: 'gay' }, { k: 'van' }, { k: 'mi' }]);
  const used = new Set();
  for (const p of pos) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) {
    assert.ok(x < CONFIG.grid.cols && y < CONFIG.grid.rows);
    assert.ok(!used.has(x + ',' + y), 'chồng ô');
    used.add(x + ',' + y);
  }
});

test('két sắt: không nhớ mật mã thì phải cạy, nhớ thì mở ngay', () => {
  const g = started();
  const safe = g.containers.find((q) => q.kind === 'safe');
  assert.ok(safe, 'mỗi tầng có một két sắt');
  safe.items = items(g, ['bang']);
  assert.strictEqual(openBox(g, safe).crack, CONFIG.crackSec);
  g.closeBox('h');
  g.survivors.get('h').mem.add('ket');
  g.survivors.get('h').seen.clear();
  const ev = openBox(g, safe);
  assert.strictEqual(ev.crack, 0);
  assert.strictEqual(ev.items[0].at, CONFIG.revealSec.bang);
});

test('E mở đúng thứ đang trỏ tâm vào nếu với tới, không thì mở thứ gần nhất', () => {
  const g = started();
  const fridge = g.containers.find((c) => c.kind === 'fridge' && g.containers.some((q) => q.kind === 'cabinet' && q.f === c.f && q.y === c.y && q.x === c.x + 1));
  const cabinet = g.containers.find((q) => q.kind === 'cabinet' && q.f === fridge.f && q.y === fridge.y && q.x === fridge.x + 1);
  fridge.items = items(g, ['mi']); cabinet.items = items(g, ['hop']);
  const inY = fridge.y < 7 ? 1.5 : -0.5;
  place(g, 'h', fridge.f, fridge.x + 0.6, fridge.y + inY); // sát tủ lạnh hơn
  assert.strictEqual(g.open('h').cid, fridge.id);
  assert.strictEqual(g.open('h', cabinet.id).cid, cabinet.id);
  const far = g.containers.find((c) => c.f !== fridge.f);
  assert.strictEqual(g.open('h', far.id).cid, fridge.id, 'ngoài tầm thì mở thứ gần nhất');
  assert.strictEqual(g.open('h', 'khong-co').cid, fridge.id);
  const p = g.addPile(fridge.f, fridge.x + 0.6, fridge.y + inY, ['mi']);
  assert.strictEqual(g.open('h').cid, p.id);
  assert.strictEqual(g.open('h', fridge.id).cid, fridge.id);
});

test('số zombie kéo tới cả trận bớt đúng 10%, phần lẻ dồn sang đợt sau', () => {
  const g = started();
  const sp = CONFIG.spawn;
  assert.strictEqual(sp.rateK, 0.9);
  let full = 0, got = 0;
  const add = (n) => { full += n; g.queueSpawn(n); got += g.spawnQueue; assert.ok(Math.abs(got - full * 0.9) <= 0.5 + 1e-6, `${got} / ${full}`); };
  for (let d = 1; d <= CONFIG.days; d++) { add(sp.dayBase + sp.dayPerDay * d); add(sp.nightBase + sp.nightPerDay * d); }
  add(sp.nightBase + sp.nightPerDay * CONFIG.days);
  assert.deepStrictEqual([full, got], [113, 102]);
});

test('lấy vũ khí kém hơn thì vào túi, bấm số để cầm', () => {
  const g = started();
  const h = g.survivors.get('h');
  h.wpn = 'riu';
  assert.ok(g.giveItem(h, 'dao'));
  assert.deepStrictEqual(h.inv, ['dao']);
  g.use('h', 0);
  assert.strictEqual(h.wpn, 'dao');
  assert.deepStrictEqual(h.inv, ['riu']);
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

test('mỗi người 100 máu, thức ăn tối đa 100, băng gạc hồi 30', () => {
  const g = started();
  for (const s of g.survivors.values()) assert.deepStrictEqual([s.hp, s.hunger], [100, 100]);
  const h = g.survivors.get('h');
  h.inv = ['bang', 'bang', 'hop'];
  h.hp = 40; h.hunger = 95;
  g.use('h', 0);
  assert.strictEqual(h.hp, 70);
  h.hp = 90;
  g.use('h', 0);
  g.use('h', 0);
  assert.deepStrictEqual([h.hp, h.hunger], [100, 100], 'không vượt quá 100');
});

test('thức ăn trên 90 thì hồi 1 máu mỗi 2 giây, từ 90 trở xuống thì không', () => {
  const g = started();
  const h = g.survivors.get('h');
  const wait = (hunger, sec) => { for (let i = 0; i < Math.round(sec / 0.05); i++) { h.hunger = hunger; g.regen(h, 0.05); } };
  h.hp = 50;
  wait(91, 1.9);
  assert.strictEqual(h.hp, 50);
  wait(91, 0.1);
  assert.strictEqual(h.hp, 51);
  wait(91, 8);
  assert.strictEqual(h.hp, 55);
  wait(90, 10);
  assert.strictEqual(h.hp, 55);
  h.hp = 99.5;
  wait(100, 6);
  assert.strictEqual(h.hp, 100, 'không vượt quá 100');
  // chạy qua step thật
  h.hp = 50; h.hunger = 100; g.zombies.length = 0;
  for (let i = 0; i < 81; i++) g.step(0.05);
  assert.strictEqual(h.hp, 52);
});

test('vứt đồ: rơi thành đống, người khác nhặt được, vứt gần nhau thì gộp đống', () => {
  const g = started();
  const h = g.survivors.get('h');
  g.addHuman('k', 'Lan', '#00ff00');
  const k = Object.assign(g.survivors.get('k'), { alive: true, spectator: false });
  place(g, 'h', 0, 12.5, 7.5); place(g, 'k', 0, 12.5, 7.5);
  h.inv = ['hop', 'bang', 'van']; h.wpn = 'dao';
  assert.ok(g.drop('h', 1, 'bang'));
  assert.deepStrictEqual(h.inv, ['hop', 'van']);
  assert.ok(!g.drop('h', 1, 'bang'), 'ô đã đổi món thì bỏ qua');
  assert.ok(g.drop('h', -1, 'dao'));
  assert.strictEqual(h.wpn, 'tay');
  assert.ok(!g.drop('h', -1), 'tay không thì không vứt được');
  for (const bad of [5, -2, NaN, 0.5]) assert.ok(!g.drop('h', bad));
  assert.strictEqual(g.piles.length, 1);
  assert.deepStrictEqual(g.piles[0].items.map((i) => i.k), ['bang', 'dao']);
  k.inv = []; k.wpn = 'tay';
  g.loot('k', g.piles[0]);
  assert.deepStrictEqual([k.inv, k.wpn, g.piles.length], [['bang'], 'dao', 0]);
  h.alive = false;
  assert.ok(!g.drop('h', 0), 'chết rồi thì không vứt được');
});

test('vứt súng rồi nhặt lại không sinh thêm đạn; đang lục đống thì thấy ngay món mới vứt', () => {
  const g = started();
  const h = g.survivors.get('h');
  place(g, 'h', 0, 12.5, 7.5);
  h.inv = ['mi']; h.wpn = 'sungluc'; h.ammo.dan = 2;
  g.drop('h', -1);
  const pile = g.piles[0];
  h.search = { cid: pile.id, start: g.t, crack: 0 };
  g.sendOpen(h, pile);
  g.events.length = 0;
  g.drop('h', 0);
  const ev = g.events.find((e) => e.k === 'open' && e.to === 'h');
  assert.strictEqual(ev.items.length, 2);
  assert.ok(ev.items.every((i) => i.at <= 0), 'đồ mình vứt không phải lục lại');
  for (const it of [...pile.items]) assert.ok(g.take('h', pile.id, it.u));
  assert.deepStrictEqual([h.wpn, h.ammo.dan, h.inv, g.piles.length], ['sungluc', 2, ['mi'], 0]);
});

test('đống đồ đầy lưới thì vứt ra đống mới, không chồng ô', () => {
  const g = started();
  const h = g.survivors.get('h');
  place(g, 'h', 0, 12.5, 7.5);
  for (let i = 0; i < 6; i++) { h.inv = ['cua']; assert.ok(g.drop('h', 0)); }
  assert.ok(g.piles.length > 1);
  assert.strictEqual(g.piles.reduce((n, p) => n + p.items.length, 0), 6);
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
  assert.ok(d.hp < CONFIG.door.closeHp + CONFIG.door.plankHp, 'zombie đã đập cửa');
  for (let i = 0; i < 400 && d.barricaded; i++) { h.hp = 100; g.zombieThink(z, 0.1); }
  assert.ok(!d.barricaded, 'cửa vỡ');
});

/** Trận đã sang ngày 1, chỉ còn người chơi "h" và một người máy "o" đứng trong hành lang, không zombie. */
function doorSetup() {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0;
  const o = [...g.survivors.values()].find((s) => s.bot);
  for (const s of g.survivors.values()) if (s.id !== 'h' && s !== o) s.alive = false;
  const d = g.doors.find((q) => q.f === 0 && q.y === 5);
  place(g, 'h', 0, d.x + 0.5, d.y - 0.7); // trong căn hộ, sát cửa
  place(g, o.id, 0, d.x + 0.5, d.y + 1.8); // ngoài hành lang
  const h = g.survivors.get('h');
  h.lastPosT = g.t;
  return { g, h, o, d };
}

test('đóng cửa (G): chỉ chủ cửa và liên minh đi qua, người ngoài và zombie bị chặn', () => {
  const { g, h, o, d } = doorSetup();
  assert.ok(g.toggleDoor('h'));
  assert.ok(d.closed && d.owner === 'h' && d.hp === CONFIG.door.closeHp);
  assert.ok(!g.blocked(0, d.x, d.y, h), 'chủ cửa đi qua được');
  assert.ok(g.blocked(0, d.x, d.y, o), 'người ngoài bị chặn');
  assert.ok(g.blocked(0, d.x, d.y, true), 'zombie bị chặn');
  // người ngoài đi vào ô cửa: server từ chối
  o.x = d.x + 0.5; o.y = d.y + 1.4; o.lastPosT = g.t - 1;
  const before = o.y;
  for (let i = 0; i < 20; i++) g.move(o, 0, -0.1, false);
  assert.ok(o.y > d.y + 1, 'người ngoài không lọt qua cửa');
  assert.ok(o.y < before);
  // lập liên minh thì vào được
  h.team = 't1'; o.team = 't1';
  assert.ok(!g.blocked(0, d.x, d.y, o), 'đồng minh đi qua được');
  // phản bội thì mất quyền
  g.betray(o.id);
  assert.ok(g.blocked(0, d.x, d.y, o), 'kẻ phản bội bị chặn lại');
  // người ngoài không mở được cửa người khác đã khoá
  place(g, o.id, 0, d.x + 0.5, d.y + 1.4);
  assert.ok(!g.toggleDoor(o.id));
  assert.ok(d.closed);
  // chủ cửa mở lại được
  assert.ok(g.toggleDoor('h'));
  assert.ok(!d.closed && d.owner === null);
});

test('cửa khoá có thể bị phá: đập bằng vũ khí, vỡ thì mở toang, phải có ván mới sửa', () => {
  const { g, h, o, d } = doorSetup();
  g.toggleDoor('h');
  place(g, o.id, 0, d.x + 0.5, d.y + 1.3);
  o.wpn = 'riu';
  const face = Math.atan2(d.y + 0.5 - o.y, d.x + 0.5 - o.x);
  const per = CONFIG.weapons.riu.dmg * CONFIG.weapons.riu.door;
  const hits = Math.ceil(CONFIG.door.closeHp / per);
  for (let i = 0; i < hits; i++) { o.atkCd = 0; assert.ok(g.attack(o.id, face)); }
  assert.ok(!d.closed && d.broken && d.owner === null, 'cửa vỡ');
  assert.ok(!g.blocked(0, d.x, d.y, o), 'cửa vỡ thì ai cũng qua');
  assert.ok(!g.toggleDoor('h'), 'cửa vỡ không đóng lại bằng tay được');
  h.inv = ['van'];
  assert.ok(g.use('h', 0), 'đóng ván sửa cửa');
  assert.ok(d.closed && !d.broken && d.owner === 'h' && d.planks === 1);
  assert.strictEqual(d.hp, CONFIG.door.plankHp);
  // xà beng phá cửa nhanh hơn dao
  assert.ok(CONFIG.weapons.xa.door > CONFIG.weapons.dao.door * 3);
});

test('đồng minh của chủ cửa giữ quyền qua cửa khi chủ chết', () => {
  const { g, h, o, d } = doorSetup();
  g.toggleDoor('h');
  h.team = 't9'; o.team = 't9';
  g.kill(h, null, 'thử');
  assert.strictEqual(d.owner, o.id);
  assert.ok(!g.blocked(0, d.x, d.y, o));
});

test('không đóng cửa được khi zombie hay người lạ đang đứng chắn khung cửa', () => {
  const { g, o, d } = doorSetup();
  place(g, o.id, 0, d.x + 0.5, d.y + 0.5);
  assert.ok(!g.toggleDoor('h'));
  place(g, o.id, 0, d.x + 0.5, d.y + 3);
  g.zombies.push(g.newZombie(0, d.x + 0.5, d.y + 0.6, false));
  assert.ok(!g.toggleDoor('h'));
});

test('vũ khí mới: nhặt vũ khí tier cao hơn thì cầm luôn, súng kèm đạn, hộp đạn không chiếm ô túi', () => {
  const g = started();
  const h = g.survivors.get('h');
  const names = Object.keys(CONFIG.weapons);
  assert.ok(names.length >= 13, 'có ít nhất 13 loại vũ khí');
  for (const k of names) {
    assert.ok(CONFIG.itemSize[k] || k === 'tay', 'kích thước lưới cho ' + k);
    assert.ok(CONFIG.revealSec[k] || k === 'tay', 'thời gian lục cho ' + k);
  }
  assert.ok(g.giveItem(h, 'matau'));
  assert.strictEqual(h.wpn, 'matau');
  assert.ok(g.giveItem(h, 'chao'));
  assert.deepStrictEqual(h.inv, ['chao']);
  assert.ok(g.giveItem(h, 'sungluc'));
  assert.strictEqual(h.wpn, 'sungluc');
  assert.strictEqual(h.ammo.dan, CONFIG.weapons.sungluc.load);
  assert.ok(g.giveItem(h, 'dan'));
  assert.strictEqual(h.ammo.dan, CONFIG.weapons.sungluc.load + CONFIG.items.dan.ammo);
  assert.deepStrictEqual(h.inv, ['chao', 'matau']);
});

test('súng bắn xa: tốn đạn, trúng zombie ở xa, đạn dừng ở cửa đóng; hết đạn thì đập báng', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0;
  for (const s of g.survivors.values()) if (s.id !== 'h') s.alive = false;
  const h = g.survivors.get('h');
  place(g, 'h', 0, 8.5, 7.5);
  g.giveItem(h, 'sungluc');
  const z = g.newZombie(0, 14.5, 7.5, false);
  g.zombies.push(z);
  const hp0 = z.hp;
  g.events.length = 0;
  h.atkCd = 0;
  assert.ok(g.attack('h', 0));
  assert.strictEqual(h.ammo.dan, CONFIG.weapons.sungluc.load - 1);
  assert.strictEqual(z.hp, hp0 - CONFIG.weapons.sungluc.dmg, 'trúng zombie cách 6 ô');
  assert.ok(g.events.some((e) => e.k === 'shot' && e.rays.length === 1));
  // súng săn: nhiều viên toả ra
  g.giveItem(h, 'sungsan');
  g.events.length = 0;
  h.atkCd = 0;
  g.attack('h', 0);
  assert.strictEqual(g.events.find((e) => e.k === 'shot').rays.length, CONFIG.weapons.sungsan.pellets);
  // hết đạn: đánh cận chiến bằng báng súng
  h.ammo.dan = 0;
  z.x = h.x + 0.9; z.y = h.y;
  const hp1 = z.hp;
  h.atkCd = 0;
  g.attack('h', 0);
  assert.strictEqual(z.hp, hp1 - CONFIG.bashDmg);
});

test('pháo nổ: ném ra kêu liên tục, zombie kéo tới chỗ pháo', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0;
  for (const s of g.survivors.values()) if (s.id !== 'h') s.alive = false;
  const h = g.survivors.get('h');
  place(g, 'h', 1, 10.5, 7.5);
  h.inv = ['phao'];
  assert.ok(g.use('h', 0, 16.5, 7.5));
  assert.strictEqual(g.lures.length, 1);
  const z = g.newZombie(1, 22.5, 7.5, false);
  g.zombies.push(z);
  for (let i = 0; i < 160; i++) { h.hp = 1000; g.step(0.05); }
  assert.ok(Math.abs(z.x - 16.5) < 1.2, 'zombie tới chỗ pháo rồi đứng đó: x=' + z.x.toFixed(2));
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
  const pile = g.piles.find((p) => p.items.some((it) => it.k === 'xa'));
  assert.ok(pile);
  place(g, 'h', pile.f, pile.x, pile.y);
  g.survivors.get('h').inv = [];
  g.loot('h');
  assert.strictEqual(g.survivors.get('h').wpn, 'xa');
  assert.ok(!g.piles.includes(pile));
});

test('tiếng động: chạy thì zombie ở xa nghe thấy, rón rén thì không', () => {
  for (const [mode, heard] of [[MODE.RUN, true], [MODE.SNEAK, false]]) {
    const g = started();
    run(g, CONFIG.prologueSec + 0.1);
    g.zombies.length = 0; g.spawnQueue = 0;
    const h = g.survivors.get('h');
    for (const s of g.survivors.values()) if (s !== h) s.alive = false;
    place(g, 'h', 0, 8, 7.5);
    const z = g.newZombie(0, 13.5, 7.5, false);
    g.zombies.push(z);
    g.noises.length = 0;
    for (let i = 0; i < 10; i++) {
      h.lastPosT = g.t - 0.1;
      g.setPos('h', 0, h.x + (i % 2 ? 0.1 : -0.1), 7.5, 0, mode);
      g.step(0.05);
    }
    assert.strictEqual(z.chase === 'h' || !!z.inv, heard, mode === MODE.RUN ? 'chạy mà zombie không nghe' : 'rón rén mà zombie vẫn nghe');
  }
});

test('đánh nhau gây tiếng động, zombie đi tới chỗ phát ra tiếng', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0; g.spawnQueue = 0;
  for (const s of g.survivors.values()) if (s.id !== 'h') s.alive = false;
  place(g, 'h', 0, 8, 7.5);
  const z = g.newZombie(0, 12, 7.5, false);
  g.zombies.push(z);
  g.noises.length = 0;
  g.step(0.05);
  assert.ok(!z.inv && !z.chase, 'zombie đã biết trước khi có tiếng');
  g.attack('h', Math.PI);
  g.step(0.05);
  assert.ok(z.inv || z.chase, 'zombie không nghe tiếng đánh');
});

test('chế tạo: ống nước + dao thành giáo, chai + vải thành bom xăng', () => {
  const g = started();
  const h = g.survivors.get('h');
  h.inv = ['ong', 'chai', 'vai']; h.wpn = 'dao';
  assert.ok(g.craft('h', 'giao'));
  assert.strictEqual(h.wpn, 'giao');
  assert.ok(g.craft('h', 'bom'));
  assert.deepStrictEqual(h.inv, ['bom']);
  assert.ok(!g.craft('h', 'bom'), 'không đủ nguyên liệu mà vẫn chế được');
});

test('bom xăng: ném ra thành vùng lửa đốt zombie', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0; g.spawnQueue = 0;
  const h = g.survivors.get('h');
  place(g, 'h', 0, 6, 7.5);
  const z = g.newZombie(0, 10, 7.5, false);
  z.hp = z.maxHp = 1000;
  g.zombies.push(z);
  h.inv = ['bom'];
  assert.ok(g.use('h', 0, 10, 7.5));
  assert.strictEqual(g.fires.length, 1);
  const before = z.hp;
  for (let i = 0; i < 10; i++) { z.x = 10; z.y = 7.5; g.step(0.05); }
  assert.ok(z.hp < before);
});

test('sự kiện đêm: đài phát thanh thả thùng tiếp tế, zombie khổng lồ, cháy hành lang', () => {
  const g = started();
  g.zombies.length = 0;
  g.events.length = 0;
  g.startEvent('radio');
  const box = g.containers.find((c) => c.kind === 'airdrop');
  assert.ok(box && box.items.length >= CONFIG.lootCount.airdrop[0]);
  assert.ok(g.events.some((e) => e.k === 'cadd'));
  g.startEvent('khongl');
  assert.ok(g.zombies.some((z) => z.brute && z.hp === CONFIG.brute.hp));
  g.startEvent('chay');
  assert.strictEqual(g.fires.length, 3);
  g.endEvent();
  assert.strictEqual(g.fires.length, 0);
  assert.strictEqual(g.nightEvents.length, CONFIG.days);
});

test('liên minh: đồng minh không đánh trúng nhau, phản bội thì đánh được', () => {
  const g = new Game({ seed: 4 });
  g.addHuman('a', 'An'); g.addHuman('b', 'Bình');
  g.start();
  run(g, CONFIG.prologueSec + 0.1);
  g.zombies.length = 0; g.spawnQueue = 0;
  const a = g.survivors.get('a'), b = g.survivors.get('b');
  place(g, 'a', 0, 8, 7.5); place(g, 'b', 0, 8.8, 7.5);
  assert.ok(g.ally('a', 'b'));
  assert.ok(b.invites.has('a'));
  assert.ok(g.ally('b', 'a'));
  assert.ok(a.team && a.team === b.team);
  g.attack('a', 0);
  assert.strictEqual(b.hp, CONFIG.hp);
  assert.ok(g.betray('a'));
  assert.strictEqual(b.team, null);
  a.atkCd = 0;
  g.attack('a', 0);
  assert.ok(b.hp < CONFIG.hp);
});

test('ký ức trùng sinh: chết thì nhớ thêm một điều, giữ qua trận sau', () => {
  const g = started();
  run(g, CONFIG.prologueSec + 0.1);
  const h = g.survivors.get('h');
  g.kill(h, null, 'test');
  assert.strictEqual(h.mem.size, 1);
  g.finish();
  g.step(CONFIG.endSec + 0.1);
  assert.strictEqual(g.survivors.get('h').mem.size, 1);
  const g2 = new Game({ seed: 2 });
  g2.addHuman('h', 'Minh', '#fff', ['kho', 'thuoc', 'khong-co']);
  g2.start();
  const s = g2.survivors.get('h');
  assert.strictEqual(s.hints.length, 3);
  assert.deepStrictEqual(s.inv, ['bang', 'hop']);
  assert.ok(!s.mem.has('khong-co'));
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
  assert.ok(b.last('ts:me').hints.length);
  net.close(a); net.close(b);
  assert.ok(!net.rooms.has('ABC'), 'phòng trống thì xoá');
});

console.log(`  (bản đồ ${W}x${H}, ${FLOORS} tầng)`);
