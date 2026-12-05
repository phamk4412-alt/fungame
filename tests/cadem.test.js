// Test Đèn Khuya: dữ liệu truyện liền mạch, quy định có lựa chọn đúng, luật chơi và các kết thúc.
const assert = require('assert');
const D = require('../public/cadem/data.js');
const L = require('../public/cadem/logic.js');

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };
console.log('Đèn Khuya');

test('mọi liên kết hội thoại đều tồn tại', () => {
  const ids = new Set(Object.keys(D.dialogues));
  for (const [id, node] of Object.entries(D.dialogues)) {
    if (node.next) assert(ids.has(node.next), `${id}.next → ${node.next}`);
    for (const c of node.choices || []) if (c.next) assert(ids.has(c.next), `${id} → ${c.next}`);
    for (const [who] of [...(node.lines || []), ...(node.after || [])]) assert(D.characters[who], `${id}: nhân vật lạ ${who}`);
    for (const k of node.checkout || []) assert(D.products[k], `${id}: hàng lạ ${k}`);
  }
  for (const night of D.nights) for (const e of night.events) assert(ids.has(e.d), `đêm ${night.n}: ${e.d}`);
  for (const f of Object.values(D.films)) for (const s of f.subs) assert(D.characters[s[2]], 'phụ đề: ' + s[2]);
});

test('mỗi sự kiện có quy định luôn có ít nhất một lựa chọn đúng mà người chơi thấy được', () => {
  const run = L.createRun();
  for (const [id, node] of Object.entries(D.dialogues)) {
    if (!node.rule || !node.choices) continue;
    const vis = L.visibleChoices(run, node);
    assert(vis.some((c) => c.ok), `${id} thiếu lựa chọn đúng`);
    for (const c of node.choices) if (c.ok) assert(!c.fx || !c.fx.am, `${id}: lựa chọn đúng không được tính phạm quy`);
  }
});

test('truyện là bản gốc: không dùng tên tiệm hay nhân vật của phim khác', () => {
  const all = JSON.stringify(D).toLowerCase();
  for (const w of ['sunny', 'metha', '"dear"', 'the rules']) assert(!all.includes(w), 'có chữ ' + w);
  assert.strictEqual(D.rules.length, 9);
});

test('đồng hồ ca đêm qua nửa đêm', () => {
  assert.strictEqual(L.parseAt('23:00'), 23 * 60);
  assert.strictEqual(L.parseAt('00:40'), 24 * 60 + 40);
  assert.strictEqual(L.fmtClock(L.parseAt('02:17')), '02:17');
  assert.strictEqual(L.fmtClock(D.settings.shiftEnd), '05:00');
});

test('lịch mỗi đêm xếp theo giờ và có 5 lần ghi sổ', () => {
  for (const night of D.nights) {
    const s = L.schedule(night.n, L.createRun());
    assert.strictEqual(s.filter((e) => e.type === 'log').length, 5);
    for (let i = 1; i < s.length; i++) assert(s[i].min >= s[i - 1].min);
    assert(s.every((e) => e.min >= D.settings.shiftStart && e.min < D.settings.shiftEnd));
  }
  // sự kiện có điều kiện vẫn nằm trong lịch (cờ được bật ngay trong đêm), điều kiện xét lúc tới giờ
  const k = L.schedule(3, L.createRun()).find((e) => e.type === 'khoa');
  assert(k && k.min > L.parseAt('03:33'), 'Khoa quay về sau khi gọi tên trong gương');
  assert(!L.check(L.createRun(), k.if));
  const r = L.createRun(); r.flags.khoa_freed = true;
  assert(L.check(r, k.if));
});

test('ghi sổ nhiệt độ theo quy định 4', () => {
  assert.strictEqual(L.logAction(4, 'write4').ok, true);
  assert.strictEqual(L.logAction(4, 'open').ok, true);
  assert.strictEqual(L.logAction(-4, 'write4').ok, true);
  assert.deepStrictEqual(L.logAction(-4, 'writeTrue').fx, { am: 1 });
  assert.deepStrictEqual(L.logAction(-12, 'open').fx, { am: 1 });
  assert.strictEqual(L.fridgeReading(1, 2), -4);
  assert.strictEqual(L.fridgeReading(1, 0), 4);
});

