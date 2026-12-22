// Cơ Trưởng — dữ liệu chơi: máy bay, độ khó, sân bay, chuyến bay.
// Mọi con số cân bằng nằm ở đây (không viết cứng trong logic).

/** Hệ số đổi đơn vị hiển thị. */
export const UNITS = { KT: 1.943844, FT: 3.28084, FPM: 196.850 };

/**
 * Cánh tà dùng chung: vị trí 0, 1, 2, 3, FULL.
 * dCL0/dCLmax: tăng lực nâng; dCD: tăng lực cản.
 */
export const FLAPS = {
  label: ['0', '1', '2', '3', 'FULL'],
  dCL0: [0, 0.28, 0.42, 0.56, 0.72],
  dCLmax: [0, 0.35, 0.7, 1.0, 1.35],
  dCD: [0, 0.006, 0.014, 0.028, 0.05],
};

/**
 * Ba loại máy bay. Khối lượng kg, diện tích cánh m², lực đẩy N mỗi động cơ,
 * tốc độ tính bằng knot (kt), nhiên liệu kg/giây mỗi động cơ ở ga tối đa.
 */
export const PLANES = {
  prop: {
    id: 'prop', name: 'Cánh Bạc 72', kind: 'Cánh quạt 2 động cơ', seats: 70,
    mass: 21000, wing: 61, engines: 2, thrust: 24000, lapse: 0.0045, spool: 2.2,
    cl0: 0.28, cla: 5.6, clmax: 1.45, cd0: 0.026, k: 0.045, cdGear: 0.016,
    burn: 0.13, idle: 0.18,
    vr: 116, vref: 114, vmo: 250, vfe: [999, 185, 170, 160, 150], vle: 185,
    pMax: 0.42, pLag: 0.35, nGain: 0.75, nLag: 0.35, tailDeg: 11,
    cruiseKt: 210, fare: 950000, model: { len: 27, span: 27, radius: 1.35, highWing: true, jet: false, color: 0x1d6fd8 },
  },
  narrow: {
    id: 'narrow', name: 'Thân Hẹp 320', kind: 'Phản lực thân hẹp', seats: 180,
    mass: 64000, wing: 122, engines: 2, thrust: 110000, lapse: 0.0018, spool: 4.5,
    cl0: 0.25, cla: 5.4, clmax: 1.45, cd0: 0.022, k: 0.042, cdGear: 0.015,
    burn: 0.95, idle: 0.12,
    vr: 145, vref: 134, vmo: 320, vfe: [999, 230, 215, 195, 177], vle: 250,
    pMax: 0.3, pLag: 0.5, nGain: 0.7, nLag: 0.55, tailDeg: 11.5,
    cruiseKt: 280, fare: 1400000, model: { len: 38, span: 35, radius: 2.0, highWing: false, jet: true, color: 0xd6342c },
  },
  wide: {
    id: 'wide', name: 'Thân Rộng 350', kind: 'Phản lực thân rộng', seats: 320,
    mass: 200000, wing: 440, engines: 2, thrust: 330000, lapse: 0.0018, spool: 6,
    cl0: 0.25, cla: 5.2, clmax: 1.5, cd0: 0.021, k: 0.04, cdGear: 0.014,
    burn: 2.4, idle: 0.1,
    vr: 150, vref: 140, vmo: 330, vfe: [999, 235, 220, 200, 185], vle: 260,
    pMax: 0.22, pLag: 0.8, nGain: 0.6, nLag: 0.85, tailDeg: 11.5,
    cruiseKt: 290, fare: 2200000, model: { len: 64, span: 62, radius: 3.0, highWing: false, jet: true, color: 0x0e8a6a },
  },
};

/** Bằng lái: số sao tổng cần có để lái loại máy bay. */
export const LICENSE = { prop: 0, narrow: 5, wide: 14 };

