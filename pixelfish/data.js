// Số liệu game Câu Cá Pixel: địa điểm, loài cá, cần câu, độ hiếm.
// Muốn cân bằng lại game thì chỉ sửa file này, không cần đụng tới luật (logic.js).

/** Độ hiếm: weight là tỉ lệ cắn câu tương đối, color là màu khung thẻ cá. */
const RARITY = [
  { name: 'Thường', color: '#c9d6df', weight: 62 },
  { name: 'Hiếm', color: '#4fb3ff', weight: 26 },
  { name: 'Quý', color: '#c27bff', weight: 9 },
  { name: 'Huyền thoại', color: '#ffc93c', weight: 3 },
];

/** Rác (dép tổ ong...) không tính độ hiếm, có tỉ lệ riêng. */
const JUNK_WEIGHT = 7;

/** Địa điểm câu: price là số xu để mở khóa. */
const PLACES = {
  ao: { name: 'Ao Làng', price: 0, desc: 'Ao sen sau lũy tre, cá đồng hiền lành.' },
  song: { name: 'Sông Quê', price: 400, desc: 'Khúc sông có thuyền chài, cá to và khỏe hơn.' },
  bien: { name: 'Biển Đảo', price: 1500, desc: 'Vịnh đá vôi giữa biển, nơi cá khổng lồ ẩn mình.' },
};
const PLACE_ORDER = ['ao', 'song', 'bien'];

/**
 * Loài cá. w: [nhẹ nhất, nặng nhất] kg. value: xu và điểm tuần cho con nặng trung bình.
 * time: any | day | night (giờ Việt Nam, đêm là 18h đến 6h).
 * far: phải quăng xa ít nhất bao nhiêu (0 gần bờ, 1 xa nhất), quăng gần hơn thì khó gặp.
 * diff: độ khó khi kéo, 1 dễ đến 5 rất khó.
 * sp: thông số để trình duyệt vẽ con cá bằng pixel.
 */
