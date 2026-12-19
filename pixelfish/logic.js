// Luật game Câu Cá Pixel. Máy chủ quyết định cá nào cắn câu và ghi điểm;
// điện thoại chỉ lo phần quăng cần và kéo cá.
const D = require('./data');

const DAY_MS = 86400000;

/** Giờ Việt Nam (0 đến 23) tại thời điểm now. */
function vnHour(now) {
  return Math.floor((now + D.TZ_OFFSET_MS) / 3600000) % 24;
}

/** Số thứ tự ngày theo giờ Việt Nam. */
function vnDay(now) {
  return Math.floor((now + D.TZ_OFFSET_MS) / DAY_MS);
}

/** Đêm là từ 18h đến trước 6h sáng giờ Việt Nam. */
function isNight(now) {
  const h = vnHour(now);
  return h >= 18 || h < 6;
}

/** Ngày thứ Hai đầu tuần (giờ Việt Nam) dạng "YYYY-MM-DD", dùng làm mã tuần thi đấu. */
function weekKey(now) {
  const day = vnDay(now);
  const monday = day - ((day + 3) % 7); // 1/1/1970 là thứ Năm
  return new Date(monday * DAY_MS).toISOString().slice(0, 10);
}

/** Thời điểm (ms) tuần hiện tại kết thúc, tức 0h thứ Hai tuần sau giờ Việt Nam. */
function weekEnd(now) {
  const day = vnDay(now);
  const monday = day - ((day + 3) % 7);
  return (monday + 7) * DAY_MS - D.TZ_OFFSET_MS;
}

/** Số giả ngẫu nhiên [0, 1) cố định theo chuỗi, để mọi người thấy cùng Cá của ngày. */
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Sự kiện đang diễn ra: Giờ Vàng, Cá của ngày, Lễ hội cuối tuần. */
function events(now) {
  const day = vnDay(now);
  const h = vnHour(now);
  const pool = Object.keys(D.FISH).filter((id) => D.FISH[id].rarity >= 0 && D.FISH[id].rarity <= 2);
  const featured = pool[Math.floor(seeded('ngay' + day)() * pool.length)];
  const dow = (day + 3) % 7; // 0 = thứ Hai
  return {
    golden: D.EVENTS.goldenHours.includes(h),
    goldenHours: D.EVENTS.goldenHours,
    featured,
    weekend: dow >= 5,
  };
}

/** Người chơi mới, chưa có cá nào. */
function newPlayer(id, name, now) {
  const p = {
    id,
    name,
    created: now,
    coins: 0,
    rod: 'tre',
    rods: ['tre'],
    places: ['ao'],
    place: 'ao',
    dex: {}, // loài -> { n: số con, best: kg nặng nhất }
    caught: 0,
    week: { key: weekKey(now), score: 0, n: 0, big: null },
    prevWeek: null,
    cast: null,
  };
  upgrade(p);
  return p;
}

/** Bổ sung các trường mới cho người chơi tạo từ bản cũ. */
function upgrade(p) {
  if (!p.bait) p.bait = 'giun';
  if (!p.baits) p.baits = { tom: 5 };
  if (!p.up) p.up = { reel: 0, line: 0, float: 0 };
  if (!p.boss) p.boss = {}; // chỗ câu -> số con đã câu để gọi thủy quái
  if (!p.bossWins) p.bossWins = {};
  if (!p.owned) p.owned = Object.keys(D.COSMETICS).filter((k) => D.COSMETICS[k].price === 0);
  if (!p.look) p.look = { ...D.DEFAULT_LOOK };
  if (!p.daily) p.daily = null;
  if (!p.vehicle) p.vehicle = 'dibo';
  if (!p.vehicles) p.vehicles = ['dibo'];
  if (!p.bag) p.bag = []; // cá câu được chờ mang ra chợ bán: { f, kg, pts }
  return p;
}

