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
  const pts = [...MAP.spawns, ...MAP.pois, ...MAP.lockers.map((l) => ({ x: l.sx, z: l.sz }))];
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
  assert.ok(g.swing('p0', 0, g.t)); assert.ok(g.people.get('p1').alive); assert.strictEqual(g.people.get('p1').hp, 1);
  run(g, CONFIG.saw.cooldown - 0.2); assert.ok(!g.swing('p0', 0, g.t)); // cưa đang hồi chiêu
  run(g, 0.3); assert.ok(g.swing('p0', 0, g.t)); assert.ok(!g.people.get('p1').alive);
  run(g, CONFIG.saw.cooldown + 0.1);
  at(g, 'p0', -24.5, -17); at(g, 'p2', -24.5, -15.6); assert.ok(!g.swing('p0', Math.PI, g.t)); // tường sau nhà H1
  assert.ok(g.people.get('p2').alive);
  assert.ok(!g.swing('p3', 0, g.t)); // người trốn không chém được
});

test('cú chém tính theo vị trí mà người chém nhìn thấy trước độ trễ mạng', () => {
  const g = hunting(); at(g, 'p0', 0, 7); const v = at(g, 'p1', 0, 5.2); at(g, 'p2', 27, 26);
  const live = () => { v.pt = g.t + DT; }; live(); run(g, 0.4, live); const seen = g.t; v.z = 2.6; run(g, 0.2, live);
  assert.ok(g.swing('p0', 0, seen));
});

test('tủ chứa một người; người trong tủ không lộ vị trí trong gói tin và không bị chém', () => {
  const g = hunting(), l = MAP.lockers[1]; at(g, 'p1', l.sx, l.sz); at(g, 'p2', l.sx, l.sz + 0.3);
  assert.ok(g.locker('p1', 'use')); assert.ok(!g.locker('p2', 'use'));
  assert.ok(!g.snapshot().pl.some((q) => q[0] === 'p1'));
  assert.ok(!JSON.stringify(g.events.filter((e) => e.type === 'door')).includes('p1'));
  at(g, 'p0', l.sx, l.sz + 0.2); at(g, 'p2', 27, 26); assert.ok(!g.swing('p0', Math.atan2(l.dx, l.dz), g.t)); assert.ok(g.people.get('p1').alive);
});

