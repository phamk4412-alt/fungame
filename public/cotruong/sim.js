// Cơ Trưởng — mô hình bay máy bay chở khách (điểm khối lượng, bay theo quỹ đạo).
// Luật lái điện tử: cần lái ra lệnh hệ số tải; thả cần thì giữ quỹ đạo và góc nghiêng.
// Không phụ thuộc Three.js để chạy được trong kiểm thử Node.
import { FLAPS, UNITS } from './data.js';

export const G = 9.81;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Mật độ không khí theo độ cao (kg/m³). */
export const rho = (h) => 1.225 * Math.exp(-Math.max(0, h) / 8500);
const lerpTable = (arr, f) => {
  const i = clamp(Math.floor(f), 0, arr.length - 1), j = Math.min(arr.length - 1, i + 1);
  return arr[i] + (arr[j] - arr[i]) * (f - i);
};
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Lệnh điều khiển mặc định. pitch +: kéo cần (ngóc mũi). roll +: nghiêng phải. */
export function makeControls() {
  return { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false, gear: true, flaps: 0, reverse: false };
}

/**
 * Máy bay chở khách.
 * env.ground(x,z) -> {h, water, rwy}; env.air(p,t) -> {wind, turb}.
 * opts: { law: 'normal'|'direct', autoLevel, autoRudder, crashFpm, fuelWeight, fuelRef, slip, ditch }
 * slip: bay trượt cạnh như thật: bàn đạp mạnh gấp slip lần, lực ngang đẩy về phía mũi (0 = cách cũ).
 * ditch: { maxFpm, maxBank, maxKt, minPitch, maxPitch } cho phép đáp xuống nước trong giới hạn này.
 * fuelWeight/fuelRef: mỗi kg dầu nhiều hơn fuelRef làm máy bay nặng thêm fuelWeight kg (0 = bỏ qua).
 */
export class Airliner {
  constructor(spec, env, opts = {}) {
    this.spec = spec;
    this.env = env;
    this.opts = { law: 'normal', autoLevel: false, autoRudder: true, crashFpm: 1000, fuelWeight: 0, fuelRef: 0, slip: 0, ditch: null, ...opts };
    this.events = [];
    this.reset({ pos: [0, 0, 0], hdg: 0, ias: 0, onGround: true });
  }

  /** Đặt lại trạng thái. hdg độ, ias kt. */
  reset({ pos, hdg = 0, ias = 0, onGround = true, gear = onGround, flaps = onGround ? 1 : 0, fuel = 1000, throttle = 0 }) {
    this.pos = pos.slice();
    this.V = ias / UNITS.KT;
    this.chi = hdg * DEG; // hướng bay so với không khí
    this.psi = this.chi; // hướng mũi
    this.gamma = 0; this.phi = 0; this.p = 0; this.n = 1; this.nFelt = 1; this.alpha = 0; this.beta = 0;
    this.theta = 0;
    this.onGround = onGround;
    this.gear = gear ? 1 : 0;
    this.gearDown = gear;
    this.flap = flaps; this.flapCmd = flaps;
    this.fuel = fuel; this.fuel0 = fuel;
    this.engines = Array.from({ length: this.spec.engines }, () => ({ n: throttle, failed: false, cut: false, rev: 0 }));
    this.hydraulic = true;
    this.flapLimit = 4; // nấc cánh tà lớn nhất còn dùng được
    this.authority = 1; // độ mạnh của cần lái (thủy lực yếu thì nhỏ hơn 1)
    this.extraCd = 0; // lực cản thêm do hư hỏng
    this.noseDrag = 0; // ma sát thêm khi mũi cọ đất
    this.ditched = false;
    this.damage = 0;
    this.crashed = null;
    this.landed = false; this.stopped = false;
    this.stall = false; this.aFloor = false;
    this.t = 0;
    this.vs = 0; this.gs = this.V; this.track = this.chi; this.agl = 0;
    this.turb = 0; this.wg = 0; this.lastWg = 0;
    this.flapOver = 0; this.overspeed = 0;
    this.ap = { on: false, alt: 0, hdg: 0, ias: 0, at: false, thr: throttle };
    this.altGearHold = 0;
    this.tailStruck = false;
    this.maxAgl = onGround ? 0 : 1e9;
    this.events.length = 0;
  }

