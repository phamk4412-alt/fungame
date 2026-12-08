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
  speed: 3.2,
  radius: 0.3,
  hungerDrainPerSec: 0.4,
  starveDmgPerSec: 1.2,
  invSlots: 6,
  pvpGraceSec: 0, // đánh nhau được ngay khi dịch bùng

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
    sightDay: 6,
    sightNight: 11,
    max: 45,
    doorDmg: 9, // mỗi cú đập vào cửa chặn ván
  },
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
    xa: { name: 'Xà beng', dmg: 36, cd: 0.8, range: 1.45 },
    riu: { name: 'Rìu cứu hoả', dmg: 52, cd: 1.0, range: 1.6 },
  },
  // Vật phẩm dùng được
  items: {
    mi: { name: 'Mì gói', food: 22 },
    hop: { name: 'Đồ hộp', food: 35 },
    nuoc: { name: 'Chai nước', food: 14, hp: 4 },
    bang: { name: 'Băng gạc', hp: 35 },
    van: { name: 'Ván gỗ', barricade: true },
  },
  // Đồ trong từng loại tủ: [mã, trọng số]
  loot: {
    fridge: [['hop', 4], ['mi', 3], ['nuoc', 5]],
    cabinet: [['mi', 4], ['hop', 2], ['bang', 2], ['dao', 1], ['van', 2]],
    wardrobe: [['bang', 2], ['van', 2], ['gay', 1], ['nuoc', 1]],
    desk: [['nuoc', 2], ['mi', 2], ['bang', 1], ['xa', 1]],
    toolbox: [['van', 3], ['xa', 2], ['riu', 1]],
  },
  lootCount: { fridge: [1, 3], cabinet: [1, 3], wardrobe: [0, 2], desk: [0, 2], toolbox: [1, 2] },
  interactRange: 1.6,

  // Người chơi máy
  botNames: ['Bà Tư tạp hoá', 'Anh Hùng xe ôm', 'Chị Lan kế toán', 'Thằng Tí lầu 3', 'Ông Bảy bảo vệ', 'Cô Mai giáo viên', 'Chú Sáu thợ điện'],
};

module.exports = { CONFIG };
