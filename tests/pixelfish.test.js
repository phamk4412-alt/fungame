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
    assert.ok(f.diff >= 1 && f.diff <= (f.boss ? 6 : 5), id);
    assert.ok(['any', 'day', 'night'].includes(f.time), id);
  }
  for (const pl of D.PLACE_ORDER) {
    assert.ok(L.bossOf(pl), `${pl} thiếu thủy quái`);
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
  assert.strictEqual(p.coins, 0, 'cá vào giỏ, chưa thành tiền');
  assert.strictEqual(p.bag.length, 1);
  assert.strictEqual(L.sell(p, 'all').coins, out.fish.pts);
  assert.strictEqual(p.coins, out.fish.pts);
  assert.strictEqual(p.bag.length, 0);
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

/** Người chơi đã câu nhiều, có sẵn xu. */
function rich() {
  const p = L.newPlayer('r', 'Giàu', WED_DAY);
  p.coins = 100000;
  return p;
}
/** Quăng rồi kéo lên thành công. */
function catchOne(p, now = WED_DAY, rng = Math.random, place = 'ao', spot) {
  p.bag = []; // bán sạch cho giỏ không đầy
  const r = L.startCast(p, place, 0.5, now, rng, spot);
  return { cast: r.cast, out: L.land(p, r.cast.id, true, now + r.cast.wait + 1000) };
}

test('mồi xịn tăng tỉ lệ cá quý, hết mồi thì quay về giun', () => {
  const count = (bait) => {
    let n = 0;
    for (let i = 0; i < 1000; i++) if (D.FISH[L.rollFish('bien', 0.9, 'tre', WED_NIGHT, seq(i / 1000), bait)].rarity >= 3) n++;
    return n;
  };
  assert.ok(count('vang') > count('giun') * 2);
  const p = rich();
  assert.strictEqual(L.bait(p, 'vang', true), null);
  assert.strictEqual(p.baits.vang, D.BAITS.vang.pack);
  for (let i = 0; i < D.BAITS.vang.pack; i++) catchOne(p);
  assert.strictEqual(p.baits.vang, 0);
  assert.strictEqual(p.bait, 'giun');
  assert.ok(L.bait(p, 'vang', false), 'không chọn được mồi đã hết');
});

test('vàng thần không bao giờ vớt phải rác', () => {
  for (let i = 0; i < 500; i++) assert.ok(D.FISH[L.rollFish('ao', 0.1, 'tre', WED_DAY, seq(i / 500), 'vang')].rarity >= 0);
});

test('câu đủ cá thì thủy quái cắn câu; thua thì lùi thanh, thắng thì ghi chiến công', () => {
  const p = rich();
  for (let i = 0; i < D.BOSS_CHARGE; i++) catchOne(p, WED_DAY, seq(0.01, 0.5, 0.5, 0.3));
  assert.strictEqual(p.boss.ao, D.BOSS_CHARGE);
  assert.ok(!L.startCast(p, 'ao', 0.5, WED_DAY, Math.random, 'ao_sen').cast.boss, 'thủy quái chỉ ở vũng sâu');
  const r = L.startCast(p, 'ao', 0.5, WED_DAY, Math.random, 'ao_dinh');
  assert.ok(r.cast.boss && r.cast.diff === 6);
  L.land(p, r.cast.id, false, WED_DAY + 9000);
  assert.strictEqual(p.boss.ao, D.BOSS_RETRY);
  for (let i = 0; i < D.BOSS_CHARGE - D.BOSS_RETRY; i++) catchOne(p, WED_DAY, seq(0.01, 0.5, 0.5, 0.3));
  const { cast, out } = catchOne(p, WED_DAY, Math.random, 'ao', 'ao_dinh');
  assert.ok(cast.boss);
  assert.strictEqual(out.fish.id, 'boss_ao');
  assert.strictEqual(p.bossWins.ao, 1);
  assert.strictEqual(p.boss.ao, 0);
});

test('nâng cấp tốn xu theo cấp và dừng ở cấp tối đa; phao nhạy làm cá cắn sớm hơn', () => {
  const p = rich();
  const before = p.coins;
  for (let i = 0; i < 5; i++) assert.strictEqual(L.buyUpgrade(p, 'float'), null);
  assert.ok(L.buyUpgrade(p, 'float'));
  assert.strictEqual(before - p.coins, D.UPGRADES.float.cost.reduce((a, b) => a + b, 0));
  const slow = L.startCast(L.newPlayer('x', 'X', WED_DAY), 'ao', 0.5, WED_DAY, seq(0.5));
  const fast = L.startCast(p, 'ao', 0.5, WED_DAY, seq(0.5));
  assert.ok(fast.cast.wait < slow.cast.wait);
});

test('trang trí: mua thì mặc luôn, bấm lại thú cưng thì cất đi, không đủ xu thì báo lỗi', () => {
  const p = L.newPlayer('c', 'C', WED_DAY);
  assert.ok(L.cosmetic(p, 'meo'));
  p.coins = 1000;
  assert.strictEqual(L.cosmetic(p, 'meo'), null);
  assert.strictEqual(p.look.pet, 'meo');
  assert.strictEqual(L.cosmetic(p, 'meo'), null);
  assert.strictEqual(p.look.pet, null);
  assert.strictEqual(L.cosmetic(p, 'muluoitrai'), null);
  assert.strictEqual(L.cosmetic(p, 'nonla'), null);
  assert.strictEqual(p.look.hat, 'nonla', 'nón đổi qua lại được, không cất được');
});

test('nhiệm vụ hằng ngày cố định trong ngày, đổi qua ngày mới, xong thì nhận thưởng một lần', () => {
  const p = rich();
  const a = JSON.stringify(L.rollDaily(p, WED_DAY).quests.map((q) => q.text));
  assert.strictEqual(JSON.stringify(L.rollDaily(p, WED_DAY + 3600000).quests.map((q) => q.text)), a);
  assert.strictEqual(L.rollDaily(p, WED_DAY).quests.length, 3);
  const q = p.daily.quests[0];
  assert.ok(L.claimQuest(p, 0, WED_DAY), 'chưa xong thì không nhận được');
  q.prog = q.n;
  const c = p.coins;
  assert.strictEqual(L.claimQuest(p, 0, WED_DAY), null);
  assert.strictEqual(p.coins, c + q.reward);
  assert.ok(L.claimQuest(p, 0, WED_DAY));
  L.rollDaily(p, WED_DAY + 86400000);
  assert.ok(p.daily.quests.every((x) => !x.claimed));
});

test('Giờ Vàng nhân đôi điểm, Cá của ngày giống nhau với mọi người', () => {
  const noon = Date.UTC(2026, 11, 16, 5, 30); // 12h30 giờ VN
  assert.strictEqual(L.events(noon).golden, true);
  assert.strictEqual(L.events(WED_DAY).golden, false);
  assert.strictEqual(L.events(WED_DAY).featured, L.events(WED_DAY + 3600000).featured);
  assert.strictEqual(L.events(Date.UTC(2026, 11, 19, 3)).weekend, true);
  const p = L.newPlayer('g', 'G', noon);
  const { out } = catchOne(p, noon);
  assert.ok(out.fish.mult >= 2);
});

test('người chơi lưu từ bản cũ được bổ sung các trường mới', () => {
  const old = { ...L.newPlayer('o', 'Cũ', WED_DAY) };
  for (const k of ['bait', 'baits', 'up', 'boss', 'bossWins', 'owned', 'look', 'daily']) delete old[k];
  L.upgrade(old);
  assert.strictEqual(old.bait, 'giun');
  assert.ok(old.owned.includes('nonla'));
  assert.ok(catchOne(old).out.fish);
});

test('mỗi vũng nước có bộ cá riêng, cá nào cũng có vũng để câu', () => {
  for (const pl of D.PLACE_ORDER) {
    const spots = D.SPOTS[pl];
    assert.strictEqual(spots.length, 3, pl);
    for (const sp of spots) {
      assert.ok(sp.fish.length >= 3, sp.id);
      for (const id of sp.fish) assert.strictEqual(D.FISH[id].place, pl, id);
    }
  }
  for (const [id, f] of Object.entries(D.FISH)) {
    if (f.place === '*' || f.boss) continue;
    assert.ok(D.SPOTS[f.place].some((sp) => sp.fish.includes(id)), `${id} không có vũng nào`);
  }
  const seen = new Set();
  for (let i = 0; i < 500; i++) seen.add(L.rollFish('ao', 1, 'tre', WED_NIGHT, seq(i / 500), 'giun', 'ao_ruong'));
  for (const id of seen) assert.ok(D.FISH[id].place === '*' || D.SPOTS.ao[1].fish.includes(id), id);
  assert.ok(!seen.has('koi'));
});

test('giỏ đầy thì không quăng được, bán ở chợ thì có xu; xe to chở được nhiều hơn', () => {
  const p = L.newPlayer('b', 'Giỏ', WED_DAY);
  for (let i = 0; i < L.bagSize(p); i++) p.bag.push({ f: 'ro', kg: 0.2, pts: 5 });
  assert.ok(L.startCast(p, 'ao', 0.5, WED_DAY, Math.random).error);
  assert.strictEqual(L.sell(p, 0).coins, 5);
  assert.ok(!L.startCast(p, 'ao', 0.5, WED_DAY, Math.random).error);
  p.cast = null;
  assert.ok(L.vehicle(p, 'bagac'), 'chưa đủ xu');
  p.coins = 5000;
  assert.strictEqual(L.vehicle(p, 'bagac'), null);
  assert.ok(L.bagSize(p) > D.VEHICLES.dibo.bag);
  for (let i = 0; i < 20; i++) p.bag.push({ f: 'ro', kg: 0.2, pts: 5 });
  assert.ok(L.vehicle(p, 'dibo'), 'không đổi sang xe giỏ nhỏ khi đang chở nhiều cá');
  assert.ok(L.sell(p, 99).error);
});
