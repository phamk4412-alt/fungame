// Mô hình xe máy bẻ cua: nghiêng xe quyết định bán kính cua, lốp có giới hạn bám (vòng tròn ma sát),
// chạy ra lề thì mất bám, quá lề thì đâm lan can hoặc vách núi. Tính điểm bẻ cua và chuỗi cua sạch.
// Không phụ thuộc Three.js.
import { G } from './track.js';
import { RULES } from './data.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Điều khiển: throttle, brake 0..1; leanT góc nghiêng mong muốn (rad, + là nghiêng phải). */
export function makeInput() { return { throttle: 0, brake: 0, leanT: 0 }; }

export class Bike {
  /**
   * @param {object} spec thông số xe trong BIKES
   * @param {Track} track con đèo đã dựng
   * @param {object} [opts] { mu: độ bám mặt đường, rules }
   */
  constructor(spec, track, opts = {}) {
    this.spec = spec;
    this.track = track;
    this.mu = (opts.mu ?? track.spec.mu ?? 1) * spec.grip;
    this.rules = opts.rules || RULES;
    this.stats = { crashes: 0, topLean: 0, kneeTime: 0, score: 0, bestCombo: 0, corners: 0, clean: 0, topSpeed: 0 };
    this.time = 0;
    this.combo = 0;
    this.finished = false;
    this.place(0, 0);
  }

  /** Đặt xe đứng yên trên đường ở quãng s. */
  place(s, v = 0) {
    const p = this.track.pointAt(s, 0);
    Object.assign(this, { x: p.x, z: p.z, y: p.y, h: p.h, v, phi: 0, slip: 0, s, lat: 0, idx: Math.round(s / 2) });
    this.state = 'ride';
    this.crashT = 0;
    this.surface = 'road';
    this.usage = 0;
    this.knee = false;
    this.gear = 1;
    this.aLong = 0;
    this.yawRate = 0;
    this.cornerIdx = -1;
    this.cornerAcc = null;
  }

  /** Góc nghiêng an toàn lớn nhất (rad) với lực phanh/ga hiện tại và mặt đường hiện tại. */
  safeLean() {
    const mu = this.muNow();
    const along = Math.min(Math.abs(this.aLong) / G, mu * 0.95);
    return Math.min(this.spec.maxLean * DEG, Math.atan(Math.sqrt(Math.max(0, mu * mu - along * along))));
  }

  muNow() { return this.mu * (this.surface === 'le' ? 0.55 : 1); }

