// Số liệu game Câu Cá Pixel: địa điểm, loài cá, cần câu, độ hiếm.
// Muốn cân bằng lại game thì chỉ sửa file này, không cần đụng tới luật (logic.js).

/** Độ hiếm: weight là tỉ lệ cắn câu tương đối, color là màu khung thẻ cá. Thủy Quái chỉ hiện khi đầy thanh boss. */
const RARITY = [
  { name: 'Thường', color: '#c9d6df', weight: 62 },
  { name: 'Hiếm', color: '#4fb3ff', weight: 26 },
  { name: 'Quý', color: '#c27bff', weight: 9 },
  { name: 'Huyền thoại', color: '#ffc93c', weight: 3 },
  { name: 'Thủy Quái', color: '#ff5a4a', weight: 0 },
];

/** Rác (dép, lon, ủng, chai thư) không tính độ hiếm, có tỉ lệ riêng. */
const JUNK_WEIGHT = 7;

/** Địa điểm câu: price là số xu để mở khóa. */
const PLACES = {
  ao: { name: 'Ao Làng', price: 0, desc: 'Ao sen sau lũy tre, cá đồng hiền lành.' },
  song: { name: 'Sông Quê', price: 400, desc: 'Khúc sông có thuyền chài, cá to và khỏe hơn.' },
  suoi: { name: 'Suối Thác Rừng', price: 900, desc: 'Thác nước giữa rừng già, cá suối lanh lẹ.' },
  bien: { name: 'Biển Đảo', price: 1800, desc: 'Vịnh đá vôi giữa biển, nơi cá khổng lồ ẩn mình.' },
  bang: { name: 'Hồ Băng Cực Quang', price: 3500, desc: 'Hồ băng phương Bắc, đêm xuống có cực quang.' },
  hang: { name: 'Hang Dung Nham', price: 7000, desc: 'Hồ ngầm dưới núi lửa, cá phát sáng trong bóng tối.' },
};
const PLACE_ORDER = ['ao', 'song', 'suoi', 'bien', 'bang', 'hang'];

/**
 * Mỗi bản đồ có 3 vũng nước, mỗi vũng một bộ cá riêng. Thủy quái chỉ cắn câu ở vũng cuối (sâu nhất).
 * Rác thì vũng nào cũng vớt được.
 */
const SPOTS = {
  ao: [
    { id: 'ao_sen', name: 'Ao Sen', fish: ['ro', 'diec', 'chep', 'koi', 'taituong'] },
    { id: 'ao_ruong', name: 'Mương Ruộng', fish: ['ro', 'diec', 'tre', 'loc', 'chep'] },
    { id: 'ao_dinh', name: 'Hồ Đình Làng', fish: ['loc', 'tre', 'taituong', 'koi', 'chepvang'] },
  ],
  song: [
    { id: 'song_ben', name: 'Bến Đò', fish: ['me', 'tram', 'nganh', 'lang'] },
    { id: 'song_quanh', name: 'Khúc Sông Quanh', fish: ['me', 'tram', 'chinh', 'bonglau', 'lang'] },
    { id: 'song_vuc', name: 'Vực Sâu', fish: ['nganh', 'lang', 'ho', 'bonglau', 'tradau'] },
  ],
  suoi: [
    { id: 'suoi_da', name: 'Suối Đá', fish: ['suoi', 'chach', 'bong', 'hoivan'] },
    { id: 'suoi_thac', name: 'Vũng Chân Thác', fish: ['suoi', 'hoivan', 'chien', 'anhvu'] },
    { id: 'suoi_ho', name: 'Hồ Rừng Sâu', fish: ['bong', 'chien', 'tam', 'anhvu', 'ngocbich'] },
  ],
  bien: [
    { id: 'bien_cat', name: 'Bãi Cát', fish: ['nuc', 'thu', 'hong'] },
    { id: 'bien_ghenh', name: 'Ghềnh Đá', fish: ['nuc', 'hong', 'muc', 'mu'] },
    { id: 'bien_sau', name: 'Mũi Biển Sâu', fish: ['thu', 'mu', 'ngu', 'kiem', 'mattrang'] },
  ],
  bang: [
    { id: 'bang_lo', name: 'Lỗ Khoan Băng', fish: ['tuyet', 'cabang', 'hoido'] },
    { id: 'bang_tuyet', name: 'Hồ Tuyết', fish: ['hoi', 'tuyet', 'cacho', 'cucquang'] },
    { id: 'bang_vuc', name: 'Vực Băng Xanh', fish: ['hoido', 'cacho', 'tamtrang', 'cucquang', 'kylan'] },
  ],
  hang: [
    { id: 'hang_ngam', name: 'Vũng Nước Ngầm', fish: ['muhang', 'denlong', 'thanhong'] },
    { id: 'hang_sang', name: 'Hồ Phát Sáng', fish: ['denlong', 'thanhong', 'luonlua', 'rongden'] },
    { id: 'hang_lua', name: 'Hồ Dung Nham', fish: ['holua', 'luonlua', 'duoilua', 'rongden', 'phuongngu'] },
  ],
};

