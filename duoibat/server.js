// Mạng cho "Đuổi Bắt": tin nhắn WebSocket có type bắt đầu bằng "db:".
//   Client gửi: db:join {room, name, id, color}; db:start; db:bots {on}; db:s {x,y,z,a,p,c,q} (20 lần/giây, q = số thứ tự lần dời chỗ);
//               db:swing {a, t}; db:locker {mode}; db:use {i, a}; db:chat {text}; db:leave; db:ping {c}
//   Server gửi: db:welcome {id, room}; db:room {list, host, bots, round, items}; db:snap {...}; db:me {...}; db:ev {list}; db:chat {name, text}; db:error {message}
'use strict';
const crypto = require('crypto');
const { Game } = require('./sim');

const TICK = 0.05;
const MAX_CATCHUP = 40; // số nhịp chạy bù tối đa một lần khi máy chủ bị khựng
const rooms = new Map(); // code -> { code, game, clients: Map<id, ws>, timer, ver }

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
}
const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'LANG1';
const cleanName = (s) => String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Người lạ';
const cleanColor = (s) => (/^#[0-9a-fA-F]{6}$/.test(String(s)) ? s : '#c8452f');
const hostOf = (room) => room.clients.keys().next().value || null;

function sendRoom(room) {
  const g = room.game;
  room.ver = g.version;
  const s = JSON.stringify({ type: 'db:room', list: g.roster(), host: hostOf(room), bots: g.useBots, round: g.round, result: g.result, items: g.items });
  for (const ws of room.clients.values()) send(ws, s);
}

/** Một nhịp phòng: mô phỏng, gửi sự kiện, ảnh chụp chung và trạng thái riêng. */
function tick(room, now = performance.now()) {
  const g = room.game;
  // Đi theo đồng hồ thật: hẹn giờ của máy chủ có thể trễ, thiếu nhịp nào thì chạy bù nhịp đó.
  if (room.clock === undefined) room.clock = now - TICK * 1000;
  let n = Math.floor((now - room.clock) / (TICK * 1000) + 0.2);
  if (n > MAX_CATCHUP) { room.clock = now - MAX_CATCHUP * TICK * 1000; n = MAX_CATCHUP; }
  if (n < 1) return;
  room.clock += n * TICK * 1000;
  for (let i = 0; i < n; i++) g.step(TICK);
  if (g.version !== room.ver) sendRoom(room);
  if (g.events.length) {
    const list = g.events.splice(0);
    for (const [id, ws] of room.clients) {
      const mine = list.filter((e) => !e.to || e.to === id);
      if (mine.length) send(ws, { type: 'db:ev', list: mine });
    }
  }
  const s = JSON.stringify({ type: 'db:snap', ...g.snapshot() });
  for (const [id, ws] of room.clients) { send(ws, s); send(ws, { type: 'db:me', ...g.private(id) }); }
}

/** @param {import('ws').WebSocket} ws */
function handle(ws, msg) {
  if (msg.type === 'db:ping') { send(ws, { type: 'db:pong', c: Number(msg.c) || 0 }); return; }
  if (msg.type === 'db:join') {
    close(ws);
    const code = cleanCode(msg.room);
    let room = rooms.get(code);
    if (!room) {
      room = { code, game: new Game(), clients: new Map(), ver: -1 };
      room.timer = setInterval(() => tick(room), TICK * 1000);
      rooms.set(code, room);
    }
    let id = String(msg.id || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40);
    if (!id || id.startsWith('bot') || room.clients.has(id)) id = crypto.randomUUID();
    if (!room.game.addHuman(id, cleanName(msg.name), cleanColor(msg.color))) {
      send(ws, { type: 'db:error', message: 'Phòng đã đủ 6 người, hãy nhập mã phòng khác.' });
      return;
    }
    room.clients.set(id, ws);
    ws.db = { room, id, chatT: 0 };
    send(ws, { type: 'db:welcome', id, room: code });
    sendRoom(room);
    return;
  }
  const ctx = ws.db;
  if (!ctx) return;
  const { room, id } = ctx, g = room.game;
  switch (msg.type) {
    case 'db:s': g.setPos(id, msg); break;
    case 'db:swing': g.swing(id, Number(msg.a), Number(msg.t)); break;
    case 'db:locker': g.locker(id, msg.mode === 'hide' ? 'hide' : 'use'); break;
    case 'db:use': g.useItem(id, Number(msg.i), Number(msg.a)); break;
    case 'db:start': {
      if (hostOf(room) !== id || g.phase !== 'lobby') break;
      const err = g.start();
      if (err) send(ws, { type: 'db:error', message: err });
      break;
    }
    case 'db:bots':
      if (hostOf(room) === id) { g.useBots = !!msg.on; g.version++; }
      break;
    case 'db:chat': {
      const p = g.people.get(id), text = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!p || !text || Date.now() - ctx.chatT < 500) break;
      ctx.chatT = Date.now();
      const s = JSON.stringify({ type: 'db:chat', name: p.name, color: p.color, text });
      for (const c of room.clients.values()) send(c, s);
      break;
    }
    case 'db:leave': close(ws); break;
    default:
  }
}

function close(ws) {
  const ctx = ws.db;
  if (!ctx) return;
  ws.db = null;
  const { room, id } = ctx;
  if (room.clients.get(id) !== ws) return;
  room.clients.delete(id);
  room.game.removeHuman(id);
  if (!room.clients.size) { clearInterval(room.timer); rooms.delete(room.code); } else sendRoom(room);
}

module.exports = { handle, close, rooms, tick };
