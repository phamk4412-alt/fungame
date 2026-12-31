// ĐUỔI BẮT — mọi thông số chơi nằm ở đây. Dùng chung cho máy chủ (require) và trình duyệt (thẻ script).
// Đơn vị: giây, mét, mét/giây.
(function (root) {
  'use strict';
  const CONFIG = {
    version: '1.8', // số phiên bản hiện ở góc phải trên. Mỗi lần đưa bản mới lên web thì tăng số này
    players: 6, // số người trong một trận (thật + máy)
    minHumansNoBots: 2, // tắt người chơi máy thì cần ít nhất từng này người thật
    freeSec: 30, // chạy tự do đầu trận
    dropMaxSec: 25, // máy cưa nằm đất quá lâu thì tự về tay người đứng gần nhất
    dropFallSec: 1.6, // thời gian máy cưa rơi từ trời xuống
    drop: { edge: 3, clear: 0.9, minDist: 6, pondChance: 0.07 }, // chỗ rơi ngẫu nhiên: cách mép map, khoảng trống quanh máy cưa, cách người gần nhất, tỉ lệ rơi xuống ao
    huntSec: 300, // thời gian truy sát; hết giờ mà còn người sống thì phe chạy trốn thắng
    revealSec: 30, // từng này giây cuối thì mọi người còn sống hiện sáng xuyên tường, ai cũng thấy, kể cả người đang nấp
    holdSec: 15, // rớt mạng thì giữ nhân vật chừng này, nối lại kịp là chơi tiếp đúng chỗ cũ
    endSec: 12, // bảng kết quả, xong tự vào trận mới
    pickRange: 1.6, // lại gần từng này là nhặt được máy cưa

    move: {
      radius: 0.35,
      walk: 3.4,
      run: 5.8,
      crouch: 1.7,
      killerK: 1.07, // sát nhân đi bộ nhanh hơn người thường 7%
      killerRunK: 0.984, // sát nhân chạy: trước là 1.07, Khai cho giảm 8% nên gần bằng người trốn (chậm hơn 1,6%)
      stamina: 6, // chạy hết sức được bao lâu
      killerDrainK: 1.25, // sát nhân tuột sức nhanh hơn người chơi 25%
      staminaRegen: 0.8, // hồi mỗi giây khi không chạy
      hiderRegenK: 1.2, // người trốn hồi sức nhanh hơn sát nhân 20%
      pondK: 0.7, // lội dưới ao thì chậm 30%, cả sát nhân lẫn người trốn
      pondSink: 0.35, // người chìm xuống nước chừng này
      padSec: 1, // đứng trên lá sen quá chừng này thì lá chìm
      padGrace: 0.15, // chân lệch ra mép lá chừng này vẫn tính là đứng được
      jump: 4.6,
      gravity: 13,
      climbReach: 2.8, // leo được vật cao tới chừng này so với chân
      climbAhead: 1, // vật ở trước mặt trong khoảng này
      climbSec: 0.3, // thời gian leo = climbSec + climbPerM × độ cao
      climbPerM: 0.25,
      killerStep: 0.8, // sát nhân không leo trèo: chỉ nhảy lên được vật thấp cỡ này (giường, bàn)
      perchSec: 4, // người trốn đứng ở chỗ cưa không với tới (tảng đá) được chừng này thì trượt xuống
      perchRest: 5, // trượt xuống rồi phải chờ chừng này mới leo lên chỗ cao như vậy lần nữa
      slipSec: 0.8, // thời gian trượt xuống
      eye: 1.6,
      eyeCrouch: 0.95,
      slack: 1.3, // máy chủ cho phép nhanh hơn chừng này vì mạng giật
      stallSec: 2, // mạng khựng tối đa chừng này rồi gửi dồn thì máy chủ theo kịp ngay
      catchUp: 2, // đuổi theo người vừa hết khựng thì nhanh nhất gấp chừng này, để người khác thấy lướt tới chứ không nhảy cóc
      maxAge: 0.6, // vị trí trong ảnh chụp cũ nhất chừng này so với giờ máy chủ
      trailMax: 400, // số vị trí chờ đi theo tối đa của một người
    },

    saw: {
      startSec: 3, // vừa nhặt xong phải giật máy nổ, chưa chém được
      restartSec: 0.9, // chui từ chỗ nấp ra
      range: 2.3,
      reachUp: 1.55, // đứng dưới chém tới người ở cao hơn chừng này; cao hơn nữa thì đứng được một lúc rồi trượt xuống (move.perchSec)
      reachDown: 2, // đứng trên chém xuống được chừng này
      arc: 0.75, // nửa góc chém (radian)
      cooldown: 5, // hồi chiêu sau mỗi lần dùng cưa, trúng hay trượt đều tính
      hits: 2, // chém trúng mấy nhát thì hạ được một người
      hearRange: 34, // tiếng máy cưa vang xa
      rewindMaxSec: 0.7, // bù trễ mạng tối đa khi tính cú chém
    },

    // Kỹ năng dò tìm của sát nhân: luồng khói đỏ chỉ về phía người trốn gần nhất.
    scan: {
      cooldown: 40, // hồi chiêu, tính từ lúc bấm
      range: 30, // chỉ dò được người trong bán kính này
      sec: 7, // khói hiện chừng này
      hidden: true, // chỉ cả người đang nấp trong tủ, bụi, hang…
    },

    // Dây bẫy của sát nhân: căng cuộn dây thép gai giữa hai bề mặt đối diện nhau.
    trap: {
      cooldown: 25, // hồi chiêu sau mỗi lần căng
      gap: 2, // hai bề mặt cách nhau tối đa chừng này
      min: 0.72, // hẹp hơn thì không ai chui lọt, căng vô ích
      height: 0.5, // dây cách mặt sàn
      reach: 1.8, // với tay căng được tới chừng này trước mặt
      max: 3, // số bẫy cùng lúc trên map; căng thêm thì bẫy cũ nhất mất
      setSec: 1, // đứng yên chừng này để căng xong
      stopSec: 0.5, // người vướng dây bị khựng chừng này, không mất máu, dây đứt luôn
      slowSec: 2, // hết khựng thì đi chậm trong chừng này
      slowK: 0.7, // chậm 30%
      coils: 3, // số cuộn dây nằm trên map cùng lúc, chỉ sát nhân thấy và nhặt được
      coilSec: 20, // nhặt một cuộn thì chừng này giây sau cuộn khác rơi ở chỗ ngẫu nhiên
      hearRange: 40, // tiếng người vấp dây vang xa
      botSee: 0.6, // khả năng một máy để ý thấy dây và nhảy qua
      botTake: 0.5, // khả năng sát nhân máy đi nhặt cuộn dây lúc đang lùng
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

    slots: 5, // số ô trong thanh kho đồ

    // Vật phẩm của người trốn. count = số món rải trên map mỗi trận.
    items: {
      pickRange: 1.3,
      bang: { count: 2, useSec: 6, moveTol: 0.5 }, // băng gạc: đứng yên băng 6 giây thì lành một nhát
      nuoc: { count: 4, sec: 10, speedK: 1.15 }, // nước tăng lực: nhanh hơn 15% trong 10 giây
      phao: { count: 4, range: 16, fuseSec: 1.5, burnSec: 3, botHear: 45 }, // pháo: ném ra xa cho nổ để đánh lạc hướng
      tro: { count: 4, range: 5.5, arc: 0.6, blindSec: 3, immuneSec: 5 }, // tro: mù 3 giây, hết mù thì 5 giây không mù lại được
    },

    bots: {
      names: ['Tèo', 'Tí', 'Mận', 'Cuội', 'Nụ', 'Đào', 'Bưởi', 'Sửu'],
      seekSaw: 0.45, // khả năng một máy muốn đi giành máy cưa
      seekDelay: [1.5, 5],
      killerK: 0.98, // hệ số tốc độ của máy khi làm sát nhân, 1 là bằng người thật
      killerSight: 18, // sát nhân máy nhìn xa chừng này
      fov: 1.05, // nửa góc nhìn của sát nhân máy (radian)
      chaseMemory: 6, // mất dấu bao lâu thì thôi đuổi
      patrolBias: 0.8, // khả năng lùng về phía đang có người
      sight: 24,
      hear: 13,
      swingDelay: 0.28,
      searchLocker: 0.65, // thấy con mồi biến mất gần tủ thì mở tủ đó
      patrolLocker: 0.3, // đi ngang tủ thì mở thử
      hideFor: [7, 19],
      byMap: { chungcu: { killerK: 1, chaseMemory: 5, patrolBias: 0.7, killerSight: 20, searchLocker: 0.75, patrolLocker: 0.4 } }, // chỉnh riêng cho từng bản đồ: nhà nhiều tầng khó tìm người hơn
      maxItems: 1, // máy chỉ cầm từng này món, để phần còn lại cho người thật
    },
    colors: ['#c8452f', '#2f6f9f', '#d9a32b', '#4f8a4b', '#a3568f', '#d8d2c0', '#e0793a', '#5a5fae'],
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else root.DB_CONFIG = CONFIG;
})(typeof window !== 'undefined' ? window : this);