/** Sang tuần mới thì cất điểm tuần cũ vào prevWeek và bắt đầu lại từ 0. */
function rollWeek(p, now) {
  const key = weekKey(now);
  if (p.week.key === key) return;
  p.prevWeek = p.week.score > 0 ? { ...p.week } : p.prevWeek;
  p.week = { key, score: 0, n: 0, big: null };
}

/** 3 nhiệm vụ của ngày hôm nay, mỗi người một bộ khác nhau nhưng cố định trong ngày. */
function rollDaily(p, now) {
  const key = vnDay(now);
  if (p.daily && p.daily.key === key) return p.daily;
  const rng = seeded(p.id + ':' + key);
  const pool = D.QUESTS.map((q, i) => i);
  const quests = [];
  while (quests.length < 3) {
    const i = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const q = { ...D.QUESTS[i], prog: 0, claimed: false };
    if (q.t === 'place') q.place = p.places[Math.floor(rng() * p.places.length)];
    if (q.t === 'heavy') q.kg = [2, 5, 10][Math.floor(rng() * 3)];
    q.text = q.text.replace('{n}', q.n).replace('{kg}', q.kg).replace('{place}', q.place ? D.PLACES[q.place].name : '');
    quests.push(q);
  }
  p.daily = { key, quests };
  return p.daily;
}

/** Ghi tiến độ nhiệm vụ sau mỗi con câu được. */
function questProgress(p, fid, kg, isNew, now) {
  const f = D.FISH[fid];
  const ev = events(now);
  for (const q of rollDaily(p, now).quests) {
    if (q.claimed || q.prog >= q.n) continue;
    let hit = false;
    if (q.t === 'catch') hit = f.rarity >= 0;
    else if (q.t === 'place') hit = f.rarity >= 0 && f.place === q.place;
    else if (q.t === 'rare') hit = f.rarity >= 1;
    else if (q.t === 'heavy') hit = f.rarity >= 0 && kg >= q.kg;
    else if (q.t === 'junk') hit = f.rarity < 0;
    else if (q.t === 'new') hit = isNew && f.rarity >= 0;
    else if (q.t === 'featured') hit = fid === ev.featured;
    if (hit) q.prog += 1;
  }
}

/** Nhận thưởng nhiệm vụ thứ i. Trả về chuỗi lỗi hoặc null. */
function claimQuest(p, i, now) {
  const q = rollDaily(p, now).quests[i];
  if (!q) return 'Không có nhiệm vụ này.';
  if (q.claimed) return 'Bạn đã nhận thưởng rồi.';
  if (q.prog < q.n) return 'Nhiệm vụ chưa xong.';
  q.claimed = true;
  p.coins += q.reward;
  return null;
}

function timeOk(f, now) {
  if (f.time === 'any') return true;
  return f.time === (isNight(now) ? 'night' : 'day');
}

/**
 * Bốc một loài cá cho lần quăng: theo địa điểm, giờ, độ xa của phao, độ may của cần và mồi.
 * rng là hàm trả số ngẫu nhiên [0, 1) để test được.
 */
function rollFish(place, dist, rodId, now, rng, baitId = 'giun', spotId = null) {
  const spot = spotId && (D.SPOTS[place] || []).find((s) => s.id === spotId);
  const rod = D.RODS[rodId] || D.RODS.tre;
  const bait = D.BAITS[baitId] || D.BAITS.giun;
  const weekend = events(now).weekend;
  const pool = [];
  for (const [id, f] of Object.entries(D.FISH)) {
    if (f.boss) continue;
    if (f.place !== place && f.place !== '*') continue;
    if (spot && f.place !== '*' && !spot.fish.includes(id)) continue;
    if (!timeOk(f, now)) continue;
    let w;
    if (f.rarity < 0) {
      w = D.JUNK_WEIGHT * (f.jw || 1) / 7 * bait.junk;
      if (dist > 0.6 && id !== 'chai') w *= 0.5; // rác hay trôi gần bờ
      if (id === 'chai' && dist < f.far) w = 0;
    } else {
      w = D.RARITY[f.rarity].weight * bait.mult[f.rarity];
      if (f.rarity >= 2) w *= rod.luck * (weekend ? D.EVENTS.weekendRare : 1);
      if (dist < f.far) w *= 0.15; // cá quý ở xa, quăng gần thì hiếm khi gặp
    }
    if (w > 0) pool.push([id, w]);
  }
  let r = rng() * pool.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of pool) {
    r -= w;
    if (r < 0) return id;
  }
  return pool[pool.length - 1][0];
}