test('phạm quy: sợi chỉ đỏ đỡ một lần, đủ 4 lần là tắt đèn', () => {
  const r = L.createRun();
  r.flags.thread = true;
  const a = L.applyFx(r, { am: 1 });
  assert.strictEqual(a.threadUsed, true); assert.strictEqual(r.am, 0); assert(!r.flags.thread);
  L.applyFx(r, { am: 2 });
  assert.strictEqual(r.am, 2); assert.strictEqual(r.dead, null);
  const d = L.applyFx(r, { am: 2 });
  assert.strictEqual(d.dead, 'am'); assert.strictEqual(L.ending(r), 'death');
  const r2 = L.createRun();
  assert.strictEqual(L.applyFx(r2, { fatal: 'leave' }).dead, 'leave');
});

test('quy định 9: tắt đèn trước rồi mới mở khoá', () => {
  assert(L.closingOk(['lamp', 'unlock']));
  assert(!L.closingOk(['unlock', 'lamp']));
  assert(!L.closingOk(['lamp']));
});

test('thối tiền: luôn có đúng một đáp án đúng, không âm, ổn định theo seed', () => {
  for (let seed = 0; seed < 50; seed++) {
    const o = L.changeOptions(31000, 50000, seed);
    assert.strictEqual(o.filter((x) => x === 19000).length, 1);
    assert(o.every((x) => x >= 0));
    assert.deepStrictEqual(o, L.changeOptions(31000, 50000, seed));
  }
});

test('điều kiện lựa chọn: gọi tên Khoa chỉ hiện khi đã biết manh mối', () => {
  const node = D.dialogues.n3_mirror_end;
  const r = L.createRun();
  assert.strictEqual(L.visibleChoices(r, node).length, 1);
  r.flags.carving = true;
  assert.strictEqual(L.visibleChoices(r, node).length, 2);
  const f = D.dialogues.n3_fridge;
  assert.strictEqual(L.visibleChoices(L.createRun(), f).length, 2);
  const t = L.createRun(); t.trust = 2;
  assert.strictEqual(L.visibleChoices(t, f).length, 3);
});

test('bốn kết thúc đều đạt được', () => {
  const r = L.createRun();
  assert.strictEqual(L.ending(r), 'normal');
  r.flags.khoa_freed = true; assert.strictEqual(L.ending(r), 'true');
  r.flags.signed = true; assert.strictEqual(L.ending(r), 'dark');
  r.dead = 'am'; assert.strictEqual(L.ending(r), 'death');
  for (const k of ['true', 'normal', 'dark', 'death']) assert(D.films[D.endings[k].film], 'thiếu phim ' + k);
});

test('phim: các cảnh nối liền từ 0 đến hết, phụ đề nằm trong phim', () => {
  for (const [id, f] of Object.entries(D.films)) {
    assert.strictEqual(f.shots[0].from, 0, id);
    for (let i = 1; i < f.shots.length; i++) assert.strictEqual(f.shots[i].from, f.shots[i - 1].to, id + ' hở cảnh ' + i);
    assert.strictEqual(f.shots[f.shots.length - 1].to, f.duration, id);
    for (const s of f.subs) assert(s[0] < s[1] && s[1] <= f.duration, id + ' phụ đề ' + s[3]);
  }
});

