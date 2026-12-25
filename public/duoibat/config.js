// ĐUỔI BẮT — mọi thông số chơi nằm ở đây. Dùng chung cho máy chủ (require) và trình duyệt (thẻ script).
// Đơn vị: giây, mét, mét/giây.
(function (root) {
  'use strict';
  const CONFIG = {
    players: 6, // số người trong một trận (thật + máy)
    minHumansNoBots: 2, // tắt người chơi máy thì cần ít nhất từng này người thật
    freeSec: 30, // chạy tự do đầu trận
    dropMaxSec: 25, // máy cưa nằm đất quá lâu thì tự về tay người đứng gần nhất
    dropFallSec: 1.6, // thời gian máy cưa rơi từ trời xuống
    huntSec: 180, // thời gian truy sát; hết giờ mà còn người sống thì phe chạy trốn thắng
    endSec: 12, // bảng kết quả, xong tự vào trận mới
    pickRange: 1.6, // lại gần từng này là nhặt được máy cưa

    move: {
      radius: 0.35,
      walk: 3.4,
      run: 5.8,
      crouch: 1.7,
      killerK: 1.07, // sát nhân nhanh hơn người thường 7%
      stamina: 6, // chạy hết sức được bao lâu
      killerStamina: 9,
      staminaRegen: 0.8, // hồi mỗi giây khi không chạy
      jump: 4.6,
      gravity: 13,
      eye: 1.6,
      eyeCrouch: 0.95,
      slack: 1.3, // máy chủ cho phép nhanh hơn chừng này vì mạng giật
    },

    saw: {
      startSec: 3, // vừa nhặt xong phải giật máy nổ, chưa chém được
      restartSec: 0.9, // chui từ chỗ nấp ra
      range: 2.3,
      arc: 0.75, // nửa góc chém (radian)
      cooldown: 1.1,
      afterKillSec: 4, // hạ được một người thì máy cưa kẹt, phải chờ mới chém tiếp
      hearRange: 34, // tiếng máy cưa vang xa
      rewindMaxSec: 0.4, // bù trễ mạng tối đa khi tính cú chém
    },

    locker: {
      range: 1.7, // đứng gần từng này thì chui vào được
      checkSec: 0.9, // sát nhân lục chỗ nấp mất chừng này
      quietSec: 20, // trốn lâu hơn thì chỗ nấp bắt đầu phát ra tiếng
      creakEverySec: 6,
      creakRange: 18,
      reuseSec: 3, // vừa chui ra thì phải chờ mới chui vào chỗ khác
      killerMaxSec: 10, // sát nhân chỉ nấp được chừng này rồi tự chui ra
      killerReuseSec: 12, // và phải chờ mới nấp lại được
    },

    bots: {
      names: ['Tèo', 'Tí', 'Mận', 'Cuội', 'Nụ', 'Đào', 'Bưởi', 'Sửu'],
      seekSaw: 0.45, // khả năng một máy muốn đi giành máy cưa
      seekDelay: [1.5, 5],
      killerK: 0.93, // máy làm sát nhân thì chậm hơn người một chút
      killerSight: 19, // sát nhân máy nhìn xa chừng này
      fov: 1.05, // nửa góc nhìn của sát nhân máy (radian)
      chaseMemory: 3.5, // mất dấu bao lâu thì thôi đuổi
      patrolBias: 0.5, // khả năng lùng về phía đang có người
      sight: 24,
      hear: 13,
      swingDelay: 0.28,
      searchLocker: 0.65, // thấy con mồi biến mất gần tủ thì mở tủ đó
      patrolLocker: 0.3, // đi ngang tủ thì mở thử
      hideFor: [7, 19],
    },
    colors: ['#c8452f', '#2f6f9f', '#d9a32b', '#4f8a4b', '#a3568f', '#d8d2c0', '#e0793a', '#5a5fae'],
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else root.DB_CONFIG = CONFIG;
})(typeof window !== 'undefined' ? window : this);