/**
 * Bốn mức độ khó. Mỗi mức đổi gió, nhiễu động, độ khó tính của khách, lịch bay,
 * nhiên liệu, trợ lực lái, vòng dẫn đường và sự cố ngẫu nhiên.
 */
export const DIFFICULTY = {
  de: {
    id: 'de', name: 'Dễ', note: 'Gió nhẹ, có vòng dẫn đường và tự cân cánh, lịch bay rộng',
    wind: 0.45, turb: 0.5, sat: 0.6, sched: 1.45, fuel: 1.6, law: 'normal', autoLevel: true, autoRudder: true,
    rings: true, crashFpm: 1300, minSat: -10, randomEvent: 0, pay: 0.8, lightning: 0.4,
  },
  thuong: {
    id: 'thuong', name: 'Thường', note: 'Gió như dự báo, có vòng dẫn đường, máy bay giữ góc nghiêng',
    wind: 1, turb: 1, sat: 1, sched: 1.2, fuel: 1.35, law: 'normal', autoLevel: false, autoRudder: true,
    rings: true, crashFpm: 1000, minSat: 0, randomEvent: 0, pay: 1, lightning: 1,
  },
  kho: {
    id: 'kho', name: 'Khó', note: 'Gió giật mạnh hơn, không có vòng (chỉ có kim ILS), tự đạp lái khi hỏng động cơ, có thể gặp sự cố bất ngờ',
    wind: 1.3, turb: 1.4, sat: 1.25, sched: 1.05, fuel: 1.18, law: 'normal', autoLevel: false, autoRudder: false,
    rings: false, crashFpm: 900, minSat: 5, randomEvent: 0.45, pay: 1.35, lightning: 1.4,
  },
  ac: {
    id: 'ac', name: 'Cơ Trưởng', note: 'Tắt mọi bảo vệ: máy bay có thể thất tốc, khách cực khó tính, lịch bay sát, chắc chắn có sự cố',
    wind: 1.6, turb: 1.8, sat: 1.5, sched: 0.97, fuel: 1.08, law: 'direct', autoLevel: false, autoRudder: false,
    rings: false, crashFpm: 800, minSat: 12, randomEvent: 1, pay: 1.8, lightning: 1.8,
  },
};
export const DIFF_ORDER = ['de', 'thuong', 'kho', 'ac'];

/**
 * Sân bay. Toạ độ mét, bắc là -z. hdg: hướng đường băng (độ), elev: độ cao mét.
 */
export const AIRPORTS = {
  VDM: { id: 'VDM', name: 'Đảo Mẹ', x: 0, z: 6000, hdg: 0, len: 3000, wid: 45, elev: 6 },
  VLC: { id: 'VLC', name: 'Làng Chài', x: 17000, z: 0, hdg: 90, len: 2300, wid: 40, elev: 4 },
  VNN: { id: 'VNN', name: 'Núi Ngọc', x: -13000, z: -11000, hdg: 50, len: 2000, wid: 40, elev: 620 },
  VDX: { id: 'VDX', name: 'Đảo Xa', x: 21000, z: -23000, hdg: 140, len: 3200, wid: 45, elev: 9 },
  VVS: { id: 'VVS', name: 'Vịnh Sương', x: -21000, z: 16000, hdg: 160, len: 2600, wid: 45, elev: 7 },
};

/** Đảo: tâm, bán kính, độ cao đỉnh (m). */
export const ISLANDS = [
  { x: 0, z: 5000, r: 7200, h: 260 },
  { x: 2500, z: -1500, r: 3000, h: 180 },
  { x: 17500, z: 500, r: 4800, h: 170 },
  { x: -12500, z: -12000, r: 10500, h: 1500 },
  { x: -5000, z: -17000, r: 4000, h: 700 },
  { x: 21000, z: -22500, r: 5200, h: 320 },
  { x: -21000, z: 15500, r: 5800, h: 420 },
  { x: -9000, z: 9000, r: 2200, h: 140 },
  { x: 9000, z: 12000, r: 1800, h: 110 },
  { x: 8000, z: -12000, r: 2600, h: 260 },
  { x: 29000, z: -8000, r: 2400, h: 200 },
  { x: -28000, z: 0, r: 3000, h: 300 },
];

