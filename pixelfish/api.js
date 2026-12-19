// API JSON cho game Câu Cá Pixel (bản cho điện thoại), gắn vào server HTTP ở /api/caucapixel/
const crypto = require('crypto');
const path = require('path');
const D = require('./data');
const L = require('./logic');
const { createStore } = require('../store');

const PREFIX = '/api/caucapixel/';
const store = createStore('pixelfish_players', process.env.PIXELFISH_DATA_FILE || path.join(__dirname, '..', 'data', 'pixelfish.json'));
const players = new Map();
const feed = []; // các mẻ cá hiếm mới nhất của cả team
let feedSeq = 0;
let ready = null;

/** Tải người chơi đã lưu (một lần). */
function init() {
  if (!ready) {
    ready = store.load().then((list) => {
      for (const p of list) players.set(p.id, p);
      console.log(`🐟 Câu Cá Pixel: ${players.size} người chơi, lưu bằng ${store.kind}`);
    }).catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

function persist(p) {
  store.save(p).catch((e) => console.error('Lưu người câu pixel lỗi:', e.message));
}

const hashPin = (pin, salt) => crypto.scryptSync(pin, salt, 32).toString('hex');
const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

function issueToken(p) {
  const token = crypto.randomBytes(24).toString('hex');
  p.auth.tokens = [hashToken(token), ...p.auth.tokens].slice(0, 5);
  return token;
}

function authed(req) {
  const m = /^Bearer (\w+)$/.exec(req.headers.authorization || '');
  if (!m) return null;
  const h = hashToken(m[1]);
  for (const p of players.values()) if (p.auth.tokens.includes(h)) return p;
  return null;
}

const cleanName = (n) => String(n || '').replace(/[<>&"'\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);

function view(p, now) {
  L.upgrade(p);
  L.rollWeek(p, now);
  return {
    now,
    name: p.name,
    coins: p.coins,
    rod: p.rod,
    rods: p.rods,
    places: p.places,
    place: p.place,
    dex: p.dex,
    caught: p.caught,
    week: p.week,
    night: L.isNight(now),
    hour: L.vnHour(now),
    bait: p.bait,
    baits: p.baits,
    up: p.up,
    boss: p.boss,
    bossWins: p.bossWins,
    owned: p.owned,
    look: p.look,
    daily: L.rollDaily(p, now),
    events: L.events(now),
    spot: p.spot || null,
    vehicle: p.vehicle,
    vehicles: p.vehicles,
    bag: p.bag,
    bagSize: L.bagSize(p),
  };
}

const CATALOG = {
  rarity: D.RARITY,
  places: D.PLACE_ORDER.map((id) => ({ id, ...D.PLACES[id] })),
  rods: D.ROD_ORDER.map((id) => ({ id, ...D.RODS[id] })),
  baits: D.BAIT_ORDER.map((id) => ({ id, ...D.BAITS[id] })),
  upgrades: D.UPGRADE_ORDER.map((id) => ({ id, ...D.UPGRADES[id] })),
  cosmetics: Object.entries(D.COSMETICS).map(([id, c]) => ({ id, ...c })),
  bossCharge: D.BOSS_CHARGE,
  spots: D.SPOTS,
  vehicles: D.VEHICLE_ORDER.map((id) => ({ id, ...D.VEHICLES[id] })),
  events: D.EVENTS,
  fish: D.FISH,
};

const routes = {
  'GET catalog': () => [200, CATALOG],

  // Vào game: tên chưa có thì tạo mới, có rồi thì phải đúng mã PIN
  'POST join': (body, now) => {
    const name = cleanName(body.name);
    const pin = String(body.pin || '');
    if (name.length < 2) return [400, { error: 'Tên phải có ít nhất 2 ký tự.' }];
    if (!/^\d{4,8}$/.test(pin)) return [400, { error: 'Mã PIN gồm 4 đến 8 chữ số.' }];
    let p = null;
    for (const q of players.values()) if (q.auth.login === name.toLowerCase()) p = q;
    if (p) {
      if (hashPin(pin, p.auth.salt) !== p.auth.hash) return [401, { error: 'Tên này đã có người dùng, hoặc bạn nhập sai mã PIN.' }];
    } else {
      p = L.newPlayer(crypto.randomUUID(), name, now);
      const salt = crypto.randomBytes(16).toString('hex');
      p.auth = { login: name.toLowerCase(), salt, hash: hashPin(pin, salt), tokens: [] };
      players.set(p.id, p);
    }
    const token = issueToken(p);
    persist(p);
    return [200, { token, state: view(p, now) }];
  },

  'GET me': (body, now, p) => [200, { state: view(p, now) }],

  'POST cast': (body, now, p) => {
    const r = L.startCast(p, String(body.place || p.place), body.dist, now, Math.random, String(body.spot || ''));
    if (r.error) return [400, { error: r.error }];
    return [200, { ...r, state: view(p, now) }];
  },

  'POST land': (body, now, p) => {
    const r = L.land(p, String(body.castId || ''), !!body.ok, now);
    if (r.error) return [400, { error: r.error }];
    if (r.fish) {
      const f = D.FISH[r.fish.id];
      if (f.rarity >= 2 || (r.fish.isNew && f.rarity >= 1)) {
        feed.push({ seq: ++feedSeq, name: p.name, f: r.fish.id, kg: r.fish.kg, at: now });
        if (feed.length > 30) feed.shift();
      }
      persist(p);
    }
    return [200, { ...r, state: view(p, now) }];
  },

  'POST rod': (body, now, p) => {
    const err = L.buyRod(p, String(body.id || ''));
    if (err) return [400, { error: err }];
    persist(p);
    return [200, { state: view(p, now) }];
  },

  'POST place': (body, now, p) => {
    const err = L.unlockPlace(p, String(body.id || ''));
    if (err) return [400, { error: err }];
    p.place = String(body.id);
    persist(p);
    return [200, { state: view(p, now) }];
  },

  'POST sell': (body, now, p) => {
    const r = L.sell(p, body.all ? 'all' : body.index);
    if (r.error) return [400, { error: r.error }];
    persist(p);
    return [200, { ...r, state: view(p, now) }];
  },

  'POST vehicle': (body, now, p) => {
    const err = L.vehicle(p, String(body.id || ''));
    if (err) return [400, { error: err }];
    persist(p);
    return [200, { state: view(p, now) }];
  },

  'POST bait': (body, now, p) => {
    const err = L.bait(p, String(body.id || ''), !!body.buy);
    if (err) return [400, { error: err }];
    persist(p);
    return [200, { state: view(p, now) }];
  },

  'POST upgrade': (body, now, p) => {
    const err = L.buyUpgrade(p, String(body.id || ''));
    if (err) return [400, { error: err }];
    persist(p);
    return [200, { state: view(p, now) }];
  },

  'POST cosmetic': (body, now, p) => {
    const err = L.cosmetic(p, String(body.id || ''));
    if (err) return [400, { error: err }];
    persist(p);
    return [200, { state: view(p, now) }];
  },

  'POST quest': (body, now, p) => {
    const err = L.claimQuest(p, Number(body.i), now);
    if (err) return [400, { error: err }];
    persist(p);
    return [200, { state: view(p, now) }];
  },

  'GET board': (body, now, p) => [200, L.board(players.values(), p.id, now)],

  // Tin nhanh cả team: ai vừa câu được cá hiếm
  'GET feed': (body, now, p, url) => {
    const since = Number(url.searchParams.get('since')) || 0;
    return [200, { seq: feedSeq, items: since ? feed.filter((x) => x.seq > since && x.name !== p.name) : [] }];
  },
};

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 5000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

const PUBLIC = /^(POST join|GET catalog)$/;

/** Xử lý request nếu thuộc /api/caucapixel/, trả về true khi đã xử lý. */
function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith(PREFIX)) return false;
  // App iOS (Capacitor) chạy ở capacitor://localhost nên cần CORS; đăng nhập dùng token Bearer, không dùng cookie.
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400' };
  const reply = (status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors });
    res.end(JSON.stringify(obj));
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    return true;
  }
  const key = `${req.method} ${url.pathname.slice(PREFIX.length)}`;
  const route = routes[key];
  if (!route) {
    reply(404, { error: 'Không có API này.' });
    return true;
  }
  Promise.all([init(), req.method === 'POST' ? readBody(req) : {}])
    .then(([, body]) => {
      const now = Date.now();
      let p = null;
      if (!PUBLIC.test(key)) {
        p = authed(req);
        if (!p) return reply(401, { error: 'Phiên đăng nhập đã hết, hãy vào lại.' });
      }
      const [status, obj] = route(body, now, p, url);
      reply(status, obj);
    })
    .catch((e) => {
      console.error(e);
      reply(500, { error: 'Lỗi máy chủ, thử lại sau.' });
    });
  return true;
}

module.exports = { handle, init };