test('sát nhân mở tủ: có người thì lôi ra tính một nhát, chui ra kịp thì thoát', () => {
  const g = hunting(), l = MAP.lockers[1];
  at(g, 'p1', l.sx, l.sz); g.locker('p1', 'use'); at(g, 'p0', l.sx, l.sz); g.locker('p0', 'use');
  run(g, CONFIG.locker.checkSec / 2); assert.ok(g.people.get('p1').alive); g.locker('p1', 'use');
  run(g, CONFIG.locker.checkSec); assert.ok(g.people.get('p1').alive);
  g.people.get('p1').noLockT = 0; g.locker('p1', 'use'); g.locker('p0', 'use'); run(g, CONFIG.locker.checkSec + 0.1);
  const v = g.people.get('p1'); assert.ok(v.alive); assert.strictEqual(v.hp, 1); assert.strictEqual(v.locker, -1); assert.strictEqual(g.lockerUser[1], null);
  v.noLockT = 0; g.locker('p1', 'use'); g.locker('p0', 'use'); run(g, CONFIG.locker.checkSec + 0.1);
  assert.strictEqual(v.locker, -1); assert.strictEqual(v.hp, 1); // cưa chưa hồi: chỉ bị lôi ra
  run(g, CONFIG.saw.cooldown); g.locker('p1', 'use'); g.locker('p0', 'use'); run(g, CONFIG.locker.checkSec + 0.1); assert.ok(!v.alive);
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

test('sát nhân bấm nấp vào chỗ đang có người thì lôi được người đó ra', () => {
  const g = hunting(), l = MAP.lockers[1]; at(g, 'p1', l.sx, l.sz); g.locker('p1', 'use'); at(g, 'p0', l.sx, l.sz);
  g.locker('p0', 'hide'); run(g, CONFIG.locker.checkSec + 0.1); assert.strictEqual(g.people.get('p1').hp, 1); assert.strictEqual(g.people.get('p1').locker, -1); assert.strictEqual(g.people.get('p0').locker, -1);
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

test('kho đồ 5 ô: máy cưa vào một ô của sát nhân; trận mới thì máu và kho đồ về như đầu', () => {
  assert.strictEqual(CONFIG.slots, 5); assert.strictEqual(CONFIG.move.killerDrainK, 1.25); assert.strictEqual(CONFIG.move.hiderRegenK, 1.2);
  const g = hunting(); assert.deepStrictEqual(g.private('p0').inv, ['saw', null, null, null, null]); assert.deepStrictEqual(g.private('p1').inv, [null, null, null, null, null]);
  g.hit(g.people.get('p1'), g.killer); assert.ok(g.roster().find((p) => p.id === 'p1').hurt);
  g.finish('survivors'); run(g, CONFIG.endSec + 0.1); assert.strictEqual(g.people.get('p1').hp, 2); assert.ok(!g.people.get('p0').inv.includes('saw'));
});

const IT = CONFIG.items;
/** Trận đang truy sát, map sạch vật phẩm, p1 cầm món kind ở ô 0. */
function holding(kind) { const g = hunting(); g.items = []; const p = g.people.get('p1'); p.inv = [kind, null, null, null, null]; return { g, p, k: g.killer }; }

test('rải vật phẩm: mỗi trận đúng 2 băng gạc, mọi món đều đi tới được', () => {
  for (let seed = 1; seed < 9; seed++) {
    const g = humansGame(2, seed), n = (k) => g.items.filter((i) => i.kind === k).length;
    assert.strictEqual(n('bang'), 2); for (const k of ['nuoc', 'phao', 'tro']) assert.strictEqual(n(k), IT[k].count);
    for (const i of g.items) assert.ok(MAP.path(0, 7, i.x, i.z), i.kind + ' ' + i.x + ',' + i.z);
  }
});

test('đi ngang thì nhặt, đầy 5 ô thì thôi; sát nhân không nhặt; thành sát nhân hoặc bị hạ thì rơi đồ', () => {
  const g = hunting(), p = at(g, 'p1', 0, 7); at(g, 'p0', 9, 0); g.items = []; p.inv.fill(null);
  for (let i = 0; i < 6; i++) g.putItem('phao', { x: 0, y: 0, z: 7 }, 0, 0);
  run(g, 0.5); assert.deepStrictEqual(p.inv, new Array(5).fill('phao')); assert.strictEqual(g.items.length, 1);
  at(g, 'p1', -9, 0); at(g, 'p0', 0, 7); run(g, 0.2); assert.strictEqual(g.items.length, 1); assert.deepStrictEqual(g.private('p0').inv, ['saw', null, null, null, null]);
  g.kill(p, g.killer); assert.strictEqual(g.items.length, 6);
  const q = g.people.get('p2'); q.inv = ['bang', null, null, null, null]; g.becomeKiller(q); assert.strictEqual(q.inv[0], 'saw'); assert.ok(g.items.some((i) => i.kind === 'bang'));
});

test('băng gạc: đứng yên 6 giây mới lành; di chuyển hay bị chém thì hỏng; không bị thương thì không dùng', () => {
  const { g, p, k } = holding('bang'); at(g, 'p1', 0, 7); assert.ok(!g.useItem('p1', 0, 0)); p.hp = 1;
  assert.ok(g.useItem('p1', 0, 0)); run(g, 5.8); assert.strictEqual(p.hp, 1); run(g, 0.4); assert.strictEqual(p.hp, 2); assert.strictEqual(p.inv[0], null);
  p.hp = 1; p.inv[0] = 'bang'; g.useItem('p1', 0, 0); run(g, 3); p.x += 1; run(g, 4); assert.strictEqual(p.hp, 1); assert.strictEqual(p.inv[0], 'bang');
  p.hp = 2; g.hit(p, k); assert.strictEqual(p.heal, null);
});

test('nước tăng lực nhanh hơn 15% trong 10 giây; đèn pin không còn trong game', () => {
  const { g, p } = holding('nuoc'); g.useItem('p1', 0, 0); assert.strictEqual(p.inv[0], null); assert.strictEqual(g.boostK(p), 1.15);
  run(g, 9.8); assert.strictEqual(g.boostK(p), 1.15); run(g, 0.3); assert.strictEqual(g.boostK(p), 1); assert.strictEqual(IT.den, undefined);
});

test('ao: lội qua được, chậm 30% cho cả hai phe; máy cưa có tỉ lệ rơi xuống ao và nhặt được dưới nước', () => {
  const [x, z] = MAP.slide(12, 16.5, 12, 27, 0.35); assert.ok(Math.abs(x - 12) < 0.01 && Math.abs(z - 27) < 0.01);
  const g = hunting(), M = CONFIG.move, top = (id) => { const p = g.people.get(id); g.place(p, 12, 18.5, 0); p.budget = 0; p.swim = true; p.trail = [[12, 26, 0]]; const z0 = p.z; g.step(DT); return (p.z - z0) / DT / M.slack / M.run; };
  assert.ok(Math.abs(top('p1') - 0.7) < 0.01); assert.ok(Math.abs(top('p0') - 0.7 * M.killerRunK) < 0.01);
  let n = 0; for (let seed = 1; seed <= 400; seed++) { const d = humansGame(2, seed).randomDrop(); if (MAP.inPond(d.x, d.z)) n++; }
  assert.ok(Math.abs(n / 400 - CONFIG.drop.pondChance) < 0.03, 'rơi xuống ao ' + n);
  const h = humansGame(3); run(h, CONFIG.freeSec + 0.1); h.dropSaw(12, 22, 'first'); at(h, 'p1', 12, 20.6); run(h, CONFIG.dropFallSec + 0.2); assert.strictEqual(h.killerId, 'p1');
});

test('lá sen: đứng dưới 1 giây thì khô, quá thì rơi; rơi rồi phải lên bờ mới đứng lại được; đi bộ xuống ao là lội', () => {
  const g = humansGame(2), p = g.people.get('p0'), [a, b] = MAP.pads, on = (o, y = 0) => { p.x = o.x; p.z = o.z; g.setPos('p0', { x: o.x, y, z: o.z, a: 0, p: 0, c: 0, q: p.seq }); }, stay = (o, n) => { for (let i = 0; i < n; i++) on(o); };
  const bank = { x: 3, z: 22 }; g.place(p, bank.x, bank.z, 0);
  on({ x: 5, z: 22 }, 0.7); stay(a, 19); assert.ok(!p.swim); on({ x: 7.7, z: 22 }, 0.7); stay(b, 19); assert.ok(!p.swim); assert.strictEqual(g.pondK(p), 1);
  stay(b, 10); assert.ok(p.swim); assert.strictEqual(g.pondK(p), CONFIG.move.pondK);
  on({ x: 7.7, z: 22 }, 0.7); stay(a, 2); assert.ok(p.swim); on(bank); assert.ok(!p.swim); on({ x: 5, z: 22 }, 0.7); stay(a, 2); assert.ok(!p.swim);
  on(bank); on({ x: 4.8, z: 22 }); assert.ok(p.swim);
  on(bank); for (let i = 0; i < 25; i++) on(a, 0.5); assert.ok(p.swim); // giả vờ bay mãi trên mặt nước
  // nhảy liền năm lá không nghỉ, gói tin 20 lần/giây lọt mất lúc chạm lá: máy chủ vẫn hiểu là không rơi, với mọi độ lệch nhịp
  for (let off = 0; off < 3; off++) {
    g.place(p, 2.6, 22.4, 0); const M = CONFIG.move, stops = [...MAP.pads.slice(0, 5), { x: 20.8, z: 22.6 }]; let x = 4.2, z = 22.4, y = 0, f = off;
    on({ x: 3.9, z }); for (const o of stops) { let vy = M.jump; y = 0.001; const T = 2 * M.jump / M.gravity, x0 = x, z0 = z; for (let t = 0; y > 0;) { t += 1 / 60; vy -= M.gravity / 60; y = Math.max(0, y + vy / 60); const k = Math.min(1, t / T); x = x0 + (o.x - x0) * k; z = z0 + (o.z - z0) * k; if (++f % 3 === 0) on({ x, z }, +y.toFixed(2)); } }
    assert.ok(!p.swim, 'lệch nhịp ' + off);
  }
  for (const o of MAP.pads) assert.ok(MAP.ponds.some((q) => Math.hypot(o.x - q.x, o.z - q.z) + o.r < q.r));
});

test('máy cưa rơi ngẫu nhiên khắp map: trận nào cũng khác, ngoài trời, đi tới được, không trúng đầu ai', () => {
  const spots = []; for (let seed = 1; seed <= 60; seed++) {
    const g = humansGame(2, seed), d = g.randomDrop(); spots.push(d);
    assert.ok(MAP.path(0, 7, d.x, d.z)); assert.ok(!MAP.indoors(d.x, d.z)); assert.deepStrictEqual(MAP.collide(d.x, d.z, 0.5), [d.x, d.z]);
    for (const p of g.alive) assert.ok(Math.hypot(p.x - d.x, p.z - d.z) >= CONFIG.drop.minDist);
  }
  assert.strictEqual(new Set(spots.map((d) => d.x.toFixed(1) + ',' + d.z.toFixed(1))).size, 60);
  const mid = (MAP.X0 + MAP.X1) / 2; for (const west of [true, false]) for (const north of [true, false]) assert.ok(spots.some((d) => (d.x < mid) === west && (d.z < 0) === north));
});

test('tro làm mù 3 giây, hết mù 5 giây sau mới mù lại được; ném lệch hướng hay quá xa thì trượt', () => {
  const { g, p, k } = holding('tro'), again = (a) => { p.inv[0] = 'tro'; g.useItem('p1', 0, a); };
  at(g, 'p1', 0, 7); at(g, 'p0', 0, 4); again(Math.PI); assert.ok(!(g.private('p0').blind > 0)); at(g, 'p0', 0, 1); again(0); assert.ok(!(g.private('p0').blind > 0));
  at(g, 'p0', 0, 4); again(0); assert.ok(Math.abs(g.private('p0').blind - 3) < 0.01); const end = k.blindT;
  run(g, 7.8); again(0); assert.strictEqual(k.blindT, end); run(g, 0.4); again(0); assert.ok(k.blindT > g.t);
});

test('pháo bay tới chỗ trống rồi nổ sau 1,5 giây, sát nhân máy bị dụ tới', () => {
  const { g, k } = holding('phao'); at(g, 'p1', 0, 7); at(g, 'p0', 0, 4); g.useItem('p1', 0, Math.PI); g.events.length = 0;
  const b = g.bombs[0]; assert.ok(b.z > 9); assert.deepStrictEqual(MAP.collide(b.x, b.z, 0.1), [b.x, b.z]);
  run(g, 1.4); assert.ok(!g.events.some((e) => e.type === 'boom')); k.bot = true; k.scanCd = Infinity; k.ai = {}; k.a = 0; at(g, 'p1', 27, 26); at(g, 'p2', -25, 20); run(g, 0.2); k.bot = false;
  assert.ok(g.events.some((e) => e.type === 'boom')); assert.deepStrictEqual(k.ai.last, { x: b.x, y: 0, z: b.z });
});

test('sát nhân rời trận thì máy cưa rơi lại, giờ truy sát vẫn chạy, người khác nhặt được', () => {
  const g = hunting(4), end = g.phaseEnd; g.removeHuman('p0');
  assert.strictEqual(g.phase, 'hunt'); assert.ok(g.saw); at(g, 'p2', g.saw.x, g.saw.z);
  run(g, CONFIG.dropFallSec + 0.2); assert.strictEqual(g.killerId, 'p2'); assert.strictEqual(g.phaseEnd, end);
});

const at0 = (g, x, z, q) => ({ x, y: 0, z, a: 0, p: 0, c: 0, q: q === undefined ? g.people.get('p0').seq : q });
const pulled = (g) => g.events.filter((e) => e.type === 'fix').length;

test('đang chạy thì không bao giờ bị kéo về, kể cả khi mạng khựng rồi gửi dồn', () => {
  const g = humansGame(2), p = g.people.get('p0'); g.place(p, 0, 7, 0); let z = 7; g.events.length = 0;
  const move = (i) => { z += CONFIG.move.run * DT * (i % 40 < 20 ? 1 : -1); };
  for (let i = 0; i < 40; i++) { g.step(DT); move(i); assert.ok(g.setPos('p0', at0(g, 0, z))); assert.ok(Math.abs(p.z - z) < 0.01); }
  for (const lag of [30, 100]) {
    const late = []; for (let i = 0; i < lag; i++) { g.step(DT); move(i); late.push(at0(g, 0, z)); }
    for (const m of late) assert.ok(g.setPos('p0', m)); // cả loạt tới cùng lúc
    run(g, 12); assert.ok(Math.abs(p.z - z) < 0.01); // máy chủ đã đuổi kịp
  }
  assert.strictEqual(pulled(g), 0);
});

test('gian lận: nhảy cóc hay chạy gấp đôi thì vị trí thật vẫn chỉ đi với tốc độ hợp lệ, không xuyên tường', () => {
  const g = humansGame(2), p = g.people.get('p0'), top = CONFIG.move.run * CONFIG.move.slack; g.place(p, 0, 7, 0); g.events.length = 0;
  g.setPos('p0', at0(g, 20, 7)); assert.ok(p.x < 1);
  assert.strictEqual(g.setPos('p0', at0(g, NaN, 0)), false); g.setPos('p0', at0(g, 1e12, -1e12));
  let far = 0, sec = 30, big = 0; for (let t = 0, i = 0; t < sec; t += DT, i++) {
    const ox = p.x, oz = p.z; g.step(DT); g.setPos('p0', at0(g, i % 200 < 100 ? 50 : -50, i % 90 < 45 ? 20 : -20)); const d = Math.hypot(p.x - ox, p.z - oz); far += d; big = Math.max(big, d);
    const [cx, cz] = MAP.collide(p.x, p.z, 0.25); assert.ok(Math.hypot(cx - p.x, cz - p.z) < 0.06, 'trong tường');
  }
  assert.ok(far <= top * (sec + CONFIG.move.stallSec) + 1, 'tốc độ ' + far / sec); assert.strictEqual(pulled(g), 0);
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
    while (g.phase !== 'end' && n++ < 20 * (CONFIG.freeSec + CONFIG.dropMaxSec + CONFIG.huntSec + 10)) {
      g.step(DT); g.events.length = 0;
      if (n % 40 === 0) for (const p of g.alive) if (p.locker < 0) { const [x, z] = MAP.collide(p.x, p.z, 0.25); assert.ok(Math.hypot(x - p.x, z - p.z) < 0.1, 'kẹt tường'); }
    }
    assert.strictEqual(g.phase, 'end'); assert.ok(g.result.killer); sides.add(g.result.side);
  }
  assert.strictEqual(sides.size, 2);
});

test('dò tìm: chỉ sát nhân dùng được, chỉ người gần nhất trong tầm, kể cả đang nấp, rồi hồi chiêu', () => {
  const g = hunting(3), C = CONFIG.scan, k = at(g, 'p0', 0, 9), info = () => g.private('p0').scan;
  at(g, 'p1', 0, 9 + C.range + 1); at(g, 'p2', 0, 9 + C.range + 2);
  assert.ok(!g.scan('p1')); assert.strictEqual(g.private('p1').scan, undefined);
  assert.ok(g.scan('p0')); assert.strictEqual(info().d, -1); // không ai trong tầm
  at(g, 'p1', 0, 9 - 12); at(g, 'p2', 7, 9);
  assert.strictEqual(info().d, 7); assert.ok(Math.abs(info().a + Math.PI / 2) < 0.01); // hướng +x
  const p2 = g.people.get('p2'); p2.locker = 0; assert.strictEqual(info().d, 7); p2.locker = -1;
  assert.ok(!g.scan('p0')); run(g, C.sec + 0.1); assert.strictEqual(info().left, 0); assert.strictEqual(info().d, -1);
  run(g, C.cooldown - C.sec - 0.3); assert.ok(!g.scan('p0')); run(g, 0.3); assert.ok(g.scan('p0'));
  assert.ok(k.alive);
});

/** Trận có sát nhân p0 cầm sẵn n cuộn dây, kèm những chỗ căng dây được. */
function withWire(n = 1) {
  const g = hunting(3), k = g.people.get('p0'); g.traps = []; g.coils = []; g.coilT = Infinity;
  for (let i = 1; i <= n; i++) k.inv[i] = 'thep';
  const spots = []; // những chỗ căng dây được, cách xa nhau
  for (let x = MAP.X0 + 2; x < MAP.X1 - 2; x += 0.5) for (let z = MAP.Z0 + 2; z < MAP.Z1 - 2; z += 0.5) {
    const c = MAP.collide(x, z, 0.4); if (c[0] !== x || c[1] !== z || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 12)) continue;
    const w = MAP.wireSpan(x, 0, z, 0, CONFIG.trap); if (w) spots.push({ x, z, w });
  }
  at(g, 'p1', 90, 0); at(g, 'p2', 90, 3);
  return { g, k, spots };
}
/** Cho người id đi thẳng qua giữa dây w, chân cao y. */
function walkOver(g, id, w, y = 0) {
  const p = g.people.get(id), L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), nx = -(w.z1 - w.z0) / L, nz = (w.x1 - w.x0) / L, mx = (w.x0 + w.x1) / 2, mz = (w.z0 + w.z1) / 2;
  g.place(p, mx - nx * 0.3, mz - nz * 0.3, 0, y); p.y = y; const from = { x: p.x, y, z: p.z }; p.x = mx + nx * 0.3; p.z = mz + nz * 0.3; return g.checkTrip(p, from);
}

test('dây bẫy: hai bề mặt đối diện cách nhau tối đa 2 m, cách sàn nửa mét; chỗ trống hay góc tường thì không', () => {
  const T = CONFIG.trap, { spots } = withWire(); assert.deepStrictEqual([T.gap, T.height, T.max, T.cooldown, T.setSec, T.stopSec, T.slowSec, T.slowK], [2, 0.5, 3, 25, 1, 0.5, 2, 0.7]);
  assert.ok(spots.length >= 8, 'ít chỗ căng dây quá: ' + spots.length);
  for (const { w } of spots) { const L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0); assert.ok(L <= T.gap && L >= T.min); assert.strictEqual(w.y, 0.5); assert.ok(MAP.sees({ x: w.x0 + (w.x1 - w.x0) * 0.03, y: 0.5, z: w.z0 + (w.z1 - w.z0) * 0.03 }, { x: w.x0 + (w.x1 - w.x0) * 0.97, y: 0.5, z: w.z0 + (w.z1 - w.z0) * 0.97 })); }
  const room = require('../public/duoibat/mapcore')({ id: 't', name: 't', X0: 0, X1: 16, Z0: 0, Z1: 16, tops: {}, circles: [], boxes: [{ x: 4, z: 8, w: 0.2, d: 6, h: 3, kind: 'wall' }, { x: 6, z: 11, w: 4.2, d: 0.2, h: 3, kind: 'wall' }, { x: 5.9, z: 6, w: 0.2, d: 2, h: 3, kind: 'wall' }] });
  assert.ok(room.wireSpan(5, 0, 6.8, 0, T)); // lối giữa hai tường song song
  assert.strictEqual(room.wireSpan(4.6, 0, 10.4, Math.PI * 0.75, T), null); // góc tường
  assert.strictEqual(room.wireSpan(12, 0, 4, 0, T), null); // chỗ trống
});

