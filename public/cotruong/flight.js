// Cơ Trưởng — luật chơi một chuyến bay: lịch bay, hài lòng hành khách, sự cố, kết quả.
import { PLANES, DIFFICULTY, AIRPORTS, COMFORT, UNITS } from './data.js';
import { groundAt, makeAir, activeRunway, ilsFor, nearestAirport } from './terrain.js';
import { Airliner } from './sim.js';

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

/** Thời gian bay dự kiến (giây) cho một chuyến ở mức độ khó. */
export function scheduleFor(def, diff) {
  const a = AIRPORTS[def.from], b = AIRPORTS[def.to], spec = PLANES[def.plane];
  const air = def.start && def.start.air;
  // Quãng đường thật: sân đi → điểm vào tiếp cận (15 km trước đường băng hướng ngược gió) → sân đến
  const ils = ilsFor(b, activeRunway(b, (def.weather.wind || [0])[0]));
  const e = ils.point(15000);
  const dist = air ? air.dist : Math.hypot(a.x - e[0], a.z - e[2]) + 15000;
  const v = (spec.cruiseKt / UNITS.KT) * 0.78;
  return Math.round((dist / v + (air ? 70 : 170)) * diff.sched * (def.schedBonus || 1));
}

/** Lượng nhiên liệu nạp (kg). */
export function fuelFor(def, diff) {
  const spec = PLANES[def.plane];
  const base = scheduleFor(def, DIFFICULTY.thuong) / DIFFICULTY.thuong.sched;
  return Math.round(spec.burn * spec.engines * (0.75 * base * diff.fuel * (def.fuelTight || 1) + 90));
}

export class Flight {
  /**
   * @param def  một phần tử của FLIGHTS
   * @param diffId 'de' | 'thuong' | 'kho' | 'ac'
   */
  constructor(def, diffId, seed = def.id * 7919 + 13) {
    this.def = def;
    this.diff = DIFFICULTY[diffId] || DIFFICULTY.thuong;
    this.spec = PLANES[def.plane];
    this.rand = rng(seed);
    this.air = makeAir(def.weather, this.diff, seed % 97);
    this.env = { ground: groundAt, air: (p, t) => this.air.at(p, t) };
    const d = this.diff;
    this.sim = new Airliner(this.spec, this.env, { law: d.law, autoLevel: d.autoLevel, autoRudder: d.autoRudder, crashFpm: d.crashFpm, rollout: d.law === 'normal' && d.rings });
    this.from = AIRPORTS[def.from];
    this.setDest(AIRPORTS[def.to]);
    this.sched = scheduleFor(def, d);
    this.minSat = def.minSat + d.minSat;
    this.quietAgl = Math.min(COMFORT.quietAgl, def.cruiseFt * 0.6);
    this.pax = def.pax;
    const fuel = fuelFor(def, d);
    const air = def.start && def.start.air;
    if (air) {
      const p = this.ils.point(air.dist);
      p[1] = this.dest.elev + air.alt / UNITS.FT;
      this.sim.reset({ pos: p, hdg: this.landHdg, ias: air.ias, onGround: false, gear: false, flaps: 1, fuel, throttle: 0.45 });
      this.airborne = true;
    } else {
      this.depHdg = activeRunway(this.from, this.air.from);
      const h = this.depHdg * Math.PI / 180, back = this.from.len / 2 - 90;
      const pos = [this.from.x - Math.sin(h) * back, this.from.elev, this.from.z + Math.cos(h) * back];
      this.sim.reset({ pos, hdg: this.depHdg, onGround: true, flaps: 1, fuel });
      this.airborne = false;
    }
    this.t = 0;
    this.holdT = 0;
    this.sat = COMFORT.start;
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
    if (!this.events.length && this.rand() < d.randomEvent) this.events.push(this._randomEvent());
    this.say(`${def.code} ${this.from.name} → ${this.dest.name}. ${air ? 'Đang tiếp cận, chúc may mắn!' : 'Hành khách đã lên đủ, sẵn sàng cất cánh.'}`, 'info');
  }

  _randomEvent() {
    const r = this.rand();
    if (r < 0.3) return { type: 'engine', atFt: 1500 + Math.round(this.rand() * 2500), random: true };
    if (r < 0.5) return { type: 'birds', atFt: 300 + Math.round(this.rand() * 500), random: true };
    if (r < 0.75) return { type: 'cat', atT: 40 + Math.round(this.rand() * this.sched * 0.4), random: true };
    return { type: 'hydraulic', atT: Math.round(this.sched * (0.3 + this.rand() * 0.25)), random: true };
  }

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
  get quiet() { return this.phase === 'cruise' && this.sim.turb < 0.25; }
  /** Đang khởi động máy ở sân đi: lịch bay lùi lại theo, không tính trễ. */
  holdClock(dt) { this.sched += dt; this.holdT += dt; }
  get late() { return this.t - this.sched; }

