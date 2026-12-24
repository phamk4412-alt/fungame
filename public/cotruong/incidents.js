// Cơ Trưởng — luật sự cố của 10 chuyến bay có thật (dữ liệu ở real.js).
// Mỗi loại sự cố là một bộ hàm; Incident giữ trạng thái và nối chúng với Flight. Không phụ thuộc Three.js.
import { UNITS } from './data.js';
import { TUC, REAL_RULES } from './real.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ft = (v) => Math.round(v).toLocaleString('vi-VN');

/** Thời gian còn tỉnh táo (giây) ở độ cao khoang altFt khi không có oxy. */
export function consciousTime(altFt) {
  if (altFt <= TUC[0][0]) return Infinity;
  for (let i = 1; i < TUC.length; i++) {
    const [a1, t1] = TUC[i], [a0, t0] = TUC[i - 1];
    if (altFt <= a1) return Math.exp(Math.log(t0) + (Math.log(t1) - Math.log(t0)) * ((altFt - a0) / (a1 - a0)));
  }
  return TUC[TUC.length - 1][1];
}

/** Đeo mặt nạ oxy. */
const wearMask = (I) => {
  if (I.mask) { I.f.say('Tổ lái đang đeo mặt nạ oxy.', 'info', 3); return false; }
  I.mask = true; I.f.say('Đã đeo mặt nạ oxy.', 'good', 4); return true;
};
/** Bật APU. apuFt của chuyến: trên độ cao này APU không khởi động được. */
const startApu = (I) => {
  const { f, p } = I;
  if (I.apu) { f.say('APU đang chạy.', 'info', 3); return false; }
  if (f.sim.fuel <= 0) { f.say('APU không khởi động được: hết nhiên liệu.', 'warn', 4); return false; }
  if (p.apuFt && I.stage && I.alt > p.apuFt) { f.say(`APU không khởi động được ở ${ft(I.alt)} ft.`, 'warn', 4); return false; }
  I.apu = true; f.say('APU đã chạy.', 'good', 5);
  if (I.k.onApu) I.k.onApu(I);
  return true;
};
/** Nổ lại các động cơ đang tắt. Động cơ người chơi tự tắt thì nổ lại được, động cơ hỏng thì tùy sự cố. */
const relight = (I) => {
  const { f } = I, s = f.sim;
  const cut = s.engines.filter((e) => e.cut && !e.failed), bad = s.engines.some((e) => e.failed);
  if (!cut.length && !bad && s.fuel > 0) { f.say('Các động cơ đang chạy.', 'info', 3); return false; }
  if (s.fuel <= 0) { f.say('Động cơ không nổ lại: hết nhiên liệu.', 'warn', 4); return false; }
  if (cut.length) { for (const e of cut) e.cut = false; f.say('Động cơ đã nổ lại.', 'good', 4); if (!bad) return true; }
  if (I.k.relight) return I.k.relight(I);
  f.say('Động cơ không nổ lại được.', 'warn', 4);
  return cut.length > 0;
};
/** Tắt động cơ một bên (0 trái, 1 phải). */
const shutDown = (I, i) => {
  const es = I.side(i).map((k) => I.f.sim.engines[k]), name = i ? 'phải' : 'trái';
  if (es.every((e) => e.cut)) { I.f.say(`Động cơ ${name} đã tắt rồi.`, 'info', 3); return false; }
  for (const e of es) e.cut = true;
  I.f.say(`Đã tắt động cơ ${name}.`, 'warn', 4);
  if (I.k.onCut) I.k.onCut(I);
  return true;
};
const togglePress = (I) => {
  I.man = !I.man; I.f.say(`Công tắc điều áp: ${I.man ? 'MAN (chỉnh tay)' : 'AUTO (tự động)'}.`, 'info', 4);
  if (I.k.onPress) I.k.onPress(I);
  return true;
};
const allCut = (I, i) => !!I && I.side(i).every((k) => I.f.sim.engines[k].cut);

/**
 * Bảng thao tác: giống nhau ở cả 10 chuyến để không lộ việc cần làm.
 * name(I) nhãn nút (I = null: tên chung), on(I) đèn nút sáng, run(I) thực hiện.
 */