const FISH = {
  // Ao Làng
  ro: { name: 'Cá Rô Đồng', place: 'ao', rarity: 0, w: [0.1, 0.5], value: 6, time: 'any', far: 0, diff: 1,
    sp: { L: 14, H: 4, c: ['#4d5b3a', '#7d8a55', '#c8c48a'], f: '#5a4a2e', p: 'stripe', pc: '#3c4a2c' } },
  diec: { name: 'Cá Diếc', place: 'ao', rarity: 0, w: [0.1, 0.6], value: 5, time: 'day', far: 0, diff: 1,
    sp: { L: 13, H: 5, c: ['#7c8a66', '#b9b98e', '#ece6c4'], f: '#a8986c', p: 'scale', pc: '#9a9a72' } },
  tre: { name: 'Cá Trê', place: 'ao', rarity: 0, w: [0.4, 2.5], value: 9, time: 'night', far: 0, diff: 2,
    sp: { k: 'eel', L: 20, H: 3, c: ['#2f302b', '#4b4a42', '#8f8c78'], f: '#2a2824', p: 'none', whisker: true } },
  loc: { name: 'Cá Lóc', place: 'ao', rarity: 1, w: [0.8, 4.5], value: 22, time: 'any', far: 0.3, diff: 3,
    sp: { L: 20, H: 3, c: ['#2f3a28', '#55603f', '#c6c0a0'], f: '#3c3c2e', p: 'spot', pc: '#1e2418' } },
  chep: { name: 'Cá Chép', place: 'ao', rarity: 1, w: [1, 7], value: 20, time: 'day', far: 0.2, diff: 2,
    sp: { L: 18, H: 5, c: ['#6b5326', '#a8873e', '#e6cf86'], f: '#b0602a', p: 'scale', pc: '#8a6a2c', whisker: true } },
  taituong: { name: 'Cá Tai Tượng', place: 'ao', rarity: 2, w: [1.5, 6], value: 55, time: 'any', far: 0.45, diff: 3,
    sp: { L: 15, H: 6, c: ['#5c5f63', '#9aa0a5', '#dcdcd2'], f: '#6c7075', p: 'stripe', pc: '#7a7f84', fan: true } },
  koi: { name: 'Cá Koi', place: 'ao', rarity: 2, w: [2, 8], value: 70, time: 'day', far: 0.5, diff: 3,
    sp: { L: 18, H: 5, c: ['#f2efe6', '#fbfaf5', '#ffffff'], f: '#f6f2ea', p: 'koi', pc: '#e2461c', whisker: true } },
  chepvang: { name: 'Cá Chép Hóa Rồng', place: 'ao', rarity: 3, w: [8, 20], value: 260, time: 'night', far: 0.7, diff: 5,
    sp: { L: 21, H: 6, c: ['#e08a00', '#ffc21a', '#fff1a0'], f: '#ff4d1f', p: 'scale', pc: '#d97a00', whisker: true, glow: '#ffd23a' } },

  // Sông Quê
  me: { name: 'Cá Mè', place: 'song', rarity: 0, w: [0.5, 3], value: 10, time: 'any', far: 0, diff: 1,
    sp: { L: 17, H: 5, c: ['#5f7280', '#a6b6c0', '#e8eef0'], f: '#8a9aa4', p: 'none' } },
  tram: { name: 'Cá Trắm', place: 'song', rarity: 0, w: [1, 6], value: 14, time: 'day', far: 0, diff: 2,
    sp: { L: 20, H: 4, c: ['#4a5a3c', '#7d8d5c', '#d6d6b0'], f: '#5c6a44', p: 'scale', pc: '#66764a' } },
  nganh: { name: 'Cá Ngạnh', place: 'song', rarity: 0, w: [0.3, 1.5], value: 12, time: 'night', far: 0, diff: 2,
    sp: { L: 16, H: 3, c: ['#6a5a44', '#a08a64', '#e0d2b0'], f: '#7a6646', p: 'none', whisker: true } },
  lang: { name: 'Cá Lăng', place: 'song', rarity: 1, w: [2, 10], value: 34, time: 'any', far: 0.3, diff: 3,
    sp: { L: 22, H: 4, c: ['#5c4b3c', '#8f7a62', '#e2d4bc'], f: '#6a5644', p: 'spot', pc: '#3c3026', whisker: true } },
  chinh: { name: 'Cá Chình', place: 'song', rarity: 1, w: [1, 5], value: 38, time: 'night', far: 0.2, diff: 4,
    sp: { k: 'eel', L: 26, H: 2, c: ['#3c3a24', '#6a6636', '#bdb67a'], f: '#4c4a2a', p: 'spot', pc: '#2a2818' } },
  bonglau: { name: 'Cá Bông Lau', place: 'song', rarity: 2, w: [3, 15], value: 90, time: 'any', far: 0.5, diff: 4,
    sp: { L: 22, H: 5, c: ['#58687a', '#9eb0c2', '#eef2f4'], f: '#c46a3a', p: 'none', whisker: true } },
  ho: { name: 'Cá Hô', place: 'song', rarity: 2, w: [10, 40], value: 120, time: 'day', far: 0.6, diff: 4,
    sp: { L: 22, H: 6, c: ['#5a6a6a', '#93a3a0', '#e0e6dc'], f: '#7a8a84', p: 'scale', pc: '#7c8c88' } },
  tradau: { name: 'Cá Tra Dầu', place: 'song', rarity: 3, w: [60, 220], value: 420, time: 'night', far: 0.75, diff: 5,
    sp: { L: 23, H: 6, c: ['#2e3a44', '#5a6e7c', '#c8d2d6'], f: '#3a4852', p: 'none', glow: '#9fe8ff' } },

  // Biển Đảo
  nuc: { name: 'Cá Nục', place: 'bien', rarity: 0, w: [0.1, 0.5], value: 8, time: 'any', far: 0, diff: 1,
    sp: { L: 15, H: 3, c: ['#2e5c7a', '#5f9ab8', '#e6f2f6'], f: '#d8b23a', p: 'none' } },
  thu: { name: 'Cá Thu', place: 'bien', rarity: 0, w: [1, 6], value: 16, time: 'day', far: 0, diff: 2,
    sp: { L: 22, H: 3, c: ['#2a4a6a', '#6890ae', '#e4eef2'], f: '#4a6a8a', p: 'spot', pc: '#203a54' } },
  hong: { name: 'Cá Hồng', place: 'bien', rarity: 1, w: [1, 5], value: 30, time: 'any', far: 0.2, diff: 2,
    sp: { L: 17, H: 5, c: ['#b0302a', '#e2554a', '#ffd2c4'], f: '#d23c30', p: 'none' } },
  muc: { name: 'Mực Ống', place: 'bien', rarity: 1, w: [0.3, 2], value: 32, time: 'night', far: 0.2, diff: 3,
    sp: { k: 'squid', L: 18, H: 4, c: ['#c46a7a', '#eaa2ae', '#fbe2e6'], f: '#d4808e', p: 'spot', pc: '#a84458' } },
  mu: { name: 'Cá Mú Đỏ', place: 'bien', rarity: 1, w: [2, 12], value: 40, time: 'any', far: 0.35, diff: 3,
    sp: { L: 18, H: 6, c: ['#8c2a24', '#c8463a', '#f0b0a0'], f: '#a8342c', p: 'dots', pc: '#5ec8ff', fan: true } },
  ngu: { name: 'Cá Ngừ Đại Dương', place: 'bien', rarity: 2, w: [20, 120], value: 130, time: 'day', far: 0.6, diff: 4,
    sp: { L: 23, H: 6, c: ['#1c2e5a', '#4a6aa0', '#e6ecf4'], f: '#ffd23a', p: 'none' } },
  kiem: { name: 'Cá Kiếm', place: 'bien', rarity: 2, w: [30, 150], value: 150, time: 'any', far: 0.65, diff: 5,
    sp: { k: 'sword', L: 20, H: 4, c: ['#2a3a6a', '#5a72a8', '#e2e8f2'], f: '#3a4a7a', p: 'none' } },
  mattrang: { name: 'Cá Mặt Trăng', place: 'bien', rarity: 3, w: [200, 900], value: 520, time: 'night', far: 0.8, diff: 5,
    sp: { k: 'round', L: 16, H: 7, c: ['#6a7a8a', '#b4c2cc', '#eef4f6'], f: '#8a9aa8', p: 'dots', pc: '#e6eef2', glow: '#d8f0ff' } },

  // Rác: ở đâu cũng vớt được
  dep: { name: 'Dép Tổ Ong', place: '*', rarity: -1, w: [0.2, 0.3], value: 1, time: 'any', far: 0, diff: 1,
    sp: { k: 'sandal', L: 18, H: 4, c: ['#2f6fd0', '#4f8ff0', '#9cc6ff'], f: '#1f4f9f' } },
};