/** Bão: cx, cz, r (mét). */

/** Quy tắc hài lòng hành khách (điểm mất mỗi giây trừ khi ghi khác). */
export const COMFORT = {
  start: 88,
  bankFree: 30, bankLoss: 0.12, // mỗi độ vượt 30°
  gLow: 0.75, gHigh: 1.3, gLoss: 14, // mỗi g vượt ngưỡng
  vsLimitFpm: 3500, vsLoss: 0.45,
  beltOffBad: 0.7, // không bật đèn thắt dây khi cất/hạ cánh hoặc nhiễu động
  turbBeltOff: 3.5, turbBeltOn: 0.35, // nhân với mức nhiễu động 0..1
  beltBoredAfter: 40, beltBored: 0.12, // bật đèn quá lâu khi trời yên
  service: 0.22, // hồi phục khi phục vụ (tắt đèn trong lúc bay bằng yên tĩnh)
  late: 0.18, // trễ giờ
  quietAgl: 2500, quietDist: 16000, // ft, mét
  landing: [[120, 6, 'Như bơ'], [240, 3, 'Rất êm'], [400, 0, 'Ổn'], [600, -10, 'Hơi mạnh'], [99999, -25, 'Rất mạnh']],
  fear: 12, paCalm: 9, lightning: 6, overspeed: 0.4, sideslip: 6,
};

/**
 * Chuyến bay (màn chơi). start: 'runway' hoặc {air:{dist, alt(ft), ias(kt)}} tính từ sân đến.
 * weather.wind = [hướng gió thổi tới (độ), kt], gust kt, turb 0..1, fog = tầm nhìn m.
 * events: kịch bản sự cố.
 */