test('dây bẫy: đặt mất 1 giây, hồi chiêu 25 giây, tối đa 3 bẫy cùng lúc', () => {
  const T = CONFIG.trap, { g, k, spots } = withWire(4), put = (i) => { g.place(k, spots[i].x, spots[i].z, 0); return g.useItem('p0', k.inv.indexOf('thep'), 0); };
  assert.ok(!g.useItem('p1', 1, 0)); assert.ok(put(0)); run(g, 0.8); assert.strictEqual(g.traps.length, 0);
  g.setPos('p0', { x: k.x + 1, y: 0, z: k.z, a: 0, p: 0, q: k.seq }); assert.strictEqual(k.x, spots[0].x); assert.ok(!g.swing('p0', 0, g.t)); // đang căng thì đứng yên
  run(g, 0.3); assert.strictEqual(g.traps.length, 1); assert.strictEqual(k.inv.filter((v) => v === 'thep').length, 3);
  assert.ok(!put(1)); run(g, T.cooldown); const first = g.traps[0].id;
  for (let i = 1; i < 4; i++) { assert.ok(put(i)); run(g, T.setSec + T.cooldown + 0.1); assert.ok(g.traps.length <= T.max); }
  assert.strictEqual(g.traps.length, 3); assert.ok(!g.traps.some((w) => w.id === first)); assert.ok(!k.inv.includes('thep'));
});

