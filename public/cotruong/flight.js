// Cơ Trưởng — luật chơi một chuyến bay: lịch bay, hài lòng hành khách, sự cố, kết quả.
import { PLANES as OWN_PLANES, DIFFICULTY, AIRPORTS, COMFORT, UNITS, ECONOMY, FUEL, UPGRADES } from './data.js';
import { REAL_PLANES, REAL_RULES } from './real.js';
import { Incident } from './incidents.js';
import { groundAt, placeOf, makeAir, activeRunway, ilsFor, nearestAirport } from './terrain.js';
import { Airliner, rho } from './sim.js';
import { upgradedSpec } from './economy.js';

/** Mọi loại máy bay bay được: của hãng và của các chuyến có thật. */
const PLANES = { ...OWN_PLANES, ...REAL_PLANES };

/** Bộ sinh số ngẫu nhiên có hạt giống (tất định). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Định dạng tiền Việt. */
export const money = (v) => (v < 0 ? '−' : '') + Math.round(Math.abs(v)).toLocaleString('vi-VN') + ' ₫';

/** Thời gian bay dự kiến (giây) cho một chuyến ở mức độ khó, với máy bay spec. */
export function scheduleFor(def, diff, spec = PLANES[def.plane]) {
  if (def.real) return def.sched;
  const a = AIRPORTS[def.from], b = AIRPORTS[def.to];
  const air = def.start && def.start.air;
  // Quãng đường thật: sân đi → điểm vào tiếp cận (15 km trước đường băng hướng ngược gió) → sân đến
  const ils = ilsFor(b, activeRunway(b, (def.weather.wind || [0])[0]));
  const e = ils.point(15000);
  const dist = air ? air.dist : Math.hypot(a.x - e[0], a.z - e[2]) + 15000;
  const v = (spec.cruiseKt / UNITS.KT) * 0.78;
  return Math.round((dist / v + (air ? 70 : 170)) * diff.sched * (def.schedBonus || 1));
}

/** Lượng dầu dự kiến cần để bay hết chuyến, chưa có dự phòng (kg). */
export function fuelNeed(def, spec = PLANES[def.plane]) {
  const base = scheduleFor(def, { sched: 1 }, spec) / (def.schedBonus || 1);
  return spec.burn * spec.engines * (spec.fuelLoad * base + (def.start && def.start.air ? FUEL.reserveAir : FUEL.reserve));
}

/** Lượng dầu nạp (kg): x lần mức cần, mặc định theo gợi ý của mức độ khó. */
export const fuelFor = (def, diff, spec = PLANES[def.plane], x = diff.fuel) => Math.round(fuelNeed(def, spec) * x);

/** Số khách của chuyến khi bay bằng máy bay spec: máy bay nhỏ kín chỗ tương ứng, máy bay lớn chỉ thêm được tới giới hạn nhu cầu. */
export function paxFor(def, spec = PLANES[def.plane]) {
  const base = PLANES[def.plane];
  return Math.round(Math.min(spec.seats * def.pax / base.seats, def.pax * (spec.seats > base.seats ? ECONOMY.bigPlaneDemand : 1)));
}