export const ACTIONS = [
  { id: 'mask', key: '1', name: () => 'Mặt nạ oxy', on: (I) => I.mask, run: wearMask },
  { id: 'apu', key: '2', name: () => 'Động cơ phụ APU', on: (I) => I.apu, run: startApu },
  { id: 'relight', key: '3', name: () => 'Nổ lại động cơ', on: () => false, run: relight },
  { id: 'offL', key: '4', name: () => 'Tắt động cơ trái', on: (I) => allCut(I, 0), run: (I) => shutDown(I, 0) },
  { id: 'offR', key: '5', name: () => 'Tắt động cơ phải', on: (I) => allCut(I, 1), run: (I) => shutDown(I, 1) },
  { id: 'press', key: '6', name: (I) => (I ? `Điều áp: ${I.man ? 'MAN' : 'AUTO'}` : 'Công tắc điều áp AUTO / MAN'), on: () => false, run: togglePress },
];

/**
 * kind → { init, leg(I): vừa sang chặng mới, soon(I): sự cố sắp tới (không cho tua), update(I, dt), controls(I, c, dt),
 * onApu, relight, onCut, onPress: phản ứng với thao tác, status(I): máy bay đang bị gì, warn(I), events(I, e) }.
 * Hàm nào thiếu thì bỏ qua. Lời báo chỉ nêu sự việc, không nói cách xử lý.
 */