/** Xe ở Tiệm Xe: speed là tốc độ chạy trên bản đồ (pixel/giây), bag là số con cá chở được trong giỏ. */
const VEHICLES = {
  dibo: { name: 'Đi Bộ', price: 0, speed: 38, bag: 10, desc: 'Xách giỏ đi bộ, chậm mà chắc.' },
  xedap: { name: 'Xe Đạp Cào Cào', price: 150, speed: 62, bag: 15, desc: 'Nhẹ nhàng, có giỏ sau yên.' },
  cub: { name: 'Xe Cub 50', price: 800, speed: 92, bag: 22, desc: 'Huyền thoại đường làng, thùng cá sau xe.' },
  bagac: { name: 'Xe Ba Gác', price: 1800, speed: 78, bag: 50, desc: 'Chở được cả thùng cá lớn.' },
  jeep: { name: 'Xe Jeep Địa Hình', price: 4500, speed: 118, bag: 40, desc: 'Chạy nhanh, đi đâu cũng được.' },
  bantai: { name: 'Xe Bán Tải Vua Câu', price: 9000, speed: 128, bag: 80, desc: 'Thùng sau chở cả một chợ cá.' },
};
const VEHICLE_ORDER = ['dibo', 'xedap', 'cub', 'bagac', 'jeep', 'bantai'];

/** Câu đủ BOSS_CHARGE con ở một bản đồ thì quăng ở vũng sâu nhất sẽ gặp thủy quái; thua thì lùi về BOSS_RETRY. */
const BOSS_CHARGE = 15;
const BOSS_RETRY = 10;

