// ĐUỔI BẮT — người chơi máy: đi dạo, giành máy cưa, bỏ chạy, chui tủ; làm sát nhân thì đuổi, lùng, mở tủ.
'use strict';

const spot = (l) => ({ x: l.sx, y: l.y, z: l.sz }); // chỗ đứng trước cửa một chỗ nấp
const pick = (g, list) => list[(g.rng() * list.length) | 0];

/** Đi tới chỗ to ({x, y, z}) với tốc độ v. Trả về true khi tới nơi. */
function go(g, p, to, v, dt) {
  const ai = p.ai, M = g.map, { x, z } = to, y = to.y || 0;
  if (!ai.path || M.dist(ai.to, to) > 1 || g.t > ai.repath) {
    ai.path = M.path(p.x, p.z, x, z, p.y, y) || []; ai.pi = 1; ai.to = { x, y, z }; ai.repath = g.t + 1.2 + g.rng() * 0.6;
  }
  // tới góc rẽ thì đi tiếp ngay trong nhịp này: bỏ trống một nhịp là cả phòng thấy máy khựng lại ở mỗi khúc cua
  let n, dx, dz, d;
  for (;;) {
    n = ai.path[ai.pi];
    if (!n) return true;
    dx = n.x - p.x; dz = n.z - p.z; d = Math.hypot(dx, dz);
    if (d >= 0.35) break;
    ai.pi++;
  }
  const s = Math.min(d, v * dt);
  [p.x, p.z] = M.collide(p.x + dx / d * s, p.z + dz / d * s, 0.33, p.y);
  p.y = M.baseAt(p.x, p.z, p.y); // lên xuống cầu thang
  face(p, Math.atan2(-dx, -dz), dt, 9);
  return false;
}
function face(p, a, dt, k) {
  const d = Math.atan2(Math.sin(a - p.a), Math.cos(a - p.a));
  p.a += d * Math.min(1, dt * k);
}

/** Sức chạy của máy: chạy thì hao, đi thì hồi. */
function speed(g, p, want, dt) {
  const m = g.cfg.move, isK = p.id === g.killerId, max = m.stamina;
  if (p.ai.st === undefined) p.ai.st = max;
  const run = want && p.ai.st > 0 && !p.ai.tired;
  p.ai.st = Math.max(0, Math.min(max, p.ai.st + (run ? -dt * (isK ? m.killerDrainK : 1) : dt * m.staminaRegen * (isK ? 1 : m.hiderRegenK))));
  if (p.ai.st <= 0) p.ai.tired = true; else if (p.ai.st > max * 0.35) p.ai.tired = false;
  return (run ? m.run : m.walk) * g.boostK(p) * g.pondK(p) * g.slowK(p) * (isK ? (run ? m.killerRunK : m.killerK) * g.botCfg.killerK : 1);
}

function wander(g, p, dt, run) {
  const ai = p.ai;
  if (ai.waitT > g.t) return;
  if (!ai.goal) ai.goal = pick(g, g.map.pois);
  if (go(g, p, ai.goal, speed(g, p, run, dt), dt)) { ai.goal = null; ai.waitT = g.t + g.rng() * 1.6; }
}

/** Chọn chỗ chạy trốn: xa sát nhân mà không phải chạy ngang mặt hắn. */
function fleeGoal(g, p, k) {
  let best = null, bs = -Infinity;
  for (const q of g.map.pois) {
    const mine = g.map.dist(p, q), his = g.map.dist(k, q);
    const s = his - mine * 0.6 + g.rng() * 6 - (his < mine ? 14 : 0);
    if (s > bs) { bs = s; best = q; }
  }
  return best;
}

/** Máy dùng món đang cầm khi hợp lúc. seen = đang thấy sát nhân, d = khoảng cách tới hắn. */
function useItems(g, p, k, d, seen) {
  const I = g.cfg.items, has = (kind) => p.inv.indexOf(kind), away = Math.atan2(k.x - p.x, k.z - p.z);
  let i = has('tro');
  if (i >= 0 && seen && d < I.tro.range * 0.75 && g.t >= k.immuneT) { g.useItem(p.id, i, Math.atan2(p.x - k.x, p.z - k.z)); return; }
  i = has('nuoc');
  if (i >= 0 && seen && d < 9) { g.useItem(p.id, i, p.a); return; }
  i = has('phao');
  if (i >= 0 && !seen && d < 16) g.useItem(p.id, i, away + (g.rng() < 0.5 ? 1.2 : -1.2));
}