/** Cân nặng ngẫu nhiên, con nhỏ nhiều hơn con to. */
function rollWeight(f, rng) {
  const [a, b] = f.w;
  const kg = a + (b - a) * Math.pow(rng(), 1.7);
  return Math.round(kg * 100) / 100;
}

/** Điểm (cũng là số xu) cho một con: con càng nặng so với loài càng nhiều điểm. */
function pointsFor(f, kg) {
  const [a, b] = f.w;
  const t = b > a ? (kg - a) / (b - a) : 0.5;
  return Math.max(1, Math.round(f.value * (0.6 + 0.8 * t)));
}

/** Vũng nước có id cho trước ở một bản đồ, mặc định vũng đầu tiên. */
function spotOf(place, spotId) {
  const list = D.SPOTS[place] || [];
  return list.find((s) => s.id === spotId) || null;
}

/** Vũng sâu nhất của bản đồ, nơi thủy quái ẩn mình. */
function bossSpot(place) {
  const list = D.SPOTS[place] || [];
  return list.length ? list[list.length - 1].id : null;
}

/** Sức chứa giỏ cá theo xe đang đi. */
function bagSize(p) {
  return (D.VEHICLES[p.vehicle] || D.VEHICLES.dibo).bag;
}

/** Thủy quái của một chỗ câu. */
function bossOf(place) {
  return Object.keys(D.FISH).find((id) => D.FISH[id].boss && D.FISH[id].place === place);
}

/** Quăng cần: máy chủ chọn sẵn cá và thời gian cá cắn, trả về cho điện thoại độ khó để chơi phần kéo. */
function startCast(p, place, dist, now, rng, spotId) {
  upgrade(p);
  if (!D.PLACES[place]) return { error: 'Không có địa điểm này.' };
  if (!p.places.includes(place)) return { error: 'Bạn chưa mở khóa địa điểm này.' };
  const spot = spotOf(place, spotId) || D.SPOTS[place][0];
  if (p.bag.length >= bagSize(p)) return { error: 'Giỏ cá đầy rồi! Về Chợ Cá ở sảnh chính bán bớt đã.' };
  const d = Math.max(0, Math.min(1, Number(dist) || 0));
  let bait = D.BAITS[p.bait] && (p.bait === 'giun' || p.baits[p.bait] > 0) ? p.bait : 'giun';
  const boss = (p.boss[place] || 0) >= D.BOSS_CHARGE && spot.id === bossSpot(place) ? bossOf(place) : null;
  const fid = boss || rollFish(place, d, p.rod, now, rng, bait, spot.id);
  if (bait !== 'giun' && !boss) {
    p.baits[bait] -= 1;
    if (p.baits[bait] <= 0) p.bait = 'giun';
  } else if (boss) bait = 'giun';
  const f = D.FISH[fid];
  const speed = 1 - D.UPGRADES.float.per * p.up.float;
  const wait = Math.round((D.BITE_MIN_MS + (D.BITE_MAX_MS - D.BITE_MIN_MS) * rng()) * speed);
  const id = Math.floor(rng() * 1e9).toString(36) + now.toString(36);
  p.place = place;
  p.spot = spot.id;
  p.cast = { id, f: fid, kg: rollWeight(f, rng), at: now, wait };
  return { cast: { id, wait, diff: f.diff, rarity: f.rarity, boss: !!boss, bossName: boss ? f.name : undefined } };
}