export class Flight {
  /**
   * @param def  một phần tử của FLIGHTS
   * @param diffId 'de' | 'thuong' | 'kho' | 'ac'
   * @param plan  { plane, up, fuelX, damage }: máy bay chọn bay, bậc nâng cấp, mức dầu mua, hư hại chưa sửa (%)
   */
  constructor(def, diffId, seed = def.id * 7919 + 13, plan = {}) {
    this.def = def;
    this.diff = DIFFICULTY[diffId] || DIFFICULTY.thuong;
    const up = plan.up || {};
    this.spec = def.real ? REAL_PLANES[def.plane] : upgradedSpec(plan.plane || def.plane, up);
    this.satK = this.diff.sat * (1 - UPGRADES.items.seat.step * (up.seat || 0)) * (def.real ? REAL_RULES.satK : 1); // khách khó tính tới mức nào
    this.radarRange = UPGRADES.items.radar.range[up.radar || 0];
    this.stormSeen = new Set();
    this.rand = rng(seed);
    this.air = makeAir(def.weather, this.diff, seed % 97);
    this.env = { ground: groundAt, air: (p, t) => this.air.at(p, t) };
    const d = this.diff;
    const fuel = def.real ? def.fuelKg : fuelFor(def, d, this.spec, plan.fuelX || d.fuel);
    this.sim = new Airliner(this.spec, this.env, { law: d.law, autoLevel: d.autoLevel, autoRudder: d.autoRudder, crashFpm: d.crashFpm, rollout: d.law === 'normal' && d.rings, slip: def.real ? 2 : 0, fuelWeight: def.real ? 0 : FUEL.weight, fuelRef: def.real ? 0 : fuelFor(def, DIFFICULTY.thuong, this.spec) });
    this.from = AIRPORTS[def.from];
    this.setDest(placeOf(def.to));
    this.sched = scheduleFor(def, d, this.spec);
    this.minSat = def.minSat + d.minSat;
    this.quietAgl = Math.min(COMFORT.quietAgl, def.cruiseFt * 0.6);
    this.pax = def.real ? def.pax : paxFor(def, this.spec);
    const air = def.start && def.start.air;
    this.leg = 0; // số chặng đã nhảy tới (chuyến có thật)
    this.legT = null; // lúc vào chặng gần nhất
    if (air) {
      const p = this.ils.point(air.dist);
      p[1] = this.dest.elev + air.alt / UNITS.FT;
      this.sim.reset({ pos: p, hdg: this.landHdg + (air.out ? 180 : 0), ias: Math.min(air.ias, this.spec.vfe[1] - 10), onGround: false, gear: false, flaps: 1, fuel, throttle: 0.45 });
      this.airborne = true;
    } else {
      this.depHdg = activeRunway(this.from, this.air.from);
      const h = this.depHdg * Math.PI / 180, back = this.from.len / 2 - 90;
      const pos = [this.from.x - Math.sin(h) * back, this.from.elev, this.from.z + Math.cos(h) * back];
      this.sim.reset({ pos, hdg: this.depHdg, onGround: true, flaps: 1, fuel });
      this.airborne = false;
    }
    this.damage0 = plan.damage || 0;
    this.sim.damage = this.damage0;
    this.t = 0;
    this.clockRef = def.real && def.real.clock != null ? { h: def.real.clock, t: 0 } : null;
    this.holdT = 0;
    this.sat = COMFORT.start + UPGRADES.items.seat.start * (up.seat || 0);
    this.belt = true;
    this.beltQuiet = 0;
    this.turbBeltOff = 0;
    this.injuries = 0;
    this.msgs = [];
    this.flashes = [];
    this.result = null;
    this.touch = null;
    this.emergency = null;
    this.pa = 0; // số lần trấn an còn hiệu lực
    this.fear = 0;
    this.stats = { maxBank: 0, maxG: 1, minG: 1, beltViol: 0, service: 0 };
    this.lastPhase = '';
    this.callouts = [];
    this.events = (def.events || []).map((e) => ({ ...e, done: false }));
    this.incident = def.real ? new Incident(this) : null;
    if (!def.real && !this.events.length && this.rand() < d.randomEvent) this.events.push(this._randomEvent());
    if (def.real) this.say(`${def.code}, ngày ${def.real.date}. ${def.real.role}. Khách đã lên đủ, sẵn sàng cất cánh.`, 'info', 8);
    else this.say(`${def.code} ${this.from.name} → ${this.dest.name}. ${air ? 'Đang tiếp cận, chúc may mắn!' : 'Hành khách đã lên đủ, sẵn sàng cất cánh.'}`, 'info');
  }

  _randomEvent() {
    const r = this.rand();
    if (r < 0.3) return { type: 'engine', atFt: 1500 + Math.round(this.rand() * 2500), random: true };
    if (r < 0.5) return { type: 'birds', atFt: 300 + Math.round(this.rand() * 500), random: true };
    if (r < 0.75) return { type: 'cat', atT: 40 + Math.round(this.rand() * this.sched * 0.4), random: true };
    return { type: 'hydraulic', atT: Math.round(this.sched * (0.3 + this.rand() * 0.25)), random: true };
  }