  /** Tiến một bước dt giây. Trả về danh sách sự kiện cho giao diện và âm thanh. */
  step(dt, inp) {
    const ev = [];
    const sp = this.spec, t = this.track, R = this.rules;
    if (this.finished) { this.v = Math.max(0, this.v - 6 * dt); this._move(dt); return ev; }
    this.time += dt;
    if (this.state === 'crash') {
      this.crashT += dt;
      this.v *= Math.exp(-2.2 * dt);
      this.phi += (Math.sign(this.phi || 1) * 85 * DEG - this.phi) * Math.min(1, dt * 8);
      this._move(dt, true);
      if (this.crashT > R.crashTime) {
        const s = Math.max(0, this.s - R.respawnBack);
        this.place(s, 6);
        ev.push({ type: 'respawn' });
      }
      return ev;
    }

    // --- nghiêng xe ---
    const rate = sp.leanRate * DEG * clamp(1.3 - this.v / 70, 0.55, 1.1);
    let target = clamp(inp.leanT, -sp.maxLean * DEG, sp.maxLean * DEG);
    if (this.v < 4) target *= this.v / 4;
    this.phi += clamp(target - this.phi, -rate * dt, rate * dt);

    // --- dọc: ga, phanh, dốc, cản ---
    const grade = t.gradeAt(this.s);
    const thr = clamp(inp.throttle, 0, 1), brk = clamp(inp.brake, 0, 1);
    // ABS và kiểm soát lực kéo: lực dọc không vượt phần bám còn lại sau khi đã nghiêng
    const latNow = Math.tan(Math.abs(this.phi));
    const muL = this.muNow();
    const room = Math.sqrt(Math.max(0, muL * muL - latNow * latNow)) * G * 0.97;
    const drive = Math.min(thr * sp.accel * Math.max(0, 1 - (this.v / sp.vmax) ** 2), Math.max(room, 0.3));
    const braking = Math.min(brk * sp.brake, Math.max(room, 0.8));
    const engineBrake = (1 - thr) * (0.6 + 0.012 * this.v);
    this.aLong = drive - braking;
    let a = drive - braking - engineBrake - 0.0009 * this.v * this.v - G * grade;
    if (this.surface === 'le') a -= 1.5 + 0.03 * this.v * this.v / 10;

    // --- bám đường: vòng tròn ma sát ---
    const mu = this.muNow();
    const latG = Math.tan(Math.abs(this.phi));
    const lonG = Math.abs(this.aLong) / G;
    this.usage = Math.sqrt(latG * latG + lonG * lonG) / mu;
    const sliding = this.usage > 1 && this.v > 3;
    if (sliding) this.slip += dt * (1 + 5 * (this.usage - 1));
    else this.slip = Math.max(0, this.slip - dt * 2);
    if (sliding && this.v > 3) a -= 2.5; // lốp trượt mất đà
    this.v = Math.max(0, this.v + a * dt);
    if (this.v < 0.05 && thr === 0) this.v = 0;

    // --- quay đầu theo góc nghiêng ---
    const grip = sliding ? 1 / this.usage : 1;
    let yaw = -G * Math.tan(this.phi) / Math.max(this.v, 3) * grip;
    yaw = clamp(yaw, -this.v / 2.5, this.v / 2.5);
    this.yawRate = yaw;
    this.h += yaw * dt;
    this._move(dt);

    // --- số và vòng tua (cho đồng hồ, âm thanh) ---
    const gs = sp.gears;
    while (this.gear < gs.length - 1 && this.v > gs[this.gear] * 0.96) this.gear++;
    while (this.gear > 1 && this.v < gs[this.gear - 1] * 0.62) this.gear--;
    const lo = this.gear > 1 ? gs[this.gear - 1] * 0.55 : 0;
    this.rpm = sp.idle + clamp((this.v - lo) / (gs[this.gear] - lo), 0, 1.02) * (sp.redline - sp.idle) * (0.55 + 0.45 * Math.max(thr, 0.3));

    // --- mặt đường, lề, va chạm ---
    const al = Math.abs(this.lat);
    const surf = al <= t.half ? 'road' : 'le';
    if (surf !== this.surface) { this.surface = surf; if (surf === 'le') ev.push({ type: 'offroad' }); }
    if (this.surface === 'le') this.cornerDirty = true;
    const deg = Math.abs(this.phi) / DEG;
    this.stats.topLean = Math.max(this.stats.topLean, deg);
    this.stats.topSpeed = Math.max(this.stats.topSpeed, this.v);
    const knee = deg >= sp.knee && this.v > 5 && !sliding;
    if (knee && !this.knee) ev.push({ type: 'knee' });
    this.knee = knee;
    if (knee) this.stats.kneeTime += dt;
    if (sliding && this.slip > 0.08) ev.push({ type: 'slide', amount: this.usage - 1 });

    let crash = null;
    if (this.slip > R.slipCrash) crash = 'Trượt bánh, ngã xe';
    else if (al > t.half + t.shoulder) {
      const right = this.lat > 0;
      const guard = (right ? t.guardR : t.guardL)[this.idx];
      crash = guard ? 'Đâm lan can' : this._valley(right) ? 'Lao xuống vực' : 'Đâm vào vách núi';
      // đẩy xe về trong lề để không nằm xuyên lan can
      const back = (t.half + t.shoulder - 0.3) * Math.sign(this.lat);
      const p = t.pointAt(this.s, back);
      this.x = p.x; this.z = p.z; this.lat = back;
    }
    if (crash) {
      this.state = 'crash';
      this.crashT = 0;
      this.stats.crashes++;
      this.combo = 0;
      this.cornerAcc = null;
      ev.push({ type: 'crash', reason: crash, speed: this.v });
      return ev;
    }

    // --- điểm bẻ cua ---
    this._score(dt, deg, knee, ev);

    if (this.s >= t.length - 4) {
      this.finished = true;
      this._closeCorner(ev);
      ev.push({ type: 'finish', time: this.time });
    }
    return ev;
  }

  _valley(right) {
    const t = this.track, i = this.idx, off = t.half + 9;
    const rx = -Math.cos(t.hs[i]) * (right ? 1 : -1), rz = Math.sin(t.hs[i]) * (right ? 1 : -1);
    return t.natural(t.xs[i] + rx * off, t.zs[i] + rz * off) < t.ys[i] - 2.5;
  }