/**
 * Loài cá. w: [nhẹ nhất, nặng nhất] kg. value: xu và điểm tuần cho con nặng trung bình.
 * time: any | day | night (giờ Việt Nam, đêm là 18h đến 6h).
 * far: phải quăng xa ít nhất bao nhiêu (0 gần bờ, 1 xa nhất), quăng gần hơn thì khó gặp.
 * diff: độ khó khi kéo, 1 dễ đến 6 (thủy quái).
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
  boss_ao: { name: 'Thủy Quái Trê Chúa', place: 'ao', rarity: 4, boss: true, w: [80, 160], value: 900, time: 'any', far: 0, diff: 6,
    sp: { L: 30, H: 7, c: ['#1c1d1a', '#3a3a32', '#7d7a66'], f: '#151512', p: 'spot', pc: '#0e0e0c', whisker: true, glow: '#ff5a4a' } },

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
  boss_song: { name: 'Mãng Xà Sông Quê', place: 'song', rarity: 4, boss: true, w: [120, 300], value: 1300, time: 'any', far: 0, diff: 6,
    sp: { k: 'eel', L: 34, H: 3, c: ['#1e3a1c', '#3f6a30', '#b8c47a'], f: '#264a22', p: 'spot', pc: '#c8a020', glow: '#ff5a4a' } },

  // Suối Thác Rừng
  suoi: { name: 'Cá Suối', place: 'suoi', rarity: 0, w: [0.1, 0.4], value: 9, time: 'any', far: 0, diff: 2,
    sp: { L: 13, H: 3, c: ['#5a6a5a', '#9aaa8a', '#e6eecc'], f: '#c0603a', p: 'none' } },
  chach: { name: 'Cá Chạch Bùn', place: 'suoi', rarity: 0, w: [0.1, 0.5], value: 10, time: 'any', far: 0, diff: 2,
    sp: { k: 'eel', L: 20, H: 2, c: ['#5a4a30', '#8a7448', '#d8c896'], f: '#4a3c26', p: 'spot', pc: '#3a2e1c', whisker: true } },
  bong: { name: 'Cá Bống Đá', place: 'suoi', rarity: 0, w: [0.1, 0.3], value: 12, time: 'night', far: 0, diff: 1,
    sp: { L: 12, H: 4, c: ['#6a5e4a', '#a08e6e', '#e6dcc0'], f: '#6a5e4a', p: 'dots', pc: '#4a4030', fan: true } },
  hoivan: { name: 'Cá Hồi Vân', place: 'suoi', rarity: 1, w: [0.5, 4], value: 40, time: 'day', far: 0.2, diff: 3,
    sp: { L: 19, H: 4, c: ['#4a6a4a', '#8aa87a', '#f0e8d8'], f: '#7a9a6a', p: 'dots', pc: '#ff6a8a' } },
  chien: { name: 'Cá Chiên', place: 'suoi', rarity: 1, w: [2, 12], value: 46, time: 'night', far: 0.3, diff: 4,
    sp: { L: 21, H: 4, c: ['#3a3424', '#6a5e3e', '#c8bc94'], f: '#4a4230', p: 'stripe', pc: '#2a2418', whisker: true } },
  anhvu: { name: 'Cá Anh Vũ', place: 'suoi', rarity: 2, w: [1, 6], value: 130, time: 'any', far: 0.5, diff: 4,
    sp: { L: 18, H: 5, c: ['#7a5a3a', '#c09a64', '#f6e6c0'], f: '#d0703a', p: 'scale', pc: '#a8804a', whisker: true } },
  tam: { name: 'Cá Tầm', place: 'suoi', rarity: 2, w: [5, 30], value: 150, time: 'day', far: 0.6, diff: 4,
    sp: { k: 'sword', L: 22, H: 4, c: ['#4a5258', '#8a949a', '#e2e6e2'], f: '#5a646a', p: 'dots', pc: '#d8dcd8' } },
  ngocbich: { name: 'Cá Rồng Ngọc Bích', place: 'suoi', rarity: 3, w: [3, 12], value: 480, time: 'night', far: 0.75, diff: 5,
    sp: { L: 22, H: 5, c: ['#0a7a5a', '#22c08a', '#b8ffe0'], f: '#18e0a0', p: 'scale', pc: '#0a9a6a', whisker: true, glow: '#6affc8' } },
  boss_suoi: { name: 'Cá Chép Thần Thác', place: 'suoi', rarity: 4, boss: true, w: [90, 180], value: 1600, time: 'any', far: 0, diff: 6,
    sp: { L: 30, H: 8, c: ['#b0200a', '#ff5a1a', '#ffd8a0'], f: '#ffc21a', p: 'scale', pc: '#d0300a', whisker: true, glow: '#ff5a4a' } },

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
  boss_bien: { name: 'Cá Mập Trắng Răng Cưa', place: 'bien', rarity: 4, boss: true, w: [600, 1500], value: 2200, time: 'any', far: 0, diff: 6,
    sp: { L: 30, H: 7, c: ['#4a5a6a', '#8a9aaa', '#f4f6f8'], f: '#5a6a7a', p: 'none', shark: true, glow: '#ff5a4a' } },

  // Hồ Băng Cực Quang
  tuyet: { name: 'Cá Tuyết', place: 'bang', rarity: 0, w: [1, 8], value: 18, time: 'any', far: 0, diff: 2,
    sp: { L: 20, H: 4, c: ['#6a6a4a', '#a8a47a', '#ecead8'], f: '#8a8660', p: 'dots', pc: '#5a5a3c', whisker: true } },
  hoi: { name: 'Cá Hồi', place: 'bang', rarity: 0, w: [2, 9], value: 22, time: 'day', far: 0, diff: 2,
    sp: { L: 20, H: 4, c: ['#3a5a7a', '#8aa8c0', '#ffd6c8'], f: '#5a7a9a', p: 'dots', pc: '#2a3a4a' } },
  cabang: { name: 'Cá Băng Trong Suốt', place: 'bang', rarity: 0, w: [0.1, 0.4], value: 20, time: 'night', far: 0, diff: 2,
    sp: { L: 16, H: 3, c: ['#9ad8f0', '#d0f2ff', '#ffffff'], f: '#b8e8ff', p: 'none' } },
  hoido: { name: 'Cá Hồi Đỏ', place: 'bang', rarity: 1, w: [2, 7], value: 55, time: 'any', far: 0.25, diff: 3,
    sp: { L: 20, H: 5, c: ['#2a5a3a', '#d23a2a', '#ff9a7a'], f: '#2a5a3a', p: 'none' } },
  cacho: { name: 'Cá Chó Phương Bắc', place: 'bang', rarity: 1, w: [3, 18], value: 60, time: 'any', far: 0.35, diff: 4,
    sp: { L: 24, H: 3, c: ['#3a5a2a', '#7a9a4a', '#e6e8c0'], f: '#6a7a3a', p: 'spot', pc: '#d8e6a0' } },
  tamtrang: { name: 'Cá Tầm Trắng', place: 'bang', rarity: 2, w: [30, 200], value: 190, time: 'day', far: 0.6, diff: 5,
    sp: { k: 'sword', L: 24, H: 5, c: ['#6a7480', '#b0bac4', '#f4f6f8'], f: '#8a94a0', p: 'dots', pc: '#f4f6f8' } },
  cucquang: { name: 'Cá Hồi Cực Quang', place: 'bang', rarity: 2, w: [3, 12], value: 210, time: 'night', far: 0.5, diff: 4,
    sp: { L: 20, H: 5, c: ['#2a6a8a', '#4ae0b0', '#e0c8ff'], f: '#b86aff', p: 'stripe', pc: '#8affd0', glow: '#8affd0' } },
  kylan: { name: 'Kỳ Lân Biển Băng', place: 'bang', rarity: 3, w: [300, 1200], value: 720, time: 'any', far: 0.8, diff: 5,
    sp: { k: 'sword', L: 24, H: 6, c: ['#5a6a7a', '#a8b6c4', '#f0f4f8'], f: '#7a8a9a', p: 'dots', pc: '#4a5a6a', tusk: '#fff6dc', glow: '#d8f0ff' } },
  boss_bang: { name: 'Cá Voi Sát Thủ Băng Giá', place: 'bang', rarity: 4, boss: true, w: [2000, 5000], value: 3000, time: 'any', far: 0, diff: 6,
    sp: { L: 30, H: 7, c: ['#0e1014', '#1a1c22', '#f4f6f8'], f: '#0e1014', p: 'orca', pc: '#f4f6f8', shark: true, glow: '#ff5a4a' } },

  // Hang Dung Nham
  muhang: { name: 'Cá Mù Hang', place: 'hang', rarity: 0, w: [0.1, 0.5], value: 26, time: 'any', far: 0, diff: 2,
    sp: { L: 14, H: 3, c: ['#d8b8b0', '#f0d8d0', '#fff0ec'], f: '#e0c0b8', p: 'none', blind: true } },
  denlong: { name: 'Cá Đèn Lồng', place: 'hang', rarity: 0, w: [0.5, 3], value: 30, time: 'any', far: 0, diff: 2,
    sp: { k: 'angler', L: 16, H: 6, c: ['#2a1a2a', '#4a2a3a', '#6a4a52'], f: '#3a2232', p: 'dots', pc: '#1a0e1a', lure: '#ffe86a' } },
  thanhong: { name: 'Cá Than Hồng', place: 'hang', rarity: 0, w: [0.3, 2], value: 32, time: 'night', far: 0, diff: 3,
    sp: { L: 15, H: 4, c: ['#2a1a1a', '#5a2a1a', '#ff6a2a'], f: '#ff4a1a', p: 'dots', pc: '#ffb02a' } },
  luonlua: { name: 'Lươn Lửa', place: 'hang', rarity: 1, w: [1, 6], value: 70, time: 'any', far: 0.2, diff: 4,
    sp: { k: 'eel', L: 28, H: 2, c: ['#6a0e0a', '#d03a0a', '#ffb02a'], f: '#ff6a1a', p: 'stripe', pc: '#ffd23a', glow: '#ff8a2a' } },
  holua: { name: 'Cá Hổ Lửa', place: 'hang', rarity: 1, w: [2, 9], value: 75, time: 'night', far: 0.3, diff: 4,
    sp: { L: 19, H: 5, c: ['#8a2a0a', '#ff7a1a', '#ffd8a0'], f: '#1a0a0a', p: 'stripe', pc: '#1a0a0a' } },
  rongden: { name: 'Cá Rồng Đen', place: 'hang', rarity: 2, w: [3, 15], value: 240, time: 'any', far: 0.5, diff: 5,
    sp: { L: 24, H: 4, c: ['#0a0a10', '#1e1e2a', '#4a3a5a'], f: '#2a1e3a', p: 'scale', pc: '#6a4aa0', whisker: true } },
  duoilua: { name: 'Cá Đuối Lửa', place: 'hang', rarity: 2, w: [10, 60], value: 260, time: 'day', far: 0.55, diff: 4,
    sp: { k: 'ray', L: 18, H: 7, c: ['#5a1a0a', '#b03a12', '#ffb06a'], f: '#ff6a1a', p: 'dots', pc: '#ffd23a' } },
  phuongngu: { name: 'Phượng Ngư Dung Nham', place: 'hang', rarity: 3, w: [10, 40], value: 900, time: 'any', far: 0.85, diff: 5,
    sp: { L: 22, H: 6, c: ['#c01a0a', '#ff6a0a', '#ffe68a'], f: '#ffd23a', p: 'scale', pc: '#ffb21a', fan: true, glow: '#ffae2a' } },
  boss_hang: { name: 'Long Ngư Dung Nham', place: 'hang', rarity: 4, boss: true, w: [500, 1200], value: 4200, time: 'any', far: 0, diff: 6,
    sp: { k: 'eel', L: 34, H: 4, c: ['#3a0a0a', '#a01a0a', '#ff8a1a'], f: '#ffd23a', p: 'scale', pc: '#ff4a0a', whisker: true, glow: '#ff5a4a' } },

  // Rác: ở đâu cũng vớt được. Chai thư có kèm tiền thưởng của người lạ.
  dep: { name: 'Dép Tổ Ong', place: '*', rarity: -1, w: [0.2, 0.3], value: 1, time: 'any', far: 0, diff: 1, jw: 3,
    sp: { k: 'sandal', L: 18, H: 4, c: ['#2f6fd0', '#4f8ff0', '#9cc6ff'], f: '#1f4f9f' } },
  lon: { name: 'Lon Nước Ngọt', place: '*', rarity: -1, w: [0.02, 0.05], value: 1, time: 'any', far: 0, diff: 1, jw: 2,
    sp: { k: 'can', L: 12, H: 4, c: ['#b01a1a', '#e03a2a', '#f0f0f0'], f: '#c0c4c8' } },
  ung: { name: 'Chiếc Ủng Cao Su', place: '*', rarity: -1, w: [0.6, 1.2], value: 2, time: 'any', far: 0, diff: 1, jw: 1.5,
    sp: { k: 'boot', L: 14, H: 6, c: ['#2a3a2a', '#3a5a3a', '#5a7a5a'], f: '#1a2a1a' } },
  chai: { name: 'Chai Thư Bí Ẩn', place: '*', rarity: -1, w: [0.3, 0.5], value: 60, time: 'any', far: 0.4, diff: 1, jw: 0.5,
    sp: { k: 'bottle', L: 14, H: 3, c: ['#2a7a5a', '#5ac08a', '#c0ffe0'], f: '#a06a3a' } },
};

/** Cần câu: bar là độ dài thanh xanh khi kéo (phần của thước đo), luck nhân tỉ lệ cá Quý và Huyền thoại. */
const RODS = {
  tre: { name: 'Cần Tre', price: 0, bar: 0.27, luck: 1, desc: 'Cần ông nội để lại, nhẹ và dẻo.' },
  thuytinh: { name: 'Cần Sợi Thủy Tinh', price: 250, bar: 0.32, luck: 1.15, desc: 'Thanh kéo dài hơn, dễ giữ cá.' },
  carbon: { name: 'Cần Carbon', price: 900, bar: 0.37, luck: 1.35, desc: 'Nhẹ, cứng, cá quý hay cắn hơn.' },
  titan: { name: 'Cần Titan Biển Sâu', price: 2500, bar: 0.41, luck: 1.5, desc: 'Chịu được cá ngừ trăm ký.' },
  rong: { name: 'Cần Rồng Vàng', price: 6000, bar: 0.46, luck: 1.8, desc: 'Truyền thuyết nói cá thần cũng phải nể.' },
};
const ROD_ORDER = ['tre', 'thuytinh', 'carbon', 'titan', 'rong'];

