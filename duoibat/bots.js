// ĐUỔI BẮT — người chơi máy: đi dạo, giành máy cưa, bỏ chạy, chui tủ; làm sát nhân thì đuổi, lùng, mở tủ.
'use strict';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pick = (g, list) => list[(g.rng() * list.length) | 0];

/** Đi tới (x,z) với tốc độ v. Trả về true khi tới nơi. */
function go(g, p, x, z, v, dt) {
  const ai = p.ai, M = g.map;
  if (!ai.path || Math.hypot(ai.gx - x, ai.gz - z) > 1 || g.t > ai.repath) {
    ai.path = M.path(p.x, p.z, x, z) || []; ai.pi = 1; ai.gx = x; ai.gz = z; ai.repath = g.t + 1.2 + g.rng() * 0.6;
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
  face(p, Math.atan2(-dx, -dz), dt, 9);
  return false;
}
function face(p, a, dt, k) {
  const d = Math.atan2(Math.sin(a - p.a), Math.cos(a - p.a));
  p.a += d * Math.min(1, dt * k);
}

/** Máy đang leo hoặc đang ở trên cao: leo tiếp, hoặc rơi xuống khi hết chỗ đứng. Trả về true nếu còn bận leo. */
function height(g, p, dt) {
  const c = p.ai.climb;
  if (c) {
    const k = Math.min(1, (g.t - c.t0) / c.sec), q = g.map.climbPose(c, k); p.x = q.x; p.y = q.y; p.z = q.z; p.up = k < 1 ? 1 : 0;
    if (k >= 1) p.ai.climb = null;
    return true;
  }
  p.up = 0;
  if (p.y > 0) p.y = Math.max(g.map.floorAt(p.x, p.z, p.y), p.y - 6 * dt);
  return false;
}

/** Sát nhân máy đuổi người đang ở trên cao. Trả về true nếu đã lo xong nhịp này. */
function chaseUp(g, p, prey, d, dt) {
  const m = g.cfg.move, a = Math.atan2(p.x - prey.x, p.z - prey.z);
  if (prey.y - p.y > g.cfg.saw.reachUp && d < 3.6) {
    const to = g.map.climbAt(p.x, p.y, p.z, a, m.climbReach, 2.4);
    if (!to) return false;
    p.a = a; p.ai.path = null;
    p.ai.climb = { x0: p.x, y0: p.y, z0: p.z, x1: to.x, y1: to.y, z1: to.z, t0: g.t, sec: m.climbSec + m.climbPerM * (to.y - p.y) + 0.25 };
    return true;
  }
  if (p.y > 0.3 && Math.abs(prey.y - p.y) < 1 && d > 1 && d < 4) { // cùng ở trên: bước thẳng tới
    const s = m.walk * dt; [p.x, p.z] = g.map.collide(p.x - Math.sin(a) * s, p.z - Math.cos(a) * s, 0.3, p.y); p.ai.path = null; return true;
  }
  return false;
}

/** Sức chạy của máy: chạy thì hao, đi thì hồi. */
function speed(g, p, want, dt) {
  const m = g.cfg.move, isK = p.id === g.killerId, max = m.stamina;
  if (p.ai.st === undefined) p.ai.st = max;
  const run = want && p.ai.st > 0 && !p.ai.tired;
  p.ai.st = Math.max(0, Math.min(max, p.ai.st + (run ? -dt * (isK ? m.killerDrainK : 1) : dt * m.staminaRegen)));
  if (p.ai.st <= 0) p.ai.tired = true; else if (p.ai.st > max * 0.35) p.ai.tired = false;
  return (run ? m.run : m.walk) * g.boostK(p) * g.pondK(p) * (isK ? m.killerK * g.cfg.bots.killerK : 1);
}

function wander(g, p, dt, run) {
  const ai = p.ai;
  if (ai.waitT > g.t) return;
  if (!ai.goal) ai.goal = pick(g, g.map.pois);
  if (go(g, p, ai.goal.x, ai.goal.z, speed(g, p, run, dt), dt)) { ai.goal = null; ai.waitT = g.t + g.rng() * 1.6; }
}

/** Chọn chỗ chạy trốn: xa sát nhân mà không phải chạy ngang mặt hắn. */
function fleeGoal(g, p, k) {
  let best = null, bs = -Infinity;
  for (const q of g.map.pois) {
    const mine = dist(p, q), his = dist(k, q);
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
  const ai = p.ai, B = g.cfg.bots, k = g.killer;
  if (p.locker >= 0) {
    if (!k || (g.t > ai.outT && dist(p, k) > 9)) g.locker(p.id, 'use');
    return;
  }
  if (g.saw) {
    if (ai.wantSaw === undefined) { ai.wantSaw = g.rng() < B.seekSaw; ai.seekT = g.t + B.seekDelay[0] + g.rng() * (B.seekDelay[1] - B.seekDelay[0]); }
    if (ai.wantSaw && g.t > ai.seekT) { go(g, p, g.saw.x, g.saw.z, speed(g, p, true, dt), dt); return; }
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
      const near = g.map.lockers.filter((l) => !g.lockerUser[l.i] && Math.hypot(l.sx - p.x, l.sz - p.z) < 24 && Math.hypot(l.sx - k.x, l.sz - k.z) > 9);
      if (near.length && g.rng() < 0.55) ai.hideI = pick(g, near).i;
    }
    if (seen && d < 8) ai.hideI = undefined;
    if (ai.hideI !== undefined) {
      const l = g.map.lockers[ai.hideI];
      if (go(g, p, l.sx, l.sz, speed(g, p, true, dt), dt)) ai.hideI = undefined;
      return;
    }
    if (!ai.flee || g.t > ai.fleeT || dist(k, ai.flee) < 7) { ai.flee = fleeGoal(g, p, k); ai.fleeT = g.t + 3.5; }
    if (go(g, p, ai.flee.x, ai.flee.z, speed(g, p, d < 14, dt), dt)) ai.flee = null;
    return;
  }
  ai.flee = null;
  if (p.heal) return;
  if (p.hp < g.cfg.saw.hits && p.inv.includes('bang') && d > 15) { g.useItem(p.id, p.inv.indexOf('bang'), p.a); return; }
  wander(g, p, dt, false);
}

function thinkKiller(g, p, dt) {
  const ai = p.ai, B = g.cfg.bots;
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
    ai.last = { x: prey.x, z: prey.z }; ai.lastT = g.t; ai.goal = null; ai.checkI = undefined;
    if (bd < g.cfg.saw.range * 0.85) {
      face(p, Math.atan2(p.x - prey.x, p.z - prey.z), dt, 10);
      if (!ai.windT) ai.windT = g.t + B.swingDelay;
      if (g.t >= ai.windT && g.t >= p.swingT) { g.swing(p.id, Math.atan2(p.x - prey.x, p.z - prey.z), g.t); ai.windT = 0; }
    } else ai.windT = 0;
    if (bd > 1 && !chaseUp(g, p, prey, bd, dt)) go(g, p, prey.x, prey.z, speed(g, p, true, dt) * (p.swingT - g.t > g.cfg.saw.cooldown - 0.8 ? 0.55 : 1), dt);
    return;
  }
  ai.windT = 0;
  if (ai.last) {
    // con mồi vừa chui tủ gần chỗ thấy lần cuối?
    if (go(g, p, ai.last.x, ai.last.z, speed(g, p, true, dt), dt) || g.t > ai.lastT + B.chaseMemory) {
      const near = g.map.lockers.filter((l) => Math.hypot(l.sx - ai.last.x, l.sz - ai.last.z) < 4.5);
      if (near.length && g.rng() < B.searchLocker) ai.checkI = pick(g, near).i;
      ai.last = null;
    }
    return;
  }
  if (ai.checkI !== undefined) {
    const l = g.map.lockers[ai.checkI];
    if (go(g, p, l.sx, l.sz, speed(g, p, false, dt), dt)) { face(p, Math.atan2(l.dx, l.dz), 1, 1); g.locker(p.id, 'use'); ai.checkI = undefined; ai.goal = null; }
    return;
  }
  if (g.revealing && g.survivors.length) { // cuối trận ai cũng lộ: tới thẳng người gần nhất, kể cả đang nấp
    const s = g.survivors.reduce((a, b) => (dist(p, b) < dist(p, a) ? b : a));
    if (s.locker >= 0) ai.checkI = s.locker; else { ai.last = { x: s.x, z: s.z }; ai.lastT = g.t; }
    return;
  }
  if (g.scan(p.id)) { // mất dấu thì bật dò tìm rồi chạy về hướng khói
    const s = g.scanTarget(p);
    if (s) { ai.last = { x: s.p.x, z: s.p.z }; ai.lastT = g.t; ai.goal = null; return; }
  }
  // lùng sục: hướng về phía có người nhưng không biết chính xác
  if (!ai.goal) {
    const s = g.survivors.length ? pick(g, g.survivors) : p;
    const near = g.map.pois.filter((q) => dist(q, s) < 18);
    ai.goal = pick(g, near.length && g.rng() < B.patrolBias ? near : g.map.pois);
  }
  if (go(g, p, ai.goal.x, ai.goal.z, speed(g, p, false, dt), dt)) {
    const near = g.map.lockers.filter((l) => Math.hypot(l.sx - p.x, l.sz - p.z) < 8);
    if (near.length && g.rng() < B.patrolLocker) ai.checkI = pick(g, near).i;
    ai.goal = null;
  }
}

/** Một nhịp suy nghĩ của người chơi máy p trong trận g. */
function thinkBot(g, p, dt) {
  if (p.locker < 0 && height(g, p, dt)) return;
  if (p.id === g.killerId) thinkKiller(g, p, dt); else thinkSurvivor(g, p, dt);
}

module.exports = { thinkBot };