  /** Nấc cánh tà lớn nhất đang thả được. */
  get maxFlap() { return Math.min(this.flapLimit, this.hydraulic ? 4 : 1); }
  get ias() { return this.V * Math.sqrt(rho(this.pos[1]) / 1.225) * UNITS.KT; }
  get hdgDeg() { return ((this.psi / DEG) % 360 + 360) % 360; }
  get fpm() { return this.vs * UNITS.FPM; }
  get bankDeg() { return this.phi / DEG; }
  get pitchDeg() { return this.theta / DEG; }
  /** Khối lượng hiện tại (kg), gồm phần dầu chênh so với mức chuẩn. */
  get mass() { return this.spec.mass + this.opts.fuelWeight * (this.fuel - this.opts.fuelRef); }
  /** Lực đẩy hiện tại của từng động cơ (N, âm là đảo chiều). */
  thrustOf(e) {
    const s = this.spec;
    const lapse = Math.max(0.3, 1 - this.V * s.lapse) * (0.25 + 0.75 * rho(this.pos[1]) / 1.225);
    return e.n * s.thrust * lapse - e.rev * s.thrust * 0.45;
  }
  /** Tốc độ thất tốc hiện tại (kt) với hệ số tải 1. */
  stallKt() {
    const s = this.spec, clmax = s.clmax + lerpTable(FLAPS.dCLmax, this.flap);
    return Math.sqrt((2 * this.mass * G) / (1.225 * s.wing * clmax)) * UNITS.KT;
  }

  /** Bật/tắt lái tự động, giữ độ cao, hướng và tốc độ hiện tại. */
  setAutopilot(on) {
    if (on && (this.onGround || this.crashed)) return false;
    this.ap.on = on;
    if (on) {
      this.ap.alt = Math.round(this.pos[1] * UNITS.FT / 100) * 100 / UNITS.FT;
      this.ap.hdg = this.psi; this.ap.ias = Math.round(this.ias / 5) * 5; this.ap.at = true;
      this.ap.thrI = undefined;
      this.ap.thr = this.engines.reduce((a, e) => a + e.n, 0) / this.engines.length;
    }
    return true;
  }

  _crash(why) {
    if (this.crashed) return;
    this.crashed = why;
    this.V = 0; this.gs = 0;
    this.events.push({ type: 'crash', why });
  }
  _damage(amount, why) {
    this.damage = Math.min(100, this.damage + amount);
    if (this.damage >= 100) this._crash(why || 'Kết cấu máy bay hư hại nặng');
  }

  /** Lái tự động: tính lệnh cần lái từ mục tiêu. */
  _autopilot(c) {
    const ap = this.ap;
    const err = wrapPi(ap.hdg - this.psi);
    const phiT = clamp(err * 1.6, -25 * DEG, 25 * DEG);
    // rollRate: phần giữ cánh đã ngắt mà không báo, máy bay tự nghiêng với tốc độ này (rad/s)
    c.roll = ap.rollRate ? clamp(ap.rollRate / this.spec.pMax, -1, 1) : clamp((phiT - this.phi) * 2.2 - this.p * 0.8, -1, 1);
    let vsT = clamp((ap.alt - this.pos[1]) * 0.06 + (ap.vsff || 0), -9, ap.vsMax || 9);
    // Ưu tiên tốc độ khi leo: máy bay yếu thì leo chậm lại thay vì mất tốc
    if (vsT > 0) vsT *= clamp(1 - (ap.ias - this.ias - 3) / 22, 0.1, 1);
    const gT = Math.asin(clamp(vsT / Math.max(this.V, 30), -0.3, 0.3));
    c.pitch = clamp((gT - this.gamma) * 7, -1, 1);
    if (ap.at) {
      const e = ap.ias - this.ias;
      ap.thrI = clamp((ap.thrI ?? ap.thr) + e * 0.012 * this._dt, 0, 1);
      ap.thr = clamp(ap.thrI + e * 0.03, 0, 1);
      c.throttle = ap.thr;
    }
    c.yaw = 0;
  }

