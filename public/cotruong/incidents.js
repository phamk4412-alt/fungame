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

/** Đeo mặt nạ oxy: bước chung của các chuyến mất áp suất. */
const wearMask = (I) => { I.mask = true; I.f.say('Đã đeo mặt nạ oxy. Tổ lái tỉnh táo trở lại.', 'good'); };
const descend = (I, safe) => (I.alt > safe ? `Hạ xuống dưới <b>${ft(safe)} ft</b>: chúi mũi (<b>W</b>), giảm ga, bật phanh khí (<b>L</b>).` : '');
const GLIDE_END = 'Giữ thẳng trục đường băng. Còn cao thì trượt cạnh (giữ <b>Q</b> hoặc <b>E</b>, nghiêng cánh ngược lại), lượn chữ S hoặc bật phanh khí (<b>L</b>). Thả càng (<b>G</b>) khi chắc chắn tới nơi.';

/** kind → { init, update(I, dt), controls(I, c, dt), action(I), prompt(I), warn(I), events(I, e) } (hàm nào thiếu thì bỏ qua). */
const KINDS = {
  // ---------- British Airways 5390 ----------
  windscreen: {
    update(I) {
      const { f, p } = I;
      if (I.stage === 0 && f.t >= p.at) {
        I.start(); I.open = true; I.mask = true; I.openAir = true;
        f.sim.setAutopilot(false);
        I.jamThr = f.sim.ap.thr;
        f._scare(12, 'KÍNH TRƯỚC BÊN TRÁI BUNG RA! Cơ trưởng bị đẩy nửa người ra ngoài, tiếp viên đang giữ. Lái tự động đã ngắt.');
        f.say('Cửa buồng lái bật vào trong, đang chặn cần ga.', 'warn', 7);
      }
      if (I.stage === 1 && I.since > p.jam) { I.next(); f.say('Đã gỡ được cửa buồng lái: cần ga dùng được.', 'good'); }
      if (I.stage === 2 && I.alt < p.safeFt) { I.next(); f.say('Dưới 11.000 ft: đủ oxy cho mọi người. Tiếp viên vẫn đang giữ cơ trưởng.', 'good', 7); }
      if (I.stage === 3 && I.since > 18) { I.next(); f.say('Gió quá ồn, không nghe được kiểm soát không lưu trả lời. Cứ tiếp tục về Southampton.', 'info', 7); }
    },
    controls(I, c) {
      if (I.stage !== 1) return;
      c.throttle = I.jamThr;
      if (I.since < I.p.upset) { c.pitch = -0.75; c.roll = 0.35; }
    },
    prompt: (I) => (I.stage === 0 ? 'Đang leo bằng lái tự động. Chuẩn bị cầm lái.'
      : I.stage === 1 ? 'Cân cánh và kéo nhẹ <b>S</b> để giữ lại máy bay. Cần ga đang bị chặn: bật phanh khí (<b>L</b>) kẻo quá tốc.'
        : descend(I, I.p.safeFt) || 'Bật lại lái tự động (<b>Z</b>, <b>J</b>) rồi tiếp cận và hạ cánh.'),
    warn: (I) => (I.stage === 1 ? [['CẦN GA BỊ CHẶN', 'amber']] : []),
  },
  // ---------- Aloha 243 ----------
  roof: {
    update(I, dt) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && f.t >= p.at) {
        I.start(); I.open = true; I.openAir = true; I.roofOpen = true;
        s.flapLimit = p.flap; s.setAutopilot(false); I.noAp = true;
        f._scare(12, 'NÓC KHOANG KHÁCH PHÍA TRƯỚC BUNG RA! Mất áp suất. Hành khách đang thắt dây an toàn.');
      }
      if (!I.stage) return;
      if (s.nFelt > p.maxG && !s.onGround) { I.strain = 1; s._damage((s.nFelt - p.maxG) * p.gDamage * dt, 'Thân máy bay đang yếu bị kéo gãy'); } else I.strain = Math.max(0, (I.strain || 0) - dt);
      I.slow = !s.onGround && s.ias < p.slowKt - 4;
      if (I.stage === 1 && f.distDest < p.engineDist && I.alt < 12000) {
        I.next(); s.engines[0].failed = true;
        f._scare(6, 'ĐỘNG CƠ TRÁI HỎNG, không khởi động lại được. Đạp E để giữ hướng.');
      }
      if (I.stage === 2 && s.gear > 0.98) { I.next(); f.say('Đèn càng mũi không sáng: không chắc càng mũi đã khóa. Vẫn phải hạ cánh.', 'warn', 8); }
    },
    controls(I, c) {
      if (!I.slow) return;
      const k = clamp((I.p.slowKt - I.f.sim.ias) / 30, 0, 1) * I.p.slowTurb, t = I.f.t;
      c.roll = clamp(c.roll + k * Math.sin(t * 1.7), -1, 1); c.pitch = clamp(c.pitch + k * 0.5 * Math.sin(t * 2.3 + 1), -1, 1);
    },
    action(I) { if (!I.stage || I.mask) return false; wearMask(I); return true; },
    prompt: (I) => (!I.stage ? 'Bay bằng ở 24.000 ft.' : !I.mask ? 'Bấm <b>O</b> đeo mặt nạ oxy ngay!'
      : descend(I, I.p.safeFt) || `Giữ khoảng <b>${I.p.slowKt} kt</b> tới lúc chạm đất. Cánh tà mức 1. Kéo cần nhẹ tay, đừng quá ${I.p.maxG}g.`),
    warn: (I) => [...(I.strain ? [['THÂN YẾU: NHẸ TAY!', 'red']] : []), ...(I.slow ? [['QUÁ CHẬM, KHÓ LÁI', 'amber']] : [])],
  },
  // ---------- Air Canada 143, Air Transat 236 ----------
  glide: {
    init(I) { I.noAp = false; },
    update(I) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && s.fuel <= 0) {
        I.start(); s.flapLimit = p.flap; s.hydraulic = false; s.setAutopilot(false); I.noAp = true; I.rat = true;
        f.say('Tua-bin gió (RAT) đã bung ra, cấp thủy lực cho cần lái. Bay càng chậm thì cần càng nặng.', 'info', 8);
      }
      if (I.stage >= 1) s.authority = p.minAuth + (1 - p.minAuth) * clamp((s.ias - p.ratKt[0]) / (p.ratKt[1] - p.ratKt[0]), 0, 1);
      if (I.stage === 1 && f.distDest < 24000) {
        I.next(); const spare = I.alt * 0.3048 - f.distDest * 0.055;
        f.say(spare > 600 ? `Đã thấy sân, còn cao ${ft(I.alt)} ft: phải bớt độ cao.` : 'Đã thấy sân phía trước.', 'info', 7);
      }
    },
    events(I, e) {
      if (e.type === 'touchdown' && I.p.noseGear) { I.f.sim.noseDrag = 0.09; I.f.sim._damage(6); I.f.say('Càng mũi không khóa, gập lại. Mũi máy bay đang cọ đường băng và giúp hãm lại.', 'warn', 7); }
    },
    prompt: (I) => {
      const { f, p } = I;
      if (I.stage === 0) return 'Động cơ còn lại sắp cạn nhiên liệu. Giữ hướng về sân.';
      if (f.distDest > 24000) {
        const need = f.distDest / Math.max(300, f.sim.pos[1] - f.dest.elev);
        return `Lượn ở khoảng <b>${p.bestKt} kt</b> (chỉnh bằng độ chúi của mũi). Cần lượn xa gấp <b>${need.toFixed(1)}</b> lần độ cao. <b>N</b> để tua nhanh.`;
      }
      return GLIDE_END;
    },
    warn: (I) => (I.stage && I.f.sim.authority < 0.75 && !I.f.sim.onGround ? [['TUA-BIN GIÓ YẾU, CẦN LÁI NẶNG', 'amber']] : []),
  },
  // ---------- British Airways 9 ----------
  ash: {
    init(I) { I.failed = 0; I.lit = 0; I.tryT = -99; },
    update(I, dt) {
      const { f, p } = I, s = f.sim;
      if (f.t > 6 && I.stage < 2) I.elmo = Math.min(1, (I.elmo || 0) + dt / 8);
      if (f.t > 6 && !I.told) { I.told = true; f.say('Kính buồng lái phát sáng lấp lánh, khoang khách có khói mùi lưu huỳnh. Radar thời tiết không thấy gì.', 'warn', 8); }
      while (I.failed < p.fails.length && f.t >= p.fails[I.failed][0]) {
        const e = p.fails[I.failed++][1]; s.engines[e].failed = true;
        if (!I.stage) I.start();
        f.say(`Động cơ ${e + 1} tắt!`, 'bad', 6);
        if (I.failed === p.fails.length) { I.next(); I.noAp = true; s.setAutopilot(false); I.gsInop = true; f._scare(14, 'CẢ BỐN ĐỘNG CƠ ĐÃ TẮT.'); }
      }
      if (I.stage >= 1 && I.stage < 3) I.haze = Math.min(p.haze, (I.haze || 0) + dt * 0.01);
      if (I.stage === 2) { if (I.alt < p.relightFt + 4000) I.elmo = Math.max(0, I.elmo - dt / 15); }
      if (I.stage === 3) {
        I.elmo = Math.max(0, I.elmo - dt / 5); I.haze = p.haze;
        if (I.lit < p.relightOrder.length && I.since > p.relightGap * I.lit) {
          const e = p.relightOrder[I.lit++]; s.engines[e].failed = false; f.say(`Động cơ ${e + 1} nổ lại!`, 'good', 5);
          if (I.lit === 1) I.noAp = false;
        }
        if (I.lit === p.relightOrder.length && I.since > p.relightGap * I.lit + p.againAfter) {
          I.next(); s.engines[1].failed = true; f.say('Gặp tro lần nữa: động cơ 2 rung mạnh, phải tắt hẳn. Còn ba động cơ.', 'warn', 8);
        }
      }
      // Cơ phó đọc độ cao cần có theo khoảng cách, thay cho kim báo độ dốc
      const d = f.ils.dev(s.pos);
      if (I.stage >= 3 && d.ok && d.dist < 18000) {
        const km = Math.ceil(d.dist / 2000) * 2;
        if (km !== I.lastKm && km > 0) { I.lastKm = km; f.say(`Cơ phó: cách ${km} km, cần ở ${ft(f.ils.point(km * 1000)[1] * UNITS.FT)} ft.`, 'info', 6); }
      }
    },
    action(I) {
      const { f, p } = I;
      if (I.stage !== 2) return false;
      if (f.t - I.tryT < 4) return false;
      I.tryT = f.t;
      if (I.alt > p.relightFt) { f.say(`Thử nổ máy lại ở ${ft(I.alt)} ft: chưa được. Cứ thử tiếp khi xuống thấp hơn.`, 'warn', 4); return true; }
      I.next(); f.say('Đã ra khỏi đám tro. Tro nguội bong ra khỏi động cơ.', 'good', 6);
      return true;
    },
    prompt: (I) => (I.stage < 2 ? 'Giữ độ cao và theo dõi động cơ.'
      : I.stage === 2 ? `Lượn ở khoảng <b>${I.p.bestKt} kt</b> và bấm <b>O</b> để thử nổ máy lại. Núi ở bờ nam cao tới 11.500 ft, xuống dưới 12.000 ft mà chưa nổ máy thì phải quay ra biển.`
        : 'Kính bị tro mài mờ, không có kim báo độ dốc. Dùng kim ngang và độ cao cơ phó đọc để tiếp cận.'),
    warn: (I) => (I.stage === 2 ? [['TẮT CẢ BỐN ĐỘNG CƠ', 'red']] : I.gsInop ? [['KHÔNG CÓ KIM BÁO ĐỘ DỐC', 'amber']] : []),
  },
  // ---------- US Airways 1549 ----------
  birds: {
    init(I) { I.f.sim.opts.law = 'normal'; I.f.sim.opts.ditch = I.p.ditch; },
    update(I) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && !s.onGround && f.aglFt >= p.atFt) {
        I.start(); for (const e of s.engines) e.failed = true;
        s.opts.law = 'direct'; s.setAutopilot(false); I.noAp = true; f.setDest(f.from);
        f._scare(12, 'ĐÀN NGỖNG! Cả hai động cơ mất gần hết lực đẩy.');
      }
    },
    action(I) {
      if (I.stage !== 1) return false;
      I.next(); I.f.sim.opts.law = 'normal'; I.f.say('APU đã chạy: có điện, hệ thống chống thất tốc hoạt động.', 'good', 6);
      return true;
    },
    events(I, e) { if (e.type === 'ditch') I.f.say('Đã đáp xuống nước. Cho mọi người thoát ra ngay!', 'good', 8); },
    prompt: (I) => {
      const { f } = I, s = f.sim;
      if (I.stage === 0) return s.onGround ? 'Đẩy ga tối đa (<b>R</b>), tới <b>148 kt</b> thì kéo nhẹ <b>S</b>.' : 'Leo thẳng, thu càng (<b>G</b>).';
      if (I.stage === 1) return 'Bấm <b>O</b> bật APU ngay để giữ hệ thống chống thất tốc!';
      if (f.aglFt < 700) return 'Càng phải <b>thu</b>. Cánh thật bằng, kéo mũi lên khoảng 10° ngay trước khi chạm nước, dưới 800 ft/phút.';
      return `Giữ khoảng 190 kt. Sân bay cách <b>${(f.distDest / 1000).toFixed(1)} km</b>, bạn đang ở <b>${ft(f.aglFt)} ft</b>. Không chắc tới được thì đáp xuống nước, cánh tà mức 2.`;
    },
    warn: (I) => (I.stage ? [['MẤT LỰC ĐẨY CẢ HAI ĐỘNG CƠ', 'red']] : []),
  },
  // ---------- TACA 110 ----------
  hail: {
    update(I) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && f.t >= p.at) {
        I.start(); for (const e of s.engines) e.failed = true;
        s.setAutopilot(false); I.noAp = true; I.dark = true;
        f._scare(12, 'MƯA ĐÁ! Cả hai động cơ tắt, máy bay mất điện. Chỉ còn đồng hồ dự phòng.');
      }
      if (I.stage === 2 && I.since > p.relightT) { I.next(); f.say('Hai động cơ nổ lại nhưng không lên nổi mức không tải. Đẩy ga thì nhiệt độ tăng vọt.', 'warn', 8); }
      if (I.stage === 3) {
        if (I.since > p.hot && !I.burnt) { I.burnt = true; s._damage(5); f.say('Động cơ phải bị quá nhiệt!', 'bad', 6); }
      }
    },
    action(I) {
      const { f, p } = I;
      if (I.stage === 1) {
        if (I.alt > p.apuFt) { f.say(`APU chưa khởi động được ở ${ft(I.alt)} ft. Xuống khoảng ${ft(p.apuFt)} ft rồi thử lại.`, 'warn', 4); return true; }
        I.next(); I.dark = false; f.say('APU đã chạy, có điện trở lại. Bắt đầu khởi động lại động cơ…', 'good', 6); return true;
      }
      if (I.stage === 3) { I.next(); f.say('Đã tắt cả hai động cơ. Cơ phó thấy một con đê cỏ bên phải con kênh: đáp ở đó!', 'info', 8); return true; }
      return false;
    },
    prompt: (I) => (I.stage === 0 ? 'Đang bay giữa hai vùng mưa mạnh.'
      : I.stage === 1 ? `Lượn khoảng <b>${I.p.bestKt} kt</b>. Xuống dưới <b>${ft(I.p.apuFt)} ft</b> thì bấm <b>O</b> bật APU.`
        : I.stage === 2 ? 'Đang chờ động cơ nổ lại, cứ lượn tiếp về phía đê.'
          : I.stage === 3 ? 'Động cơ quá nhiệt và không có lực đẩy: bấm <b>O</b> để tắt.' : GLIDE_END.replace('đường băng', 'con đê')),
    warn: (I) => [...(I.dark ? [['MẤT ĐIỆN', 'red']] : []), ...(I.stage === 3 ? [['ĐỘNG CƠ QUÁ NHIỆT', 'red']] : [])],
  },
  // ---------- Helios 522 ----------
  pressure: {
    init(I) { I.open = true; },
    update(I) {
      const { f, p } = I;
      if (I.stage === 0 && I.alt >= p.hornFt) { I.start(); I.horn = true; f.say('CÒI KÊU NGẮT QUÃNG. Đèn cảnh báo sáng, quạt làm mát thiết bị báo lỗi.', 'bad', 9); }
      if (I.stage && !I.paxMask && I.open && I.alt >= p.paxMaskFt) { I.paxMask = true; f._scare(6, 'Mặt nạ oxy trong khoang khách tự rơi xuống.'); }
      if (I.stage === 2 && I.since > 25 && !I.asked) { I.asked = true; f.say('Kỹ thuật viên ở mặt đất hỏi lại qua bộ đàm về công tắc điều áp.', 'info', 8); }
      if (I.stage === 3 && I.alt < p.safeFt) { I.next(); f.say(`Dưới ${ft(p.safeFt)} ft, mọi người đều thở được. Quay về hạ cánh.`, 'good', 7); }
    },
    action(I) {
      if (I.stage === 1) { I.next(); wearMask(I); I.horn = false; return true; }
      if (I.stage === 2) { I.next(); I.open = false; I.f.say('Công tắc điều áp đang ở MAN! Đã trả về AUTO, áp suất khoang tăng lại.', 'good', 8); return true; }
      return false;
    },
    prompt: (I) => (I.stage === 0 ? 'Đang leo bằng lái tự động.'
      : I.stage === 1 ? 'Còi này ở trên không là còi <b>độ cao khoang</b>, không phải còi cấu hình cất cánh. Bấm <b>O</b> đeo mặt nạ oxy trước!'
        : I.stage === 2 ? 'Giờ mới tìm nguyên nhân: bấm <b>O</b> kiểm tra bảng điều áp.'
          : descend(I, I.p.safeFt) || 'Bay về Làng Chài (lái tự động: <b>Z</b>, <b>J</b>) và hạ cánh.'),
    warn: (I) => (I.horn ? [['CÒI CẢNH BÁO', 'red']] : []),
  },
  // ---------- Aeroflot 593 ----------
  upset: {
    init(I) { I.stable = 0; I.noAp = true; I.alt0 = I.f.sim.pos[1] * UNITS.FT; I.minAlt = I.alt0; },
    update(I, dt) {
      const { f, p } = I, s = f.sim, bank = Math.abs(s.bankDeg);
      I.minAlt = Math.min(I.minAlt, s.pos[1] * UNITS.FT);
      if (I.stage === 0) {
        I.locked = true;
        if (f.t >= p.at) { I.start(); s.ap.rollRate = p.slow * DEG; }
      } else if (I.stage === 1) {
        if (bank > 20 && !I.told) { I.told = true; f.say('Con trai cơ trưởng là người đầu tiên nhận ra máy bay đang nghiêng.', 'info', 5); }
        if (bank >= p.takeDeg) { I.next(); s.ap.rollRate = p.fast * DEG; f.say('NGHIÊNG 45°! Ghế bạn đang đẩy hết về sau, phải với mới tới cần lái…', 'bad', 6); }
      } else if (I.stage === 2) {
        if (I.since > p.reach) { I.next(); I.locked = false; s.setAutopilot(false); s.ap.rollRate = 0; f._scare(14, 'BẠN ĐÃ CẦM LÁI! Cân cánh trước, đừng kéo mạnh.'); }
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
    prompt: (I) => (I.stage === 0 ? 'Lái tự động đang giữ độ cao và hướng.' : I.stage < 3 ? ''
      : Math.abs(I.f.sim.bankDeg) > 20 ? 'Nghiêng ngược lại để <b>cân cánh trước</b>. Giảm ga nếu đang chúi. Chưa kéo cần!'
        : `Kéo <b>S</b> thật nhẹ, giữ dưới ${I.p.maxG}g. Giữ bay bằng ${I.p.hold} giây (còn ${Math.max(0, Math.ceil(I.p.hold - I.stable))}).`),
  },
  // ---------- Southwest 1380 ----------
  fanblade: {
    update(I) {
      const { f, p } = I, s = f.sim;
      if (I.stage === 0 && f.t >= p.at) {
        I.start(); I.open = true; I.openAir = true; s.engines[0].failed = true; s.setAutopilot(false);
        s.extraCd = 0.004;
        f._scare(12, 'ĐỘNG CƠ TRÁI NỔ! Máy bay nghiêng mạnh sang trái, khoang mất áp suất.');
      }
      if (I.stage === 1 && s.bankDeg <= -p.roll) I.next();
      if (I.stage === 1 && I.since > 6) I.next();
      if (I.stage === 2 && I.since > 14) { I.next(); f.say('Tiếp viên báo: cửa sổ hàng ghế 14 bị vỡ, có người bị thương nặng. Cần cấp cứu ngay khi hạ cánh.', 'warn', 9); }
      if (I.stage === 3 && I.alt < p.safeFt) { I.next(); f.say('Đã xuống thấp, mọi người thở được. Có thể xin đoạn tiếp cận dài hơn.', 'good', 7); }
    },
    controls(I, c) { if (I.stage === 1) { c.roll = -1; c.pitch = -0.1; } },
    action(I) { if (!I.stage || I.mask) return false; wearMask(I); return true; },
    prompt: (I) => (!I.stage ? 'Bay bằng ở 32.500 ft.' : I.stage === 1 ? 'Nghiêng phải (<b>D</b>) để cân cánh!'
      : !I.mask ? 'Bấm <b>O</b> đeo mặt nạ oxy ngay!'
        : descend(I, I.p.safeFt) || 'Đạp <b>E</b> giữ hướng. Cánh tà mức 1, tiếp cận và chạm đất ở khoảng <b>170 kt</b>.'),
  },
};

/** Trạng thái sự cố của một chuyến có thật. Flight gọi controls() trước và update() sau mỗi bước mô phỏng. */
export class Incident {
  constructor(flight) {
    this.f = flight; this.p = flight.def.inc; this.k = KINDS[this.p.kind];
    this.stage = 0; this.t0 = 0; this.o2 = 1;
    this.open = false; this.mask = false; // khoang mất áp suất, tổ lái đã đeo mặt nạ
    this.haze = 0; this.elmo = 0; this.noAp = false; this.locked = false; this.dark = false;
    this.c = {};
    if (this.k.init) this.k.init(this);
  }

  /** Độ cao so với mực nước biển (ft). */
  get alt() { return this.f.sim.pos[1] * UNITS.FT; }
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
    this.k.update(this, dt);
    if (this.f.result) return;
    // Thiếu oxy
    const air = this.open && !this.mask ? consciousTime(this.alt) : Infinity;
    this.o2 = clamp(this.o2 + (air === Infinity ? dt / 12 : -dt / air), 0, 1);
    if (this.open && this.alt > 14000 && !this.f.sim.onGround) this.f.sat = Math.max(0, this.f.sat - 0.12 * this.f.satK * dt);
    if (this.o2 <= 0) this.f._finish(false, 'Tổ lái bất tỉnh vì thiếu oxy');
  }

  /** Phím O: làm bước xử lý tiếp theo của tổ lái. */
  action() {
    if (this.k.action && this.k.action(this)) return true;
    this.f.say('Lúc này không có bước xử lý nào cần làm.', 'info', 3);
    return false;
  }
  get prompt() { return this.k.prompt(this); }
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