test('dây bẫy: người trốn vướng thì khựng 0,5 giây rồi chậm 30% trong 2 giây, dây mất; nhảy qua được; sát nhân không sao', () => {
  const T = CONFIG.trap, { g, k, spots } = withWire(), w = { id: 99, ...spots[0].w }, p = g.people.get('p1'); g.traps = [w];
  assert.ok(!walkOver(g, 'p0', w)); assert.ok(!walkOver(g, 'p1', w, 0.6)); assert.strictEqual(g.traps.length, 1);
  g.events.length = 0; assert.ok(walkOver(g, 'p1', w)); assert.strictEqual(g.traps.length, 0); assert.strictEqual(p.hp, CONFIG.saw.hits);
  const e = g.events.find((q) => q.type === 'trip'); assert.strictEqual(e.id, 'p1'); assert.strictEqual(e.to, undefined);
  const x = p.x; g.setPos('p1', { x: x + 0.3, y: 0, z: p.z, a: 0, p: 0, q: p.seq }); run(g, T.stopSec - 0.1); assert.strictEqual(p.x, x); assert.strictEqual(g.slowK(p), 0.7);
  run(g, T.slowSec); assert.strictEqual(g.slowK(p), 0.7); run(g, 0.2); assert.strictEqual(g.slowK(p), 1); assert.strictEqual(g.slowK(k), 1);
});

test('dây thép gai: chỉ sát nhân được báo chỗ và nhặt được, nhặt rồi có cuộn khác rơi; đổi sát nhân thì dọn sạch', () => {
  const T = CONFIG.trap, g = hunting(3), k = g.people.get('p0'); assert.strictEqual(g.coils.length, T.coils);
  assert.strictEqual(g.private('p0').trap.coils.length, T.coils); assert.strictEqual(g.private('p1').trap, undefined);
  assert.ok(!JSON.stringify(g.snapshot()).includes('thep') && !g.items.some((i) => i.kind === 'thep'));
  for (const c of g.coils) assert.ok(MAP.path(0, 7, c.x, c.z) && !MAP.inPond(c.x, c.z));
  const c = g.coils[0]; g.place(g.people.get('p1'), c.x, c.z, 0); run(g, 0.1); assert.strictEqual(g.coils.length, T.coils);
  g.place(g.people.get('p1'), 90, 0, 0); g.place(k, c.x, c.z, 0); run(g, 0.1); assert.ok(k.inv.includes('thep')); assert.strictEqual(g.coils.length, T.coils - 1);
  g.place(k, 90, -20, 0); run(g, T.coilSec + 0.2); assert.strictEqual(g.coils.length, T.coils);
  g.traps = [{ id: 9, x0: 0, z0: 0, x1: 1, z1: 0, y: 0.5 }]; g.removeHuman('p0'); assert.strictEqual(g.traps.length + g.coils.length, 0); assert.ok(!g.items.some((i) => i.kind === 'thep'));
});