  /** Tiến một bước dt giây với lệnh c (makeControls). */
  step(dt, c) {
    if (this.crashed) return;
    const s = this.spec, o = this.opts;
    this.t += dt;
    this._dt = dt;
    if (this.ap.on) this._autopilot(c);

    // ---- Hệ thống: càng, cánh tà, động cơ, nhiên liệu ----
    if (c.gear !== this.gearDown) {
      // Không thu càng khi bánh còn trên đất; mất thủy lực thì chỉ thả được
      if (c.gear || (this.hydraulic && !this.onGround)) this.gearDown = c.gear;
    }
    const gearRate = this.hydraulic ? 1 / 7 : 1 / 22;
    this.gear = clamp(this.gear + (this.gearDown ? gearRate : -gearRate) * dt, 0, 1);
    this.flapCmd = clamp(c.flaps, 0, this.maxFlap);
    const fr = this.hydraulic ? 0.45 : 0.15;
    this.flap += clamp(this.flapCmd - this.flap, -fr * dt, fr * dt);

    let thr = clamp(c.throttle, 0, 1);
    if (this.aFloor && !this.onGround) thr = 1;
    let T = 0, burn = 0, asym = 0, dead = 0;
    this.engines.forEach((e, i) => {
      const alive = !e.failed && !e.off && !e.cut && this.fuel > 0;
      const target = alive ? thr : 0;
      e.n += (target - e.n) * Math.min(1, dt / s.spool);
      const revT = alive && this.onGround && c.reverse ? 1 : 0;
      e.rev += (revT - e.rev) * Math.min(1, dt / 2);
      const t = this.thrustOf(e);
      T += t;
      if (!alive) dead++;
      asym += (i < s.engines / 2 ? 1 : -1) * t; // dương: lệch về động cơ trái mạnh hơn → mũi quay phải
      if (alive) burn += s.burn * (s.idle + (1 - s.idle) * Math.max(e.n, e.rev));
    });
    const hadFuel = this.fuel > 0;
    this.fuel = Math.max(0, this.fuel - burn * dt);
    if (hadFuel && this.fuel <= 0) this.events.push({ type: 'flameout' });

    const r = rho(this.pos[1]);
    const qS = 0.5 * r * this.V * this.V * s.wing;
    const cl0 = s.cl0 + lerpTable(FLAPS.dCL0, this.flap);
    const clmax = s.clmax + lerpTable(FLAPS.dCLmax, this.flap) - (c.spoiler ? 0.3 : 0);
    const cdx = s.cd0 + lerpTable(FLAPS.dCD, this.flap) + this.gear * s.cdGear + (c.spoiler || (this.onGround && this.landed) ? 0.07 : 0) + dead * (s.windmill || 0) + this.extraCd;

    // Gió và nhiễu động
    const air = this.env.air(this.pos, this.t);
    this.turb = air.turb;
    const tt = this.t;
    const wg = air.turb * 4.2 * (0.55 * Math.sin(tt * 1.9) + 0.3 * Math.sin(tt * 4.3 + 1.2) + 0.25 * Math.sin(tt * 7.7 + 0.4));

    if (this.ditched) this._float(dt);
    else if (this.onGround) this._ground(dt, c, T, qS, cl0, cdx, r);
    else this._air(dt, c, T, qS, cl0, clmax, cdx, asym, air, wg);
    if (this.crashed) return;

    // ---- Quá tốc ----
    const ias = this.ias;
    const vfe = s.vfe[Math.round(this.flap)] || 999;
    if (this.flap > 0.5 && ias > vfe + 8) { this.flapOver += dt; this._damage(dt * 3, 'Gãy cánh tà vì bay quá nhanh'); } else this.flapOver = 0;
    if (this.gear > 0.1 && ias > s.vle + 15) this._damage(dt * 3, 'Càng máy bay bị gió xé rách');
    if (ias > s.vmo + 6) { this.overspeed += dt; if (ias > s.vmo + 30) this._damage(dt * 4, 'Vượt tốc độ giới hạn, vỡ kết cấu'); } else this.overspeed = 0;
  }

