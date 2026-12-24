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
  hungerMax: 100,
  hungerDrainPerSec: 0.4,
  starveDmgPerSec: 1.2,
  wellFed: { above: 90, everySec: 2, hp: 1 }, // no trên mức này thì cứ everySec giây hồi hp máu
  invSlots: 6,
  pileMergeRange: 0.8, // vứt đồ gần một đống có sẵn thì gộp vào đống đó

  // Tiếng động: bán kính (ô) mà zombie nghe thấy
  noise: { sneak: 0, walk: 2.5, run: 7, attack: 5, bash: 6, bomb: 10, craft: 2, door: 4 },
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
    rateK: 0.9, // hệ số nhân số zombie kéo tới mỗi ngày, mỗi đêm (0.9 = bớt 10%)
    residentsPerFloor: 2, // hàng xóm hoá zombie lúc dịch bùng
    dayBase: 1,
    dayPerDay: 2,
    nightBase: 3,
    nightPerDay: 3,
    dawnLeave: 0.5, // tỉ lệ zombie tản đi khi trời sáng
  },

  // Vũ khí: tier để so cái nào xịn hơn, dmg sát thương, cd hồi (giây), range tầm (ô),
  // door hệ số phá cửa, arc nửa góc vung (radian), multi số mục tiêu tối đa, noise tiếng động riêng.
  // Vũ khí bắn xa (ranged): ammo loại đạn, load số đạn có sẵn khi nhặt, pellets số viên mỗi phát, spread độ toả.
  weapons: {
    tay: { name: 'Tay không', tier: 0, dmg: 9, cd: 0.55, range: 1.1, door: 0.5 },
    chao: { name: 'Chảo gang', tier: 1, dmg: 15, cd: 0.55, range: 1.2, door: 0.6 },
    dao: { name: 'Dao bếp', tier: 2, dmg: 20, cd: 0.45, range: 1.25, door: 0.4 },
    bua: { name: 'Búa đinh', tier: 3, dmg: 25, cd: 0.6, range: 1.3, door: 2.2 },
    gay: { name: 'Gậy bóng chày', tier: 4, dmg: 30, cd: 0.7, range: 1.5, door: 1 },
    giao: { name: 'Giáo tự chế', tier: 5, dmg: 34, cd: 0.75, range: 2.1, door: 0.6, arc: 0.6 },
    xa: { name: 'Xà beng', tier: 6, dmg: 36, cd: 0.8, range: 1.45, door: 2.8 },
    matau: { name: 'Mã tấu', tier: 7, dmg: 42, cd: 0.6, range: 1.55, door: 1, arc: 1.15 },
    riu: { name: 'Rìu cứu hoả', tier: 8, dmg: 52, cd: 1.0, range: 1.6, door: 3 },
    katana: { name: 'Kiếm katana', tier: 9, dmg: 50, cd: 0.45, range: 1.8, door: 0.8, arc: 1.3, multi: 3 },
    cua: { name: 'Cưa máy', tier: 10, dmg: 16, cd: 0.16, range: 1.4, door: 4, multi: 3, noise: 9 },
    no: { name: 'Nỏ', tier: 11, dmg: 60, cd: 1.3, range: 10, door: 0.3, ranged: true, ammo: 'ten', load: 3, noise: 1 },
    sungluc: { name: 'Súng lục', tier: 12, dmg: 32, cd: 0.4, range: 9, door: 0.5, ranged: true, ammo: 'dan', load: 6, noise: 12 },
    sungsan: { name: 'Súng săn', tier: 13, dmg: 18, cd: 1.1, range: 6, door: 1.2, ranged: true, ammo: 'dan', load: 4, pellets: 6, spread: 0.45, noise: 14 },
  },
  bashDmg: 8, // hết đạn thì lấy báng súng đập
  // Cửa căn hộ: ai đóng thì người đó và liên minh của họ mới đi qua được; người khác và zombie phải phá
  door: { closeHp: 60, plankHp: 110, maxPlanks: 2 },
  // Vật phẩm: food/hp hồi lại, barricade chặn cửa, throw ném được, ammo cộng thẳng vào số đạn
  items: {
    mi: { name: 'Mì gói', food: 22 },
    hop: { name: 'Đồ hộp', food: 35 },
    nuoc: { name: 'Chai nước', food: 14, hp: 4 },
    bang: { name: 'Băng gạc', hp: 30 },
    van: { name: 'Ván gỗ', barricade: true },
    ong: { name: 'Ống nước', part: true },
    chai: { name: 'Chai rỗng', part: true },
    vai: { name: 'Mảnh vải', part: true },
    bom: { name: 'Bom xăng', throw: true },
    phao: { name: 'Pháo nổ', throw: true, lure: true },
    dan: { name: 'Hộp đạn', ammo: 6 },
    ten: { name: 'Bó tên nỏ', ammo: 4 },
  },
  // Kích thước trên lưới rương (rộng x cao) và thời gian lục ra (đồ càng xịn càng lâu)
  grid: { cols: 6, rows: 4 },
  itemSize: {
    mi: [1, 1], hop: [1, 1], nuoc: [1, 2], bang: [1, 1], van: [3, 1], ong: [1, 3], chai: [1, 2], vai: [1, 1], bom: [1, 2],
    phao: [1, 1], dan: [1, 1], ten: [1, 2],
    chao: [1, 2], dao: [1, 2], bua: [1, 2], gay: [1, 4], giao: [1, 4], xa: [1, 3], matau: [1, 3], riu: [2, 3],
    katana: [1, 4], cua: [2, 3], no: [2, 3], sungluc: [2, 1], sungsan: [4, 1],
  },
  revealSec: {
    vai: 0.5, mi: 0.6, nuoc: 0.6, chai: 0.7, hop: 0.8, van: 0.9, ong: 0.9, bang: 1.1,
    phao: 0.9, ten: 1.0, dan: 1.2, chao: 0.9, dao: 1.3, bua: 1.4, bom: 1.7, gay: 1.8, xa: 2.0, matau: 2.1, giao: 2.2,
    sungluc: 2.4, riu: 2.6, katana: 2.6, no: 2.6, cua: 2.8, sungsan: 2.9,
  },
  crackSec: 8, // cạy két sắt khi không nhớ mật mã

  // Chế tạo
  recipes: {
    giao: { name: 'Giáo tự chế', need: ['ong', 'dao'] },
    bom: { name: 'Bom xăng', need: ['chai', 'vai'] },
    bang: { name: 'Băng gạc tạm', need: ['vai', 'nuoc'] },
    ten: { name: 'Bó tên nỏ', need: ['ong'] },
    phao: { name: 'Pháo nổ', need: ['chai', 'ong'] },
  },
  bomb: { range: 6, radius: 1.9, sec: 6, dps: 16, zombieDps: 32, doorDps: 20 },
  lure: { sec: 6, noise: 12 }, // pháo nổ: kêu lách tách 6 giây, zombie trong 12 ô kéo tới xem

  // Đồ trong từng loại tủ: [mã, trọng số]
  loot: {
    fridge: [['hop', 4], ['mi', 3], ['nuoc', 5], ['chai', 1]],
    cabinet: [['mi', 4], ['hop', 2], ['bang', 2], ['dao', 1], ['chao', 2], ['van', 2], ['chai', 2]],
    wardrobe: [['bang', 2], ['van', 2], ['gay', 1], ['nuoc', 1], ['vai', 3], ['katana', 0.35], ['phao', 1]],
    desk: [['nuoc', 2], ['mi', 2], ['bang', 1], ['xa', 1], ['vai', 1], ['phao', 1], ['dan', 1], ['sungluc', 0.4]],
    toolbox: [['van', 3], ['xa', 2], ['riu', 1], ['ong', 3], ['bua', 2], ['matau', 1], ['cua', 0.35]],
    safe: [['riu', 1], ['bom', 2], ['bang', 2], ['hop', 2], ['giao', 1], ['sungluc', 2], ['sungsan', 1], ['dan', 3], ['katana', 1]],
    stash: [['sungluc', 1], ['dan', 3], ['ten', 2], ['phao', 2], ['bang', 2], ['matau', 1], ['no', 0.6], ['hop', 1]], // đồ giấu dưới cống
    airdrop: [['bang', 3], ['hop', 2], ['bom', 2], ['riu', 1], ['sungsan', 1.2], ['no', 1], ['dan', 3], ['ten', 2], ['cua', 0.5]],
  },
  lootCount: { fridge: [1, 3], cabinet: [1, 3], wardrobe: [0, 2], desk: [0, 2], toolbox: [1, 3], safe: [2, 3], airdrop: [3, 4], stash: [2, 3] },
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
