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
    cruiseKt: 210, fare: 950000, fuelLoad: 0.72, price: 0, repairPct: 800000, upgradeBase: 25000000,
    pros: 'Nhỏ, chậm, dễ lái và rẻ tiền sửa. Chở ít khách.', model: { len: 27, span: 27, radius: 1.35, highWing: true, jet: false, color: 0x1d6fd8 },
  },
  narrow: {
    id: 'narrow', name: 'Thân Hẹp 320', kind: 'Phản lực thân hẹp', seats: 180,
    mass: 64000, wing: 122, engines: 2, thrust: 110000, lapse: 0.0018, spool: 4.5,
    cl0: 0.25, cla: 5.4, clmax: 1.45, cd0: 0.022, k: 0.042, cdGear: 0.015,
    burn: 0.95, idle: 0.12,
    vr: 145, vref: 134, vmo: 320, vfe: [999, 230, 215, 195, 177], vle: 250,
    pMax: 0.3, pLag: 0.5, nGain: 0.7, nLag: 0.55, tailDeg: 11.5,
    cruiseKt: 280, fare: 1400000, fuelLoad: 0.38, price: 350000000, repairPct: 3000000, upgradeBase: 90000000,
    pros: 'Nhanh, chở nhiều khách. Đáp nhanh hơn, cần canh tốc độ sớm.', model: { len: 38, span: 35, radius: 2.0, highWing: false, jet: true, color: 0xd6342c },
  },
  wide: {
    id: 'wide', name: 'Thân Rộng 350', kind: 'Phản lực thân rộng', seats: 320,
    mass: 200000, wing: 440, engines: 2, thrust: 330000, lapse: 0.0018, spool: 6,
    cl0: 0.25, cla: 5.2, clmax: 1.5, cd0: 0.021, k: 0.04, cdGear: 0.014,
    burn: 2.4, idle: 0.1,
    vr: 150, vref: 140, vmo: 330, vfe: [999, 235, 220, 200, 185], vle: 260,
    pMax: 0.22, pLag: 0.8, nGain: 0.6, nLag: 0.85, tailDeg: 11.5,
    cruiseKt: 290, fare: 2200000, fuelLoad: 0.38, price: 1500000000, repairPct: 9000000, upgradeBase: 300000000,
    pros: 'Chở đông nhất, vé đắt nhất. Nặng tay, khó đáp, tiền sửa rất cao.', model: { len: 64, span: 62, radius: 3.0, highWing: false, jet: true, color: 0x0e8a6a },
  },
};

/** Bằng lái: số sao tổng cần có để mua và lái loại máy bay. */
export const LICENSE = { prop: 0, narrow: 5, wide: 14 };

/** Phiên bản bản lưu. Tăng số này là reset tiến trình Cơ Trưởng của mọi người chơi ở lần mở game kế tiếp. */
export const SAVE_VERSION = 2;

/**
 * Tiền của hãng. Tiền sửa mỗi 1% hư hại (repairPct), giá máy bay (price) và giá nâng cấp
 * gốc (upgradeBase) nằm trong PLANES.
 * grounded: hư hại từ mức này trở lên thì phải sửa mới được bay.
 * hardLanding: chạm đất mạnh hơn from (ft/phút) thì mỗi perPct ft/phút hao thêm 1%, tính tới mức to.
 * injury: bồi thường mỗi khách bị thương. bigPlaneDemand: máy bay lớn hơn loại của chuyến bán được
 * tối đa bấy nhiêu lần số khách gốc.
 * startMoney: tiền có sẵn của mỗi người chơi; bản lưu có từ trước được cộng đúng một lần.
 * maxDebt: được mua máy bay ghi nợ, trừ khi hãng đang nợ quá mức này.
 * payMul: nhân doanh thu vé của mỗi chuyến.
 * daily: tiền điểm danh ngày 1..7 liên tiếp; sau ngày 7 quay lại ngày 1, bỏ một ngày cũng về ngày 1.
 */
export const ECONOMY = {
  grounded: 60,
  hardLanding: { from: 400, to: 600, perPct: 40 },
  injury: 25000000,
  bigPlaneDemand: 1.5,
  startMoney: 500000000,
  maxDebt: 10000000000,
  daily: [40000000, 50000000, 60000000, 80000000, 100000000, 120000000, 240000000],
  payMul: 2.5,
};

/**
 * Dầu mua trước chuyến. price: đồng/kg; refund: phần tiền trả lại cho dầu còn thừa khi hạ cánh.
 * weight: đồng hồ trong game chạy nhanh gấp 10 nên mỗi kg dầu nặng bằng 10 kg dầu thật.
 * x: số lần lượng dầu dự kiến cần. reserve: giây ga tối đa cộng thêm cho cất cánh và leo.
 */