test('ma mới: cô gái tóc dài, Vy giả, thứ bò trên trần đều có trong lịch và có cách thoát', () => {
  const types = (n) => L.schedule(n).map((e) => e.type);
  assert(types(2).includes('woman') && types(2).includes('fakevy'));
  assert(types(3).includes('crawler'));
  for (const id of ['n2_woman', 'n2_fakevy', 'n3_crawler']) {
    const vis = L.visibleChoices(L.createRun(), D.dialogues[id]);
    assert(vis.some((c) => c.ok && !c.fx), id + ' cần lựa chọn an toàn');
    assert(vis.some((c) => c.scare), id + ' cần có cú hù khi chọn sai');
  }
  // chọn sai mà không có cú hù là vô lý: mọi lựa chọn có scare đều bị phạt
  const kinds = new Set(['reddress', 'wom', 'vy', 'crawler', 'man', 'child', 'khoa', 'ba']);
  for (const [id, node] of Object.entries(D.dialogues)) for (const c of node.choices || []) if (c.scare) {
    assert(kinds.has(c.scare), id + ': ma lạ ' + c.scare);
    assert(c.fx && (c.fx.am || c.fx.fatal), id + ': hù mà không phạt');
  }
});

test('mỗi nhân vật dựng bằng Blender có file GLB hợp lệ, đủ xương khớp với Actor và 4 nét mặt', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '../public/cadem/rig.js'), 'utf8');
  const ids = JSON.parse(src.match(/export const MODELS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  assert(ids.length >= 8);
  for (const id of ids) {
    const b = fs.readFileSync(path.join(__dirname, `../public/cadem/models/${id}.glb`));
    assert.strictEqual(b.toString('ascii', 0, 4), 'glTF', id);
    assert(b.length < 1.2e6, `${id}.glb quá nặng: ${b.length}`);
    const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    const names = new Set(j.nodes.map((x) => x.name));
    for (const bn of ['hips', 'spine', 'neck', 'head', 'thigh_L', 'shin_L', 'thigh_R', 'shin_R', 'upperarm_L', 'forearm_L', 'upperarm_R', 'forearm_R']) assert(names.has(bn), `${id}: thiếu xương ${bn}`);
    const keys = j.meshes.flatMap((m) => (m.extras && m.extras.targetNames) || []);
    for (const k of ['smile', 'sad', 'grin', 'open']) assert(keys.includes(k), `${id}: thiếu nét mặt ${k}`);
    assert(j.skins && j.skins.length === 1, id + ': phải có đúng một bộ xương');
  }
});

test('ma váy đỏ: GLB có màu đỉnh, xương và 4 chuyển động; xuất hiện ở đêm 1 và có lối thoát', () => {
  const fs = require('fs');
  const path = require('path');
  const b = fs.readFileSync(path.join(__dirname, '../public/cadem/models/ma-do.glb'));
  assert.strictEqual(b.toString('ascii', 0, 4), 'glTF');
  assert(b.length < 1.2e6, `ma-do.glb quá nặng: ${b.length}`);
  const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  const src = fs.readFileSync(path.join(__dirname, '../public/cadem/reddress.js'), 'utf8');
  const clips = JSON.parse(src.match(/export const RED_CLIPS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  assert.deepStrictEqual(j.animations.map((a) => a.name).sort(), clips.slice().sort());
  assert(j.meshes.every((m) => m.primitives.every((p) => 'COLOR_0' in p.attributes && 'JOINTS_0' in p.attributes)), 'thiếu màu đỉnh hoặc trọng số xương');
  assert(j.nodes.some((x) => x.name === 'head'), 'thiếu xương head');
  const ev = L.schedule(1).find((e) => e.type === 'reddress');
  assert(ev, 'đêm 1 phải có ma váy đỏ');
  const node = D.dialogues[ev.d];
  const vis = L.visibleChoices(L.createRun(), node);
  assert(vis.some((c) => c.ok && !c.fx), 'cần lựa chọn an toàn');
  assert(vis.some((c) => c.scare === 'reddress'), 'cần cú hù khi chọn sai');
});

test('mọi loại sự kiện trong lịch đều có xử lý trong game.js', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '../public/cadem/game.js'), 'utf8');
  for (const n of D.nights) for (const e of n.events) assert(new RegExp(`async ${e.type}\\(ev\\)`).test(src), 'thiếu EVENTS.' + e.type);
});

console.log(`  ${n} test đạt`);