/**
 * Mồi câu: mult nhân tỉ lệ theo độ hiếm [Thường, Hiếm, Quý, Huyền thoại], junk nhân tỉ lệ vớt rác.
 * Mua theo gói pack con với giá price. Giun miễn phí, không bao giờ hết.
 */
const BAITS = {
  giun: { name: 'Giun Đất', icon: '🪱', price: 0, pack: 0, mult: [1, 1, 1, 1], junk: 1, desc: 'Miễn phí, dùng mãi không hết.' },
  tom: { name: 'Tôm Tươi', icon: '🦐', price: 60, pack: 10, mult: [0.8, 1.7, 1.3, 1.1], junk: 0.7, desc: 'Cá Hiếm mê tôm.' },
  thinh: { name: 'Mồi Thính Thơm', icon: '🍚', price: 180, pack: 10, mult: [0.6, 1.3, 2, 1.4], junk: 0.4, desc: 'Thơm lừng, gọi cá Quý tới.' },
  vang: { name: 'Mồi Vàng Thần', icon: '✨', price: 500, pack: 5, mult: [0.4, 1, 1.6, 3], junk: 0, desc: 'Cá Huyền thoại khó cưỡng, không vớt phải rác.' },
};
const BAIT_ORDER = ['giun', 'tom', 'thinh', 'vang'];