  /** Các ổ giông radar đang thấy (tính tới mép ổ giông). */
  radarStorms() {
    const p = this.sim.pos;
    return this.air.storms.filter((s) => Math.hypot(s.x - p[0], s.z - p[2]) - s.r <= this.radarRange);
  }
  /** Hư hại do chính chuyến này gây ra (%). */
  get newDamage() { return this.sim.damage - this.damage0; }

  /** Đổi sân bay đích (chuyển hướng khẩn cấp). */
  setDest(ap) {
    this.dest = ap;
    this.landHdg = activeRunway(ap, this.air.from);
    this.ils = ilsFor(ap, this.landHdg);
  }

  say(text, kind = 'info', dur = 6) { this.msgs.push({ text, kind, dur, t: this.t }); }

  get distDest() { return Math.hypot(this.sim.pos[0] - this.dest.x, this.sim.pos[2] - this.dest.z); }
  get aglFt() { return this.sim.agl * UNITS.FT; }
  /** Giai đoạn bay hiện tại. */
  get phase() {
    const s = this.sim;
    if (s.landed) return 'landed';
    if (s.onGround) return 'ground';
    const q = this.quietAgl;
    if (this.aglFt < q && !this.airborneLong) return 'climb';
    if (this.distDest < COMFORT.quietDist || this.aglFt < q) return 'approach';
    return 'cruise';
  }
  /** Bay bằng yên tĩnh: có thể tắt đèn thắt dây để phục vụ. */
  get quiet() { return !this.incident && this.phase === 'cruise' && this.sim.turb < 0.25; }
  /** Đang khởi động máy ở sân đi: lịch bay lùi lại theo, không tính trễ. */
  holdClock(dt) { this.sched += dt; this.holdT += dt; if (this.clockRef) this.clockRef.t += dt; }
  /** Giờ thật (giờ lẻ) của chuyến có thật, null nếu nguồn không ghi. */
  get realClock() { return this.clockRef ? this.clockRef.h + (this.t - this.clockRef.t) / 3600 : null; }
  /** Số chặng còn phải nhảy tới trước chặng có sự cố. */
  get legsLeft() { return (this.def.legs || []).length - this.leg; }

  /** Bật lái tự động lúc leo của chuyến có thật: tự leo theo đường bay của chuyến. */
  climbAp() {
    const { climb } = this.def, s = this.sim;
    if (!s.setAutopilot(true)) return false;
    s.ap.alt = climb.alt / UNITS.FT; s.ap.hdg = (climb.hdg ?? this.depHdg) * Math.PI / 180;
    if (climb.vs) s.ap.vsMax = climb.vs;
    return true;
  }
  /** Yêu cầu nhảy sang chặng sau (làm ở cuối bước mô phỏng). */
  nextLeg() { this.legWanted = true; }
  /** Nhảy sang chặng sau của chuyến có thật: đặt máy bay ở chỗ mới, giữ hư hại, bay bằng lái tự động. */
  _enterLeg(ctl) {
    const L = this.def.legs[this.leg++], s = this.sim, dmg = s.damage, fuel0 = s.fuel0;
    this.legWanted = false;
    const y = this.dest.elev + L.alt / UNITS.FT, k = Math.sqrt(rho(y) / 1.225);
    // Lùi thêm quãng bay bình thường, để sự cố vẫn xảy ra ở đúng khoảng cách dist
    const p = this.ils.point(L.dist + REAL_RULES.lead * L.ias / UNITS.KT / k);
    p[1] = y;
    s.reset({ pos: p, hdg: this.landHdg, ias: L.ias, onGround: false, gear: false, flaps: 0, fuel: L.fuel || s.fuel, throttle: 0.8 });
    s.V /= k; // ias là tốc độ đồng hồ, trên cao tốc độ thật lớn hơn nhiều
    s.damage = dmg; s.fuel0 = fuel0;
    s.setAutopilot(true);
    s.ap.ias = L.ias;
    if (L.apAlt) s.ap.alt = L.apAlt / UNITS.FT;
    // Cần lái của người chơi phải khớp với máy bay ở chặng mới
    Object.assign(ctl, { pitch: 0, roll: 0, yaw: 0, throttle: 0.8, gear: false, flaps: 0, spoiler: false });
    this.legFuel = L.fuel || 0;
    this.legT = this.t; this.airborneLong = true;
    this.clockRef = L.clock != null ? { h: L.clock - REAL_RULES.lead / 3600, t: this.t } : null;
    this.stats.maxG = this.stats.minG = 1; this.stats.maxBank = 0;
    this.incident.onLeg();
  }
  get late() { return this.t - this.sched; }

