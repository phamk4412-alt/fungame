// Kiểm thử "Đuổi Bắt": bản đồ, nhịp trận, nhặt máy cưa, chém, tủ trốn, chống gian lận tốc độ, người chơi máy, phòng mạng.
const assert = require('assert');
const { Game } = require('../duoibat/sim');
const CONFIG = require('../public/duoibat/config');
const MAP = require('../public/duoibat/map');
const net = require('../duoibat/server');

const DT = 0.05;
function test(name, fn) { fn(); console.log('  ✓ ' + name); }
/** Trận chỉ có người thật (không máy), đã bắt đầu. */
function humansGame(n = 3, seed = 1) {
  const g = new Game({ seed }); g.useBots = false;
  for (let i = 0; i < n; i++) g.addHuman('p' + i, 'Người ' + i, '#ffffff');
  assert.strictEqual(g.start(), null);
  return g;
}
const run = (g, sec, each) => { for (let t = 0; t < sec; t += DT) { g.step(DT); if (each) each(); } };
/** Đưa trận tới lúc p0 cầm máy cưa đã nổ. */
function hunting(n = 3) {
  const g = humansGame(n); run(g, CONFIG.freeSec + CONFIG.dropFallSec + 0.2);
  g.becomeKiller(g.people.get('p0')); run(g, CONFIG.saw.startSec + 0.1); g.events.length = 0;
  return g;
}
const at = (g, id, x, z, a = 0) => { const p = g.people.get(id); p.x = x; p.z = z; p.a = a; p.hist = []; return p; };

console.log('Đuổi Bắt:');

test('điểm xuất phát, chỗ rơi và mọi tủ đều đứng được và đi tới được', () => {
  const pts = [...MAP.spawns, ...MAP.drops, ...MAP.pois, ...MAP.lockers.map((l) => ({ x: l.sx, z: l.sz }))];
  assert.strictEqual(MAP.spawns.length, CONFIG.players);
  assert.strictEqual(MAP.lockers.length, 10);
  assert.strictEqual(MAP.X1 - MAP.X0, 128); assert.strictEqual(MAP.Z1 - MAP.Z0, 64);
  for (const a of MAP.lockers) for (const b of MAP.lockers) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) > 12, 'hai chỗ nấp quá gần nhau');
  assert.strictEqual(MAP.lockers.filter((l) => l.x > 32).length, 5);
  for (const p of pts) {
    const [x, z] = MAP.collide(p.x, p.z, CONFIG.move.radius);
    assert.ok(Math.hypot(x - p.x, z - p.z) < 0.05, `kẹt ở ${p.x},${p.z}`);
    const way = MAP.path(0, 7, p.x, p.z), e = way && way[way.length - 1];
    assert.ok(way && Math.hypot(e.x - p.x, e.z - p.z) < 0.6, `không tới được ${p.x},${p.z}`);
  }
});

test('tường nhà che tầm nhìn, tường ngõ chỉ che người ngồi', () => {
  const eye = (x, z, y = CONFIG.move.eye) => ({ x, y, z });
  assert.ok(!MAP.sees(eye(-21, -13), eye(-21, -19)));
  assert.ok(MAP.sees(eye(20, 2), eye(20, 4.4)));
  assert.ok(!MAP.sees(eye(20, 2), eye(20, 4.4, CONFIG.move.eyeCrouch)));
});

test('không ai đi xuyên tường khi trượt một bước dài', () => {
  const [, z] = MAP.slide(-21, -17.5, -21, -14, 0.35);
  assert.ok(z < -16.4);
});

test('6 người xuất phát ở 6 chỗ khác nhau, chạy tự do 30 giây rồi máy cưa mới rơi', () => {
  const g = humansGame(6);
  assert.strictEqual(new Set([...g.people.values()].map((p) => p.x + ',' + p.z)).size, 6);
  run(g, CONFIG.freeSec - 0.2); assert.strictEqual(g.phase, 'free'); assert.strictEqual(g.saw, null); assert.strictEqual(g.killerId, null);
  run(g, 0.4); assert.strictEqual(g.phase, 'drop'); assert.ok(g.saw);
});