/** Nâng cấp đồ nghề: mỗi cấp tốn cost[cấp hiện tại]. Hiệu ứng mỗi cấp ghi trong per. */
const UPGRADES = {
  reel: { name: 'Máy Câu', icon: '⚙️', desc: 'Kéo cá nhanh hơn', per: 0.1, cost: [150, 400, 900, 1800, 3500] },
  line: { name: 'Dây Câu', icon: '🧵', desc: 'Cá thoát ra ngoài thì tuột chậm hơn', per: 0.1, cost: [150, 400, 900, 1800, 3500] },
  float: { name: 'Phao Nhạy', icon: '🎈', desc: 'Cá cắn sớm hơn, thêm thời gian để giật', per: 0.08, cost: [100, 300, 700, 1400, 2800] },
};
const UPGRADE_ORDER = ['reel', 'line', 'float'];

/**
 * Đồ trang trí và trang phục. slot: hat, shirt (mặc lên người), pet, light, deco (đặt trên cầu ván).
 * Mỗi chỗ chỉ dùng một món. Món giá 0 là có sẵn.
 */
const COSMETICS = {
  nonla: { slot: 'hat', name: 'Nón Lá', price: 0 },
  mutrom: { slot: 'hat', name: 'Mũ Rơm Hải Tặc', price: 200 },
  muluoitrai: { slot: 'hat', name: 'Mũ Lưỡi Trai Đỏ', price: 150 },
  mulen: { slot: 'hat', name: 'Mũ Len Mùa Đông', price: 300 },
  muca: { slot: 'hat', name: 'Mũ Hình Con Cá', price: 900 },
  vuongmien: { slot: 'hat', name: 'Vương Miện Vua Câu', price: 5000 },
  aoxanh: { slot: 'shirt', name: 'Áo Xanh Thợ Câu', price: 0 },
  aobaba: { slot: 'shirt', name: 'Áo Bà Ba Trắng', price: 150 },
  aodo: { slot: 'shirt', name: 'Áo Đỏ Rực', price: 150 },
  aohoa: { slot: 'shirt', name: 'Áo Hoa Đi Biển', price: 400 },
  aophao: { slot: 'shirt', name: 'Áo Phao Cam', price: 600 },
  meo: { slot: 'pet', name: 'Mèo Mướp', price: 500 },
  cho: { slot: 'pet', name: 'Chó Vàng', price: 500 },
  vit: { slot: 'pet', name: 'Vịt Con', price: 350 },
  denlong: { slot: 'light', name: 'Đèn Lồng Đỏ', price: 250 },
  dayden: { slot: 'light', name: 'Dây Đèn Nhấp Nháy', price: 600 },
  chauhoa: { slot: 'deco', name: 'Chậu Hoa Giấy', price: 200 },
  odu: { slot: 'deco', name: 'Ô Dù Sọc', price: 450 },
  radio: { slot: 'deco', name: 'Radio Cát Sét', price: 700 },
};
const DEFAULT_LOOK = { hat: 'nonla', shirt: 'aoxanh', pet: null, light: null, deco: null };