function thinkSurvivor(g, p, dt) {
  const { dist } = g.map, ai = p.ai, B = g.botCfg, k = g.killer;
  if (p.locker >= 0) {
    if (!k || (g.t > ai.outT && dist(p, k) > 9)) g.locker(p.id, 'use');
    return;
  }
  if (g.saw) {
    if (ai.wantSaw === undefined) { ai.wantSaw = g.rng() < B.seekSaw; ai.seekT = g.t + B.seekDelay[0] + g.rng() * (B.seekDelay[1] - B.seekDelay[0]); }
    if (ai.wantSaw && g.t > ai.seekT) { go(g, p, g.saw, speed(g, p, true, dt), dt); return; }
    wander(g, p, dt, false);
    return;
  }
  if (!k) { wander(g, p, dt, ai.jog === undefined ? (ai.jog = g.rng() < 0.4) : ai.jog); return; }
  const d = dist(p, k), quiet = k.locker >= 0;
  const seen = !quiet && d < B.sight && g.canSee(p, k);
  if (!quiet && (seen || d < B.hear)) ai.fearT = g.t + 4;
  if (g.t < (ai.fearT || 0)) {
    p.heal = null; useItems(g, p, k, d, seen);
    // khuất mắt hắn mà gần tủ thì chui vào
    const i = g.lockerNear(p);
    if (!seen && i >= 0 && d > 6 && !g.lockerUser[i] && g.t > p.noLockT) {
      if (g.locker(p.id, 'use')) { ai.outT = g.t + B.hideFor[0] + g.rng() * (B.hideFor[1] - B.hideFor[0]); ai.goal = null; ai.hideI = undefined; return; }
    }
    if (!seen && ai.hideI === undefined && g.t > (ai.lookT || 0)) {
      ai.lookT = g.t + 2;
      const near = g.map.lockers.filter((l) => !g.lockerUser[l.i] && dist(spot(l), p) < 24 && dist(spot(l), k) > 9);
      if (near.length && g.rng() < 0.55) ai.hideI = pick(g, near).i;
    }
    if (seen && d < 8) ai.hideI = undefined;
    if (ai.hideI !== undefined) {
      const l = g.map.lockers[ai.hideI];
      if (go(g, p, spot(l), speed(g, p, true, dt), dt)) ai.hideI = undefined;
      return;
    }
    if (!ai.flee || g.t > ai.fleeT || dist(k, ai.flee) < 7) { ai.flee = fleeGoal(g, p, k); ai.fleeT = g.t + 3.5; }
    if (go(g, p, ai.flee, speed(g, p, d < 14, dt), dt)) ai.flee = null;
    return;
  }
  ai.flee = null;
  if (p.heal) return;
  if (p.hp < g.cfg.saw.hits && p.inv.includes('bang') && d > 15) { g.useItem(p.id, p.inv.indexOf('bang'), p.a); return; }
  wander(g, p, dt, false);
}