  _air(dt, c, T, qS, cl0, clmax, cdx, asym, air, wg) {
    const s = this.spec, o = this.opts, m = this.mass;
    const normal = o.law === 'normal';

    // ---- Lăn (nghiêng cánh) ----
    let pCmd;
    if (Math.abs(c.roll) > 0.04) pCmd = c.roll * s.pMax * this.authority;
    else if (o.autoLevel) pCmd = -this.phi * 0.7;
    else if (normal && Math.abs(this.phi) > 33 * DEG) pCmd = -Math.sign(this.phi) * (Math.abs(this.phi) - 33 * DEG) * 0.8;
    else pCmd = normal ? 0 : this.phi * 0.04; // không bảo vệ: cánh từ từ chúi thêm
    if (this.stall && !normal) pCmd += Math.sin(this.t * 2.3) * 0.25;
    this.p += (pCmd - this.p) * Math.min(1, dt / s.pLag);
    this.phi += this.p * dt;
    if (normal) this.phi = clamp(this.phi, -67 * DEG, 67 * DEG);
    else this.phi = wrapPi(this.phi);

    // ---- Hệ số tải ----
    const base = Math.cos(this.gamma) / Math.max(0.2, Math.cos(this.phi));
    let nCmd = (normal ? base : Math.cos(this.gamma) * 0.98) + c.pitch * s.nGain * this.authority;
    const theta = this.gamma + this.alpha;
    if (normal) {
      if (theta > 25 * DEG && c.pitch > 0) nCmd = Math.min(nCmd, base);
      if (theta < -15 * DEG && c.pitch < 0) nCmd = Math.max(nCmd, base);
      const nProt = (qS * clmax * 0.9) / (m * G);
      if (nCmd > nProt) nCmd = nProt;
      this.aFloor = this.ias < this.stallKt() * 1.06 && !this.onGround;
      nCmd = clamp(nCmd, -1, 2.5);
    } else nCmd = clamp(nCmd, -1.5, 3.2);
    this.n += (nCmd - this.n) * Math.min(1, dt / s.nLag);

    const clReq = (this.n * m * G) / Math.max(qS, 1);
    let cl = clReq, nAct = this.n;
    const wasStall = this.stall;
    if (clReq > clmax) {
      cl = clmax * (normal ? 1 : 0.82);
      nAct = (cl * qS) / (m * G);
      this.stall = true;
    } else this.stall = false;
    if (this.stall && !wasStall) this.events.push({ type: 'stall' });
    this.alpha = clamp((cl - cl0) / s.cla, -0.1, 0.35);
    if (this.stall && !normal) this.alpha = Math.min(0.4, this.alpha + 0.08);

    // ---- Trượt ngang (bàn đạp, động cơ lệch) ----
    let betaT = c.yaw * 0.14 * (o.slip || 1);
    const asymN = asym / (s.thrust * s.engines);
    // Lái tự động cũng tự đạp bàn đạp bù động cơ lệch
    if (!o.autoRudder && !this.ap.on) betaT += asymN * 0.3;
    this.beta += (betaT - this.beta) * Math.min(1, dt / 1.2);

    const cd = cdx + s.k * cl * cl + 0.6 * this.beta * this.beta;
    const D = qS * cd;
    const V = Math.max(this.V, 20);
    const gDot = (G / V) * (nAct * Math.cos(this.phi) - Math.cos(this.gamma));
    const chiDot = (G / V) * (nAct * Math.sin(this.phi)) / Math.max(0.3, Math.cos(this.gamma)) + this.beta * (o.slip ? 0.12 : -0.12);
    const vDot = (T * Math.cos(this.alpha) - D) / m - G * Math.sin(this.gamma);
    this.gamma = clamp(this.gamma + gDot * dt, -1.4, 1.4);
    this.chi = wrapPi(this.chi + chiDot * dt);
    this.V = Math.max(5, this.V + vDot * dt);
    this.psi = wrapPi(this.chi + this.beta);
    this.theta = this.gamma + this.alpha;

    // Gia tốc mà khách cảm nhận (gồm gió giật thẳng đứng)
    const dw = (wg - this.lastWg) / dt;
    this.lastWg = wg;
    this.nFelt += (nAct + (dw / G) * 0.3 - this.nFelt) * Math.min(1, dt / 0.25);
    this.phi += (air.turb * 0.6 * Math.sin(this.t * 3.1 + 0.5)) * dt * 0.4;

    const cg = Math.cos(this.gamma);
    const vx = Math.sin(this.chi) * cg * this.V + air.wind[0];
    const vz = -Math.cos(this.chi) * cg * this.V + air.wind[2];
    const vy = Math.sin(this.gamma) * this.V + wg * 0.35;
    this.pos[0] += vx * dt; this.pos[1] += vy * dt; this.pos[2] += vz * dt;
    this.vs = vy; this.gs = Math.hypot(vx, vz); this.track = Math.atan2(vx, -vz);

    const gnd = this.env.ground(this.pos[0], this.pos[2]);
    this.agl = this.pos[1] - gnd.h;
    if (this.agl > this.maxAgl) this.maxAgl = this.agl;
    if (this.agl <= 0) this._touchdown(gnd);
  }