/** Kết thúc lần câu: ok là kéo được cá lên. Trả về con cá và điểm, hoặc báo cá đã thoát. */
function land(p, castId, ok, now) {
  upgrade(p);
  const c = p.cast;
  if (!c || c.id !== castId) return { error: 'Lần quăng này không còn nữa.' };
  const f = D.FISH[c.f];
  p.cast = null;
  const lost = () => {
    if (f.boss) p.boss[f.place] = D.BOSS_RETRY;
    return { escaped: true };
  };
  if (now - c.at > D.CAST_TTL_MS || !ok) return lost();
  if (now - c.at < c.wait) return { error: 'Cá chưa cắn câu mà!' };
  const ev = events(now);
  let mult = 1;
  if (ev.golden) mult *= D.EVENTS.goldenMult;
  if (c.f === ev.featured) mult *= D.EVENTS.featuredMult;
  const pts = Math.round(pointsFor(f, c.kg) * mult);
  rollWeek(p, now);
  const prev = p.dex[c.f];
  const isNew = !prev;
  const record = !!prev && c.kg > prev.best;
  p.dex[c.f] = { n: (prev ? prev.n : 0) + 1, best: Math.max(prev ? prev.best : 0, c.kg) };
  p.caught += 1;
  p.bag.push({ f: c.f, kg: c.kg, pts });
  p.week.score += pts;
  p.week.n += 1;
  if (f.rarity >= 0 && (!p.week.big || pts > p.week.big.pts)) p.week.big = { f: c.f, kg: c.kg, pts };
  if (f.boss) {
    p.boss[f.place] = 0;
    p.bossWins[f.place] = (p.bossWins[f.place] || 0) + 1;
  } else if (f.rarity >= 0) {
    p.boss[f.place] = Math.min(D.BOSS_CHARGE, (p.boss[f.place] || 0) + 1);
  }
  questProgress(p, c.f, c.kg, isNew, now);
  return { fish: { id: c.f, kg: c.kg, pts, isNew, record, mult } };
}

/** Bán cá ở chợ: index là vị trí trong giỏ, hoặc 'all' để bán hết. Trả về { coins } hoặc { error }. */
function sell(p, index) {
  upgrade(p);
  if (!p.bag.length) return { error: 'Giỏ cá đang trống.' };
  let sold;
  if (index === 'all') {
    sold = p.bag;
    p.bag = [];
  } else {
    const i = Number(index);
    if (!Number.isInteger(i) || !p.bag[i]) return { error: 'Không có con cá này trong giỏ.' };
    sold = p.bag.splice(i, 1);
  }
  const coins = sold.reduce((s, x) => s + x.pts, 0);
  p.coins += coins;
  return { coins, n: sold.length };
}

/** Mua xe mới hoặc đổi sang xe đã có. Đổi sang xe giỏ nhỏ hơn số cá đang chở thì không được. */
function vehicle(p, id) {
  upgrade(p);
  const v = D.VEHICLES[id];
  if (!v) return 'Không có xe này.';
  if (p.bag.length > v.bag) return 'Giỏ của xe này không chở hết số cá bạn đang có.';
  if (!p.vehicles.includes(id)) {
    if (p.coins < v.price) return 'Bạn chưa đủ xu.';
    p.coins -= v.price;
    p.vehicles.push(id);
  }
  p.vehicle = id;
  return null;
}

/** Mua cần mới, hoặc đổi sang cần đã có. Trả về chuỗi lỗi hoặc null. */
function buyRod(p, id) {
  const rod = D.RODS[id];
  if (!rod) return 'Không có cần này.';
  if (!p.rods.includes(id)) {
    if (p.coins < rod.price) return 'Bạn chưa đủ xu.';
    p.coins -= rod.price;
    p.rods.push(id);
  }
  p.rod = id;
  return null;
}