/** Cần câu: bar là độ dài thanh xanh khi kéo (phần của thước đo), luck nhân tỉ lệ cá Quý và Huyền thoại. */
const RODS = {
  tre: { name: 'Cần Tre', price: 0, bar: 0.27, luck: 1, desc: 'Cần ông nội để lại, nhẹ và dẻo.' },
  thuytinh: { name: 'Cần Sợi Thủy Tinh', price: 250, bar: 0.32, luck: 1.15, desc: 'Thanh kéo dài hơn, dễ giữ cá.' },
  carbon: { name: 'Cần Carbon', price: 900, bar: 0.37, luck: 1.35, desc: 'Nhẹ, cứng, cá quý hay cắn hơn.' },
  rong: { name: 'Cần Rồng Vàng', price: 3000, bar: 0.44, luck: 1.7, desc: 'Truyền thuyết nói cá thần cũng phải nể.' },
};
const ROD_ORDER = ['tre', 'thuytinh', 'carbon', 'rong'];

/** Thời gian chờ cá cắn câu (ms) và hạn chót để báo kết quả. */
const BITE_MIN_MS = 1500;
const BITE_MAX_MS = 6000;
const CAST_TTL_MS = 120000;

/** Múi giờ tính đêm/ngày và tuần thi đấu: Việt Nam UTC+7, tuần bắt đầu 0h thứ Hai. */
const TZ_OFFSET_MS = 7 * 3600 * 1000;

module.exports = {
  RARITY, JUNK_WEIGHT, PLACES, PLACE_ORDER, FISH, RODS, ROD_ORDER,
  BITE_MIN_MS, BITE_MAX_MS, CAST_TTL_MS, TZ_OFFSET_MS,
};