const KINDS = {
  // ---------- British Airways 5390 ----------
  windscreen: {
    update(I) {
      const { f, p } = I;
      if (I.stage === 0 && I.alt >= p.atFt) {
        I.start(); I.open = true; I.openAir = true;
        f.sim.setAutopilot(false);
        I.jamThr = f.sim.ap.thr;
        f._scare(12, 'KÍNH TRƯỚC BÊN TRÁI BUNG RA! Cơ trưởng bị đẩy nửa người ra ngoài, tiếp viên đang giữ. Lái tự động đã ngắt.');
        f.say('Cửa buồng lái bật vào trong, đang chặn cần ga.', 'warn', 7);
      }
      if (I.stage === 1 && I.since > p.jam) { I.next(); f.say('Đã gỡ được cửa buồng lái: cần ga dùng được.', 'good'); }
      if (I.stage === 2 && I.alt < p.safeFt) { I.next(); f.say('Dưới 11.000 ft. Tiếp viên vẫn đang giữ cơ trưởng.', 'info', 7); }
      if (I.stage === 3 && I.since > 18) { I.next(); f.say('Gió quá ồn, không nghe được kiểm soát không lưu trả lời.', 'info', 7); }
    },
    controls(I, c) {
      if (I.stage !== 1) return;
      c.throttle = I.jamThr;
      if (I.since < I.p.upset) { c.pitch = -0.75; c.roll = 0.35; }
    },
    status: (I) => (I.stage ? ['Kính trước bên trái đã bung, khoang mất áp suất', ...(I.stage === 1 ? ['Cửa buồng lái đang chặn cần ga'] : []), 'Gió át tiếng bộ đàm'] : []),
    warn: (I) => (I.stage === 1 ? [['CẦN GA BỊ CHẶN', 'amber']] : []),
  },
  // ---------- Aloha 243 ----------
  roof: {
    update(I, dt) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && I.clock >= p.at) {
        I.start(); I.open = true; I.openAir = true; I.roofOpen = true;
        s.flapLimit = p.flap; s.setAutopilot(false); I.noAp = true;
        f._scare(12, 'NÓC KHOANG KHÁCH PHÍA TRƯỚC BUNG RA! Mất áp suất. Hành khách đang thắt dây an toàn.');
      }
      if (!I.stage) return;
      if (s.nFelt > p.maxG && !s.onGround) { I.strain = 1; s._damage((s.nFelt - p.maxG) * p.gDamage * dt, 'Thân máy bay đang yếu bị kéo gãy'); } else I.strain = Math.max(0, (I.strain || 0) - dt);
      I.slow = !s.onGround && s.ias < p.slowKt - 4;
      if (I.stage === 1 && f.distDest < p.engineDist && I.alt < 12000) {
        I.next(); s.engines[0].failed = true;
        f._scare(6, 'ĐỘNG CƠ TRÁI HỎNG.');
      }
      if (I.stage === 2 && s.gear > 0.98) { I.next(); f.say('Đèn càng mũi không sáng: không rõ càng mũi đã khóa hay chưa.', 'warn', 8); }
    },
    controls(I, c) {
      if (!I.slow) return;
      const k = clamp((I.p.slowKt - I.f.sim.ias) / 30, 0, 1) * I.p.slowTurb, t = I.f.t;
      c.roll = clamp(c.roll + k * Math.sin(t * 1.7), -1, 1); c.pitch = clamp(c.pitch + k * 0.5 * Math.sin(t * 2.3 + 1), -1, 1);
    },
    status: (I) => (I.stage ? ['Mất khoảng 5,5 m nóc thân phía trước, thân rất yếu', 'Khoang mất áp suất', `Cánh tà chỉ thả được tới mức ${I.p.flap}`,
      ...(I.stage >= 2 ? ['Động cơ trái hỏng'] : []), ...(I.stage >= 3 ? ['Đèn càng mũi không sáng'] : [])] : []),
    warn: (I) => [...(I.strain ? [['THÂN MÁY BAY ĐANG NỨT THÊM', 'red']] : []), ...(I.slow ? [['MÁY BAY RUNG LẮC, KHÓ LÁI', 'amber']] : [])],
  },
  // ---------- Air Canada 143, Air Transat 236 ----------
  glide: {
    init(I) { I.step = 0; },
    // Trước khi hết nhiên liệu hẳn: cảnh báo, động cơ đầu tiên tắt, hạ dần rồi tới động cơ cuối
    before(I) {
      const { f, p } = I, s = f.sim, left = f.legsLeft, d = f.distDest;
      if (left === 1 && p.legAt) { // chặng đầu của TS236: phát hiện lệch nhiên liệu
        if (I.step === 0 && I.clock > p.leakAt) { I.step = 1; f.say('Cảnh báo LỆCH NHIÊN LIỆU: thùng phải vơi nhanh hơn thùng trái. Tổ lái nghi máy tính báo sai và cho động cơ phải lấy nhiên liệu từ thùng trái.', 'warn', 10); }
        if (I.clock > p.legAt) f.nextLeg();
        return;
      }
      if (left) return;
      if (f.legFuel && I.step < 4) s.fuel = Math.max(1, f.legFuel * clamp((d - p.lastAt) / (p.firstAt - p.lastAt), 0, 1));
      if (p.warnAt && I.step < 1 && d <= p.warnAt) { I.step = 1; f.say('Còi báo ÁP SUẤT NHIÊN LIỆU bên trái. Tổ lái nghĩ là bơm hỏng.', 'warn', 8); }
      if (p.warnAt && I.step < 2 && d <= p.warnAt - 2500) { I.step = 2; f.say('Bên phải cũng báo áp suất nhiên liệu. Tổ lái xin chuyển hướng về Winnipeg.', 'warn', 8); if (s.ap.on) s.ap.alt = p.downFt / UNITS.FT; }
      if (I.step < 3 && d <= p.firstAt) {
        I.step = 3; s.engines[p.first].failed = true; f.emergency = 'real';
        f._scare(6, `ĐỘNG CƠ ${p.first ? 'PHẢI' : 'TRÁI'} TẮT!`);
        if (s.ap.on) s.ap.alt = p.downFt / UNITS.FT;
      }
      if (I.step === 3 && d <= p.lastAt) { I.step = 4; s.fuel = 0.001; }
    },
    soon: (I) => !I.stage && !I.f.legsLeft && [I.p.firstAt, I.p.lastAt, I.p.warnAt].some((x) => x && I.f.distDest > x && I.f.distDest < x + 3500),
    update(I) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0) this.before(I);
      if (I.stage === 0 && s.fuel <= 0) {
        I.start(); s.flapLimit = p.flap; s.hydraulic = false; s.setAutopilot(false); I.noAp = true; I.rat = true;
        f.say('Tua-bin gió (RAT) đã bung ra, cấp thủy lực cho cần lái.', 'info', 8);
      }
      if (I.stage >= 1) s.authority = p.minAuth + (1 - p.minAuth) * clamp((s.ias - p.ratKt[0]) / (p.ratKt[1] - p.ratKt[0]), 0, 1);
      if (I.stage === 1 && f.distDest < 24000) { I.next(); f.say(`Đã thấy sân phía trước, máy bay đang ở ${ft(I.alt)} ft.`, 'info', 7); }
    },
    events(I, e) {
      if (e.type === 'touchdown' && I.p.noseGear) { I.f.sim.noseDrag = 0.09; I.f.sim._damage(6); I.f.say('Càng mũi không khóa, gập lại. Mũi máy bay đang cọ đường băng.', 'warn', 7); }
    },
    status: (I) => {
      const { f, p } = I, last = p.first ? 'trái' : 'phải', first = p.first ? 'phải' : 'trái', out = [];
      if (I.stage) out.push('Hết nhiên liệu, cả hai động cơ đã tắt', 'Tua-bin gió cấp thủy lực, càng chậm càng yếu', 'Cánh tà không thả được');
      else if (I.step >= 3) out.push(`Động cơ ${first} đã tắt, động cơ ${last} còn chạy`);
      else if (I.step === 2) out.push('Báo động áp suất nhiên liệu cả hai bên');
      else if (I.step === 1) out.push(p.warnAt ? 'Báo động áp suất nhiên liệu bên trái' : 'Nhiên liệu hai cánh lệch nhau');
      if (I.step >= 3 || I.stage) out.push(`Cách ${f.dest.name} ${Math.round(f.distDest / 1000)} km`);
      return out;
    },
    warn: (I) => (I.stage && I.f.sim.authority < 0.75 && !I.f.sim.onGround ? [['TUA-BIN GIÓ YẾU, CẦN LÁI NẶNG', 'amber']] : []),
  },
  // ---------- British Airways 9 ----------
  ash: {
    init(I) { I.failed = 0; I.lit = 0; I.tryT = -99; },
    update(I, dt) {
      const { f, p } = I, s = f.sim, t = I.clock;
      if (t > 6 && I.stage < 2) I.elmo = Math.min(1, (I.elmo || 0) + dt / 8);
      if (t > 6 && !I.told) { I.told = true; f.say('Kính buồng lái phát sáng lấp lánh, khoang khách có khói mùi lưu huỳnh. Radar thời tiết không thấy gì.', 'warn', 8); }
      while (I.failed < p.fails.length && t >= p.fails[I.failed][0]) {
        const e = p.fails[I.failed++][1]; s.engines[e].failed = true;
        if (!I.stage) I.start();
        f.say(`Động cơ ${e + 1} tắt!`, 'bad', 6);
        if (I.failed === p.fails.length) { I.next(); I.noAp = true; s.setAutopilot(false); I.gsInop = true; f._scare(14, 'CẢ BỐN ĐỘNG CƠ ĐÃ TẮT.'); }
      }
      if (I.stage >= 1 && I.stage < 3) I.haze = Math.min(p.haze, (I.haze || 0) + dt * 0.01);
      if (I.stage === 2) {
        if (I.alt < p.relightFt + 4000) I.elmo = Math.max(0, I.elmo - dt / 15);
        if (I.alt < p.relightFt && !I.clear) { I.clear = true; f.say('Ánh sáng trên kính đã hết, khói trong khoang loãng dần.', 'info', 6); }
      }
      if (I.stage === 3) {
        I.elmo = Math.max(0, I.elmo - dt / 5); I.haze = p.haze;
        if (I.lit < p.relightOrder.length && I.since > p.relightGap * I.lit) {
          const e = p.relightOrder[I.lit++]; s.engines[e].failed = false; s.engines[e].cut = false; f.say(`Động cơ ${e + 1} nổ lại!`, 'good', 5);
          if (I.lit === 1) I.noAp = false;
        }
        if (I.lit === p.relightOrder.length && I.since > p.relightGap * I.lit + p.againAfter) {
          I.next(); s.engines[1].failed = true; f.say('Lại gặp tro: động cơ 2 rung mạnh và cơ phó đã tắt nó.', 'warn', 8);
        }
      }
      // Cơ phó đọc độ cao theo khoảng cách như tổ lái thật đã làm, vì kim báo độ dốc hỏng
      const d = f.ils.dev(s.pos);
      if (I.stage >= 3 && d.ok && d.dist < 18000) {
        const km = Math.ceil(d.dist / 2000) * 2;
        if (km !== I.lastKm && km > 0) { I.lastKm = km; f.say(`Cơ phó đọc: cách ${km} km, đường dốc chuẩn ở ${ft(f.ils.point(km * 1000)[1] * UNITS.FT)} ft.`, 'info', 6); }
      }
    },
    relight(I) {
      const { f, p } = I;
      if (I.stage !== 2 || f.t - I.tryT < 4) { f.say('Động cơ chưa nổ lại.', 'warn', 3); return false; }
      I.tryT = f.t;
      if (I.alt > p.relightFt) { f.say(`Nổ máy lại ở ${ft(I.alt)} ft: động cơ không bắt lửa.`, 'warn', 4); return true; }
      I.next(); f.say('Động cơ bắt đầu bắt lửa.', 'good', 6);
      return true;
    },
    status: (I) => {
      const dead = I.f.sim.engines.map((e, i) => (e.failed ? i + 1 : 0)).filter(Boolean), out = [];
      if (I.told && I.stage < 3) out.push('Kính phát sáng, khói mùi lưu huỳnh');
      if (dead.length) out.push(`Động cơ đã tắt: ${dead.join(', ')}`);
      if (I.haze > 0.3) out.push('Kính buồng lái bị mài mờ');
      if (I.gsInop) out.push('Kim báo độ dốc hỏng');
      return out;
    },
    warn: (I) => (I.stage === 2 ? [['TẮT CẢ BỐN ĐỘNG CƠ', 'red']] : I.gsInop ? [['KHÔNG CÓ KIM BÁO ĐỘ DỐC', 'amber']] : []),
  },
  // ---------- US Airways 1549 ----------
  birds: {
    init(I) { I.f.sim.opts.law = 'normal'; I.f.sim.opts.ditch = I.p.ditch; },
    update(I) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && !s.onGround && f.aglFt >= p.atFt) {
        I.start(); for (const e of s.engines) e.failed = true;
        if (!I.apu) s.opts.law = 'direct';
        s.setAutopilot(false); I.noAp = true; f.setDest(f.from);
        f._scare(12, 'ĐÀN NGỖNG! Cả hai động cơ mất gần hết lực đẩy.');
      }
    },
    onApu(I) { I.f.sim.opts.law = 'normal'; },
    events(I, e) { if (e.type === 'ditch') I.f.say('Đã đáp xuống nước. Mọi người đang thoát ra.', 'good', 8); },
    status: (I) => (I.stage ? ['Cả hai động cơ mất lực đẩy vì hút phải chim', I.apu ? 'APU đang cấp điện, hệ thống chống thất tốc hoạt động' : 'Thiếu điện, hệ thống chống thất tốc không hoạt động',
      `${I.f.dest.name} cách ${(I.f.distDest / 1000).toFixed(1)} km`] : []),
    warn: (I) => (I.stage ? [['MẤT LỰC ĐẨY CẢ HAI ĐỘNG CƠ', 'red']] : []),
  },
  // ---------- TACA 110 ----------
  hail: {
    update(I, dt) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && I.clock >= p.at) {
        I.start(); for (const e of s.engines) e.failed = true;
        s.setAutopilot(false); I.noAp = true; I.dark = !I.apu;
        f._scare(12, 'MƯA ĐÁ! Cả hai động cơ tắt, máy bay mất điện. Chỉ còn đồng hồ dự phòng.');
        if (I.apu) this.onApu(I);
      }
      if (I.stage === 2 && I.trying && f.t - I.tryT > p.relightT) { I.next(); for (const e of s.engines) e.cut = false; f.say('Hai động cơ nổ lại nhưng không lên nổi mức không tải, nhiệt độ tăng vọt.', 'warn', 8); }
      if (I.stage === 3 && I.since > p.hot) {
        if (!I.burnt) { I.burnt = true; s._damage(4); f.say('Động cơ phải bị quá nhiệt!', 'bad', 6); }
        if (s.engines.some((e) => !e.cut)) s._damage(dt * 0.12, 'Động cơ quá nhiệt và vỡ');
      }
      if (I.stage && !I.seen && f.distDest < 20000) { I.seen = true; f.say('Cơ phó nhìn thấy một con đê cỏ bên phải con kênh.', 'info', 9); }
    },
    onApu(I) { if (I.stage !== 1) return; I.next(); I.dark = false; I.f.say('Có điện trở lại.', 'good', 6); },
    relight(I) {
      const { f, p } = I;
      if (I.stage === 1) { f.say('Không có điện để khởi động động cơ.', 'warn', 4); return false; }
      if (I.stage !== 2) { f.say('Động cơ không lên nổi vòng quay.', 'warn', 4); return false; }
      if (I.trying) { f.say('Động cơ đang khởi động…', 'info', 3); return false; }
      I.trying = true; I.tryT = f.t; f.say(`Đang khởi động lại động cơ, mất khoảng ${p.relightT} giây.`, 'info', 5); return true;
    },
    onCut(I) { if (I.stage === 3 && I.f.sim.engines.every((e) => e.cut)) I.next(); },
    status: (I) => (!I.stage ? [] : [
      ...(I.stage === 1 ? ['Cả hai động cơ tắt', 'Mất điện, chỉ còn đồng hồ dự phòng'] : []),
      ...(I.stage === 2 ? [I.trying ? 'Động cơ đang khởi động lại' : 'Cả hai động cơ tắt', 'APU đang cấp điện'] : []),
      ...(I.stage === 3 ? ['Động cơ chạy nhưng không có lực đẩy', 'Nhiệt độ động cơ vượt giới hạn'] : []),
      ...(I.stage === 4 ? ['Cả hai động cơ đã tắt', 'APU đang cấp điện'] : []),
    ]),
    warn: (I) => [...(I.dark ? [['MẤT ĐIỆN', 'red']] : []), ...(I.stage === 3 ? [['ĐỘNG CƠ QUÁ NHIỆT', 'red']] : [])],
  },
  // ---------- Helios 522 ----------
  // Giai đoạn: 1 còi kêu, 2 khoang đã thở được (chỉnh điều áp hoặc xuống thấp)
  pressure: {
    init(I) { I.open = true; I.man = true; },
    update(I) {
      const { f, p } = I;
      if (I.stage === 0 && I.open && I.alt >= p.hornFt) { I.start(); I.horn = true; f.say('CÒI KÊU NGẮT QUÃNG.', 'bad', 9); f.say('Đèn báo quạt làm mát thiết bị sáng.', 'warn', 9); }
      // Đã chỉnh điều áp từ trước: tới độ cao này không có còi, chuyến bay bình thường và quay về sân
      if (I.stage === 0 && !I.open && I.alt >= p.hornFt) { I.start(); I.next(); f.say('Qua 12.000 ft, áp suất khoang bình thường. Kiểm soát không lưu cho quay lại Làng Chài.', 'good', 9); }
      if (I.stage && !I.paxMask && I.open && I.alt >= p.paxMaskFt) { I.paxMask = true; f._scare(6, 'Mặt nạ oxy trong khoang khách tự rơi xuống.'); }
      if (I.stage === 1 && (!I.open || I.alt < p.safeFt)) { I.next(); f.say('Độ cao khoang đã về mức thở được. Kiểm soát không lưu cho quay lại Làng Chài.', 'good', 8); }
      I.horn = !!I.stage && I.open && I.alt >= p.safeFt;
    },
    onPress(I) {
      I.open = I.man;
    },
    status: (I) => (!I.stage ? [] : [...(I.horn ? ['Còi kêu ngắt quãng', 'Đèn báo quạt làm mát thiết bị sáng'] : []), ...(I.paxMask ? ['Mặt nạ oxy khoang khách đã rơi xuống'] : []),
      ...(I.open ? [] : ['Áp suất khoang bình thường'])]),
    warn: (I) => (I.horn ? [['CÒI CẢNH BÁO', 'red']] : []),
  },
  // ---------- Aeroflot 593 ----------
  upset: {
    init(I) { I.stable = 0; },
    leg(I) { I.noAp = true; I.locked = true; I.alt0 = I.alt; I.minAlt = I.alt0; },
    update(I, dt) {
      const { f, p } = I, s = f.sim, bank = Math.abs(s.bankDeg);
      I.minAlt = Math.min(I.minAlt, s.pos[1] * UNITS.FT);
      if (I.stage === 0) {
        if (I.clock >= p.at) { I.start(); s.ap.rollRate = p.slow * DEG; }
      } else if (I.stage === 1) {
        if (bank > 20 && !I.told) { I.told = true; f.say('Con trai cơ trưởng là người đầu tiên nhận ra máy bay đang nghiêng.', 'info', 5); }
        if (bank >= p.takeDeg) { I.next(); s.ap.rollRate = p.fast * DEG; f.say('NGHIÊNG 45°! Ghế bạn đang đẩy hết về sau, phải với mới tới cần lái…', 'bad', 6); }
      } else if (I.stage === 2) {
        if (I.since > p.reach) { I.next(); I.locked = false; s.setAutopilot(false); s.ap.rollRate = 0; f._scare(14, 'BẠN ĐÃ CẦM LÁI! Lái tự động đã ngắt.'); }
      } else {
        I.stable = bank < 10 && Math.abs(s.fpm) < 1500 && !s.stall ? I.stable + dt : 0;
        if (I.stable > p.hold) {
          const loss = I.alt0 - I.minAlt;
          I.stars = [true, loss <= p.maxLossFt, f.stats.maxG <= p.maxG];
          I.starText = ['Đưa máy bay về bay bằng', `Mất ${ft(Math.max(0, loss))} ft độ cao (không quá ${ft(p.maxLossFt)} ft)`, `Kéo nhẹ tay: tối đa ${f.stats.maxG.toFixed(1)}g (không quá ${p.maxG}g)`];
          f._finish(true, 'Máy bay đã trở về bay bằng an toàn');
        }
      }
    },
    status: (I) => (I.stage < 2 && !I.told ? [] : [`Nghiêng ${Math.round(Math.abs(I.f.sim.bankDeg))}°`, ...(I.stage < 3 ? ['Bạn chưa với tới cần lái'] : [`Đang chịu ${I.f.sim.nFelt.toFixed(1)}g`])]),
  },
  // ---------- Southwest 1380 ----------
  fanblade: {
    update(I) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && I.clock >= p.at) {
        I.start(); I.open = true; I.openAir = true; s.engines[0].failed = true; s.setAutopilot(false);
        s.extraCd = 0.004;
        f._scare(12, 'ĐỘNG CƠ TRÁI NỔ! Máy bay nghiêng mạnh sang trái, khoang mất áp suất.');
      }
      if (I.stage === 1 && s.bankDeg <= -p.roll) I.next();
      if (I.stage === 1 && I.since > 6) I.next();
      if (I.stage === 2 && I.since > 14) { I.next(); f.say('Tiếp viên báo: cửa sổ hàng ghế 14 bị vỡ, có người bị thương nặng.', 'warn', 9); }
      if (I.stage === 3 && I.alt < p.safeFt) I.next();
    },
    controls(I, c) { if (I.stage === 1) { c.roll = -1; c.pitch = -0.1; } },
    status: (I) => (I.stage ? ['Động cơ trái hỏng, vỏ động cơ vỡ, lực cản tăng', 'Khoang mất áp suất', ...(I.stage >= 3 ? ['Cửa sổ hàng ghế 14 vỡ, có người bị thương nặng'] : [])] : []),
  },
};