test('leo trèo: mọi vật leo được đều có chỗ đứng, tường nhà và tủ thì không', () => {
  assert.ok(MAP.climbs.length > 50);
  for (const o of MAP.climbs) {
    let ok = false;
    for (let i = 0; i < 24 && !ok; i++) {
      const a = i / 24 * Math.PI * 2, hw = (o.r || o.w / 2) + 0.36, hd = (o.r || o.d / 2) + 0.36, [x, z] = MAP.collide(o.x + Math.sin(a) * hw, o.z + Math.cos(a) * hd, 0.35);
      const t = MAP.climbAt(x, 0, z, Math.atan2(x - o.x, z - o.z), CONFIG.move.climbReach, 1.2); ok = !!t && MAP.floorAt(t.x, t.z, t.y) === t.y;
    }
    assert.ok(ok, 'không leo được ' + o.kind + ' ' + o.x + ',' + o.z);
  }
  const h = MAP.houses[0]; assert.strictEqual(MAP.climbAt(h.x - h.w / 2 - 0.4, 0, h.z, -Math.PI / 2, 2.8, 1), null);
  const rock = MAP.climbs.find((o) => o.kind === 'rock'); // dưới đất thì bị chặn, ở trên thì đi được
  assert.ok(Math.hypot(...MAP.collide(rock.x, rock.z, 0.3).map((v, i) => v - [rock.x, rock.z][i])) > 1); assert.deepStrictEqual(MAP.collide(rock.x, rock.z, 0.3, rock.top), [rock.x, rock.z]);
});

test('người ở trên cao: cưa chỉ với tới 1,5 m, ở lì quá giờ thì vẫn bị chém; không ai bay lơ lửng được', () => {
  const g = hunting(), rock = MAP.climbs.filter((o) => o.kind === 'rock').sort((a, b) => b.r - a.r)[0], R = rock.r + 0.35;
  const k = at(g, 'p0', rock.x, rock.z + R), v = at(g, 'p1', rock.x, rock.z + rock.r - 0.4); at(g, 'p2', 0, 7); v.y = rock.top;
  assert.ok(!g.swing('p0', 0)); k.swingT = 0;
  v.highT = CONFIG.move.perchSec + 1; assert.ok(g.swing('p0', 0)); // cố ở lì trên đá quá giờ thì cưa vẫn chém tới
  const p = g.people.get('p2'); g.setPos('p2', { x: 0, y: 3, z: 7, a: 0, p: 0, c: 0, q: p.seq }); assert.ok(p.y <= 1.2);
  // máy chủ đi theo người leo lên rồi đi ngang trên mặt đá
  at(g, 'p2', rock.x, rock.z + R); p.y = 0; p.trail = [];
  const c = { x0: rock.x, y0: 0, z0: rock.z + R, x1: rock.x, y1: rock.top, z1: rock.z + rock.r - 0.3 };
  for (let i = 0; i <= 20; i++) { const q = MAP.climbPose(c, i / 20); g.setPos('p2', { ...q, a: 0, p: 0, c: 0, q: p.seq }); g.step(DT); }
  for (let z = c.z1; z > rock.z; z -= 0.17) { g.setPos('p2', { x: rock.x, y: rock.top, z, a: 0, p: 0, c: 0, q: p.seq }); g.step(DT); }
  assert.ok(Math.hypot(p.x - rock.x, p.z - rock.z) < 0.4); assert.strictEqual(p.y, rock.top);
});

test('sát nhân không leo được: báo ở trên đá thì vẫn đứng dưới đất', () => {
  const g = hunting(2), rock = MAP.climbs.find((o) => o.kind === 'rock'), k = at(g, 'p0', rock.x, rock.z + rock.r + 0.35); k.y = 0; k.trail = [];
  for (let i = 0; i <= 40; i++) { const u = Math.min(1, i / 20); g.setPos('p0', { x: rock.x, y: rock.top * u, z: rock.z + (rock.r + 0.35) * (1 - Math.max(0, i - 20) / 20), a: 0, p: 0, c: 0, k: 1, q: k.seq }); g.step(DT); assert.ok(k.y <= 0.9 + 1e-6); }
  assert.ok(Math.hypot(k.x - rock.x, k.z - rock.z) > rock.r);
});

test('trượt khỏi đá: mọi tảng đá đều có chỗ rơi xuống đất, không kẹt vật cản; máy chủ đi theo được', () => {
  for (const o of MAP.climbs) for (let i = 0; i < 8; i++) {
    const a = i * 0.785, R = (o.r || Math.min(o.w, o.d) / 2) * 0.6, x = o.x + Math.cos(a) * R, z = o.z + Math.sin(a) * R, s = MAP.slipSpot(x, o.top, z);
    assert.ok(Math.hypot(s.x - x, s.z - z) > 0.2 && Math.hypot(s.x - x, s.z - z) < 5, o.kind); assert.ok(Math.hypot(...MAP.collide(s.x, s.z, 0.35).map((v, j) => v - [s.x, s.z][j])) < 0.02, o.kind);
  }
  const g = hunting(2), rock = MAP.climbs.find((o) => o.kind === 'rock'), p = at(g, 'p1', rock.x, rock.z); p.y = rock.top; p.trail = [];
  const s = MAP.slipSpot(p.x, p.y, p.z), c = { x0: p.x, y0: p.y, z0: p.z, x1: s.x, y1: 0, z1: s.z };
  for (let i = 0; i <= 24; i++) { g.setPos('p1', { ...MAP.climbPose(c, Math.min(1, i / 16)), a: 0, p: 0, c: 0, k: 1, q: p.seq }); g.step(DT); }
  assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 0.1 && p.y < 0.01);
});

test('sát nhân máy đứng chờ dưới tảng đá, không chém phí, rồi bắt người vừa trượt xuống', () => {
  const g = hunting(2), rock = MAP.climbs.filter((o) => o.kind === 'rock').sort((a, b) => b.r - a.r)[0];
  const k = at(g, 'p0', rock.x + 6, rock.z + 5, Math.atan2(6, 5)), v = at(g, 'p1', rock.x, rock.z); v.y = rock.top; k.bot = true; k.ai = { last: { x: v.x, z: v.z }, lastT: g.t }; let swings = 0;
  run(g, 4, () => { swings += g.events.filter((e) => e.type === 'swing').length; g.events.length = 0; assert.strictEqual(k.y, 0); }); assert.strictEqual(swings, 0);
  const s = MAP.slipSpot(v.x, v.y, v.z); v.x = s.x; v.z = s.z; v.y = 0; let side = null; run(g, 12, () => { if (g.result) side = g.result.side; }); assert.strictEqual(side, 'killer');
});

// ---------- Bản đồ chung cư ----------
const CC = require('../public/duoibat/chungcu'), H = CC.storey;
const ccGame = (n = 3, seed = 7) => { const g = new Game({ seed, map: 'chungcu' }); g.useBots = false; for (let i = 0; i < n; i++) g.addHuman('p' + i, 'P' + i, '#ffffff'); assert.strictEqual(g.start(), null); return g; };
const ccHunt = (n) => { const g = ccGame(n), k = g.people.get('p0'); g.phase = 'hunt'; g.phaseEnd = g.t + CONFIG.huntSec; g.killerId = 'p0'; k.inv[0] = 'saw'; g.events.length = 0; return g; };
const put = (g, id, x, y, z) => { const p = g.people.get(id); g.place(p, x, z, 0, y); return p; };