  setBelt(on) {
    if (this.belt === on) return;
    this.belt = on;
    this.say(on ? 'Đèn thắt dây an toàn: BẬT' : 'Đèn thắt dây an toàn: TẮT, tiếp viên bắt đầu phục vụ', 'belt', 3);
  }

  /** Một thao tác trên bảng của chuyến có thật (id trong ACTIONS). */
  act(id) { return this.incident ? this.incident.action(id) : false; }

  /** Phát thanh trấn an hành khách. */
  announce() {
    if (this.fear > 0) {
      const back = Math.min(this.fear, COMFORT.paCalm);
      this.sat = Math.min(100, this.sat + back);
      this.fear = 0;
      this.say(`Cơ trưởng phát thanh trấn an. Khách bình tĩnh lại (+${Math.round(back)}%).`, 'good');
      return true;
    }
    this.say('Không có gì cần thông báo lúc này.', 'info', 3);
    return false;
  }

  _scare(amount, text) {
    const v = amount * this.satK;
    this.sat = Math.max(0, this.sat - v);
    this.fear += v;
    if (text) this.say(text, 'bad', 8);
  }

  _trigger(e) {
    const s = this.sim;
    e.done = true;
    if (e.type === 'engine' || e.type === 'birds') {
      s.engines[1].failed = true;
      this.emergency = 'engine';
      this._scare(COMFORT.fear, e.type === 'birds'
        ? 'CHIM BAY VÀO ĐỘNG CƠ 2! Động cơ tắt. Giữ hướng bằng bàn đạp Q/E, bấm K trấn an khách.'
        : 'ĐỘNG CƠ 2 HỎNG! Còn một động cơ. Giữ hướng bằng bàn đạp Q/E, bấm K trấn an khách.');
      if (!this.diff.autoRudder) this.say('Máy bay sẽ bị kéo lệch sang phải: đạp Q để giữ thẳng.', 'warn', 8);
      this.say('Được phép hạ cánh ở sân bay gần nhất.', 'info', 8);
    } else if (e.type === 'medical') {
      const ap = nearestAirport(s.pos[0], s.pos[2], this.from.id);
      this.emergency = 'medical';
      this.medicalDeadline = this.t + e.limit * this.diff.sched * Math.max(1, PLANES[this.def.plane].cruiseKt / this.spec.cruiseKt);
      this.setDest(ap);
      this._scare(COMFORT.fear * 0.5, `Hành khách ghế 14C lên cơn đau tim! Chuyển hướng hạ cánh gấp xuống ${ap.name} (${ap.id}).`);
    } else if (e.type === 'hydraulic') {
      s.hydraulic = false;
      this.emergency = this.emergency || 'hydraulic';
      this._scare(COMFORT.fear * 0.6, 'MẤT ÁP SUẤT THỦY LỰC! Cánh tà kẹt ở 1, càng phải thả bằng trọng lực (chậm). Hạ cánh nhanh hơn bình thường.');
    } else if (e.type === 'cat') {
      this.catUntil = this.t + 22;
      this.say('Nhiễu động không khí trong lành phía trước! Bật đèn thắt dây ngay (B).', 'warn', 6);
    }
  }

  /** Cập nhật dt giây (tự chia bước nhỏ). ctl: lệnh điều khiển của người chơi. */
  update(dt, ctl) {
    if (this.result) return;
    const h = 1 / 60;
    let left = dt;
    while (left > 1e-6 && !this.result) {
      const d = Math.min(h, left);
      left -= d;
      this._step(d, ctl);
    }
  }