/** Trạng thái sự cố của một chuyến có thật. Flight gọi controls() trước và update() sau mỗi bước mô phỏng. */
export class Incident {
  constructor(flight) {
    this.f = flight; this.p = flight.def.inc; this.k = KINDS[this.p.kind];
    this.stage = 0; this.t0 = 0; this.o2 = 1;
    this.open = false; this.mask = false; // khoang mất áp suất, tổ lái đã đeo mặt nạ
    this.apu = false; this.apuWait = 0; // động cơ phụ
    this.haze = 0; this.elmo = 0; this.noAp = false; this.locked = false; this.dark = false;
    this.c = {};
    if (this.k.init) this.k.init(this);
  }

  /** Độ cao so với mực nước biển (ft). */
  get alt() { return this.f.sim.pos[1] * UNITS.FT; }
  /** Giây kể từ mốc giờ của chặng cuối (âm: còn đang bay bình thường). */
  get clock() { return this.f.legT == null ? -Infinity : this.f.t - this.f.legT - REAL_RULES.lead; }
  /** Còn đang cất cánh hoặc leo, chưa tới chặng có sự cố. */
  get departing() { const f = this.f; return this.stage === 0 && f.legT == null; }
  /** Sự cố sắp xảy ra: ngừng tua nhanh để người chơi kịp bay bình thường một lúc. */
  get soon() {
    if (this.k.soon) return this.k.soon(this);
    const ft0 = this.p.atFt || this.p.hornFt;
    if (this.stage) return false;
    return ft0 ? this.alt > ft0 - 1500 : this.f.legT != null;
  }
  /** Flight vừa chuyển sang chặng mới. */
  onLeg() { if (this.k.leg) this.k.leg(this); }
  /** Giây kể từ khi vào giai đoạn hiện tại. */
  get since() { return this.f.t - this.t0; }
  next() { this.stage++; this.t0 = this.f.t; }
  /** Sự cố bắt đầu. */
  start() { this.next(); this.f.emergency = 'real'; }