test('nhặt máy cưa thì thành sát nhân và cả phòng được báo; chưa chạm đất thì chưa nhặt được', () => {
  const g = humansGame(); run(g, CONFIG.freeSec + 0.1); g.events.length = 0;
  at(g, 'p1', g.saw.x, g.saw.z);
  run(g, CONFIG.dropFallSec - 0.4); assert.strictEqual(g.killerId, null);
  run(g, 0.6); assert.strictEqual(g.killerId, 'p1'); assert.strictEqual(g.phase, 'hunt');
  const e = g.events.find((q) => q.type === 'killer'); assert.strictEqual(e.id, 'p1'); assert.strictEqual(e.to, undefined);
});

test('không ai nhặt thì máy cưa về tay người đứng gần nhất, kể cả đang trốn trong tủ', () => {
  const g = humansGame(2); run(g, CONFIG.freeSec + 0.1);
  Object.assign(g.saw, { x: 0, z: 5 });
  const l = MAP.lockers.find((q) => Math.hypot(q.sx, q.sz - 5) < 22); at(g, 'p0', l.sx, l.sz); at(g, 'p1', 27, 26); assert.ok(g.locker('p0', 'use'));
  run(g, CONFIG.dropMaxSec + 0.2);
  assert.strictEqual(g.killerId, 'p0'); assert.strictEqual(g.people.get('p0').locker, -1);
});

test('máy cưa phải nổ xong mới chém được; chém trúng trước mặt, trượt sau lưng và sau tường', () => {
  const g = humansGame(4); run(g, CONFIG.freeSec + 0.1); g.becomeKiller(g.people.get('p0'));
  at(g, 'p0', 0, 7); at(g, 'p1', 0, 5.5); at(g, 'p2', 27, 26); at(g, 'p3', -25, 20);
  assert.ok(!g.swing('p0', 0, g.t));
  run(g, CONFIG.saw.startSec + 0.1);
  assert.ok(!g.swing('p0', Math.PI, g.t)); run(g, CONFIG.saw.cooldown + 0.1);
  assert.ok(g.swing('p0', 0, g.t)); assert.ok(!g.people.get('p1').alive);
  run(g, CONFIG.saw.afterKillSec + 0.1);
  at(g, 'p0', -24.5, -17); at(g, 'p2', -24.5, -15.6); assert.ok(!g.swing('p0', Math.PI, g.t)); // tường sau nhà H1
  assert.ok(g.people.get('p2').alive);
  assert.ok(!g.swing('p3', 0, g.t)); // người trốn không chém được
});

test('cú chém tính theo vị trí mà người chém nhìn thấy trước độ trễ mạng', () => {
  const g = hunting(); at(g, 'p0', 0, 7); const v = at(g, 'p1', 0, 5.2); at(g, 'p2', 27, 26);
  run(g, 0.4); const seen = g.t; v.z = 2.6; run(g, 0.2);
  assert.ok(g.swing('p0', 0, seen));
});

test('tủ chứa một người; người trong tủ không lộ vị trí trong gói tin và không bị chém', () => {
  const g = hunting(), l = MAP.lockers[1]; at(g, 'p1', l.sx, l.sz); at(g, 'p2', l.sx, l.sz + 0.3);
  assert.ok(g.locker('p1', 'use')); assert.ok(!g.locker('p2', 'use'));
  assert.ok(!g.snapshot().pl.some((q) => q[0] === 'p1'));
  assert.ok(!JSON.stringify(g.events.filter((e) => e.type === 'door')).includes('p1'));
  at(g, 'p0', l.sx, l.sz + 0.2); at(g, 'p2', 27, 26); assert.ok(!g.swing('p0', Math.atan2(l.dx, l.dz), g.t)); assert.ok(g.people.get('p1').alive);
});