test('chung cư: 10 chỗ nấp ở đủ các tầng, chỗ nào cũng đi bộ tới được và đứng không kẹt', () => {
  assert.strictEqual(CC.spawns.length, CONFIG.players); assert.strictEqual(CC.lockers.length, 10);
  for (let l = 0; l < 4; l++) assert.ok(CC.lockers.some((q) => Math.abs(q.y - l * H) < 0.01), 'tầng ' + l);
  for (const a of CC.lockers) for (const b of CC.lockers) assert.ok(a === b || CC.dist(a, b) > 12);
  for (const p of [...CC.spawns, ...CC.pois, ...CC.lockers.map((l) => ({ x: l.sx, y: l.y, z: l.sz }))]) {
    const [x, z] = CC.collide(p.x, p.z, CONFIG.move.radius, p.y); assert.ok(Math.hypot(x - p.x, z - p.z) < 0.02, JSON.stringify(p));
    assert.ok(Math.abs(CC.baseAt(p.x, p.z, p.y) - p.y) < 0.01);
    const w = CC.path(0, 19, p.x, p.z, 0, p.y), e = w && w[w.length - 1]; assert.ok(e && Math.hypot(e.x - p.x, e.z - p.z) < 0.8 && Math.abs(e.y - p.y) < 0.1, JSON.stringify(p));
  }
});

test('chung cư: sàn nhà che tầm nhìn, song sắt thì không; đứng tầng dưới không nhặt, không nấp, không chém tầng trên', () => {
  const eye = (x, y, z) => ({ x, y: y + CONFIG.move.eye, z });
  assert.ok(!CC.sees(eye(0, 0, 0), eye(0.5, H, 0))); assert.ok(CC.sees(eye(-8, H, 0), eye(8, H, 0))); assert.ok(CC.sees(eye(-4, 2 * H, 8.8), eye(-4, 0, 22)));
  const g = ccHunt(), l = CC.lockers.find((q) => Math.abs(q.y - H) < 0.01), v = put(g, 'p1', 0, H, 0); put(g, 'p0', 0, 0, 0.5); put(g, 'p2', 0, 0, 19);
  assert.ok(!g.swing('p0', 0)); g.people.get('p0').swingT = 0; put(g, 'p0', 0, H, 1); assert.ok(g.swing('p0', 0)); assert.strictEqual(v.hp, 1);
  put(g, 'p1', l.sx, 0, l.sz); assert.strictEqual(g.lockerNear(v), -1); put(g, 'p1', l.sx, H, l.sz); assert.strictEqual(g.lockerNear(v), l.i);
  assert.ok(g.locker('p1', 'use')); assert.strictEqual(v.y, l.y); g.locker('p1', 'use'); assert.ok(Math.abs(v.y - H) < 0.01);
  g.items = []; g.putItem('phao', { x: 0, y: 0, z: 0 }, 0, 0); put(g, 'p1', 0, H, 0); g.pickItems(v); assert.strictEqual(g.items.length, 1); put(g, 'p1', 0, 0, 0); g.pickItems(v); assert.strictEqual(g.items.length, 0);
});

test('chung cư: máy chủ theo người đi cầu thang lên sân thượng; báo láo chui sàn hay bay lên tầng trên thì không được', () => {
  const g = ccGame(2), p = put(g, 'p1', 17.2, 0, -2.1), v = 4.8;
  for (const [x, z] of [[23.9, -2.1], [23.9, -3.8], [17.2, -3.8], [17.2, -2.1], [23.9, -2.1]]) for (let n = 0; n < 200 && Math.hypot(p.x - x, p.z - z) > 0.3; n++) {
    const d = Math.hypot(x - p.x, z - p.z), s = Math.min(1, v * DT / d), nx = p.x + (x - p.x) * s, nz = p.z + (z - p.z) * s; g.setPos('p1', { x: nx, y: CC.floorAt(nx, nz, p.y), z: nz, a: 0, p: 0, c: 0, q: p.seq }); g.step(DT);
  }
  assert.ok(Math.abs(p.y - 3 * H) < 0.02 && Math.abs(p.x - 23.9) < 0.5);
  put(g, 'p1', 0, H, 0); for (let i = 0; i < 40; i++) { g.setPos('p1', { x: 0, y: 0, z: 0, a: 0, p: 0, c: 0, q: p.seq }); g.step(DT); } assert.ok(Math.abs(p.y - H) < 0.01);
  put(g, 'p1', 0, 0, 0); for (let i = 0; i < 80; i++) { g.setPos('p1', { x: 0, y: i * 0.2, z: 0, a: 0, p: 0, c: 0, q: p.seq }); g.step(DT); assert.ok(p.y <= 1.21); }
});

test('chung cư: người trốn trèo qua được mọi lan can cầu thang để nhảy xuống tầng dưới, sát nhân thì không', () => {
  const M = CONFIG.move, rails = CC.boxes.filter((b) => b.kind === 'rail'); assert.strictEqual(rails.length, 6);
  for (const b of rails) {
    const s = [1, -1].find((k) => Math.abs(CC.baseAt(b.x + k * 0.5, b.z, b.y0 + 0.2) - b.y0) < 0.05), x = b.x + s * 0.5, a = Math.atan2(s, 0); // đứng phía có sàn, nhìn vào lan can
    const top = CC.climbAt(x, b.y0, b.z, a, M.climbReach, M.climbAhead); assert.ok(top, `lan can ở ${b.x}, cao ${b.y0}`);
    assert.strictEqual(CC.climbAt(x, b.y0, b.z, a, M.killerStep, M.climbAhead), null);
    const q = CC.slide(top.x, top.z, top.x - s * 0.8, top.z, M.radius, top.y); assert.ok((top.x - q[0]) * s > 0.7);
    assert.ok(b.y0 - CC.baseAt(q[0], q[1], top.y) > 2.5);
  }
});
test('chung cư: máy cưa rơi được ở mọi tầng, luôn có sàn và đi tới được; vật phẩm nằm trên sàn', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) { const g = ccGame(2, seed), d = g.randomDrop(); seen.add(Math.round(d.y / H)); assert.ok(Math.abs(CC.baseAt(d.x, d.z, d.y) - d.y) < 0.01); assert.ok(CC.path(0, 19, d.x, d.z, 0, d.y)); if (seed < 12) for (const i of g.items) assert.ok(Math.abs(CC.baseAt(i.x, i.z, i.y) - i.y) < 0.02 && CC.path(0, 19, i.x, i.z, 0, i.y), JSON.stringify(i)); }
  assert.deepStrictEqual([...seen].sort(), [0, 1, 2, 3]);
});

test('chung cư: sát nhân máy leo cầu thang từ sân lên tầng 3 để bắt người', () => {
  const g = ccHunt(2), k = put(g, 'p0', 0, 0, 14), v = put(g, 'p1', -12, 2 * H, 3); k.bot = true; k.ai = { last: { x: v.x, y: v.y, z: v.z }, lastT: Infinity }; let side = null, top = 0;
  run(g, 60, () => { top = Math.max(top, k.y); const b = CC.baseAt(k.x, k.z, k.y); assert.ok(Math.abs(k.y - b) < 0.01); if (g.result) side = g.result.side; }); assert.ok(Math.abs(top - 2 * H) < 0.01); assert.strictEqual(side, 'killer');
});