  _step(dt, ctl) {
    const s = this.sim, d = this.diff, C = COMFORT;
    this.t += dt;
    if (this.catUntil && this.t < this.catUntil) {
      const base = this.env.air;
      this.sim.env = { ground: groundAt, air: (p, t) => { const a = base(p, t); return { ...a, turb: Math.max(a.turb, 0.85 * d.turb) }; } };
    } else if (this.catUntil) { this.sim.env = this.env; this.catUntil = 0; }
    s.step(dt, this.incident ? this.incident.controls(ctl, dt) : ctl);
    for (const e of s.events) this._simEvent(e);
    s.events.length = 0;
    if (this.result) return;
    if (this.incident) {
      this.incident.update(dt);
      if (this.result) return;
      if (this.incident.departing) {
        if (s.ap.on) s.ap.ias = Math.min(this.spec.cruiseKt, s.flap > 0.1 ? this.spec.vfe[Math.ceil(s.flap)] - 10 : 999, s.gear > 0 ? this.spec.vle - 10 : 999);
        if (this.legsLeft && !s.onGround && s.pos[1] * UNITS.FT > REAL_RULES.legFt) this.legWanted = true;
      }
      if (this.legWanted) { this._enterLeg(ctl); return; }
    }
    if (!s.onGround && !this.airborne) this.airborne = true;
    if (this.airborne && this.aglFt > this.quietAgl) this.airborneLong = true;

    // Sự cố theo kịch bản
    for (const e of this.events) {
      if (e.done) continue;
      if (e.atFt != null && !s.onGround && !s.landed && this.aglFt >= e.atFt) this._trigger(e);
      if (e.atT != null && this.t >= e.atT && !s.onGround) this._trigger(e);
    }

    // ---- Hài lòng hành khách ----
    const ph = this.phase;
    const bank = Math.abs(s.bankDeg), g = s.nFelt;
    this.stats.maxBank = Math.max(this.stats.maxBank, bank);
    this.stats.maxG = Math.max(this.stats.maxG, g); this.stats.minG = Math.min(this.stats.minG, g);
    let loss = 0, gain = 0;
    if (bank > C.bankFree) loss += (bank - C.bankFree) * C.bankLoss;
    if (g > C.gHigh) loss += (g - C.gHigh) * C.gLoss;
    if (g < C.gLow) loss += (C.gLow - g) * C.gLoss;
    const fpm = Math.abs(s.fpm);
    if (!this.incident && !s.onGround && fpm > C.vsLimitFpm) loss += ((fpm - C.vsLimitFpm) / 1000) * C.vsLoss;
    // Chuyến có thật buộc phải xuống nhanh và bay trượt cạnh nên không trừ hai khoản này; bay êm thì khách dần bình tĩnh
    if (!this.incident) loss += Math.abs(s.beta) * C.sideslip;
    else if (this.emergency && loss === 0) gain += REAL_RULES.calmGain;
    const turb = s.turb;
    if (turb > 0.25 && !s.onGround) {
      if (this.belt) loss += turb * C.turbBeltOn;
      else {
        loss += turb * C.turbBeltOff;
        this.turbBeltOff += dt * (turb - 0.25);
        if (this.turbBeltOff > 2.5) {
          this.turbBeltOff = 0; this.injuries++;
          this.say(`Một hành khách bị ngã vì không thắt dây khi máy bay xóc! (${this.injuries} người bị thương)`, 'bad', 6);
          this.sat = Math.max(0, this.sat - 4 * this.satK);
        }
      }
    }
    if (this.quiet) {
      if (this.belt) { this.beltQuiet += dt; if (this.beltQuiet > C.beltBoredAfter) loss += C.beltBored; }
      else { gain += C.service; this.stats.service += dt; }
    } else {
      this.beltQuiet = 0;
      if (!this.belt && ph !== 'landed') { loss += C.beltOffBad; this.stats.beltViol += dt; }
    }
    if (this.late > 0 && !s.landed) loss += C.late;
    if (s.overspeed > 0) loss += C.overspeed;
    this.sat = clamp(this.sat - loss * this.satK * dt + gain * dt, 0, 100);

    for (const st of this.radarStorms()) {
      if (this.stormSeen.has(st)) continue;
      this.stormSeen.add(st);
      const km = Math.max(0, Math.hypot(st.x - s.pos[0], st.z - s.pos[2]) - st.r) / 1000;
      this.say(`Radar thấy ổ giông cách ${km.toFixed(0)} km, xem trên bản đồ.`, 'warn', 5);
    }

    // Sét đánh trong ổ giông
    const a = this.air.at(s.pos, s.t);
    if (a.storm > 0.35 && this.rand() < d.lightning * 0.16 * a.storm * dt) {
      const hit = a.storm > 0.75 && this.rand() < 0.45;
      this.flashes.push({ t: this.t, hit });
      if (hit) {
        s._damage(3);
        this._scare(C.lightning, 'Sét đánh trúng thân máy bay! Khách hoảng sợ.');
      }
    }

    if (ph !== this.lastPhase) { this._phaseHint(ph); this.lastPhase = ph; }

    // Điều kiện thất bại khi đang bay
    if (this.emergency === 'medical' && this.t > this.medicalDeadline && !s.stopped) {
      return this._finish(false, 'Không kịp đưa hành khách đi cấp cứu');
    }
    if (this.t > this.sched * 2.6 && !s.landed) return this._finish(false, 'Trễ quá lâu, chuyến bay bị huỷ');
    if (s.onGround && !s.landed && this.airborne === false && this.t > 240 + this.holdT) return this._finish(false, 'Không cất cánh, hành khách bỏ về');
  }