  _move(dt, crashed = false) {
    const dir = crashed ? this.slideDir ?? this.h : this.h;
    if (!crashed) this.slideDir = this.h;
    this.x += Math.sin(dir) * this.v * dt;
    this.z += Math.cos(dir) * this.v * dt;
    const pr = this.track.project(this.x, this.z, this.idx);
    if (crashed) {
      // nằm trượt nhưng không xuyên qua lan can
      const lim = this.track.half + this.track.shoulder - 0.3;
      if (Math.abs(pr.lat) > lim) {
        const p = this.track.pointAt(pr.s, lim * Math.sign(pr.lat));
        this.x = p.x; this.z = p.z; pr.lat = lim * Math.sign(pr.lat);
        this.v *= 0.9;
      }
    }
    this.idx = pr.i; this.s = pr.s; this.lat = pr.lat;
    this.y = this.track.at(this.track.ys, this.s);
  }

  /** Khúc cua đang ở (theo quãng đường), -1 nếu đang đường thẳng. */
  _cornerAt(s) {
    const cs = this.track.corners;
    for (let i = Math.max(0, this.cornerIdx); i < cs.length; i++) {
      if (s < cs[i].start - 8) return -1;
      if (s <= cs[i].end + 8) return i;
    }
    return -1;
  }

  _score(dt, deg, knee, ev) {
    const R = this.rules;
    const ci = this._cornerAt(this.s);
    if (ci !== this.cornerIdx || ci < 0) {
      if (this.cornerAcc && ci !== this.cornerAcc.i) this._closeCorner(ev);
      if (ci >= 0 && !this.cornerAcc) {
        this.cornerAcc = { i: ci, pts: 0, peak: 0, knee: 0, v: 0 };
        this.cornerDirty = false;
      }
      if (ci >= 0) this.cornerIdx = ci;
    }
    if (this.cornerAcc) {
      const c = this.cornerAcc;
      c.peak = Math.max(c.peak, deg);
      c.v = Math.max(c.v, this.v);
      if (knee) c.knee += dt;
      if (deg > R.minLeanScore) c.pts += (deg - R.minLeanScore) * this.v * dt * (knee ? R.kneeBonus : 1);
    }
  }

  _closeCorner(ev) {
    const c = this.cornerAcc;
    if (!c) return;
    this.cornerAcc = null;
    const corner = this.track.corners[c.i];
    this.stats.corners++;
    const clean = !this.cornerDirty && c.peak > 15;
    if (clean) { this.combo++; this.stats.clean++; } else this.combo = 0;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    const mult = 1 + this.rules.comboStep * Math.min(this.combo, this.rules.comboMax);
    const pts = Math.round(c.pts * (clean ? mult : 0.3));
    this.stats.score += pts;
    ev.push({ type: 'corner', clean, pts, peak: c.peak, knee: c.knee > 0.15, combo: this.combo, mult, kind: corner.kind, dir: corner.dir, speed: c.v });
  }

  /** Khúc cua sắp tới tính từ vị trí hiện tại: { corner, dist } hoặc null. */
  nextCorner() {
    for (const c of this.track.corners) {
      if (c.end < this.s) continue;
      return { corner: c, dist: Math.max(0, c.start - this.s) };
    }
    return null;
  }
}

/**
 * Người lái tự động: nhìn trước đoạn đường, tính tốc độ vào cua an toàn, bám tâm đường bằng pure pursuit.
 * Dùng trong kiểm thử, chế độ xem thử ở menu và làm mốc huy chương.
 * @param {number} aggr độ liều (0..1): tỉ lệ dùng hết độ bám
 */
export function robotInput(bike, inp, aggr = 0.85, line = 0) {
  const t = bike.track, v = bike.v, mu = bike.mu * aggr;
  if (bike.state === 'crash') { inp.throttle = 0; inp.brake = 0; inp.leanT = 0; return inp; }
  const dec = bike.spec.brake * 0.7;
  let vT = bike.spec.vmax;
  for (let d = 0; d < 260; d += 4) {
    const k = Math.abs(t.curvAt(bike.s + d));
    if (k < 1e-4) continue;
    const vc = Math.sqrt(mu * G / k * 0.92);
    vT = Math.min(vT, Math.sqrt(vc * vc + 2 * dec * d));
  }
  const err = vT - v;
  inp.throttle = err > 0 ? clamp(err / 3, 0, 1) : 0;
  inp.brake = err < -0.5 ? clamp(-err / 4, 0, 1) : 0;
  const L = Math.max(7, v * 0.75);
  const p = t.pointAt(bike.s + L, line);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const alpha = wrap(Math.atan2(p.x - bike.x, p.z - bike.z) - bike.h);
  const k = 2 * Math.sin(alpha) / L;
  inp.leanT = clamp(Math.atan(-k * v * v / G), -bike.safeLean() * 0.98, bike.safeLean() * 0.98);
  return inp;
}
