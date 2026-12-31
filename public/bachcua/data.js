// Dữ liệu game Bẻ Cua: xe, các con đèo, thông số chơi. Mọi con số cân bằng nằm ở đây.

/**
 * Xe máy. vmax m/s, accel m/s² lúc tốc độ thấp, brake m/s² phanh hết cỡ,
 * grip hệ số bám lốp, maxLean góc nghiêng tối đa trước khi cà gầm (độ),
 * knee góc nghiêng chạm gối (độ), leanRate tốc độ đổ xe (độ/giây).
 */
export const BIKES = [
  {
    id: 'so', name: 'Xe số 110', tag: 'Hiền, dễ đổ cua, chạy chậm',
    vmax: 30, accel: 3.4, brake: 7.0, grip: 1.0, maxLean: 48, knee: 40, leanRate: 95,
    gears: [0, 11, 18, 24, 30.5], redline: 9000, idle: 1500, cyl: 1,
    color: 0xc8202a, color2: 0xf2f2f2, seat: 0x1a1a1a,
  },
  {
    id: 'con', name: 'Côn tay 150', tag: 'Bốc, nghiêng sâu, hợp đèo',
    vmax: 39, accel: 5.4, brake: 8.2, grip: 1.08, maxLean: 54, knee: 41, leanRate: 105,
    gears: [0, 10, 16.5, 23, 29, 34.5, 39.5], redline: 10500, idle: 1600, cyl: 1,
    color: 0x1d4fd8, color2: 0x0f1626, seat: 0x111111,
  },
  {
    id: 'pkl', name: 'Phân khối lớn 600', tag: 'Cực nhanh, phải phanh sớm',
    vmax: 62, accel: 8.0, brake: 9.6, grip: 1.15, maxLean: 58, knee: 42, leanRate: 90,
    gears: [0, 17, 27, 36, 45, 53, 62.5], redline: 14000, idle: 1800, cyl: 4,
    color: 0x18a34a, color2: 0x0c0c0c, seat: 0x0b0b0b,
  },
];

/**
 * Các con đèo. segs: [dài m, góc quay độ (+ cua phải, − cua trái)].
 * terrain: tham số địa hình tự nhiên. mu: độ bám mặt đường (đường ướt thấp hơn).
 * medal: thời gian (giây) cho Vàng/Bạc/Đồng, tính theo người lái thử tự động.
 */
export const TRACKS = [
  {
    id: 'may', name: 'Đèo Mây Trắng', sub: 'Buổi sáng, mây lững lờ dưới chân, cua thoải dễ bẻ',
    time: 'sang', mu: 1.0, width: 7.5,
    terrain: { seed: 7, base: 120, amp: 140, scale: 520, tilt: [0.0, 0.07], ridge: 60 },
    segs: [
      [140, 0], [80, 35], [60, 0], [100, -60], [40, 0], [90, 70], [120, 0], [70, -95], [50, 0],
      [100, 60], [60, 0], [80, -40], [180, 0], [60, 75], [40, 0], [70, -85], [90, 0], [120, -30],
      [90, 0], [80, 100], [50, 0], [90, -70], [150, 0], [50, -35], [60, 45], [120, 0], [70, 90],
      [40, 0], [80, -120], [60, 0], [100, 50], [140, 0],
    ],
  },
  {
    id: 'chinkhuc', name: 'Đèo Chín Khúc', sub: 'Chín cua tay áo chồng lên nhau trên sườn núi thông',
    time: 'chieu', mu: 1.0, width: 7, maxGrade: 0.1,
    terrain: { seed: 21, base: 160, amp: 60, scale: 380, tilt: [-0.42, 0.02], ridge: 20 },
    heading: 0,
    segs: [
      [160, 0], [80, -30], [60, 0],
      [150, 0], [55, 175], [130, 0], [60, -10], [40, 10],
      [55, -175], [150, 0],
      [55, 175], [110, 0], [50, 15], [40, -15],
      [55, -175], [150, 0],
      [55, 175], [140, 0],
      [55, -175], [130, 0], [50, 12], [40, -12],
      [55, 175], [150, 0],
      [55, -175], [140, 0],
      [55, 175], [120, 0], [60, -40], [80, 0], [70, 60], [160, 0],
    ],
  },
  {
    id: 'bien', name: 'Đèo Gió Biển', sub: 'Hoàng hôn, vách đá sát biển, cua nhanh nối cua gấp',
    time: 'hoanghon', mu: 1.0, width: 7.5,
    terrain: { seed: 5, base: 40, amp: 120, scale: 600, tilt: [0.11, 0.0], ridge: 70, sea: true },
    segs: [
      [160, 0], [120, 30], [80, 0], [100, -45], [200, 0], [80, 60], [60, -60], [150, 0],
      [60, 110], [40, 0], [70, -60], [220, 0], [140, -40], [100, 40], [80, 0], [60, -90],
      [40, 0], [60, 90], [180, 0], [120, 50], [90, -25], [70, 0], [50, -100], [60, 0],
      [100, 70], [260, 0], [90, -60], [70, 30], [120, 0], [60, 80], [200, 0],
    ],
  },
  {
    id: 'suong', name: 'Đèo Sương Đêm', sub: 'Ban đêm, mưa phùn, mặt đường trơn, chỉ có đèn pha',
    time: 'dem', mu: 0.78, width: 7, wet: true,
    terrain: { seed: 33, base: 200, amp: 160, scale: 460, tilt: [0.03, 0.06], ridge: 80 },
    segs: [
      [120, 0], [60, -50], [50, 0], [60, 80], [100, 0], [60, -120], [40, 0], [80, 40], [140, 0],
      [55, 160], [80, 0], [70, -60], [60, 60], [120, 0], [50, -150], [60, 0], [90, 50],
      [160, 0], [70, -80], [40, 0], [70, 90], [100, 0], [60, -45], [50, 45], [130, 0],
      [55, 165], [120, 0], [80, -70], [150, 0],
    ],
  },
];

/** Thông số luật chơi chung. */
export const RULES = {
  kneeBonus: 1.6,          // nhân điểm khi chạm gối
  minLeanScore: 18,        // góc tối thiểu (độ) để bắt đầu tính điểm bẻ cua
  comboStep: 0.25,         // mỗi cua sạch liên tiếp cộng thêm hệ số
  comboMax: 8,
  slipCrash: 0.5,          // giây trượt bánh liên tục thì ngã
  respawnBack: 30,         // lùi lại bao nhiêu mét khi dựng xe sau khi ngã
  crashTime: 2.4,          // giây nằm đường trước khi dựng xe
  countdown: 3,
};

/** Thứ tự huy chương. */
export const MEDALS = [
  { id: 'vang', name: 'Vàng', icon: '🥇' },
  { id: 'bac', name: 'Bạc', icon: '🥈' },
  { id: 'dong', name: 'Đồng', icon: '🥉' },
];