test('chung cư: đoán chuyển động trên cầu thang vẫn bám bậc, không lún xuống', () => {
  const r = CC.ramps[0], z = (r.z0 + r.z1) / 2, { Playback } = require('../public/duoibat/playback'), pb = new Playback(CC.slide, CC.floorAt); let now = 10;
  for (let i = 0; i < 12; i++) { const x = r.x0 + 0.6 + i * 0.24; pb.push({ t: i * 0.05, pl: [['a', x, CC.rampY(r, x), z, 0, 0, 0, 0, 0, 0, 1]] }, now); pb.sample(now); now += 0.05; }
  for (let i = 0; i < 16; i++) { now += 1 / 60; const q = pb.sample(now).get('a'); assert.ok(Math.abs(q.y - CC.floorAt(q.x, q.z, q.y + 0.2)) < 0.12, q.y + ' ' + q.x); }
});

test('chọn bản đồ: chỉ chủ phòng đổi được; ở phòng chờ đổi ngay, đang đấu thì để trận sau', () => {
  const mk = () => ({ readyState: 1, OPEN: 1, out: [], send(s) { this.out.push(JSON.parse(s)); } }), a = mk(), b = mk();
  net.handle(a, { type: 'db:join', room: 'thu5', name: 'A', id: 'a' }); net.handle(b, { type: 'db:join', room: 'thu5', name: 'B', id: 'b' });
  const room = net.rooms.get('THU5'), g = room.game; assert.strictEqual(g.map.id, 'lang');
  net.handle(b, { type: 'db:map', id: 'chungcu' }); assert.strictEqual(g.map.id, 'lang');
  for (const id of ['constructor', '__proto__', null, {}]) net.handle(a, { type: 'db:map', id }); assert.strictEqual(g.nextMap, 'lang');
  net.handle(a, { type: 'db:map', id: 'chungcu' }); assert.strictEqual(g.map.id, 'chungcu'); net.tick(room, (room.clock || 0) + 60); assert.strictEqual(b.out.filter((m) => m.type === 'db:room').pop().map, 'chungcu');
  net.handle(a, { type: 'db:start' }); net.handle(a, { type: 'db:map', id: 'lang' }); assert.strictEqual(g.map.id, 'chungcu'); assert.strictEqual(g.nextMap, 'lang');
  g.finish('survivors'); g.phaseEnd = g.t; g.step(DT); assert.strictEqual(g.phase, 'free'); assert.strictEqual(g.map.id, 'lang'); assert.strictEqual(g.lockerUser.length, MAP.lockers.length);
  net.close(a, true); net.close(b, true);
});

test('phòng mạng: vào phòng, chủ phòng bắt đầu, thoát hết thì xoá phòng', () => {
  const mk = () => ({ readyState: 1, OPEN: 1, out: [], send(s) { this.out.push(JSON.parse(s)); } });
  const a = mk(), b = mk();
  net.handle(a, { type: 'db:join', room: 'thu1', name: '<b>An</b>', id: 'a' }); net.handle(b, { type: 'db:join', room: 'THU1', name: 'Bình', id: 'b' });
  const room = net.rooms.get('THU1'); assert.strictEqual(room.clients.size, 2); assert.match(CONFIG.version, /^\d+(\.\d+)+$/); assert.strictEqual(a.out.find((m) => m.type === 'db:welcome').ver, CONFIG.version);
  assert.ok(!a.out.find((m) => m.type === 'db:room').list[0].name.includes('<'));
  net.handle(b, { type: 'db:start' }); assert.strictEqual(room.game.phase, 'lobby');
  net.handle(a, { type: 'db:start' }); assert.strictEqual(room.game.phase, 'free');
  { const t0 = room.game.t, now = room.clock || 0; room.clock = now; net.tick(room, now + 90); net.tick(room, now + 180); net.tick(room, now + 300); assert.ok(Math.abs(room.game.t - t0 - 0.3) < 1e-6); } // máy chủ trễ nhịp vẫn chạy đúng giờ
  net.tick(room, room.clock + 50); assert.strictEqual(b.out.filter((m) => m.type === 'db:snap').pop().pl.length, 6);
  for (const junk of [{ type: 'db:s' }, { type: 'db:swing', a: 'x' }, { type: 'db:locker', mode: {} }, { type: 'db:chat', text: null }, { type: 'db:la' }]) net.handle(a, junk);
  net.close(a); net.close(b); assert.ok(!net.rooms.has('THU1'));
});

test('rớt mạng: giữ nhân vật, nối lại đúng khoá thì chơi tiếp chỗ cũ; sai khoá không cướp được; quá lâu thì bỏ', () => {
  const mk = () => ({ readyState: 1, OPEN: 1, out: [], closed: false, send(s) { this.out.push(JSON.parse(s)); }, close() { this.closed = true; } });
  const join = (id, key, q) => { const w = mk(); net.handle(w, { type: 'db:join', room: 'thu2', name: id, id, key, q }); return w; };
  const a = join('a', 'ka'); join('b', 'kb'); net.handle(a, { type: 'db:start' });
  const room = net.rooms.get('THU2'), g = room.game, p = g.people.get('a'), n = g.people.size; g.events.length = 0;
  net.close(a); assert.ok(p.alive); assert.strictEqual(g.people.get('a'), p);
  const thief = join('a', 'xx'); assert.notStrictEqual(thief.db.id, 'a'); net.close(thief, true);
  const x = p.x, seq = p.seq, a2 = join('a', 'ka', seq); assert.strictEqual(a2.db.id, 'a'); assert.ok(p.alive); assert.strictEqual(p.x, x); assert.strictEqual(g.people.size, n);
  assert.ok(!g.events.some((e) => e.type === 'fix' && e.to === 'a')); // không bị dời chỗ
  const a3 = join('a', 'ka', seq - 1); assert.ok(a2.closed); assert.strictEqual(a2.db, null); assert.ok(g.events.some((e) => e.type === 'fix' && e.to === 'a')); // đường cũ treo thì thay thế
  net.close(a2); assert.strictEqual(room.clients.get('a'), a3);
  net.close(a3); net.dropHeld(room, performance.now() + CONFIG.holdSec * 1000 + 1); assert.ok(!g.people.has('a'));
  for (const w of [...room.clients.values()]) net.close(w, true); assert.ok(!net.rooms.has('THU2'));
});