  /** Lệnh lái sau khi sự cố can thiệp (bản sao, không sửa ctl của người chơi). */
  controls(ctl, dt) {
    const c = Object.assign(this.c, ctl);
    if (this.locked) { c.pitch = 0; c.roll = 0; c.yaw = 0; }
    if (this.k.controls) this.k.controls(this, c, dt);
    return c;
  }

  update(dt) {
    if (this.departing && !this.told0 && this.f.aglFt > 1500) { this.told0 = true; this.f.say('Phím Z: lái tự động leo theo đường bay. Phím N: tua nhanh.', 'info', 7); }
    this.k.update(this, dt);
    if (this.f.result) return;
    // Thiếu oxy
    const air = this.open && !this.mask ? consciousTime(this.alt) : Infinity;
    this.o2 = clamp(this.o2 + (air === Infinity ? dt / 12 : -dt / air), 0, 1);
    if (this.open && this.alt > 14000 && !this.f.sim.onGround) this.f.sat = Math.max(0, this.f.sat - 0.12 * this.f.satK * dt);
    if (this.o2 <= 0) this.f._finish(false, 'Tổ lái bất tỉnh vì thiếu oxy');
  }

  /** Làm một thao tác trên bảng (id trong ACTIONS). Luôn làm được, kể cả khi không cần hay sai. Trả về true nếu có tác dụng. */
  action(id) {
    const a = ACTIONS.find((x) => x.id === id);
    return a && !this.f.result ? !!a.run(this) : false;
  }
  /** Động cơ một bên (0 trái, 1 phải): danh sách chỉ số. */
  side(i) { const n = this.f.sim.engines.length / 2; return Array.from({ length: n }, (_, k) => i * n + k); }
  /** Máy bay đang bị gì, chỉ nêu sự việc. */
  get status() {
    if (this.departing && !this.stage) return [];
    const s = this.f.sim, out = this.k.status ? this.k.status(this) : [];
    if (this.open && this.stage && this.alt > 10000) out.push(`Độ cao khoang khoảng ${ft(Math.round(this.alt / 500) * 500)} ft, không khí loãng`);
    if (this.noAp && !s.landed) out.push('Lái tự động không dùng được');
    return out;
  }
  get warnings() { return [...(this.o2 < 0.6 ? [['THIẾU OXY!', 'red']] : []), ...(this.k.warn ? this.k.warn(this) : [])]; }
  simEvent(e) { if (this.k.events) this.k.events(this, e); }

  /** Ba sao và lời giải thích: không hư thêm, khách bình tĩnh, chạm êm. */
  judge() {
    if (this.stars) return { stars: this.stars, text: this.starText };
    const f = this.f, R = REAL_RULES, soft = f.touch && f.touch.ditch ? R.ditchFpm : R.softFpm;
    return {
      stars: [f.newDamage < R.maxDamage, f.sat >= R.calmSat, !!f.touch && f.touch.fpm <= soft],
      text: [`Máy bay hư thêm dưới ${R.maxDamage}% (${Math.ceil(f.newDamage)}%)`, `Giữ khách bình tĩnh ${Math.round(f.sat)}% (cần ${R.calmSat}%)`,
        f.touch ? `${f.touch.ditch ? 'Chạm nước' : 'Chạm đất'} ${Math.round(f.touch.fpm)} ft/phút (không quá ${soft})` : 'Chạm êm'],
    };
  }
}