/** Mua một gói mồi (buy) hoặc chọn mồi đang dùng. Trả về chuỗi lỗi hoặc null. */
function bait(p, id, buy) {
  upgrade(p);
  const b = D.BAITS[id];
  if (!b) return 'Không có mồi này.';
  if (buy && b.price > 0) {
    if (p.coins < b.price) return 'Bạn chưa đủ xu.';
    p.coins -= b.price;
    p.baits[id] = (p.baits[id] || 0) + b.pack;
  }
  if (id !== 'giun' && !(p.baits[id] > 0)) return 'Bạn hết mồi này rồi.';
  p.bait = id;
  return null;
}

/** Nâng cấp máy câu, dây hoặc phao lên một cấp. Trả về chuỗi lỗi hoặc null. */
function buyUpgrade(p, id) {
  upgrade(p);
  const u = D.UPGRADES[id];
  if (!u) return 'Không có nâng cấp này.';
  const lv = p.up[id] || 0;
  if (lv >= u.cost.length) return 'Đã nâng tối đa.';
  if (p.coins < u.cost[lv]) return 'Bạn chưa đủ xu.';
  p.coins -= u.cost[lv];
  p.up[id] = lv + 1;
  return null;
}

/** Mua hoặc mặc/đặt một món trang trí. Bấm lại món thú cưng, đèn, đồ trang trí đang dùng thì cất đi. */
function cosmetic(p, id) {
  upgrade(p);
  const c = D.COSMETICS[id];
  if (!c) return 'Không có món này.';
  if (!p.owned.includes(id)) {
    if (p.coins < c.price) return 'Bạn chưa đủ xu.';
    p.coins -= c.price;
    p.owned.push(id);
    p.look[c.slot] = id;
    return null;
  }
  if (p.look[c.slot] === id && ['pet', 'light', 'deco'].includes(c.slot)) p.look[c.slot] = null;
  else p.look[c.slot] = id;
  return null;
}

/** Mở khóa địa điểm mới bằng xu. Trả về chuỗi lỗi hoặc null. */
function unlockPlace(p, id) {
  const pl = D.PLACES[id];
  if (!pl) return 'Không có địa điểm này.';
  if (p.places.includes(id)) return null;
  if (p.coins < pl.price) return 'Bạn chưa đủ xu.';
  p.coins -= pl.price;
  p.places.push(id);
  p.place = id;
  return null;
}

/** Điểm tuần của người chơi cho mã tuần key (0 nếu tuần đó không câu). */
function scoreIn(p, key) {
  if (p.week && p.week.key === key) return p.week;
  if (p.prevWeek && p.prevWeek.key === key) return p.prevWeek;
  return null;
}

/** Bảng xếp hạng tuần này, nhà vô địch tuần trước và con cá to nhất tuần. */
function board(players, meId, now) {
  const key = weekKey(now);
  const prevKey = weekKey(now - 7 * DAY_MS);
  const rows = [];
  let big = null;
  let champ = null;
  for (const p of players) {
    const w = scoreIn(p, key);
    if (w && w.score > 0) {
      const bosses = Object.values(p.bossWins || {}).reduce((a, b) => a + b, 0);
      rows.push({ name: p.name, score: w.score, n: w.n, bosses, me: p.id === meId });
      if (w.big && (!big || w.big.pts > big.pts)) big = { name: p.name, ...w.big };
    }
    const pw = scoreIn(p, prevKey);
    if (pw && pw.score > 0 && (!champ || pw.score > champ.score)) champ = { name: p.name, score: pw.score };
  }
  rows.sort((a, b) => b.score - a.score || b.n - a.n);
  rows.forEach((r, i) => { r.rank = i + 1; });
  const mine = rows.find((r) => r.me) || null;
  const top = rows.slice(0, 20);
  if (mine && mine.rank > 20) top.push(mine);
  return { week: key, ends: weekEnd(now), rows: top, total: rows.length, big, champ };
}

module.exports = {
  vnHour, vnDay, isNight, weekKey, weekEnd, events, newPlayer, upgrade, rollWeek, rollDaily, claimQuest,
  rollFish, rollWeight, pointsFor, bossOf, bossSpot, bagSize, sell, vehicle, startCast, land, buyRod, bait, buyUpgrade, cosmetic, unlockPlace, board,
};