/** Sự kiện: Giờ Vàng nhân điểm, Cá của ngày nhân điểm, cuối tuần cá quý dễ gặp hơn. */
const EVENTS = {
  goldenHours: [12, 20], // giờ Việt Nam, kéo dài 1 tiếng
  goldenMult: 2,
  featuredMult: 3,
  weekendRare: 1.5,
};

/** Nhiệm vụ hằng ngày: mỗi người 3 nhiệm vụ mỗi ngày, chọn từ các mẫu này. */
const QUESTS = [
  { t: 'catch', n: 8, reward: 60, text: 'Câu {n} con cá bất kỳ' },
  { t: 'catch', n: 15, reward: 120, text: 'Câu {n} con cá bất kỳ' },
  { t: 'place', n: 5, reward: 80, text: 'Câu {n} con ở {place}' },
  { t: 'rare', n: 2, reward: 100, text: 'Câu {n} con cá Hiếm trở lên' },
  { t: 'heavy', n: 1, kg: 5, reward: 90, text: 'Câu 1 con nặng từ {kg} kg' },
  { t: 'junk', n: 1, reward: 50, text: 'Vớt {n} món rác cho hồ sạch' },
  { t: 'new', n: 1, reward: 120, text: 'Câu được {n} loài mới' },
  { t: 'featured', n: 1, reward: 150, text: 'Câu được Cá của ngày' },
];

/** Thời gian chờ cá cắn câu (ms) và hạn chót để báo kết quả. */
const BITE_MIN_MS = 1500;
const BITE_MAX_MS = 6000;
const CAST_TTL_MS = 120000;

/** Múi giờ tính đêm/ngày và tuần thi đấu: Việt Nam UTC+7, tuần bắt đầu 0h thứ Hai. */
const TZ_OFFSET_MS = 7 * 3600 * 1000;

module.exports = {
  RARITY, JUNK_WEIGHT, PLACES, PLACE_ORDER, FISH, RODS, ROD_ORDER, BAITS, BAIT_ORDER, UPGRADES, UPGRADE_ORDER,
  COSMETICS, DEFAULT_LOOK, EVENTS, QUESTS, BOSS_CHARGE, BOSS_RETRY, SPOTS, VEHICLES, VEHICLE_ORDER,
  BITE_MIN_MS, BITE_MAX_MS, CAST_TTL_MS, TZ_OFFSET_MS,
};