test('hình ảnh người khác: chạy đều thì hiện ra đều, mạng giật hay đứt quãng cũng không nhảy cóc', () => {
  const { Playback, glide } = require('../public/duoibat/playback'), v = CONFIG.move.run, R = 12;
  // người gửi -> máy chủ thật (Game) -> người xem. jit = mạng lúc nhanh lúc chậm, stall = cứ 8 giây đường gửi lên đứt chừng này
  for (const [stall, jit, maxBad] of [[0, 0.004, 0.01], [0, 0.04, 0.02], [0, 0.15, 0.06], [0.5, 0.02, 1], [1.5, 0.02, 1]]) {
    const g = humansGame(2); g.phaseEnd = 1e9; g.items = []; const p = g.people.get('p0'); g.place(p, 40, R);
    const slide = MAP.slide; MAP.slide = (a, b, x, z) => [x, z]; // chỉ xét chuyển động, không xét vật cản
    const pb = new Playback(), o = { x: 0, z: 0 }, up = [], dn = []; let r = 1, lu = 0, ld = 0, first = true, bad = 0, n = 0, max = 0, gap = 0;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }, X = (t) => [40 + R * Math.sin(t * v / R), R * Math.cos(t * v / R)];
    let ns = 0, nt = 0, nf = 0;
    for (let ms = 0; ms < 30000; ms++) {
      const now = ms / 1000;
      if (now >= ns) { ns += 0.05; const hold = stall && now % 8 > 4 && now % 8 < 4 + stall ? 4 + stall - now % 8 : 0, [x, z] = X(now); lu = Math.max(lu, now + 0.05 + hold + jit * rnd()); up.push([lu, { x, y: 0, z, a: 0, p: 0, c: 0, q: p.seq, t: now }]); }
      while (up.length && up[0][0] <= now) g.setPos('p0', up.shift()[1]);
      if (now >= nt) { nt += DT; g.step(DT); ld = Math.max(ld, now + 0.05 + jit * rnd()); dn.push([ld, g.snapshot()]); }
      while (dn.length && dn[0][0] <= now) pb.push(dn.shift()[1], now);
      if (now < nf) continue; nf += 1 / 60; const q = pb.off === null ? null : pb.sample(now).get('p0'); if (!q) continue;
      if (first) { first = false; o.x = q.x; o.z = q.z; continue; }
      const ox = o.x, oz = o.z; glide(o, q.x, q.z, 1 / 60); if (now < 3) continue;
      const d = Math.hypot(o.x - ox, o.z - oz), want = v / 60;
      n++; if (Math.abs(d / want - 1) > 0.3) bad++; max = Math.max(max, d); if (now < 28) gap = Math.hypot(X(now)[0] - o.x, X(now)[1] - o.z);
    }
    MAP.slide = slide;
    assert.ok(bad / n <= maxBad, `giật ${bad}/${n} khung (jit ${jit})`); assert.ok(max < 0.25, 'nhảy ' + max); assert.ok(gap < v * 0.8, 'trễ ' + gap);
  }
});

test('đường truyền xa mất gói: người khác vẫn chạy tiếp theo đà, không đứng khựng rồi vọt', () => {
  const { Playback, glide } = require('../public/duoibat/playback'), v = CONFIG.move.run, R = 6, lat = 0.11, hold = 2 * lat + 0.2;
  const pb = new Playback(), o = { x: 0, z: 0 }, dn = []; let r = 5, ld = 0, sd = 0, nt = 0, nf = 0, bad = 0, n = 0;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let ms = 0; ms < 60000; ms++) {
    const now = ms / 1000;
    if (now >= nt) { nt += DT; if (rnd() < 0.01) sd = now + hold; ld = Math.max(ld, Math.max(now, sd) + lat); const a = now * v / R; dn.push([ld, { t: now, pl: [['a', R * Math.cos(a), 0, R * Math.sin(a), 0, 0, 0, 0, 0, 0, 1]] }]); }
    while (dn.length && dn[0][0] <= now) pb.push(dn.shift()[1], now);
    if (now < nf || pb.off === null) continue; nf += 1 / 60; const q = pb.sample(now).get('a'), ox = o.x, oz = o.z; glide(o, q.x, q.z, 1 / 60); if (now < 3) continue;
    const k = Math.hypot(o.x - ox, o.z - oz) * 60 / v; n++; if (k < 0.5 || k > 1.6) bad++;
  }
  assert.ok(bad / n < 0.01, `khựng ${bad}/${n} khung`);
  const wall = new Playback(MAP.slide), b = MAP.boxes.find((q) => q.kind === 'house' && q.w > 2), z = b.z + b.d / 2 + 0.6; // chạy thẳng vào tường rồi mất mạng: đoán cũng không xuyên qua
  for (let i = 0; i < 6; i++) wall.push({ t: i * DT, pl: [['a', b.x, 0, z + (5 - i) * 0.25, 0, 0, 0, 0, 0, 0, 1]] }, i * DT);
  let q; for (let t = 0.25; t < 1.2; t += 1 / 60) q = wall.sample(t).get('a'); assert.ok(q.z > b.z + b.d / 2 + 0.25, 'xuyên tường');
});

test('người máy không đứng khựng một nhịp ở mỗi khúc cua', () => {
  const g = new Game({ seed: 4 }); g.addHuman('h', 'H', '#ffffff'); g.start(); const L = new Map(); let halt = 0, sec = 0;
  for (let i = 0; i < 20 * 28; i++) {
    g.step(DT);
    for (const p of g.people.values()) { if (!p.bot) continue; const o = L.get(p.id) || { x: p.x, z: p.z, still: 0, mv: 0 }, go = Math.hypot(p.x - o.x, p.z - o.z) > 0.05; sec += DT; if (go) { if (o.still && o.still <= 2 && o.mv > 5) halt++; o.mv = o.still ? 1 : o.mv + 1; o.still = 0; } else o.still++; o.x = p.x; o.z = p.z; L.set(p.id, o); }
  }
  assert.ok(halt / (sec / 60) < 2, `khựng ${halt} lần trong ${sec.toFixed(0)} giây`);
});

test('trạng thái riêng đi chung gói với ảnh chụp; trang mở từ bản cũ vẫn nhận gói riêng', () => {
  const mk = () => ({ readyState: 1, OPEN: 1, out: [], send(s) { this.out.push(JSON.parse(s)); } }), a = mk(), b = mk();
  net.handle(a, { type: 'db:join', room: 'THU3', name: 'A', id: 'a', v: 2 }); net.handle(b, { type: 'db:join', room: 'THU3', name: 'B', id: 'b' }); net.handle(a, { type: 'db:start' });
  const room = net.rooms.get('THU3'); room.clock = 0; net.tick(room, 50);
  assert.strictEqual(a.out.filter((m) => m.type === 'db:snap').pop().me.alive, true); assert.ok(!a.out.some((m) => m.type === 'db:me'));
  assert.strictEqual(b.out.filter((m) => m.type === 'db:me').pop().alive, true); net.close(a, true); net.close(b, true);
});

test('30 giây cuối: báo một lần, lộ cả người đang nấp; trước đó thì không', () => {
  const g = hunting(3), l = MAP.lockers[0]; at(g, 'p1', l.sx, l.sz); assert.ok(g.locker('p1', 'use')); at(g, 'p0', 40, 0);
  const count = () => g.events.filter((e) => e.type === 'reveal').length;
  assert.strictEqual(g.snapshot().hid, undefined); g.phaseEnd = g.t + CONFIG.revealSec + 1; g.step(DT); assert.strictEqual(count(), 0);
  run(g, 1.5); assert.strictEqual(count(), 1); assert.deepStrictEqual(g.snapshot().hid, [['p1', 0]]);
  assert.ok(!g.snapshot().pl.some((q) => q[0] === 'p1'));
});