test('sát nhân mở tủ: có người thì bắt, chui ra kịp thì thoát', () => {
  const g = hunting(), l = MAP.lockers[1];
  at(g, 'p1', l.sx, l.sz); g.locker('p1', 'use'); at(g, 'p0', l.sx, l.sz); g.locker('p0', 'use');
  run(g, CONFIG.locker.checkSec / 2); assert.ok(g.people.get('p1').alive); g.locker('p1', 'use');
  run(g, CONFIG.locker.checkSec); assert.ok(g.people.get('p1').alive);
  g.people.get('p1').noLockT = 0; g.locker('p1', 'use'); g.locker('p0', 'use'); run(g, CONFIG.locker.checkSec + 0.1);
  assert.ok(!g.people.get('p1').alive); assert.strictEqual(g.lockerUser[1], null);
});

test('sát nhân nấp trong tủ: tắt tiếng máy cưa, người khác mở phải thì hắn nhảy ra', () => {
  const g = hunting(), l = MAP.lockers[1]; at(g, 'p0', l.sx, l.sz); assert.ok(g.locker('p0', 'hide'));
  assert.strictEqual(g.snapshot().on, false);
  at(g, 'p1', l.sx, l.sz); assert.ok(!g.locker('p1', 'use'));
  assert.strictEqual(g.people.get('p0').locker, -1); assert.ok(g.events.some((e) => e.type === 'jump' && e.to === 'p1'));
});

test('sát nhân nấp tối đa 10 giây rồi tự chui ra, phải chờ mới nấp lại; người trốn thì không bị đuổi ra', () => {
  const g = hunting(), l = MAP.lockers[1], m = MAP.lockers[2], K = CONFIG.locker; assert.strictEqual(K.killerMaxSec, 10);
  at(g, 'p1', m.sx, m.sz); g.locker('p1', 'use'); at(g, 'p0', l.sx, l.sz); g.locker('p0', 'hide');
  run(g, K.killerMaxSec - 0.2); assert.strictEqual(g.people.get('p0').locker, 1);
  run(g, 0.4); assert.strictEqual(g.people.get('p0').locker, -1); assert.strictEqual(g.people.get('p1').locker, 2);
  assert.ok(!g.locker('p0', 'hide')); run(g, K.killerReuseSec); assert.ok(g.locker('p0', 'hide'));
});

test('sát nhân bấm nấp vào chỗ đang có người thì bắt được người đó', () => {
  const g = hunting(), l = MAP.lockers[1]; at(g, 'p1', l.sx, l.sz); g.locker('p1', 'use'); at(g, 'p0', l.sx, l.sz);
  g.locker('p0', 'hide'); run(g, CONFIG.locker.checkSec + 0.1); assert.ok(!g.people.get('p1').alive); assert.strictEqual(g.people.get('p0').locker, -1);
});

test('trốn trong tủ quá lâu thì tủ kêu cót két', () => {
  const g = hunting(), l = MAP.lockers[1]; at(g, 'p1', l.sx, l.sz); g.locker('p1', 'use');
  run(g, CONFIG.locker.quietSec - 0.5); assert.ok(!g.events.some((e) => e.type === 'creak'));
  run(g, 1); assert.ok(g.events.some((e) => e.type === 'creak'));
});

test('hạ hết thì sát nhân thắng, hết giờ còn người sống thì phe trốn thắng, rồi tự vào trận mới', () => {
  const g = hunting(); g.kill(g.people.get('p1'), g.killer); assert.strictEqual(g.phase, 'hunt');
  g.kill(g.people.get('p2'), g.killer); assert.strictEqual(g.result.side, 'killer');
  run(g, CONFIG.endSec + 0.1); assert.strictEqual(g.phase, 'free'); assert.strictEqual(g.alive.length, 3);
  const h = hunting(); run(h, CONFIG.huntSec); assert.strictEqual(h.result.side, 'survivors'); assert.deepStrictEqual(h.result.alive, ['p1', 'p2']);
});

test('sát nhân rời trận thì máy cưa rơi lại, giờ truy sát vẫn chạy, người khác nhặt được', () => {
  const g = hunting(4), end = g.phaseEnd; g.removeHuman('p0');
  assert.strictEqual(g.phase, 'hunt'); assert.ok(g.saw); at(g, 'p2', g.saw.x, g.saw.z);
  run(g, CONFIG.dropFallSec + 0.2); assert.strictEqual(g.killerId, 'p2'); assert.strictEqual(g.phaseEnd, end);
});