function thinkKiller(g, p, dt) {
  const { dist } = g.map, ai = p.ai, B = g.botCfg;
  if (p.act) return;
  if (p.locker >= 0) { g.locker(p.id, 'use'); return; }
  if (g.t < p.blindT) { ai.last = null; return; } // dính tro, không thấy gì
  let prey = null, bd = B.killerSight;
  for (const q of g.survivors) {
    const d = dist(p, q);
    const front = Math.abs(Math.atan2(Math.sin(Math.atan2(p.x - q.x, p.z - q.z) - p.a), Math.cos(Math.atan2(p.x - q.x, p.z - q.z) - p.a))) < B.fov;
    if (d < bd && (front || d < 3) && (!q.c || d < 8) && g.canSee(p, q)) { bd = d; prey = q; }
  }
  if (g.t < p.readyT) { if (prey) face(p, Math.atan2(p.x - prey.x, p.z - prey.z), dt, 4); return; }
  if (prey) {
    ai.last = { x: prey.x, y: prey.y, z: prey.z }; ai.lastT = g.t; ai.goal = null; ai.checkI = undefined;
    const high = prey.y - p.y > g.cfg.saw.reachUp; // ở trên đá: đứng dưới chờ trượt xuống, không chém phí
    if (bd < g.cfg.saw.range * 0.85) {
      face(p, Math.atan2(p.x - prey.x, p.z - prey.z), dt, 10);
      if (!ai.windT) ai.windT = g.t + B.swingDelay;
      if (!high && g.t >= ai.windT && g.t >= p.swingT) { g.swing(p.id, Math.atan2(p.x - prey.x, p.z - prey.z), g.t); ai.windT = 0; }
    } else ai.windT = 0;
    if (bd > 1) go(g, p, prey, speed(g, p, true, dt) * (p.swingT - g.t > g.cfg.saw.cooldown - 0.8 ? 0.55 : 1), dt);
    return;
  }
  ai.windT = 0;
  if (ai.last) {
    // con mồi vừa chui tủ gần chỗ thấy lần cuối?
    if (go(g, p, ai.last, speed(g, p, true, dt), dt) || g.t > ai.lastT + B.chaseMemory) {
      const near = g.map.lockers.filter((l) => dist(spot(l), ai.last) < 4.5);
      if (near.length && g.rng() < B.searchLocker) ai.checkI = pick(g, near).i;
      ai.last = null;
    }
    return;
  }
  if (ai.checkI !== undefined) {
    const l = g.map.lockers[ai.checkI];
    if (go(g, p, spot(l), speed(g, p, false, dt), dt)) { face(p, Math.atan2(l.dx, l.dz), 1, 1); g.locker(p.id, 'use'); ai.checkI = undefined; ai.goal = null; }
    return;
  }
  if (g.revealing && g.survivors.length) { // cuối trận ai cũng lộ: tới thẳng người gần nhất, kể cả đang nấp
    const s = g.survivors.reduce((a, b) => (dist(p, b) < dist(p, a) ? b : a));
    if (s.locker >= 0) ai.checkI = s.locker; else { ai.last = { x: s.x, y: s.y, z: s.z }; ai.lastT = g.t; }
    return;
  }
  if (g.scan(p.id)) { // mất dấu thì bật dò tìm rồi chạy về hướng khói
    const s = g.scanTarget(p);
    if (s) { ai.last = { x: s.p.x, y: s.p.y, z: s.p.z }; ai.lastT = g.t; ai.goal = null; return; }
  }
  // đang lùng mà đi ngang lối hẹp thì căng dây, trừ khi gần đó đã có bẫy
  const coil = p.inv.indexOf('thep'), T = g.cfg.trap;
  if (coil >= 0 && g.t >= p.trapCd && g.t > (ai.wireT || 0)) {
    ai.wireT = g.t + 0.4;
    if (g.traps.length < T.max && !g.traps.some((w) => dist(p, { x: w.x0, y: w.y, z: w.z0 }) < 10) && g.map.wireSpan(p.x, p.y, p.z, p.a, T) && g.useItem(p.id, coil, p.a)) return;
  }
  if (!ai.goal && g.coils.length && p.inv.filter((v) => v === 'thep').length < 2 && g.rng() < T.botTake) ai.goal = g.coils.reduce((a, b) => (dist(p, b) < dist(p, a) ? b : a));
  // lùng sục: hướng về phía có người nhưng không biết chính xác
  if (!ai.goal) {
    const s = g.survivors.length ? pick(g, g.survivors) : p;
    const near = g.map.pois.filter((q) => dist(q, s) < 18);
    ai.goal = pick(g, near.length && g.rng() < B.patrolBias ? near : g.map.pois);
  }
  if (go(g, p, ai.goal, speed(g, p, false, dt), dt)) {
    const near = g.map.lockers.filter((l) => dist(spot(l), p) < 8);
    if (near.length && g.rng() < B.patrolLocker) ai.checkI = pick(g, near).i;
    ai.goal = null;
  }
}

/** Một nhịp suy nghĩ của người chơi máy p trong trận g. */
function thinkBot(g, p, dt) {
  if (p.id === g.killerId) thinkKiller(g, p, dt); else thinkSurvivor(g, p, dt);
}

module.exports = { thinkBot };
