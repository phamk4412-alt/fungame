// Thông số chơi của "Trùng Sinh: 30 Giây" — chỉnh ở đây, không sửa trong code mô phỏng.
// Đơn vị: giây, ô (1 ô = 1 mét), máu/đói tính trên thang 100.

const CONFIG = {
  // Nhịp trận
  prologueSec: 30, // 30 giây trước đại dịch
  daySec: 75,
  nightSec: 50,
  days: 5, // sống qua 5 ngày đêm thì trực thăng tới
  rescueSec: 45, // thời gian trực thăng chờ trên sân thượng
  heliSeats: 2, // chỉ 2 chỗ: phải tranh giành
  endSec: 20, // màn kết quả trước khi về phòng chờ

  // Người sống sót
  survivors: 6, // số người (thật + máy) trong một trận
  maxHumans: 6,
  hp: 100,
  speed: 3.2, // đi thường
  runSpeed: 4.6, // chạy (Shift): nhanh nhưng ồn
  sneakSpeed: 1.7, // rón rén (giữ Q): chậm mà im
  radius: 0.3,
  hungerDrainPerSec: 0.4,
  starveDmgPerSec: 1.2,
  invSlots: 6,

  // Tiếng động: bán kính (ô) mà zombie nghe thấy
  noise: { sneak: 0, walk: 2.5, run: 7, attack: 5, bash: 6, bomb: 10, craft: 2 },
  noiseMemorySec: 6, // zombie đi tìm chỗ phát ra tiếng trong bao lâu

  // Zombie
  zombie: {
    hp: 50,
    hpPerDay: 10,
    dmg: 8,
    dmgPerDay: 2,
    hitCd: 1.1,
    range: 0.9,
    speedDay: 1.25,
    speedNight: 2.0,
    speedPerDay: 0.12,
    sightDay: 3, // nhìn thấy ở gần; xa hơn thì phải nghe tiếng
    sightNight: 4.5,
    max: 45,
    doorDmg: 9, // mỗi cú đập vào cửa chặn ván
  },
  brute: { hp: 420, dmg: 24, speedK: 0.85, doorK: 4 }, // zombie khổng lồ (sự kiện đêm)
  spawn: {
    residentsPerFloor: 2, // hàng xóm hoá zombie lúc dịch bùng
    dayBase: 1,
    dayPerDay: 2,
    nightBase: 3,
    nightPerDay: 3,
    dawnLeave: 0.5, // tỉ lệ zombie tản đi khi trời sáng
  },
  doorHp: 100,

  // Vũ khí: sát thương, thời gian hồi (giây), tầm (ô)
  weapons: {
    tay: { name: 'Tay không', dmg: 9, cd: 0.55, range: 1.1 },
    dao: { name: 'Dao bếp', dmg: 20, cd: 0.45, range: 1.25 },
    gay: { name: 'Gậy bóng chày', dmg: 30, cd: 0.7, range: 1.5 },
    giao: { name: 'Giáo tự chế', dmg: 34, cd: 0.75, range: 2.1 },
    xa: { name: 'Xà beng', dmg: 36, cd: 0.8, range: 1.45 },
    riu: { name: 'Rìu cứu hoả', dmg: 52, cd: 1.0, range: 1.6 },
  },
  // Vật phẩm: food/hp hồi lại, barricade chặn cửa, throw ném được
  items: {
    mi: { name: 'Mì gói', food: 22 },
    hop: { name: 'Đồ hộp', food: 35 },
    nuoc: { name: 'Chai nước', food: 14, hp: 4 },
    bang: { name: 'Băng gạc', hp: 35 },
    van: { name: 'Ván gỗ', barricade: true },
    ong: { name: 'Ống nước', part: true },
    chai: { name: 'Chai rỗng', part: true },
    vai: { name: 'Mảnh vải', part: true },
    bom: { name: 'Bom xăng', throw: true },
  },
  // Kích thước trên lưới rương (rộng x cao) và thời gian lục ra (đồ càng xịn càng lâu)
  grid: { cols: 6, rows: 4 },
  itemSize: {
    mi: [1, 1], hop: [1, 1], nuoc: [1, 2], bang: [1, 1], van: [3, 1], ong: [1, 3], chai: [1, 2], vai: [1, 1], bom: [1, 2],
    dao: [1, 2], gay: [1, 4], giao: [1, 4], xa: [1, 3], riu: [2, 3],
  },
  revealSec: {
    vai: 0.5, mi: 0.6, nuoc: 0.6, chai: 0.7, hop: 0.8, van: 0.9, ong: 0.9, bang: 1.1,
    dao: 1.3, bom: 1.7, gay: 1.8, xa: 2.0, giao: 2.2, riu: 2.6,
  },
  crackSec: 8, // cạy két sắt khi không nhớ mật mã

  // Chế tạo
  recipes: {
    giao: { name: 'Giáo tự chế', need: ['ong', 'dao'] },
    bom: { name: 'Bom xăng', need: ['chai', 'vai'] },
    bang: { name: 'Băng gạc tạm', need: ['vai', 'nuoc'] },
  },
  bomb: { range: 6, radius: 1.9, sec: 6, dps: 16, zombieDps: 32 },

  // Đồ trong từng loại tủ: [mã, trọng số]
  loot: {
    fridge: [['hop', 4], ['mi', 3], ['nuoc', 5], ['chai', 1]],
    cabinet: [['mi', 4], ['hop', 2], ['bang', 2], ['dao', 1], ['van', 2], ['chai', 2]],
    wardrobe: [['bang', 2], ['van', 2], ['gay', 1], ['nuoc', 1], ['vai', 3]],
    desk: [['nuoc', 2], ['mi', 2], ['bang', 1], ['xa', 1], ['vai', 1]],
    toolbox: [['van', 3], ['xa', 2], ['riu', 1], ['ong', 3]],
    safe: [['riu', 2], ['bom', 2], ['bang', 3], ['hop', 3], ['giao', 1]],
    airdrop: [['bang', 3], ['hop', 3], ['bom', 2], ['riu', 1]],
  },
  lootCount: { fridge: [1, 3], cabinet: [1, 3], wardrobe: [0, 2], desk: [0, 2], toolbox: [1, 3], safe: [2, 3], airdrop: [3, 4] },
  interactRange: 1.6,
  allyRange: 2.5,
  teamMax: 3, // liên minh tối đa 3 người, trực thăng chỉ 2 chỗ

  // Sự kiện mỗi đêm
  events: {
    matdien: { name: 'Mất điện toàn toà nhà', desc: 'Tối om, chỉ còn đèn pin. Zombie nghe rõ hơn.', noiseK: 1.4 },
    chay: { name: 'Cháy hành lang', desc: 'Lửa bén ở hành lang, đứng gần là bỏng.', dps: 14 },
    khongl: { name: 'Zombie khổng lồ', desc: 'Một con zombie khổng lồ lên cầu thang, phá cửa rất nhanh.' },
    radio: { name: 'Đài phát thanh', desc: 'Có thùng tiếp tế thả xuống toà nhà.' },
    cupnuoc: { name: 'Cúp nước', desc: 'Đói khát nhanh gấp đôi đêm nay.', hungerK: 2 },
  },

  // Ký ức trùng sinh: mỗi lần chết nhớ thêm một điều cho lần sau
  memories: {
    ket: 'Mật mã két sắt: mở két không phải cạy.',
    dudoan: 'Biết trước sự kiện của đêm tới.',
    phanboi: 'Biết ai là kẻ hung hăng, dễ phản bội.',
    kho: 'Nhớ thêm 2 chỗ cất đồ quý.',
    thuoc: 'Nhớ tủ thuốc nhà mình: bắt đầu với băng gạc và đồ hộp.',
  },

  // Người chơi máy
  botNames: ['Bà Tư tạp hoá', 'Anh Hùng xe ôm', 'Chị Lan kế toán', 'Thằng Tí lầu 3', 'Ông Bảy bảo vệ', 'Cô Mai giáo viên', 'Chú Sáu thợ điện'],
};

module.exports = { CONFIG };