  _phaseHint(ph) {
    if (this.incident) return; // chuyến có thật có lời nhắc riêng
    if (ph === 'approach' && this.airborneLong) {
      const rw = Math.round(this.landHdg / 10) || 36;
      this.say(`Bắt đầu tiếp cận ${this.dest.name}, đường băng ${String(rw).padStart(2, '0')}. Bật đèn thắt dây, thả càng và cánh tà.`, 'info', 7);
    }
    if (ph === 'cruise' && this.belt) this.say('Đã lên độ cao bay bằng. Trời yên thì tắt đèn thắt dây (B) để tiếp viên phục vụ.', 'info', 6);
  }

  _simEvent(e) {
    const s = this.sim, C = COMFORT;
    if (this.incident) this.incident.simEvent(e);
    if (e.type === 'ditch') { this.touch = { ...e, ditch: true, grade: 'Đáp nước' }; return; }
    if (e.type === 'crash') return this._finish(false, e.why);
    if (e.type === 'stall') this._scare(C.fear * 0.7, this.def.real ? 'THẤT TỐC!' : 'THẤT TỐC! Đẩy cần xuống (W) và tăng ga tối đa.');
    if (e.type === 'flameout') this._scare(C.fear, this.def.real ? 'HẾT NHIÊN LIỆU! Động cơ cuối cùng đã tắt.' : 'HẾT NHIÊN LIỆU! Cả hai động cơ tắt, hãy lượn về đường băng gần nhất.');
    if (e.type === 'tailstrike') this._scare(4, 'Đuôi máy bay quệt xuống đường băng!');
    if (e.type === 'bounce') this._scare(3, 'Máy bay chạm lại đường băng sau khi cất cánh!');
    if (e.type === 'liftoff') this.say('Cất cánh! Thu càng (G) khi đã lên cao.', 'info', 4);
    if (e.type === 'touchdown') {
      const grade = C.landing.find((x) => e.fpm <= x[0]);
      this.touch = { ...e, grade: grade[2] };
      this.sat = clamp(this.sat + grade[1] * (grade[1] < 0 ? this.satK : 1), 0, 100);
      const hl = ECONOMY.hardLanding;
      if (e.fpm > hl.from) s._damage((Math.min(e.fpm, hl.to) - hl.from) / hl.perPct);
      this.say(`Chạm đất ${Math.round(e.fpm)} ft/phút — ${grade[2]}`, grade[1] >= 0 ? 'good' : 'warn', 5);
    }
    if (e.type === 'stopped') this._arrive(e.rwy ? e.rwy.id : null);
  }