  _touchdown(gnd) {
    const s = this.spec;
    const fpm = Math.max(0, -this.vs * UNITS.FPM);
    const bank = Math.abs(this.phi / DEG);
    const pitch = this.theta / DEG;
    if (gnd.water) return this._ditch(fpm, bank, pitch);
    if (!gnd.rwy) {
      return this._crash(this.gear > 0.9 && fpm < 900 && this.gamma > -0.12 ? 'Hạ cánh ngoài đường băng' : 'Đâm vào địa hình');
    }
    if (this.gear < 0.9) return this._crash('Hạ cánh bằng bụng vì chưa thả càng');
    if (bank > 10) return this._crash('Đầu cánh quệt xuống đường băng');
    if (fpm > this.opts.crashFpm) return this._crash('Chạm đất quá mạnh, gãy càng');
    if (pitch > s.tailDeg) { this._damage(30); this.tailStruck = true; }
    if (bank > 6) this._damage(18);
    if (fpm > 600) this._damage((fpm - 600) / 8);
    const crab = Math.abs(wrapPi(this.track - this.psi)) / DEG;
    if (crab > 8) this._damage((crab - 8) * 3);
    this.onGround = true;
    this.pos[1] = gnd.h;
    this.gs = this.gs * Math.cos(crab * DEG);
    this.V = this.gs;
    this.psi = this.track; // bánh xe kéo mũi thẳng theo hướng chạy
    this.gamma = 0; this.p = 0; this.beta = 0;
    this.phi = 0;
    this.landed = this.maxAgl > 45; // chạm lại ngay sau khi cất cánh thì chưa tính là hạ cánh
    this.ap.on = false;
    if (!this.landed) { this.events.push({ type: 'bounce', fpm }); return; }
    this.events.push({ type: 'touchdown', fpm, bank, pitch, crab, rwy: gnd.rwy, airport: gnd.rwy.id });
  }

  /** Chạm mặt nước: nổi được nếu chuyến này cho đáp nước và đáp đủ êm, không thì rơi. */
  _ditch(fpm, bank, pitch) {
    const d = this.opts.ditch;
    if (!d) return this._crash('Rơi xuống biển');
    if (this.gear > 0.1) return this._crash('Đáp nước khi càng còn thả, máy bay lật');
    if (bank > d.maxBank) return this._crash('Đầu cánh chạm nước trước, máy bay lật');
    if (this.ias > d.maxKt) return this._crash('Chạm nước quá nhanh');
    if (fpm > d.maxFpm) return this._crash('Chạm nước quá mạnh');
    if (pitch < d.minPitch) return this._crash('Mũi cắm xuống nước');
    if (pitch > d.maxPitch) return this._crash('Mũi ngóc quá cao, đuôi gãy khi chạm nước');
    this.onGround = true; this.landed = true; this.ditched = true;
    this.pos[1] = 0; this.vs = 0; this.gamma = 0; this.p = 0; this.beta = 0; this.ap.on = false;
    this.events.push({ type: 'ditch', fpm, bank, pitch, kt: this.ias });
  }