  setBelt(on) {
    if (this.belt === on) return;
    this.belt = on;
    this.say(on ? 'Đèn thắt dây an toàn: BẬT' : 'Đèn thắt dây an toàn: TẮT, tiếp viên bắt đầu phục vụ', 'belt', 3);
  }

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
    const v = amount * this.diff.sat;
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
      this.medicalDeadline = this.t + e.limit * this.diff.sched;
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
    s.step(dt, ctl);
    for (const e of s.events) this._simEvent(e);
    s.events.length = 0;
    if (this.result) return;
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
    if (!s.onGround && fpm > C.vsLimitFpm) loss += ((fpm - C.vsLimitFpm) / 1000) * C.vsLoss;
    loss += Math.abs(s.beta) * C.sideslip;
    const turb = s.turb;
    if (turb > 0.25 && !s.onGround) {
      if (this.belt) loss += turb * C.turbBeltOn;
      else {
        loss += turb * C.turbBeltOff;
        this.turbBeltOff += dt * (turb - 0.25);
        if (this.turbBeltOff > 2.5) {
          this.turbBeltOff = 0; this.injuries++;
          this.say(`Một hành khách bị ngã vì không thắt dây khi máy bay xóc! (${this.injuries} người bị thương)`, 'bad', 6);
          this.sat = Math.max(0, this.sat - 4 * d.sat);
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
    this.sat = clamp(this.sat - loss * d.sat * dt + gain * dt, 0, 100);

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
    if (ph === 'approach' && this.airborneLong) {
      const rw = Math.round(this.landHdg / 10) || 36;
      this.say(`Bắt đầu tiếp cận ${this.dest.name}, đường băng ${String(rw).padStart(2, '0')}. Bật đèn thắt dây, thả càng và cánh tà.`, 'info', 7);
    }
    if (ph === 'cruise' && this.belt) this.say('Đã lên độ cao bay bằng. Trời yên thì tắt đèn thắt dây (B) để tiếp viên phục vụ.', 'info', 6);
  }

  _simEvent(e) {
    const s = this.sim, C = COMFORT;
    if (e.type === 'crash') return this._finish(false, e.why);
    if (e.type === 'stall') this._scare(C.fear * 0.7, 'THẤT TỐC! Đẩy cần xuống (W) và tăng ga tối đa.');
    if (e.type === 'flameout') this._scare(C.fear, 'HẾT NHIÊN LIỆU! Cả hai động cơ tắt, hãy lượn về đường băng gần nhất.');
    if (e.type === 'tailstrike') this._scare(4, 'Đuôi máy bay quệt xuống đường băng!');
    if (e.type === 'bounce') this._scare(3, 'Máy bay chạm lại đường băng sau khi cất cánh!');
    if (e.type === 'liftoff') this.say('Cất cánh! Thu càng (G) khi đã lên cao.', 'info', 4);
    if (e.type === 'touchdown') {
      const grade = C.landing.find((x) => e.fpm <= x[0]);
      this.touch = { ...e, grade: grade[2] };
      this.sat = clamp(this.sat + grade[1] * (grade[1] < 0 ? this.diff.sat : 1), 0, 100);
      this.say(`Chạm đất ${Math.round(e.fpm)} ft/phút — ${grade[2]}`, grade[1] >= 0 ? 'good' : 'warn', 5);
    }
    if (e.type === 'stopped') this._arrive(e.rwy ? e.rwy.id : null);
  }

  _arrive(apId) {
    const okDest = apId === this.dest.id || (this.emergency === 'engine') || (this.sim.fuel <= 0 && apId);
    if (!okDest) return this._finish(false, `Hạ cánh nhầm sân bay ${AIRPORTS[apId]?.name || ''}`.trim());
    const need = this.emergency ? Math.min(this.minSat, 25) : this.minSat;
    if (this.sat < need) return this._finish(false, `Khách quá bất mãn (${Math.round(this.sat)}% < ${need}%), hãng nhận hàng loạt khiếu nại`);
    this._finish(true, apId === this.def.to ? 'Hạ cánh an toàn' : `Hạ cánh khẩn cấp an toàn tại ${AIRPORTS[apId].name}`);
  }

  _finish(ok, reason) {
    const s = this.sim, d = this.diff, spec = this.spec;
    const emergency = !!this.emergency;
    const onTime = ok && (emergency ? (this.emergency !== 'medical' || this.t <= this.medicalDeadline) && s.damage < 10 : this.t <= this.sched);
    const happy = ok && this.sat >= 80;
    const smooth = ok && this.touch && this.touch.fpm <= 300 && s.damage < 5;
    const stars = ok ? [onTime, happy, smooth] : [false, false, false];
    const fuelUsed = s.fuel0 - s.fuel;
    const revenue = ok ? this.pax * spec.fare * (0.4 + 0.6 * this.sat / 100) * d.pay : 0;
    const bonus = onTime ? revenue * 0.12 : 0;
    const lateFine = ok && this.late > 0 && !emergency ? Math.ceil(this.late / 6) * this.pax * 15000 : 0;
    const fuelCost = fuelUsed * 28000;
    const repair = s.damage * spec.mass * 600 + this.injuries * 25000000;
    const profit = revenue + bonus - lateFine - fuelCost - repair;
    this.result = {
      ok, reason, stars, nStars: stars.filter(Boolean).length,
      onTime, happy, smooth, emergency: this.emergency,
      sat: Math.round(this.sat), fpm: this.touch ? Math.round(this.touch.fpm) : null, grade: this.touch?.grade || null,
      time: this.t, sched: this.sched, injuries: this.injuries, damage: Math.round(s.damage),
      money: { revenue, bonus, lateFine, fuelCost, repair, profit },
    };
  }
}
