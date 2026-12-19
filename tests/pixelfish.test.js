// Kiểm thử "Câu Cá Pixel": giờ Việt Nam, tuần thi đấu, bốc cá, ghi điểm, cửa hàng, bảng xếp hạng.
const assert = require('assert');
const D = require('../pixelfish/data');
const L = require('../pixelfish/logic');

function test(name, fn) {
  fn();
  console.log('  ✓ ' + name);
}
/** Hàm ngẫu nhiên lặp lại theo dãy cho trước. */
function seq(...vals) {
  let i = 0;
  return () => vals[i++ % vals.length];
}
// Thứ Tư 16/12/2026, 10h sáng giờ Việt Nam (3h UTC)
const WED_DAY = Date.UTC(2026, 11, 16, 3);
const WED_NIGHT = Date.UTC(2026, 11, 16, 14); // 21h giờ Việt Nam

console.log('Câu Cá Pixel:');

test('giờ Việt Nam và ngày/đêm', () => {
  assert.strictEqual(L.vnHour(WED_DAY), 10);
  assert.strictEqual(L.isNight(WED_DAY), false);
  assert.strictEqual(L.isNight(WED_NIGHT), true);
  assert.strictEqual(L.isNight(Date.UTC(2026, 11, 16, 22, 30)), true); // 5h30 sáng
});

test('tuần thi đấu bắt đầu 0h thứ Hai giờ Việt Nam', () => {
  assert.strictEqual(L.weekKey(WED_DAY), '2026-12-14');
  // Chủ nhật 23h59 giờ VN vẫn là tuần cũ, 0h thứ Hai là tuần mới
  assert.strictEqual(L.weekKey(Date.UTC(2026, 11, 20, 16, 59)), '2026-12-14');
  assert.strictEqual(L.weekKey(Date.UTC(2026, 11, 20, 17, 0)), '2026-12-21');
  assert.strictEqual(L.weekEnd(WED_DAY), Date.UTC(2026, 11, 20, 17, 0));
});

test('mỗi loài có đủ số liệu, đúng địa điểm và độ hiếm', () => {
  for (const [id, f] of Object.entries(D.FISH)) {
    assert.ok(f.place === '*' || D.PLACES[f.place], id);
    assert.ok(f.rarity >= -1 && f.rarity < D.RARITY.length, id);
    assert.ok(f.w[0] > 0 && f.w[1] >= f.w[0], id);
    assert.ok(f.diff >= 1 && f.diff <= 5, id);
    assert.ok(['any', 'day', 'night'].includes(f.time), id);
  }
  for (const pl of D.PLACE_ORDER) {
    for (let r = 0; r < D.RARITY.length; r++) {
      assert.ok(Object.values(D.FISH).some((f) => f.place === pl && f.rarity === r), `${pl} thiếu cá độ hiếm ${r}`);
    }
  }
});

test('cá ban đêm chỉ cắn câu ban đêm', () => {
  const seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(L.rollFish('ao', 1, 'tre', WED_DAY, seq(i / 400)));
  assert.ok(!seen.has('tre') && !seen.has('chepvang'));
  const night = new Set();
  for (let i = 0; i < 400; i++) night.add(L.rollFish('ao', 1, 'tre', WED_NIGHT, seq(i / 400)));
  assert.ok(night.has('tre') && night.has('chepvang') && !night.has('diec'));
});

test('quăng xa và cần tốt thì dễ gặp cá quý hơn', () => {
  const count = (dist, rod) => {
    let n = 0;
    for (let i = 0; i < 1000; i++) if (D.FISH[L.rollFish('song', dist, rod, WED_DAY, seq(i / 1000))].rarity >= 2) n++;
    return n;
  };
  assert.ok(count(0.9, 'tre') > count(0.1, 'tre') * 3);
  assert.ok(count(0.9, 'rong') > count(0.9, 'tre'));
});

test('con càng nặng càng nhiều điểm', () => {
  const f = D.FISH.chep;
  assert.ok(L.pointsFor(f, f.w[1]) > L.pointsFor(f, f.w[0]));
  assert.strictEqual(L.pointsFor(f, f.w[0]), Math.round(f.value * 0.6));
});

test('quăng, chờ cá cắn, kéo lên thì được xu, điểm tuần và vào sổ cá', () => {
  const p = L.newPlayer('a', 'An', WED_DAY);
  const r = L.startCast(p, 'ao', 0.5, WED_DAY, seq(0.01, 0.5, 0.5, 0.3));
  assert.ok(r.cast.wait >= D.BITE_MIN_MS && r.cast.wait <= D.BITE_MAX_MS);
  assert.ok(!('f' in r.cast), 'không lộ loài cá cho điện thoại');
  assert.ok(L.land(p, r.cast.id, true, WED_DAY + 100).error, 'kéo trước khi cá cắn bị từ chối');
  const r2 = L.startCast(p, 'ao', 0.5, WED_DAY, seq(0.01, 0.5, 0.5, 0.3));
  const out = L.land(p, r2.cast.id, true, WED_DAY + r2.cast.wait + 1000);
  assert.ok(out.fish.isNew);
  assert.strictEqual(p.coins, out.fish.pts);
  assert.strictEqual(p.week.score, out.fish.pts);
  assert.strictEqual(p.dex[out.fish.id].n, 1);
  assert.ok(L.land(p, r2.cast.id, true, WED_DAY + 9000).error, 'không báo cùng một lần quăng hai lần');
});

test('cá thoát thì không được gì', () => {
  const p = L.newPlayer('a', 'An', WED_DAY);
  const r = L.startCast(p, 'ao', 0.5, WED_DAY, Math.random);
  assert.ok(L.land(p, r.cast.id, false, WED_DAY + 7000).escaped);
  assert.strictEqual(p.caught, 0);
});

test('chưa mở khóa thì không câu được ở Sông Quê; đủ xu thì mở và mua cần', () => {
  const p = L.newPlayer('a', 'An', WED_DAY);
  assert.ok(L.startCast(p, 'song', 0.5, WED_DAY, Math.random).error);
  assert.ok(L.unlockPlace(p, 'song'));
  p.coins = 1000;
  assert.strictEqual(L.unlockPlace(p, 'song'), null);
  assert.strictEqual(p.coins, 1000 - D.PLACES.song.price);
  assert.strictEqual(L.buyRod(p, 'thuytinh'), null);
  assert.strictEqual(p.rod, 'thuytinh');
  assert.ok(L.buyRod(p, 'rong'));
  assert.strictEqual(L.buyRod(p, 'tre'), null, 'đổi về cần cũ miễn phí');
});

test('sang tuần mới điểm tuần về 0, bảng xếp hạng có nhà vô địch tuần trước', () => {
  const a = L.newPlayer('a', 'An', WED_DAY);
  const b = L.newPlayer('b', 'Bình', WED_DAY);
  a.week.score = 120;
  b.week.score = 80;
  const next = WED_DAY + 7 * 86400000;
  L.rollWeek(a, next);
  assert.strictEqual(a.week.score, 0);
  assert.strictEqual(a.prevWeek.score, 120);
  b.week.score = 80; // Bình chưa vào game tuần này, điểm tuần trước vẫn nằm ở week
  a.week.score = 30;
  const bd = L.board([a, b], 'a', next);
  assert.deepStrictEqual(bd.rows.map((r) => r.name), ['An']);
  assert.strictEqual(bd.champ.name, 'An');
  assert.strictEqual(bd.rows[0].me, true);
});
