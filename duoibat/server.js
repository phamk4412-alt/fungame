// Mạng cho "Đuổi Bắt": tin nhắn WebSocket có type bắt đầu bằng "db:".
//   Client gửi: db:join {room, name, id, color, key, q, v} (key = khoá riêng để nối lại, v = 2: nhận db:me gộp trong db:snap); db:start; db:bots {on}; db:map {id} (chủ phòng chọn bản đồ); db:s {x,y,z,a,p,c,q,t,k} (20 lần/giây, q = số thứ tự lần dời chỗ, t = giờ trên máy người gửi, k = đang leo);
//               db:swing {a, t, ts}; db:scan; db:locker {mode}; db:use {i, a}; db:chat {text}; db:leave; db:ping {c}
//   Server gửi: db:welcome {id, room}; db:room {list, host, bots, map, next, round, items}; db:snap {..., me: {...}}; db:ev {list}; db:chat {name, text}; db:error {message}
'use strict';
const crypto = require('crypto');
const { Game } = require('./sim');
const CONFIG = require('../public/duoibat/config');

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
  const s = JSON.stringify({ type: 'db:room', list: g.roster(), host: hostOf(room), bots: g.useBots, map: g.map.id, next: g.nextMap, round: g.round, result: g.result, items: g.items, traps: g.traps });
  for (const ws of room.clients.values()) send(ws, s);
}

/** Một nhịp phòng: mô phỏng, gửi sự kiện, ảnh chụp chung và trạng thái riêng. */
function tick(room, now = performance.now()) {
  const g = room.game;
  if (room.held.size) { dropHeld(room, now); if (!rooms.has(room.code)) return; }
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
  // chung một gói: đường truyền xa mất một gói là mọi gói sau phải chờ, nên càng ít gói càng ít khựng
  for (const [id, ws] of room.clients) {
    const me = JSON.stringify(g.private(id));
    if (ws.db && ws.db.v >= 2) send(ws, `${s.slice(0, -1)},"me":${me}}`); else { send(ws, s); send(ws, `{"type":"db:me",${me.slice(1)}`); } // trang mở từ trước khi cập nhật
  }
}

/** @param {import('ws').WebSocket} ws */
function handle(ws, msg) {
  if (msg.type === 'db:ping') { send(ws, { type: 'db:pong', c: Number(msg.c) || 0 }); return; }
  if (msg.type === 'db:join') {
    close(ws, true);
    const code = cleanCode(msg.room);
    let room = rooms.get(code);
    if (!room) {
      room = { code, game: new Game(), clients: new Map(), ver: -1, held: new Map() };
      room.timer = setInterval(() => tick(room), TICK * 1000);
      rooms.set(code, room);
    }
    if (resume(ws, room, msg)) return;
    let id = String(msg.id || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40);
    if (!id || id.startsWith('bot') || room.game.people.has(id)) id = crypto.randomUUID();
    if (!room.game.addHuman(id, cleanName(msg.name), cleanColor(msg.color))) {
      send(ws, { type: 'db:error', message: 'Phòng đã đủ 6 người, hãy nhập mã phòng khác.' });
      return;
    }
    room.game.people.get(id).key = String(msg.key || '').slice(0, 60);
    room.clients.set(id, ws);
    ws.db = { room, id, chatT: 0, v: Number(msg.v) || 1 };
    send(ws, { type: 'db:welcome', id, room: code, ver: CONFIG.version });
    sendRoom(room);
    return;
  }
  const ctx = ws.db;
  if (!ctx) return;
  const { room, id } = ctx, g = room.game;
  switch (msg.type) {
    case 'db:s': g.setPos(id, msg); break;
    case 'db:swing': g.swing(id, Number(msg.a), Number(msg.t), msg.ts); break;
    case 'db:scan': g.scan(id); break;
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
    case 'db:map':
      if (hostOf(room) === id) g.pickMap(String(msg.id));
      break;
    case 'db:chat': {
      const p = g.people.get(id), text = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!p || !text || Date.now() - ctx.chatT < 500) break;
      ctx.chatT = Date.now();
      const s = JSON.stringify({ type: 'db:chat', name: p.name, color: p.color, text });
      for (const c of room.clients.values()) send(c, s);
      break;
    }
    case 'db:leave': close(ws, true); break;
    default:
  }
}

/** Nối lại sau khi rớt mạng: đúng người (id và khoá riêng) thì nhận lại nhân vật, không đổi chỗ đứng. */
function resume(ws, room, msg) {
  const id = String(msg.id || ''), g = room.game, p = g.people.get(id);
  if (!p || p.bot || !p.key || p.key !== msg.key) return false;
  const old = room.clients.get(id); // đường cũ có thể treo mà máy chủ chưa biết, ví dụ đổi từ wifi sang 4G
  if (old) { old.db = null; send(old, { type: 'db:replaced' }); if (old.close) old.close(); }
  room.held.delete(id); room.clients.set(id, ws); ws.db = { room, id, chatT: 0, v: Number(msg.v) || 1 };
  send(ws, { type: 'db:welcome', id, room: room.code, ver: CONFIG.version });
  if (Number(msg.q) !== p.seq) g.emit('fix', { to: id, x: p.x, y: p.y, z: p.z, a: p.a, seq: p.seq }); // bị dời chỗ trong lúc vắng mặt
  sendRoom(room);
  return true;
}

/** Bỏ những người rớt mạng quá lâu; phòng không còn ai thì đóng. */
function dropHeld(room, now) {
  for (const [id, until] of room.held) if (now >= until) { room.held.delete(id); room.game.removeHuman(id); }
  if (!room.clients.size && !room.held.size) { clearInterval(room.timer); rooms.delete(room.code); }
}

/** Người chơi rời đi. left = tự bấm rời; còn lại coi là rớt mạng và giữ nhân vật một lúc. */
function close(ws, left) {
  const ctx = ws.db;
  if (!ctx) return;
  ws.db = null;
  const { room, id } = ctx;
  if (room.clients.get(id) !== ws) return;
  room.clients.delete(id);
  const p = room.game.people.get(id);
  if (!left && p && p.alive && p.key) room.held.set(id, performance.now() + CONFIG.holdSec * 1000); else room.game.removeHuman(id);
  if (!room.clients.size && !room.held.size) { clearInterval(room.timer); rooms.delete(room.code); } else sendRoom(room);
}

module.exports = { handle, close, rooms, tick, dropHeld };
