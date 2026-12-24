// Mạng cho "Trùng Sinh: 30 Giây": tin nhắn WebSocket có type bắt đầu bằng "ts:".
//   Client gửi: ts:join {room, name, id, color, mem}; ts:start; ts:s {f, x, y, a, m} (~15 lần/giây, m = kiểu đi)
//               ts:atk {a}; ts:open {cid}; ts:take {cid, u}; ts:close; ts:use {slot, tx, ty}; ts:drop {slot, k}; ts:craft {r};
//               ts:ally {target}; ts:betray; ts:board; ts:door (đóng/mở cửa gần nhất)
//   Server gửi: ts:welcome {id, room, host, map}; ts:map {map}; ts:snap {...}; ts:me {...};
//               ts:ev {list}; ts:fix {f, x, y}; ts:error {message}
// Server chạy mô phỏng 20 lần/giây: zombie, người chơi máy, máu, đồ đạc. Người chơi tự đi, server kiểm tra.
'use strict';
const crypto = require('crypto');
const { Game } = require('./sim');

const TICK = 0.05;
// Chỉ dùng khi chạy thử: TS_TIME_SCALE=10 cho thời gian trôi nhanh gấp 10.
const SCALE = Number(process.env.TS_TIME_SCALE) || 1;
const GOD = process.env.TS_GOD === '1'; // chạy thử: người chơi thật không mất máu
const rooms = new Map(); // code -> { code, game, clients: Map<id, ws>, timer, n, ver }

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}
function cleanCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'TOA1';
}
function cleanName(s) {
  return String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Người sống sót';
}
function cleanColor(s) {
  return /^#[0-9a-fA-F]{6}$/.test(String(s)) ? s : '#3fa7ff';
}

/** Một nhịp phòng: chạy mô phỏng, gửi sự kiện, ảnh chụp (10 lần/giây) và túi đồ riêng. */
function tick(room) {
  const g = room.game;
  g.step(TICK * SCALE);
  if (GOD) for (const id of room.clients.keys()) { const s = g.survivors.get(id); if (s && s.alive) { s.hp = 1e4; s.hunger = 100; } }
  room.n++;
  if (g.mapVersion !== room.ver) {
    room.ver = g.mapVersion;
    const map = g.mapInfo();
    for (const ws of room.clients.values()) send(ws, { type: 'ts:map', map });
  }
  if (g.events.length) {
    const list = g.events.splice(0);
    for (const [id, ws] of room.clients) {
      const mine = list.filter((e) => !e.to || e.to === id);
      if (mine.length) send(ws, { type: 'ts:ev', list: mine });
    }
  }
  if (room.n % 2 === 0) {
    const snap = { type: 'ts:snap', ...g.snapshot(), host: hostOf(room) };
    const s = JSON.stringify(snap);
    for (const [id, ws] of room.clients) {
      if (ws.readyState === ws.OPEN) ws.send(s);
      send(ws, { type: 'ts:me', ...g.private(id) });
    }
  }
}
function hostOf(room) {
  return room.clients.keys().next().value || null;
}

/** @param {import('ws').WebSocket} ws */
function handle(ws, msg) {
  if (msg.type === 'ts:join') {
    close(ws);
    const code = cleanCode(msg.room);
    let room = rooms.get(code);
    if (!room) {
      room = { code, game: new Game(), clients: new Map(), n: 0, ver: 0 };
      room.ver = room.game.mapVersion;
      room.timer = setInterval(() => tick(room), TICK * 1000);
      rooms.set(code, room);
    }
    let id = String(msg.id || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40) || crypto.randomUUID();
    if (room.clients.has(id)) id = crypto.randomUUID();
    if (!room.game.addHuman(id, cleanName(msg.name), cleanColor(msg.color), Array.isArray(msg.mem) ? msg.mem.slice(0, 10).map(String) : [])) {
      send(ws, { type: 'ts:error', message: 'Phòng đã đủ người.' });
      return;
    }
    room.clients.set(id, ws);
    ws.ts = { room, id };
    send(ws, { type: 'ts:welcome', id, room: code, host: hostOf(room), map: room.game.mapInfo() });
    return;
  }
  const ctx = ws.ts;
  if (!ctx) return;
  const { room, id } = ctx;
  const g = room.game;
  switch (msg.type) {
    case 'ts:start':
      if (hostOf(room) === id) g.start();
      break;
    case 'ts:s':
      if (!g.setPos(id, msg.f, msg.x, msg.y, msg.a, msg.m)) {
        const s = g.survivors.get(id);
        if (s && s.alive && !s.boarded && g.phase !== 'lobby') send(ws, { type: 'ts:fix', f: s.f, x: s.x, y: s.y });
      }
      break;
    case 'ts:atk':
      g.attack(id, msg.a);
      break;
    case 'ts:open':
    case 'ts:loot':
      g.open(id, typeof msg.cid === 'string' ? msg.cid.slice(0, 40) : Number.isInteger(msg.cid) ? msg.cid : null);
      break;
    case 'ts:take':
      g.take(id, typeof msg.cid === 'string' ? msg.cid.slice(0, 40) : Number(msg.cid), Number(msg.u));
      break;
    case 'ts:close':
      g.closeBox(id);
      break;
    case 'ts:use':
      g.use(id, Number(msg.slot) | 0, Number(msg.tx), Number(msg.ty));
      break;
    case 'ts:drop':
      g.drop(id, Number(msg.slot), String(msg.k || ''));
      break;
    case 'ts:door':
      g.toggleDoor(id);
      break;
    case 'ts:craft':
      g.craft(id, String(msg.r || ''));
      break;
    case 'ts:ally':
      g.ally(id, String(msg.target || '').slice(0, 40));
      break;
    case 'ts:betray':
      g.betray(id);
      break;
    case 'ts:board':
      g.board(id);
      break;
    default:
  }
}

function close(ws) {
  const ctx = ws.ts;
  if (!ctx) return;
  ws.ts = null;
  const { room, id } = ctx;
  if (room.clients.get(id) !== ws) return;
  room.clients.delete(id);
  room.game.removeHuman(id);
  if (!room.clients.size) {
    clearInterval(room.timer);
    rooms.delete(room.code);
  }
}

module.exports = { handle, close, rooms, tick };