  /** Trôi trên mặt nước tới khi dừng. */
  _float(dt) {
    this.gs = Math.max(0, this.gs - (2.5 + this.gs * 0.09) * dt);
    this.V = this.gs;
    this.theta += (0.03 - this.theta) * Math.min(1, dt / 1.5); this.phi *= Math.max(0, 1 - dt * 2);
    this.alpha = this.theta;
    this.nFelt += (1 - this.nFelt) * Math.min(1, dt / 0.3);
    this.pos[0] += Math.sin(this.chi) * this.gs * dt; this.pos[2] -= Math.cos(this.chi) * this.gs * dt;
    this.agl = 0;
    if (this.gs <= 0 && !this.stopped) { this.stopped = true; this.events.push({ type: 'stopped', rwy: null }); }
  }

  _ground(dt, c, T, qS, cl0, cdx, r) {
    const s = this.spec, m = this.mass;
    // Xoay mũi khi cất cánh
    const iasKt = this.ias;
    if (c.pitch > 0.1 && iasKt > s.vr * 0.82) this.theta += c.pitch * 3.2 * DEG * dt;
    else this.theta = Math.max(0, this.theta - 3 * DEG * dt);
    this.theta = Math.max(0, this.theta);
    if (this.theta > s.tailDeg * DEG && !this.tailStruck) { this.tailStruck = true; this._damage(30); this.events.push({ type: 'tailstrike' }); }
    const cl = cl0 + s.cla * this.theta;
    const L = qS * cl;
    const N = Math.max(0, m * G - L);
    const brake = c.brake || (this.landed && c.throttle < 0.15);
    const rw = this.env.ground(this.pos[0], this.pos[2]).rwy, grass = !!(rw && rw.ap.grass);
    const mu = (brake ? (grass ? 0.24 : 0.32) * (s.brakeK || 1) : grass ? 0.05 : 0.018) + (this.landed ? this.noseDrag : 0);
    const a = (T - qS * (cdx + s.k * cl * cl) - mu * N * Math.sign(this.gs || 1)) / m;
    this.gs = Math.max(0, this.gs + a * dt);
    if (this.gs === 0 && T > 0 && a > 0) this.gs = a * dt;
    const steer = this.gs < 25 ? 0.32 * Math.min(1, this.gs / 2) : 0.05;
    let yaw = c.yaw;
    // Trợ lái khi chạy đà (mức dễ): tự bám tim đường băng nếu không đạp bàn đạp
    if (this.opts.rollout && Math.abs(yaw) < 0.05 && this.gs > 3) {
      const g0 = this.env.ground(this.pos[0], this.pos[2]);
      if (g0.rwy) {
        const h = g0.rwy.ap.hdg * DEG;
        const fwd = Math.cos(wrapPi(this.psi - h)) >= 0 ? h : h + Math.PI;
        const sign = fwd === h ? 1 : -1;
        const want = wrapPi(fwd - clamp(g0.rwy.cross * sign * 0.012, -0.12, 0.12));
        yaw = clamp(wrapPi(want - this.psi) * 3 / Math.max(steer, 0.05) * 0.2, -1, 1);
      }
    }
    this.psi = wrapPi(this.psi + yaw * steer * dt);
    this.chi = this.psi; this.track = this.psi;
    this.V = this.gs; this.vs = 0; this.gamma = 0; this.alpha = this.theta;
    this.phi *= Math.max(0, 1 - dt * 4);
    this.nFelt += (1 - this.nFelt) * Math.min(1, dt / 0.15);
    this.pos[0] += Math.sin(this.psi) * this.gs * dt;
    this.pos[2] += -Math.cos(this.psi) * this.gs * dt;
    const gnd = this.env.ground(this.pos[0], this.pos[2]);
    this.pos[1] = gnd.h; this.agl = 0;
    if (gnd.water) return this._crash('Lao xuống biển');
    if (!gnd.rwy) {
      if (this.gs > 9) return this._crash('Trượt khỏi đường băng');
      this.gs *= Math.max(0, 1 - dt * 2);
    }
    if (L > m * G * 1.01 && !this.landed) {
      this.onGround = false;
      this.gamma = 0.03; this.n = 1; this.chi = this.psi;
      this.pos[1] += 0.05;
      this.maxAgl = 0;
      this.events.push({ type: 'liftoff' });
    }
    if (this.landed && this.gs < 1 && !this.stopped) {
      this.stopped = true;
      this.events.push({ type: 'stopped', rwy: gnd.rwy });
    }
  }
}