export const FLIGHTS = [
  {
    id: 1, code: 'SV101', name: 'Chuyến bay đầu tiên', from: 'VDM', to: 'VLC', plane: 'prop', pax: 64,
    time: 'sang', cruiseFt: 4000, tutorial: true, minSat: 45, schedBonus: 1.25,
    weather: { wind: [100, 6], gust: 0, turb: 0.05 },
    blurb: 'Chuyến ngắn sang Làng Chài trời quang. Làm quen cất cánh, đèn thắt dây và hạ cánh.',
    events: [],
  },
  {
    id: 2, code: 'SV214', name: 'Gió ngang Núi Ngọc', from: 'VDM', to: 'VNN', plane: 'prop', pax: 58,
    time: 'trua', cruiseFt: 5500, minSat: 45,
    weather: { wind: [140, 17], gust: 9, turb: 0.15, rotor: true },
    blurb: 'Sân bay trên cao nguyên, đường băng ngắn kẹp giữa núi. Gió thổi xiên và xoáy sau sườn núi.',
    events: [],
  },
  {
    id: 3, code: 'SV336', name: 'Mây giông', from: 'VDM', to: 'VVS', plane: 'prop', pax: 70,
    time: 'chieu', cruiseFt: 5000, minSat: 50,
    weather: { wind: [200, 12], gust: 6, turb: 0.1, rain: true, storms: [[-8000, 12500, 2600], [-14500, 9000, 2300], [-4500, 17500, 2000]] },
    blurb: 'Ba ổ giông nằm trên đường bay. Bay vòng tránh hoặc chịu xóc, nhớ bật đèn thắt dây đúng lúc.',
    events: [],
  },
  {
    id: 4, code: 'SV402', name: 'Lên đời phản lực', from: 'VDM', to: 'VDX', plane: 'narrow', pax: 172,
    time: 'hoanghon', cruiseFt: 9000, minSat: 50, fuelTight: 0.92,
    weather: { wind: [150, 22], gust: 5, turb: 0.12 },
    blurb: 'Chuyến phản lực đầu tiên, gió ngược mạnh và dầu chỉ vừa đủ. Đừng bay quá nhanh.',
    events: [],
  },
  {
    id: 5, code: 'SV517', name: 'Hỏng động cơ', from: 'VLC', to: 'VDX', plane: 'narrow', pax: 166,
    time: 'sang', cruiseFt: 8000, minSat: 35, anyAirportOnEmergency: true,
    weather: { wind: [80, 10], gust: 4, turb: 0.08 },
    blurb: 'Một chuyến bình thường... cho tới khi có chuyện. Giữ bình tĩnh, trấn an khách và hạ cánh an toàn.',
    events: [{ type: 'engine', atFt: 1800 }],
  },
  {
    id: 6, code: 'SV608', name: 'Cấp cứu trên không', from: 'VDX', to: 'VVS', plane: 'narrow', pax: 178,
    time: 'trua', cruiseFt: 9000, minSat: 40,
    weather: { wind: [30, 12], gust: 6, turb: 0.15, storms: [[6000, -7000, 3000]] },
    blurb: 'Chuyến dài nhất tuyến. Tiếp viên báo có hành khách đau tim: phải hạ cánh ở sân bay gần nhất thật nhanh.',
    events: [{ type: 'medical', atT: 75, limit: 420 }],
  },
  {
    id: 7, code: 'SV777', name: 'Sương mù Vịnh Sương', from: 'VNN', to: 'VVS', plane: 'narrow', pax: 150,
    time: 'sang', cruiseFt: 4000, minSat: 50, start: { air: { dist: 19000, alt: 4000, ias: 220 } },
    weather: { wind: [170, 8], gust: 3, turb: 0.06, fog: 650 },
    blurb: 'Bắt đầu ngay khi tiếp cận. Sương mù dày, chỉ thấy đường băng ở vài trăm mét cuối. Bay theo kim ILS.',
    events: [],
  },
  {
    id: 8, code: 'SV888', name: 'Chuyến đêm cuối cùng', from: 'VDX', to: 'VDM', plane: 'wide', pax: 305,
    time: 'dem', cruiseFt: 9000, minSat: 50,
    weather: { wind: [60, 20], gust: 12, turb: 0.2, rain: true, storms: [[14000, -11000, 3000], [5500, -4000, 2400], [12000, 2000, 2000]] },
    blurb: 'Thân rộng 305 khách, đêm mưa giông, gió giật ở Đảo Mẹ. Giữa đường hệ thống thủy lực sẽ trục trặc.',
    events: [{ type: 'hydraulic', atT: 150 }],
  },
];

/** Màu trời theo thời điểm trong ngày. */
export const TIMES = {
  sang: { label: 'Sáng', sun: [0.55, 0.45, -0.7], top: 0x3b7fd1, horizon: 0xbfd9ef, light: 1.15, fog: 0xb7cde0, clock: 7.5 },
  trua: { label: 'Trưa', sun: [0.2, 0.9, -0.3], top: 0x2e6fcf, horizon: 0xc8def2, light: 1.3, fog: 0xc0d5e6, clock: 12 },
  chieu: { label: 'Chiều', sun: [-0.5, 0.5, 0.6], top: 0x5a7fa8, horizon: 0xd2d6d6, light: 1.0, fog: 0xa9b6c0, clock: 15.5 },
  hoanghon: { label: 'Hoàng hôn', sun: [-0.9, 0.12, 0.3], top: 0x2b3f73, horizon: 0xf2a25e, light: 0.85, fog: 0xc99377, clock: 17.8 },
  dem: { label: 'Đêm', sun: [0.3, 0.6, 0.4], top: 0x02040b, horizon: 0x101a2c, light: 0.18, fog: 0x0a111c, clock: 22.5, night: true },
};