export const FUEL = {
  price: 45000, refund: 0.5, weight: 10, reserve: 60, reserveAir: 20,
  options: [
    { x: 1.05, name: 'Sát nút', note: 'Rẻ và nhẹ nhất. Bay vòng một chút là cạn dầu.' },
    { x: 1.25, name: 'Tiết kiệm', note: 'Đủ nếu bay thẳng và đáp ngay lần đầu.' },
    { x: 1.5, name: 'Vừa đủ', note: 'Đủ để tránh giông hoặc bay vòng ngắn.' },
    { x: 2, name: 'Dư dả', note: 'Đủ để bay lại một lần tiếp cận. Máy bay nặng hơn.' },
    { x: 2.6, name: 'Đầy bình', note: 'An toàn nhất, nhưng nặng: chạy đà dài, leo chậm, tốn tiền.' },
  ],
};

/** Nâng cấp cho từng máy bay, mỗi món 3 bậc. Giá = upgradeBase × cost × costMul[bậc]. */
export const UPGRADES = {
  costMul: [1, 2, 3.5],
  items: {
    engine: { name: 'Động cơ', icon: '🔥', cost: 1.2, step: 0.06, text: (n) => `Lực đẩy +${n * 6}%` },
    brake: { name: 'Phanh', icon: '🛑', cost: 0.8, step: 0.15, text: (n) => `Phanh bánh khỏe hơn ${n * 15}%` },
    radar: { name: 'Radar thời tiết', icon: '📡', cost: 0.8, range: [8000, 12000, 18000, 30000], text: (n) => `Thấy giông từ ${[8, 12, 18, 30][n]} km` },
    seat: { name: 'Ghế êm', icon: '💺', cost: 1, step: 0.1, start: 2, text: (n) => `Khách mất hài lòng chậm hơn ${n * 10}%, lên máy bay đã vui hơn ${n * 2}%` },
  },
};

/**
 * Bốn mức độ khó. Mỗi mức đổi gió, nhiễu động, độ khó tính của khách, lịch bay,
 * mức dầu gợi ý (fuel, một giá trị x trong FUEL.options), trợ lực lái, vòng dẫn đường và sự cố ngẫu nhiên.
 */
export const DIFFICULTY = {
  de: {
    id: 'de', name: 'Dễ', note: 'Gió nhẹ, có vòng dẫn đường và tự cân cánh, lịch bay rộng',
    wind: 0.45, turb: 0.5, sat: 0.6, sched: 1.45, fuel: 2, law: 'normal', autoLevel: true, autoRudder: true,
    rings: true, crashFpm: 1300, minSat: -10, randomEvent: 0, pay: 0.8, lightning: 0.4,
  },
  thuong: {
    id: 'thuong', name: 'Thường', note: 'Gió như dự báo, có vòng dẫn đường, máy bay giữ góc nghiêng',
    wind: 1, turb: 1, sat: 1, sched: 1.2, fuel: 1.5, law: 'normal', autoLevel: false, autoRudder: true,
    rings: true, crashFpm: 1000, minSat: 0, randomEvent: 0, pay: 1, lightning: 1,
  },
  kho: {
    id: 'kho', name: 'Khó', note: 'Gió giật mạnh hơn, không có vòng (chỉ có kim ILS), tự đạp lái khi hỏng động cơ, có thể gặp sự cố bất ngờ',
    wind: 1.3, turb: 1.4, sat: 1.25, sched: 1.05, fuel: 1.25, law: 'normal', autoLevel: false, autoRudder: false,
    rings: false, crashFpm: 900, minSat: 5, randomEvent: 0.45, pay: 1.35, lightning: 1.4,
  },
  ac: {
    id: 'ac', name: 'Cơ Trưởng', note: 'Tắt mọi bảo vệ: máy bay có thể thất tốc, khách cực khó tính, lịch bay sát, chắc chắn có sự cố',
    wind: 1.6, turb: 1.8, sat: 1.5, sched: 0.97, fuel: 1.25, law: 'direct', autoLevel: false, autoRudder: false,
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

/**
 * Dải đáp ngoài sân bay, chỉ dùng cho chuyến có thật TA110: đê cỏ thẳng bên kênh. elev: mặt đê,
 * base: đất quanh đê. grass: bánh bám kém và lăn nặng hơn. Không có ILS, đèn hay nhà ga.
 */
export const STRIPS = {
  DE: { id: 'DE', name: 'Đê Cỏ', x: 12000, z: 27000, hdg: 90, len: 2800, wid: 36, elev: 6, base: 2, grass: true },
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
  { x: 12000, z: 27000, r: 3400, h: 4 },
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
 * Chuyến bay (màn chơi). plane/pax: loại máy bay hợp nhất và số khách của loại đó; người chơi có thể
 * bay bằng máy bay khác mình sở hữu. start: 'runway' hoặc {air:{dist, alt(ft), ias(kt)}} tính từ sân đến.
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
    time: 'hoanghon', cruiseFt: 9000, minSat: 50,
    weather: { wind: [150, 22], gust: 5, turb: 0.12 },
    blurb: 'Tuyến dài, gió ngược mạnh nên tốn dầu. Có máy bay phản lực thì chở được nhiều khách hơn hẳn.',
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
    blurb: 'Tuyến đông khách nhất, hợp với thân rộng. Đêm mưa giông, gió giật ở Đảo Mẹ. Giữa đường hệ thống thủy lực sẽ trục trặc.',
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