test('máy chủ chặn dịch chuyển và chạy quá nhanh, cho qua tốc độ bình thường', () => {
  const g = humansGame(2); g.place(g.people.get('p0'), 0, 7, 0); const p = g.people.get('p0'), msg = (x, z) => ({ x, y: 0, z, a: 0, p: 0, c: 0, q: p.seq });
  assert.strictEqual(g.setPos('p0', msg(20, 7)), false); assert.ok(Math.abs(p.x) < 0.01);
  assert.strictEqual(g.setPos('p0', { x: NaN, y: 0, z: 0, a: 0, p: 0, q: p.seq }), false);
  let z = 7, bad = 0; for (let i = 0; i < 60; i++) { g.step(DT); z += CONFIG.move.run * DT * (i < 30 ? 1 : -1); if (!g.setPos('p0', msg(0, z))) bad++; }
  assert.strictEqual(bad, 0);
});

test('một người vào phòng thì máy chơi thay cho đủ 6; tắt máy thì một người không bắt đầu được', () => {
  const g = new Game({ seed: 3 }); g.addHuman('h', 'Khai', '#fff'); assert.strictEqual(g.start(), null); assert.strictEqual(g.people.size, 6);
  const s = new Game({ seed: 3 }); s.useBots = false; s.addHuman('h', 'Khai', '#fff'); assert.ok(s.start());
  for (let i = 0; i < 5; i++) assert.ok(s.addHuman('x' + i, 'x', '#fff')); assert.ok(!s.addHuman('y', 'y', '#fff'));
});

test('máy tự chơi trọn 12 trận: luôn có sát nhân, không ai kẹt trong tường, cả hai phe đều có lúc thắng', () => {
  const sides = new Set();
  for (let seed = 0; seed < 12; seed++) {
    const g = new Game({ seed }); g.addHuman('h', 'H', '#fff'); g.start(); g.people.get('h').bot = true;
    let n = 0;
    while (g.phase !== 'end' && n++ < 20 * 260) {
      g.step(DT); g.events.length = 0;
      if (n % 40 === 0) for (const p of g.alive) if (p.locker < 0) { const [x, z] = MAP.collide(p.x, p.z, 0.25); assert.ok(Math.hypot(x - p.x, z - p.z) < 0.1, 'kẹt tường'); }
    }
    assert.strictEqual(g.phase, 'end'); assert.ok(g.result.killer); sides.add(g.result.side);
  }
  assert.strictEqual(sides.size, 2);
});

test('phòng mạng: vào phòng, chủ phòng bắt đầu, thoát hết thì xoá phòng', () => {
  const mk = () => ({ readyState: 1, OPEN: 1, out: [], send(s) { this.out.push(JSON.parse(s)); } });
  const a = mk(), b = mk();
  net.handle(a, { type: 'db:join', room: 'thu1', name: '<b>An</b>', id: 'a' }); net.handle(b, { type: 'db:join', room: 'THU1', name: 'Bình', id: 'b' });
  const room = net.rooms.get('THU1'); assert.strictEqual(room.clients.size, 2);
  assert.ok(!a.out.find((m) => m.type === 'db:room').list[0].name.includes('<'));
  net.handle(b, { type: 'db:start' }); assert.strictEqual(room.game.phase, 'lobby');
  net.handle(a, { type: 'db:start' }); assert.strictEqual(room.game.phase, 'free');
  net.tick(room); assert.strictEqual(b.out.filter((m) => m.type === 'db:snap').pop().pl.length, 6);
  for (const junk of [{ type: 'db:s' }, { type: 'db:swing', a: 'x' }, { type: 'db:locker', mode: {} }, { type: 'db:chat', text: null }, { type: 'db:la' }]) net.handle(a, junk);
  net.close(a); net.close(b); assert.ok(!net.rooms.has('THU1'));
});
