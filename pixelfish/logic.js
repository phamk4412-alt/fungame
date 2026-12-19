// Luật game Câu Cá Pixel. Máy chủ quyết định cá nào cắn câu và ghi điểm;
// điện thoại chỉ lo phần quăng cần và kéo cá.
const D = require('./data');

const DAY_MS = 86400000;

/** Giờ Việt Nam (0 đến 23) tại thời điểm now. */
function vnHour(now) {
  return Math.floor((now + D.TZ_OFFSET_MS) / 3600000) % 24;
}

/** Đêm là từ 18h đến trước 6h sáng giờ Việt Nam. */
function isNight(now) {
  const h = vnHour(now);
  return h >= 18 || h < 6;
}

/** Ngày thứ Hai đầu tuần (giờ Việt Nam) dạng "YYYY-MM-DD", dùng làm mã tuần thi đấu. */
function weekKey(now) {
  const day = Math.floor((now + D.TZ_OFFSET_MS) / DAY_MS);
  const monday = day - ((day + 3) % 7); // 1/1/1970 là thứ Năm
  return new Date(monday * DAY_MS).toISOString().slice(0, 10);
}

/** Thời điểm (ms) tuần hiện tại kết thúc, tức 0h thứ Hai tuần sau giờ Việt Nam. */
function weekEnd(now) {
  const day = Math.floor((now + D.TZ_OFFSET_MS) / DAY_MS);
  const monday = day - ((day + 3) % 7);
  return (monday + 7) * DAY_MS - D.TZ_OFFSET_MS;
}

/** Người chơi mới, chưa có cá nào. */
function newPlayer(id, name, now) {
  return {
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
}

/** Sang tuần mới thì cất điểm tuần cũ vào prevWeek và bắt đầu lại từ 0. */
function rollWeek(p, now) {
  const key = weekKey(now);
  if (p.week.key === key) return;
  p.prevWeek = p.week.score > 0 ? { ...p.week } : p.prevWeek;
  p.week = { key, score: 0, n: 0, big: null };
}

function timeOk(f, now) {
  if (f.time === 'any') return true;
  return f.time === (isNight(now) ? 'night' : 'day');
}

/**
 * Bốc một loài cá cho lần quăng: theo địa điểm, giờ, độ xa của phao và độ may của cần.
 * rng là hàm trả số ngẫu nhiên [0, 1) để test được.
 */
function rollFish(place, dist, rodId, now, rng) {
  const rod = D.RODS[rodId] || D.RODS.tre;
  const pool = [];
  for (const [id, f] of Object.entries(D.FISH)) {
    if (f.place !== place && f.place !== '*') continue;
    if (!timeOk(f, now)) continue;
    let w = f.rarity < 0 ? D.JUNK_WEIGHT : D.RARITY[f.rarity].weight;
    if (f.rarity >= 2) w *= rod.luck;
    if (dist < f.far) w *= 0.15; // cá quý ở xa, quăng gần thì hiếm khi gặp
    if (f.rarity < 0 && dist > 0.6) w *= 0.5; // dép hay trôi gần bờ
    pool.push([id, w]);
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

/** Quăng cần: máy chủ chọn sẵn cá và thời gian cá cắn, trả về cho điện thoại độ khó để chơi phần kéo. */
function startCast(p, place, dist, now, rng) {
  if (!D.PLACES[place]) return { error: 'Không có địa điểm này.' };
  if (!p.places.includes(place)) return { error: 'Bạn chưa mở khóa địa điểm này.' };
  const d = Math.max(0, Math.min(1, Number(dist) || 0));
  const fid = rollFish(place, d, p.rod, now, rng);
  const f = D.FISH[fid];
  const wait = Math.round(D.BITE_MIN_MS + (D.BITE_MAX_MS - D.BITE_MIN_MS) * rng());
  const id = Math.floor(rng() * 1e9).toString(36) + now.toString(36);
  p.place = place;
  p.cast = { id, f: fid, kg: rollWeight(f, rng), at: now, wait };
  return { cast: { id, wait, diff: f.diff, rarity: f.rarity } };
}

/** Kết thúc lần câu: ok là kéo được cá lên. Trả về con cá và điểm, hoặc báo cá đã thoát. */
function land(p, castId, ok, now) {
  const c = p.cast;
  if (!c || c.id !== castId) return { error: 'Lần quăng này không còn nữa.' };
  p.cast = null;
  if (now - c.at > D.CAST_TTL_MS) return { escaped: true };
  if (!ok) return { escaped: true };
  if (now - c.at < c.wait) return { error: 'Cá chưa cắn câu mà!' };
  const f = D.FISH[c.f];
  const pts = pointsFor(f, c.kg);
  rollWeek(p, now);
  const prev = p.dex[c.f];
  const isNew = !prev;
  const record = !!prev && c.kg > prev.best;
  p.dex[c.f] = { n: (prev ? prev.n : 0) + 1, best: Math.max(prev ? prev.best : 0, c.kg) };
  p.caught += 1;
  p.coins += pts;
  p.week.score += pts;
  p.week.n += 1;
  if (f.rarity >= 0 && (!p.week.big || pts > p.week.big.pts)) p.week.big = { f: c.f, kg: c.kg, pts };
  return { fish: { id: c.f, kg: c.kg, pts, isNew, record } };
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
      rows.push({ name: p.name, score: w.score, n: w.n, me: p.id === meId });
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
  vnHour, isNight, weekKey, weekEnd, newPlayer, rollWeek, rollFish, rollWeight, pointsFor,
  startCast, land, buyRod, unlockPlace, board,
};