  _arrive(apId) {
    if (this.def.real) {
      if (!this.incident.stage) return this._finish(false, 'Đã hạ cánh trước khi tới chặng có sự cố');
      const ok = apId || this.sim.ditched;
      return this._finish(!!ok, this.sim.ditched ? 'Đáp xuống nước an toàn, mọi người đã thoát ra' : ok ? `Hạ cánh an toàn tại ${placeOf(apId).name}` : 'Dừng ngoài đường băng');
    }
    const okDest = apId === this.dest.id || (this.emergency === 'engine') || (this.sim.fuel <= 0 && apId);
    if (!okDest) return this._finish(false, `Hạ cánh nhầm sân bay ${AIRPORTS[apId]?.name || ''}`.trim());
    const need = this.emergency ? Math.min(this.minSat, 25) : this.minSat;
    if (this.sat < need) return this._finish(false, `Khách quá bất mãn (${Math.round(this.sat)}% < ${need}%), hãng nhận hàng loạt khiếu nại`);
    this._finish(true, apId === this.def.to ? 'Hạ cánh an toàn' : `Hạ cánh khẩn cấp an toàn tại ${AIRPORTS[apId].name}`);
  }

  /** Bỏ chuyến giữa đường: vẫn mất tiền dầu và giữ hư hại. Chưa rời đất thì không tính gì. */
  abandon() {
    if (this.result || this.def.real || !this.airborne || (this.def.start && this.t < 10)) return null;
    this._finish(false, 'Bỏ chuyến giữa đường');
    return this.result;
  }

  /** Kết quả chuyến có thật: sao theo sự cố, chỉ nhận phụ cấp huấn luyện, không tính tiền vé, dầu hay sửa. */
  _finishReal(ok, reason) {
    if (this.sim.crashed) this.sim.damage = 100;
    const j = this.incident.judge(), stars = ok ? j.stars : [false, false, false], n = stars.filter(Boolean).length;
    this.result = {
      ok, reason, stars, nStars: n, starText: j.text, real: true, emergency: 'real',
      sat: Math.round(this.sat), fpm: this.touch ? Math.round(this.touch.fpm) : null, grade: this.touch?.grade || null,
      time: this.t, sched: this.sched, injuries: this.injuries, damage: this.newDamage, crashed: !!this.sim.crashed,
      money: { profit: n * REAL_RULES.starPay },
    };
  }

  _finish(ok, reason) {
    if (this.def.real) return this._finishReal(ok, reason);
    const s = this.sim, d = this.diff, spec = this.spec;
    if (s.crashed) s.damage = 100;
    const damage = this.newDamage;
    const emergency = !!this.emergency;
    const onTime = ok && (emergency ? (this.emergency !== 'medical' || this.t <= this.medicalDeadline) && damage < 10 : this.t <= this.sched);
    const happy = ok && this.sat >= 80;
    const smooth = ok && this.touch && this.touch.fpm <= 300 && damage < 5;
    const stars = ok ? [onTime, happy, smooth] : [false, false, false];
    const revenue = ok ? this.pax * spec.fare * ECONOMY.payMul * (0.4 + 0.6 * this.sat / 100) * d.pay : 0;
    const bonus = onTime ? revenue * 0.12 : 0;
    const lateFine = ok && this.late > 0 && !emergency ? Math.ceil(this.late / 6) * this.pax * 15000 : 0;
    const fuelCost = s.fuel0 * FUEL.price;
    const fuelBack = s.crashed ? 0 : s.fuel * FUEL.price * FUEL.refund;
    const injury = this.injuries * ECONOMY.injury;
    // Tiền sửa máy bay không trừ ở đây: hư hại theo máy bay về xưởng, người chơi trả khi sửa.
    const profit = revenue + bonus + fuelBack - lateFine - fuelCost - injury;
    this.result = {
      ok, reason, stars, nStars: stars.filter(Boolean).length,
      onTime, happy, smooth, emergency: this.emergency,
      sat: Math.round(this.sat), fpm: this.touch ? Math.round(this.touch.fpm) : null, grade: this.touch?.grade || null,
      time: this.t, sched: this.sched, injuries: this.injuries, damage, crashed: !!s.crashed,
      money: { revenue, bonus, lateFine, fuelCost, fuelBack, injury, profit },
    };
  }
}
