// ĐÈN KHUYA — dữ liệu truyện: nhân vật, quy định ca đêm, lịch sự kiện từng đêm, hội thoại, kịch bản phim.
// Truyện, tên tiệm, nhân vật và quy định đều là bản gốc của game này.
// Dùng chung cho trình duyệt (window.CADEM_DATA) và test Node (require).
(function (root) {
  'use strict';

  /** Các con số chỉnh được của game. */
  const settings = {
    secondsPerGameHour: 48,     // 1 giờ trong game = 48 giây thật (đứng yên khi đang hội thoại)
    shiftStart: 23 * 60,        // 23:00
    shiftEnd: 29 * 60,          // 05:00 hôm sau (tính bằng phút từ 0:00 hôm trước)
    amMax: 4,                   // 4 lần phạm quy là "tắt đèn"
    logGraceMinutes: 25,        // quá XX:25 chưa ghi sổ nhiệt độ là phạm quy định 4
    mirrorCount: 10,            // đếm đến mười
    turnBackDeg: 110,           // quay người quá góc này khi có bóng sau lưng là "quay lại"
    wage: 1000000,
    debt: 182000000,
  };

  /** Nhân vật: tên hiện trên khung thoại, giọng đọc (cao độ, tốc độ), màu sắc chân dung. */
  const characters = {
    hai:   { name: 'Hải',          voice: { pitch: 0.85, rate: 1.0 },  skin: '#d9a77f', hair: '#1c1a18', shirt: '#3a4a5e', role: 'Bạn — người cha đơn thân, nợ 182 triệu' },
    bay:   { name: 'Chú Bảy Lâm',  voice: { pitch: 0.6,  rate: 0.88 }, skin: '#c99872', hair: '#d8d4cc', shirt: '#6b4a32', role: 'Chủ tiệm Đèn Khuya' },
    vy:    { name: 'Vy',           voice: { pitch: 1.25, rate: 1.05 }, skin: '#ecc19d', hair: '#151112', shirt: '#2f7d5b', role: 'Làm cùng ca, đang tìm anh trai' },
    ba:    { name: 'Bà cụ áo tím', voice: { pitch: 0.7,  rate: 0.78 }, skin: '#b9a08e', hair: '#e9e6e0', shirt: '#5d3a7a', role: 'Khách quen lúc 2 giờ 17' },
    man:   { name: 'Người áo mưa', voice: { pitch: 0.1,  rate: 0.62 }, skin: '#3b3b3b', hair: '#111111', shirt: '#b9a43a', role: '???' },
    child: { name: 'Thằng bé',     voice: { pitch: 1.8,  rate: 0.92 }, skin: '#d6b49a', hair: '#141210', shirt: '#9c2b2b', role: '???' },
    na:    { name: 'Na',           voice: { pitch: 1.9,  rate: 1.0 },  skin: '#f0c8a8', hair: '#2a1e18', shirt: '#e58fb1', role: 'Con gái Hải, 7 tuổi' },
    khoa:  { name: 'Khoa',         voice: { pitch: 0.55, rate: 0.85 }, skin: '#b8b8b0', hair: '#141414', shirt: '#2f7d5b', role: 'Nhân viên ca đêm năm ngoái' },
    sv:    { name: 'Cậu sinh viên', voice: { pitch: 1.1, rate: 1.12 }, skin: '#e0b48e', hair: '#2b2118', shirt: '#4f5d9a', role: 'Khách' },
    taxi:  { name: 'Anh tài xế',   voice: { pitch: 0.8,  rate: 1.05 }, skin: '#c58f66', hair: '#1a1410', shirt: '#2a8a3e', role: 'Khách' },
    pin:   { name: 'Chú áo mưa xanh', voice: { pitch: 0.75, rate: 1.0 }, skin: '#cfa07a', hair: '#3a3a3a', shirt: '#2e6fb3', role: 'Khách' },
    nurse: { name: 'Chị y tá',     voice: { pitch: 1.15, rate: 1.1 },  skin: '#e6b994', hair: '#2a1d16', shirt: '#7fb7c9', role: 'Khách' },
    wom:   { name: 'Cô gái tóc dài', voice: { pitch: 0.9, rate: 0.7 }, skin: '#a7aba4', hair: '#050505', shirt: '#dcd8cc', role: '???' },
    mado:  { name: 'Cô gái váy đỏ', voice: { pitch: 0.95, rate: 0.72 }, skin: '#b9bcb6', hair: '#050505', shirt: '#8a1010', role: '???' },
    crawler: { name: '???',        voice: { pitch: 0.2,  rate: 0.6 },  skin: '#a7aba4', hair: '#000', shirt: '#6f6d66', role: '' },
    shade: { name: '???',          voice: { pitch: 0.3,  rate: 0.7 },  skin: '#060606', hair: '#000', shirt: '#050505', role: '' },
    voice: { name: '???',          voice: { pitch: 0.4,  rate: 0.75 }, skin: '#777', hair: '#000', shirt: '#000', role: '' },
    sys:   { name: '',             voice: null },
  };

  /** QUY ĐỊNH CA ĐÊM — dán trên quầy, ép nhựa, đã ố vàng. */
  const rules = [
    { n: 1, text: 'Ca đêm từ 23:00 đến 05:00. Không rời khỏi tiệm trước 05:00, vì bất kỳ lý do gì.' },
    { n: 2, text: 'Đèn trước cửa luôn phải sáng. Khách bước qua đèn cửa mà không có bóng dưới chân: không bán, không nhìn vào mặt, chỉ nói "Hết hàng rồi ạ".' },
    { n: 3, text: 'Khoảng 2 giờ 17, một bà cụ mặc áo tím sẽ đến mua nhang. Hãy bán. Bà trả bằng gì cũng nhận, và cảm ơn bằng hai tay.' },
    { n: 4, text: 'Mỗi giờ đúng, ghi nhiệt độ tủ mát số 3 vào sổ. Tủ luôn là 4°C. Nếu thấy số âm: không mở tủ, và vẫn ghi 4°C.' },
    { n: 5, text: 'Điện thoại bàn không bao giờ reo sau nửa đêm. Nếu nó reo, đừng nhấc máy.' },
    { n: 6, text: 'Trẻ em đi một mình sau 3 giờ sáng không phải là khách. Không mở cửa. Bảo bé ra trạm xe buýt đợi mẹ.' },
    { n: 7, text: 'Gương cầu trên trần chỉ dùng để trông hàng. Nếu thấy trong gương có người đứng sau lưng mình: không quay lại, đếm chậm đến mười.' },
    { n: 8, text: 'Không có nhân viên nào tên Khoa. Chưa từng có. Ai hỏi, hãy trả lời: "Không có ai tên đó."' },
    { n: 9, text: 'Lúc 05:00, tắt đèn cửa trước, rồi mới mở khoá. Không bao giờ làm ngược lại.' },
  ];

  /** Hàng trong tiệm (giá: đồng). */
  const products = {
    mi:     { name: 'Mì ly Ba Sao', price: 9000, color: '#e2492f' },
    nuoc:   { name: 'Nước suối Mát', price: 6000, color: '#3fa7e0' },
    cafe:   { name: 'Cà phê lon Đậm', price: 15000, color: '#6b3a1f' },
    banhmi: { name: 'Bánh mì gói', price: 12000, color: '#e7b84a' },
    keo:    { name: 'Kẹo cao su Bạc Hà', price: 8000, color: '#4cc38a' },
    xucxich:{ name: 'Xúc xích Đỏ', price: 10000, color: '#c7303a' },
    tra:    { name: 'Trà sữa chai', price: 18000, color: '#d9b38c' },
    nhang:  { name: 'Nhang trầm (bó)', price: 20000, color: '#8a5a2b' },
    pin:    { name: 'Pin tiểu AA (vỉ 4)', price: 24000, color: '#2a2a2a' },
    bang:   { name: 'Băng cá nhân', price: 5000, color: '#e8c7a0' },
    bao:    { name: 'Bánh bao nhân thịt', price: 14000, color: '#f2efe6' },
    sua:    { name: 'Sữa tươi hộp', price: 11000, color: '#f4f4f4' },
  };

  // ---------- Hội thoại ----------
  // Một nút: { lines: [[người_nói, câu], ...], choices: [{ text, next, fx, ok, if }] , next, fx }
  //   fx: { am, trust, flag, unflag, money, fatal, act }  — am: số lần phạm quy cộng thêm
  //   ok: true nếu lựa chọn đúng quy định (test kiểm tra mỗi sự kiện quy định có ít nhất một lựa chọn đúng)
  //   if: điều kiện hiện lựa chọn, ví dụ 'flag:knows_khoa' hoặc 'trust>=2'
  //   act: hành động cho game: 'man_leave', 'child_busstop', 'vy_back', 'grandma_leave', ...
  const dialogues = {
    // ===== ĐÊM 1 =====
    n1_open: {
      lines: [
        ['bay', 'Cậu Hải phải không? Vào đi, ngoài mưa lạnh.'],
        ['bay', 'Lương một triệu một đêm, sáng ra trả tiền mặt. Tôi chỉ cần cậu làm đúng một việc.'],
        ['bay', 'Làm theo tờ quy định trên quầy. Từng chữ một. Đừng hỏi vì sao.'],
      ],
      choices: [
        { text: 'Mấy quy định này… là đùa phải không chú?', next: 'n1_open_joke' },
        { text: 'Dạ, cháu hiểu.', next: 'n1_open_ok' },
      ],
    },
    n1_open_joke: { lines: [['bay', 'Người làm ca trước cũng hỏi y như vậy.'], ['bay', 'Cậu cứ coi là đùa. Miễn là cậu làm đúng.']], next: 'n1_open_vy' },
    n1_open_ok: { lines: [['bay', 'Tốt. Người hiểu chuyện thì ở được lâu.']], next: 'n1_open_vy' },
    n1_open_vy: {
      lines: [
        ['bay', 'Con bé Vy làm cùng ca với cậu. Nó xếp hàng trong kho. Năm giờ sáng tôi quay lại.'],
        ['vy', 'Chào anh. Em là Vy. Anh… đọc hết tờ đó chưa?'],
      ],
      choices: [
        { text: 'Đọc rồi. Nghe như truyện ma.', next: 'n1_vy_ghost' },
        { text: 'Em làm ở đây lâu chưa?', next: 'n1_vy_long', fx: { trust: 1 } },
      ],
    },
    n1_vy_ghost: { lines: [['vy', 'Ừ. Truyện ma mà trả lương thật.'], ['vy', 'Anh cứ làm đúng là được. Em vào kho đây.']], fx: { act: 'vy_back' } },
    n1_vy_long: { lines: [['vy', 'Mới tuần thứ hai. Em xin vào vì… thôi, để lúc khác.'], ['vy', 'Có gì lạ thì gọi em. Em ở trong kho.']], fx: { act: 'vy_back' } },
    n1_tip: { lines: [['sys', 'Nhấn Tab (hoặc bấm tờ giấy vàng trên quầy) để đọc lại quy định. Kéo chuột hoặc phím A/D để nhìn quanh. Bấm vào đồ vật để tương tác.']] },

    n1_sv: {
      lines: [['sv', 'Anh ơi, tính tiền giúp em.']],
      checkout: ['mi', 'nuoc', 'xucxich'], pay: 50000,
      after: [['sv', 'Ca đêm tiệm này đổi người hoài á anh. Tuần trước là một chị tóc ngắn.'], ['sv', 'Tuần trước nữa là một ông chú. Anh ráng nha.']],
    },
    n1_taxi: {
      lines: [['taxi', 'Một lon cà phê với gói kẹo. Ca đêm mà, phải tỉnh.']],
      checkout: ['cafe', 'keo'], pay: 100000,
      after: [['taxi', 'Tôi chạy ngang đây mỗi đêm. Đèn cửa tiệm này chưa tắt lần nào trong mười năm.'], ['taxi', 'Mà lạ cái, ban ngày tôi chưa thấy tiệm mở bao giờ.']],
    },

    n1_vy_khoa: {
      lines: [
        ['vy', 'Anh Hải. Em hỏi cái này, anh đừng cười.'],
        ['vy', 'Anh có biết ai tên Khoa không? Nguyễn Minh Khoa. Từng làm ca đêm ở đây.'],
      ],
      rule: 8,
      choices: [
        { text: '"Không có ai tên đó."', next: 'n1_vy_khoa_rule', ok: true },
        { text: '(Nói nhỏ) Ở đây không tiện. Sáng mai ra ngoài rồi nói.', next: 'n1_vy_khoa_later', ok: true, fx: { trust: 1, flag: 'promised' } },
        { text: 'Khoa là ai với em?', next: 'n1_vy_khoa_who', fx: { am: 1, trust: 1, flag: 'knows_khoa' } },
      ],
    },
    n1_vy_khoa_rule: { lines: [['vy', '…Anh trả lời y như trong tờ giấy.'], ['vy', 'Ai ở đây cũng trả lời y như vậy.']], fx: { act: 'vy_back' } },
    n1_vy_khoa_later: { lines: [['vy', '(gật đầu, nhìn lên gương cầu trên trần)'], ['vy', 'Anh thấy rồi phải không. Ở đây có cái gì đó đang nghe.']], fx: { act: 'vy_back' } },
    n1_vy_khoa_who: { lines: [['vy', 'Anh trai em. Năm ngoái anh ấy nhận ca đêm ở đây. Một sáng, anh ấy không về nữa.'], ['sys', 'Đèn huỳnh quang chớp liền ba lần. Trong tủ mát số 3 có tiếng gõ.'], ['vy', '…Anh nghe thấy không?']], fx: { act: 'vy_back' } },

    n1_grandma: {
      lines: [['ba', 'Cho tôi một bó nhang, cậu.']],
      checkout: ['nhang'], payGhost: true,
      after: [['sys', 'Bà đặt lên quầy một xấp giấy tiền vàng mã, xếp ngay ngắn.'], ['ba', 'Đây. Cậu cầm lấy.']],
      rule: 3,
      choices: [
        { text: '(Nhận bằng hai tay) Dạ, con cảm ơn bà.', next: 'n1_grandma_ok', ok: true, fx: { flag: 'grandma1' } },
        { text: 'Bà ơi… đây là tiền vàng mã mà.', next: 'n1_grandma_bad', fx: { am: 1 } },
        { text: 'Thôi bà cứ cầm về, con biếu bà.', next: 'n1_grandma_gift', fx: { am: 1 } },
      ],
    },
    n1_grandma_ok: { lines: [['ba', 'Cậu mới. Mà ngoan.'], ['ba', 'Cái tủ số ba đó, có lúc nó lạnh hơn cả nhà mồ. Lúc đó đừng có mở.'], ['ba', 'Mai tôi lại đến.']], fx: { act: 'grandma_leave' } },
    n1_grandma_bad: { lines: [['ba', 'Cậu chê tiền của tôi?'], ['sys', 'Mắt bà đen kịt, không còn lòng trắng. Đèn trong tiệm tắt phụt một giây.'], ['ba', 'Không sao. Tiệm này sẽ dạy cậu.']], fx: { act: 'grandma_leave' } },
    n1_grandma_gift: { lines: [['ba', 'Không ai được cho không ở đây đâu, cậu ạ.'], ['ba', 'Cái gì cho không, tiệm sẽ lấy lại gấp đôi.']], fx: { act: 'grandma_leave' } },

    n1_red_far: {
      lines: [
        ['sys', 'Đèn trong tiệm chớp một cái. Bên kia đường, dưới cột đèn, có một người phụ nữ mặc váy đỏ đứng giữa mưa.'],
        ['sys', 'Cô ta không che dù. Tóc đen bết vào mặt. Cô ta không nhìn xe, không nhìn đường. Cô ta nhìn vào tiệm.'],
        ['sys', 'Nói cho đúng: nhìn vào anh.'],
      ],
    },
    n1_red: {
      lines: [
        ['sys', 'Chớp mắt một cái, cô ta đã đứng sát cửa kính. Không ai thấy cô ta băng qua đường.'],
        ['mado', 'Anh ơi… cho em vào với.'],
        ['mado', 'Ngoài này lạnh lắm. Anh ra đỡ em một chút thôi… chân em không đi được nữa.'],
        ['sys', 'Cô ta gõ lên kính. Mỗi tiếng gõ, đầu cô ta lại giật sang một bên như có ai kéo tóc.'],
      ],
      rule: 1,
      choices: [
        { text: '(Chạy ra ngoài đỡ cô ấy)', next: 'n1_red_out', fx: { am: 1 }, scare: 'reddress' },
        { text: '(Đứng yên sau quầy. Không rời tiệm trước 05:00.)', next: 'n1_red_stay', ok: true },
        { text: '(Bước lại sát cửa kính, nhìn kỹ mặt cô ta)', next: 'n1_red_look', fx: { am: 1 }, scare: 'reddress' },
      ],
    },
    n1_red_out: { lines: [['sys', 'Tay anh vừa chạm tay nắm cửa thì cô ta đã ở bên trong. Không có tiếng chuông cửa.'], ['sys', 'Đèn sáng lại. Chỗ cô ta đứng chỉ còn một vũng nước đỏ nhạt.'], ['mado', 'Lần sau… anh ra hẳn nhé.']] },
    n1_red_stay: { lines: [['sys', 'Anh đứng im. Đếm từng hơi thở.'], ['mado', '…Anh cũng giống người trước.'], ['sys', 'Đèn cửa chớp. Khi nó sáng lại, trên kính chỉ còn những dấu tay đỏ, chảy dài xuống như sáp nến.']] },
    n1_red_look: { lines: [['sys', 'Sau lớp tóc không có mắt. Chỉ có hai hốc đen, và cái miệng toác đến tận mang tai.'], ['mado', 'Thấy em rồi thì phải nhớ em đấy.']] },
    n1_man: {
      lines: [['sys', 'Người đàn ông trùm áo mưa vàng đứng trước quầy. Nước nhỏ tong tong xuống sàn.'], ['man', '…Dao rọc giấy. Một cái.']],
      rule: 2,
      choices: [
        { text: 'Dạ, mười lăm nghìn ạ.', next: 'n1_man_sell', fx: { am: 1 } },
        { text: '"Hết hàng rồi ạ."', next: 'n1_man_out', ok: true },
        { text: '(Ngẩng lên nhìn thẳng vào mặt anh ta)', next: 'n1_man_look', fx: { am: 1 } },
      ],
    },
    n1_man_sell: { lines: [['sys', 'Anh ta cầm con dao, không trả tiền. Bàn tay ướt, lạnh như đá.'], ['man', 'Cảm ơn. Lần sau tôi sẽ dùng nó… ở đây.']], fx: { act: 'man_leave' } },
    n1_man_out: { lines: [['man', '…'], ['man', 'Lần sau.']], fx: { act: 'man_leave' } },
    n1_man_look: { lines: [['sys', 'Dưới mũ áo mưa không có mặt. Chỉ có một khoảng tối, và trong khoảng tối đó có cái gì đang cười.'], ['man', 'Thấy rồi à.']], fx: { act: 'man_leave' } },

    n1_vy_late: {
      lines: [['vy', 'Anh Hải, anh có nghe tiếng gõ trong kho không?'], ['vy', 'Ba tiếng một. Cứ cách đúng một phút.']],
      choices: [
        { text: 'Chắc ống nước thôi. Đừng vào đó một mình.', next: 'n1_vy_late_a', fx: { trust: 1 } },
        { text: 'Không nghe gì cả.', next: 'n1_vy_late_b' },
      ],
    },
    n1_vy_late_a: { lines: [['vy', '…Cảm ơn anh. Mấy người trước chẳng ai nói câu đó.']], fx: { act: 'vy_back' } },
    n1_vy_late_b: { lines: [['vy', 'Ừ. Chắc em mệt.']], fx: { act: 'vy_back' } },

    // ===== ĐÊM 2 =====
    n2_open: {
      lines: [['vy', 'Anh quay lại thật à. Em tưởng anh bỏ rồi.'], ['vy', 'Người ta thường bỏ sau đêm đầu.']],
      choices: [
        { text: 'Anh cần tiền. Con gái anh cần.', next: 'n2_open_a', fx: { trust: 1 } },
        { text: 'Anh không tin mấy chuyện ma quỷ.', next: 'n2_open_b' },
      ],
    },
    n2_open_a: { lines: [['vy', 'Em hiểu. Ai đến đây cũng cần một cái gì đó.'], ['vy', 'Anh nhớ quy định số 5 nhé. Đêm qua em nghe máy bàn kêu lúc anh vừa về.']], fx: { act: 'vy_back' } },
    n2_open_b: { lines: [['vy', 'Không cần tin. Chỉ cần làm đúng.'], ['vy', 'Anh nhớ quy định số 5 nhé.']], fx: { act: 'vy_back' } },

    n2_nurse: {
      lines: [['nurse', 'Em lấy hai hộp sữa với cái bánh bao. Trực xong ca ở bệnh viện đói muốn xỉu.']],
      checkout: ['sua', 'sua', 'bao'], pay: 50000,
      after: [['nurse', 'Tiệm này hồi trước có cậu nhân viên hay để dành bánh bao nóng cho em.'], ['nurse', 'Cậu ấy tên gì ta… Kh… lạ thật, em quên mất. Như có ai xoá trong đầu.']],
    },

    phone: {
      lines: [['na', 'Bố ơi…'], ['na', 'Con ở nhà một mình. Có ai gõ cửa nhà mình. Bố về với con đi bố.']],
      rule: 5,
      choices: [
        { text: 'Bố về ngay!', next: 'phone_leave', fx: { fatal: 'leave' } },
        { text: 'Na? Bà nội đâu con?', next: 'phone_ask' },
        { text: '(Cúp máy)', next: 'phone_hang', ok: true },
      ],
    },
    phone_leave: { lines: [['sys', 'Anh vớ lấy áo khoác, chạy ra cửa. Đèn cửa ngoài kia vẫn sáng.']] },
    phone_ask: { lines: [['na', 'Bà… ngủ rồi. Bà ngủ lâu lắm rồi.'], ['voice', 'BỐ VỀ ĐI. BỐ VỀ ĐI. BỐ VỀ ĐI.'], ['sys', 'Đường dây chết lặng. Trên màn hình máy bàn hiện số gọi đến: 00:00.']] },
    phone_hang: { lines: [['sys', 'Anh dập máy. Tay vẫn còn run. Đó là giọng của Na — không thể nhầm được.']] },
    phone_ignored: { lines: [['sys', 'Điện thoại reo thêm mười hai hồi rồi im bặt.'], ['vy', '(từ trong kho) Anh không nghe à?'], ['vy', '…Ừ. Đúng rồi. Đừng bao giờ nghe.']], fx: { trust: 1 } },

    n2_pin: {
      lines: [['sys', 'Một người đàn ông mặc áo mưa xanh, ướt sũng. Dưới đèn cửa, bóng anh ta đổ dài trên sàn.'], ['pin', 'Còn pin tiểu không em? Đèn pin hết mà xe chết máy đầu hẻm.']],
      rule: 2,
      choices: [
        { text: 'Dạ còn, hai mươi bốn nghìn một vỉ.', next: 'n2_pin_sell', ok: true },
        { text: '"Hết hàng rồi ạ."', next: 'n2_pin_no', ok: true, fx: { money: -24000 } },
      ],
    },
    n2_pin_sell: { lines: [['pin', 'Cảm ơn em.']], checkout: ['pin'], pay: 50000, after: [['pin', 'Tiệm này… ban ngày có mở không em? Thôi, không có gì.']] },
    n2_pin_no: { lines: [['pin', 'Ơ… rõ ràng thấy trên kệ kia mà. Thôi được.'], ['sys', 'Anh ta có bóng. Anh vừa từ chối một người khách thật.']] },

    n2_grandma: {
      lines: [['ba', 'Lại là cậu. Một bó nhang.']],
      checkout: ['nhang'], payGhost: true,
      after: [['ba', 'Thằng bé đứng ở trạm xe buýt ấy… đừng cho nó vào. Nó không đi tìm mẹ đâu.'], ['sys', 'Bà đặt lên quầy xấp vàng mã, kèm một sợi chỉ đỏ.'], ['ba', 'Cả cái này nữa. Buộc vào cổ tay.']],
      rule: 3,
      choices: [
        { text: '(Nhận cả hai bằng hai tay) Con cảm ơn bà.', next: 'n2_grandma_ok', ok: true, fx: { flag: 'thread' } },
        { text: '(Nhận tiền, để sợi chỉ lại) Con cảm ơn.', next: 'n2_grandma_half', fx: { am: 1 } },
      ],
    },
    n2_grandma_ok: { lines: [['ba', 'Sợi chỉ đó đỡ cho cậu một lần. Chỉ một lần thôi.'], ['ba', 'Cậu hỏi tôi là ai à? Tôi là người đầu tiên đứng ở chỗ cậu đứng đấy.']], fx: { act: 'grandma_leave', flag: 'grandma2' } },
    n2_grandma_half: { lines: [['ba', '"Bà trả bằng gì cũng nhận." Cậu đọc chưa kỹ.'], ['sys', 'Sợi chỉ đỏ trên quầy tự cháy thành tro.']], fx: { act: 'grandma_leave' } },

    n2_child: {
      lines: [['sys', 'Cốc. Cốc. Cốc. Một thằng bé đứng ngoài cửa kính, quần áo ướt sũng.'], ['child', 'Chú ơi… mẹ cháu có ở trong đó không?'], ['child', 'Ngoài này lạnh lắm. Chú mở cửa cho cháu vào với.']],
      rule: 6,
      choices: [
        { text: '(Mở cửa)', next: 'n2_child_open', fx: { am: 2 } },
        { text: 'Cháu ra trạm xe buýt đợi đi. Mẹ sẽ đến đó.', next: 'n2_child_bus', ok: true },
        { text: '(Lờ đi, không trả lời)', next: 'n2_child_ignore' },
      ],
    },
    n2_child_open: { lines: [['sys', 'Chuông cửa reo. Thằng bé không bước vào. Nó cười, rồi biến mất — cùng lúc đó tất cả đèn trong tiệm tắt.'], ['child', 'Cảm ơn chú. Giờ cháu ở trong này rồi.']], fx: { act: 'child_gone' } },
    n2_child_bus: { lines: [['child', '…Dạ.'], ['sys', 'Nó quay đi, bước chậm sang trạm xe buýt bên kia đường. Rồi đứng đó, nhìn sang tiệm, không chớp mắt.']], fx: { act: 'child_busstop' } },
    n2_child_ignore: {
      lines: [['sys', 'Tiếng gõ to dần. Khuôn mặt nó áp sát vào kính, méo đi, dài ra.'], ['child', 'CHÚ ƠI. CHÚ NGHE CHÁU MÀ.']],
      rule: 6,
      choices: [
        { text: '(Mở cửa)', next: 'n2_child_open', fx: { am: 2 } },
        { text: 'Cháu ra trạm xe buýt đợi đi. Mẹ sẽ đến đó.', next: 'n2_child_bus', ok: true },
      ],
    },

    n2_carving: {
      lines: [
        ['vy', 'Anh Hải… cúi xuống đây. Dưới gầm quầy.'],
        ['sys', 'Dưới mặt quầy có chữ khắc bằng mũi dao: "KHOA — ĐẾM ĐẾN MƯỜI RỒI GỌI TÊN TÔI."'],
        ['vy', 'Đây là chữ anh em. Em nhận ra cái chữ K này.'],
        ['vy', 'Anh sẽ giúp em chứ?'],
      ],
      choices: [
        { text: 'Anh hứa. Nhưng mình phải sống qua đêm mai đã.', next: 'n2_carving_yes', fx: { trust: 1, flag: 'carving' } },
        { text: 'Anh cần tiền, Vy. Anh không muốn dính vào.', next: 'n2_carving_no', fx: { trust: -1, flag: 'carving' } },
      ],
    },
    n2_carving_yes: { lines: [['vy', '(cười, lần đầu tiên) Cảm ơn anh.']], fx: { act: 'vy_back' } },
    n2_carving_no: { lines: [['vy', 'Em hiểu. Ai cũng cần tiền.'], ['vy', 'Anh trai em cũng vậy.']], fx: { act: 'vy_back' } },

    n2_woman: {
      lines: [
        ['sys', 'Đèn cửa chớp tắt ba lần. Một cô gái mặc váy trắng đứng trước quầy từ lúc nào. Tóc đen dài phủ kín mặt, ướt sũng.'],
        ['sys', 'Dưới chân cô ta, sàn gạch sáng trắng dưới đèn cửa. Không có bóng.'],
        ['wom', 'Anh ơi… có bán lược không?'],
        ['wom', 'Tóc em rối quá. Anh chải giúp em được không?'],
      ],
      rule: 2,
      choices: [
        { text: 'Dạ, lược ở kệ số hai, để anh lấy cho.', next: 'n2_woman_sell', fx: { am: 1 }, scare: 'wom' },
        { text: '"Hết hàng rồi ạ." (nhìn xuống quầy)', next: 'n2_woman_out', ok: true },
        { text: '(Vén tóc cô ta lên xem mặt)', next: 'n2_woman_look', fx: { am: 2 }, scare: 'wom' },
      ],
    },
    n2_woman_sell: { lines: [['sys', 'Cô ta không lấy lược. Cô ta đặt lên quầy một nắm tóc đen, còn dính một mảng da đầu.'], ['wom', 'Trả anh trước đó. Mai em quay lại chải.']], fx: { act: 'wom_leave' } },
    n2_woman_out: { lines: [['wom', '…Hết rồi à.'], ['sys', 'Cô ta quay đi. Thân người hướng ra cửa, nhưng cái đầu thì không. Nó xoay hẳn ra sau, vẫn nhìn anh, cho đến khi cửa đóng lại.']], fx: { act: 'wom_leave' } },
    n2_woman_look: { lines: [['sys', 'Sau làn tóc không có mắt. Chỉ có hai cái hốc đen, và một cái miệng đang há ra, há mãi, rộng hơn mức một cái miệng người có thể há.'], ['wom', 'ANH THẤY EM RỒI.']], fx: { act: 'wom_leave' } },

    n2_fakevy: {
      lines: [
        ['sys', 'Chuông cửa reo. Vy bước vào từ ngoài mưa, tóc ướt bết.'],
        ['vy', 'Anh Hải! Xe em chết máy ở đầu hẻm. Anh ra đẩy giúp em một đoạn được không? Một phút thôi.'],
        ['sys', 'Cùng lúc đó, từ trong kho vọng ra ba tiếng gõ. Rồi giọng Vy, rất nhỏ:'],
        ['vy', '(trong kho) Anh Hải? Anh đang nói chuyện với ai ngoài đó vậy?'],
      ],
      rule: 1,
      choices: [
        { text: 'Ừ, đợi anh lấy áo mưa.', next: 'n2_fakevy_go', fx: { fatal: 'leave' }, scare: 'vy' },
        { text: 'Vy đang ở trong kho. Cô là ai?', next: 'n2_fakevy_no', ok: true, face: 'black' },
        { text: 'Em vào đây đã, ngoài kia lạnh.', next: 'n2_fakevy_in', fx: { am: 1 }, scare: 'vy' },
      ],
    },
    n2_fakevy_go: { lines: [['vy', '(cười) Ngoan lắm.'], ['sys', 'Anh bước qua ngưỡng cửa. Ngoài kia không có hẻm, không có mưa. Chỉ có bóng tối, và tiếng Vy thật gào tên anh từ rất xa.']] },
    n2_fakevy_no: { lines: [['sys', '"Vy" đứng im. Nụ cười trên mặt nó kéo dài ra, dài mãi, tới tận mang tai. Hai con mắt đen kịt như hai giọt mực.'], ['vy', 'Lần sau anh sẽ không phân biệt được đâu.'], ['sys', 'Nó bước giật lùi ra cửa, không quay lưng, cho đến khi tan vào màn mưa.']], fx: { act: 'fake_leave', trust: 1 } },
    n2_fakevy_in: { lines: [['sys', 'Nó bước vào. Dưới đèn, không có bóng. Nó đi thẳng qua anh, vào kho, đóng cửa lại.'], ['sys', 'Tiếng gõ trong kho tắt hẳn. Một lúc lâu sau, Vy thật mở cửa bước ra, mặt trắng bệch.'], ['vy', 'Có ai… vừa đứng sát sau lưng em trong đó.']], fx: { act: 'fake_leave' } },

    // ===== ĐÊM 3 =====
    n3_open: {
      lines: [
        ['bay', 'Cậu làm tốt. Tốt hơn người cũ nhiều.'],
        ['bay', 'Tôi nói thẳng. Ký với tôi hợp đồng một năm. Sáng mai tôi trả hết nợ cho cậu.'],
        ['bay', 'Một trăm tám mươi hai triệu. Không thiếu đồng nào.'],
      ],
      choices: [
        { text: 'Sao chú biết cháu nợ bao nhiêu?', next: 'n3_open_how' },
        { text: 'Cháu sẽ suy nghĩ.', next: 'n3_open_think' },
      ],
    },
    n3_open_how: { lines: [['bay', '(mỉm cười) Tiệm này biết hết những người nó cần.'], ['bay', 'Năm giờ sáng tôi lấy câu trả lời.']], fx: { act: 'bay_leave' } },
    n3_open_think: { lines: [['bay', 'Cứ nghĩ. Năm giờ sáng tôi lấy câu trả lời.']], fx: { act: 'bay_leave' } },

    n3_tip: { lines: [['sys', 'Dưới tờ quy định có một dòng viết tay, nét chữ run run mà đêm qua anh không thấy:'], ['sys', '"Đêm cuối, nếu nghe giọng Vy gọi từ trên cao, ĐỪNG NGƯỚC LÊN. Nhìn vào gương cầu." — K.']] },
    n3_crawler: {
      lines: [
        ['sys', 'Tách. Tách. Có gì đó nhỏ xuống mặt quầy, ngay cạnh tay anh. Không phải nước. Nó nhớt, và đỏ sậm.'],
        ['sys', 'Trên trần có tiếng sột soạt. Như móng tay cào chậm qua tấm thạch cao.'],
        ['vy', '(từ trên cao) Anh Hải… ngước lên đây. Em ở trên này nè.'],
        ['vy', '(từ trên cao) Em kẹt rồi. Nhìn em đi. Nhìn em đi mà.'],
      ],
      choices: [
        { text: '(Ngước lên nhìn)', next: 'n3_crawler_look', fx: { am: 1 }, scare: 'crawler', look: 'up' },
        { text: '(Không ngước lên. Liếc vào gương cầu.)', next: 'n3_crawler_mirror', ok: true, look: 'mirror' },
        { text: '(Cúi đầu lau quầy, giả như không nghe gì)', next: 'n3_crawler_ignore', ok: true },
      ],
    },
    n3_crawler_look: { lines: [['sys', 'Nó bám ngược trên trần, ngay trên đầu anh. Tay chân dài gấp đôi người thường, gập sai chiều. Khuôn mặt nó cười, miệng đầy răng.'], ['sys', 'Rồi nó rơi xuống.'], ['sys', '…Khi anh mở mắt, trần nhà trống trơn. Trên quầy chỉ còn một vệt đỏ hình bàn tay sáu ngón.']], fx: { act: 'crawler_gone' } },
    n3_crawler_mirror: { lines: [['sys', 'Trong gương cầu, anh thấy nó: một thân người xám bám ngược trên trần, tay chân gập sai chiều, đầu ngoặt về phía anh.'], ['sys', 'Nó không biết anh đang nhìn. Nó chờ thêm một lúc, rồi bò ngược vào bóng tối phía kho, nhanh như một con nhện.']], fx: { act: 'crawler_gone' } },
    n3_crawler_ignore: { lines: [['sys', 'Giọng nói dừng lại. Rồi đổi giọng: khàn đặc, không còn giống Vy chút nào.'], ['crawler', 'Lần sau.'], ['sys', 'Tiếng sột soạt xa dần về phía kho.']], fx: { act: 'crawler_gone' } },

    n3_fridge: {
      lines: [
        ['sys', 'Tủ mát số 3 hiện -12°C. Bên trong có tiếng gõ, đều đặn, ba tiếng một.'],
        ['voice', 'Vy ơi… mở cho anh… lạnh lắm…'],
        ['vy', 'Anh Khoa! Đó là giọng anh Khoa! Anh Hải, giúp em mở tủ!'],
      ],
      rule: 4,
      choices: [
        { text: 'Đừng mở! Bà cụ nói rồi — nó chỉ bắt chước giọng thôi!', next: 'n3_fridge_stop', ok: true, if: 'trust>=2' },
        { text: 'Vy, đứng yên đó. Quy định số 4.', next: 'n3_fridge_rule', ok: true },
        { text: 'Mở đi! Nhanh lên!', next: 'n3_fridge_open', fx: { am: 2 } },
      ],
    },
    n3_fridge_stop: { lines: [['vy', '…'], ['vy', '(buông tay khỏi cửa tủ) Anh nói đúng. Anh Khoa không bao giờ gọi em là "Vy ơi". Anh ấy gọi em là "Bé Vy".'], ['sys', 'Tiếng gõ dừng lại. Mặt kính tủ đọng sương thành chữ: "LẦN SAU".']], fx: { trust: 1, act: 'vy_back' } },
    n3_fridge_rule: {
      lines: [['vy', 'Quy định?! Đó là anh trai em!']],
      next: 'n3_fridge_rule2',
    },
    n3_fridge_rule2: { lines: [['sys', 'Vy giật cửa tủ. Anh kéo cô lại vừa kịp — một bàn tay xám ngắt thò ra, quơ vào khoảng không rồi rút vào trong.'], ['vy', '(run rẩy) …Không phải anh ấy. Bàn tay đó có sáu ngón.']], fx: { trust: -1, act: 'vy_back' } },
    n3_fridge_open: { lines: [['sys', 'Cửa tủ bật mở. Hơi lạnh tràn ra như nước. Một bàn tay xám ngắt nắm lấy cổ tay anh.'], ['sys', 'Anh giật ra được. Trên cổ tay hằn năm vết ngón tay tím đen.']], fx: { act: 'vy_back' } },

    n3_grandma: {
      lines: [['ba', 'Đêm cuối của cậu rồi. Bó nhang cuối.']],
      checkout: ['nhang'], payGhost: true,
      after: [['sys', 'Xấp vàng mã đặt lên quầy.']],
      rule: 3,
      choices: [
        { text: '(Nhận bằng hai tay) Con cảm ơn bà.', next: 'n3_grandma_ok', ok: true },
        { text: 'Bà ơi, bà là ai vậy?', next: 'n3_grandma_bad', fx: { am: 1 } },
      ],
    },
    n3_grandma_ok: { lines: [['ba', 'Ngoan.']], next: 'n3_grandma_truth' },
    n3_grandma_bad: { lines: [['ba', '"Cảm ơn bằng hai tay." Cậu quên rồi à.'], ['ba', 'Thôi. Tôi vẫn nói cho cậu nghe.']], next: 'n3_grandma_truth' },
    n3_grandma_truth: {
      lines: [
        ['ba', 'Cậu nghe tôi. Quy định giữ người ta sống. Nhưng cũng giữ người ta ở lại.'],
        ['ba', 'Thằng Khoa không ở trong tủ. Cái tủ chỉ học giọng nó thôi.'],
        ['ba', 'Nó ở trong gương. Mười tiếng đếm là một cánh cửa. Gọi tên nó trước khi cửa đóng.'],
        ['ba', 'Nhưng gọi tên nó là phạm quy định số tám. Tiệm sẽ đòi cậu trả giá.'],
      ],
      fx: { flag: 'grandma_truth', act: 'grandma_leave' },
    },

    n3_mirror_end: {
      lines: [['sys', 'Mười.'], ['sys', 'Trong gương cầu, người đứng sau lưng anh cúi đầu chờ.']],
      rule: 7,
      choices: [
        { text: '(Im lặng. Chờ cho nó biến mất.)', next: 'n3_mirror_silent', ok: true },
        { text: '"Khoa."', next: 'n3_mirror_name', if: 'flag:carving|flag:grandma_truth|flag:knows_khoa', fx: { am: 1, flag: 'khoa_freed' } },
      ],
    },
    n3_mirror_silent: { lines: [['sys', 'Cái bóng trong gương mờ dần như hơi thở trên kính.'], ['khoa', '(rất khẽ) …Bé Vy…']] },
    n3_mirror_name: {
      lines: [
        ['sys', 'Đèn trong tiệm chớp loạn. Tủ mát gào lên. Cả tiệm như đang hét.'],
        ['khoa', '…Có người… gọi tên tôi.'],
        ['khoa', 'Một năm rồi. Không ai được phép nhớ tên tôi.'],
        ['khoa', 'Cảm ơn anh. Mở cửa kho ra. Tôi sẽ tự đi ra.'],
      ],
    },

    n3_khoa_back: {
      lines: [
        ['sys', 'Cửa kho bật mở. Một người đàn ông gầy gò, mặc đồng phục tiệm đã bạc màu, bước ra.'],
        ['vy', '…Anh?'],
        ['khoa', 'Bé Vy. Em lớn quá.'],
        ['vy', '(oà khóc) Anh đi đâu suốt một năm trời hả?!'],
        ['khoa', 'Anh ở ngay đây. Đứng sau lưng mỗi người trực ca. Chờ có ai đó quay lại… hoặc gọi tên anh.'],
        ['khoa', 'Anh Hải. Đến năm giờ, đừng ký gì hết. Tôi đã ký.'],
      ],
    },

    n3_contract: {
      lines: [
        ['sys', '05:00. Đèn cửa đã tắt. Chú Bảy đứng ngoài, tay cầm một tờ hợp đồng, nhìn qua lớp kính.'],
        ['bay', 'Sao? Một trăm tám mươi hai triệu. Cậu chỉ cần ký.'],
      ],
      choices: [
        { text: '(Ký hợp đồng)', next: 'end_dark', fx: { flag: 'signed' } },
        { text: 'Không. Cháu nghỉ việc.', next: 'end_refuse' },
      ],
    },
    end_dark: { lines: [['bay', 'Tốt lắm. Từ hôm nay cậu là nhân viên lâu năm của Đèn Khuya.']] },
    end_refuse: { lines: [['bay', '…Tuỳ cậu. Tiệm này lúc nào cũng tuyển người.']] },

    // ===== Phản ứng chung =====
    log_ok: { lines: [['sys', 'Anh ghi vào sổ: 4°C. Nét chữ của người trước cũng toàn số 4.']] },
    log_true: { lines: [['sys', 'Anh ghi đúng con số âm. Mực trên trang giấy loang ra, viết thêm một dòng không phải chữ của anh: "CẢM ƠN ĐÃ NHÌN THẤY TÔI."']] },
    log_open: { lines: [['sys', 'Anh mở cửa tủ. Hơi lạnh trắng xoá. Giữa hai hàng chai nước có một khuôn mặt áp sát vào kính phía trong — mắt mở trừng trừng.'], ['sys', 'Anh đóng sập cửa lại. Trong tủ, có tiếng cười.']] },
    log_open_safe: { lines: [['sys', 'Anh mở tủ kiểm tra. Lạnh vừa phải. Chỉ có nước ngọt, sữa, và mùi nhựa mới.']] },
    log_missed: { lines: [['sys', 'Anh đã quên ghi sổ nhiệt độ. Cuối tiệm, tủ mát số 3 tự bật sáng rồi tối, như đang nháy mắt với anh.']] },
    mirror_turn: { lines: [['sys', 'Anh quay lại.'], ['sys', 'Nó đứng sát đến mức anh thấy được lỗ chân lông trên làn da xám. Nó không có mắt. Nó mỉm cười.'], ['voice', 'Cảm ơn. Giờ đến lượt anh đứng sau lưng người khác.']] },
    lamp_wrong: { lines: [['sys', 'Anh mở khoá khi đèn cửa vẫn sáng. Cửa tự đẩy vào một chút, như có ai vừa bước qua.'], ['sys', 'Trên sàn ướt, một hàng dấu chân trần đi thẳng vào kho.']] },
    lamp_off_early: { lines: [['sys', 'Anh tắt đèn cửa trước 5 giờ. Bên ngoài tối đen.'], ['sys', 'Trong bóng tối, có rất nhiều thứ đứng sát vào kính. Chúng không có mặt. Nhưng anh biết chúng đang nhìn.'], ['sys', 'Anh bật đèn lại. Trên kính còn lại hàng chục dấu tay.']] },
    thread_burn: { lines: [['sys', 'Sợi chỉ đỏ trên cổ tay nóng rực rồi đứt. Nó vừa đỡ cho anh một lần.']] },
    wrong_change: { lines: [['sys', 'Thối sai tiền. Khách cau mày đếm lại — số chênh lệch sẽ bị trừ vào lương.']] },
  };

  // ---------- Lịch từng đêm ----------
  // at: "HH:MM" theo đồng hồ trong game. type: talk (hội thoại tại quầy), customer (khách vào mua),
  // grandma, man, phone, child, mirror, fridgeEvent, reddress (ma váy đỏ, đêm 1), log (ghi sổ mỗi giờ: tạo tự động)
  const nights = [
    {
      n: 1, title: 'Đêm thứ nhất',
      fridge: { '00': 4, '01': 4, '02': -4, '03': 4, '04': 4 },
      events: [
        { at: '23:00', type: 'talk', who: ['bay', 'vy'], d: 'n1_open' },
        { at: '23:02', type: 'tip', d: 'n1_tip' },
        { at: '23:25', type: 'customer', who: 'sv', d: 'n1_sv' },
        { at: '00:40', type: 'customer', who: 'taxi', d: 'n1_taxi' },
        { at: '01:30', type: 'talk', who: ['vy'], d: 'n1_vy_khoa' },
        { at: '02:17', type: 'grandma', who: 'ba', d: 'n1_grandma' },
        { at: '02:45', type: 'reddress', who: 'mado', d: 'n1_red' },
        { at: '03:30', type: 'man', who: 'man', d: 'n1_man' },
        { at: '04:30', type: 'talk', who: ['vy'], d: 'n1_vy_late' },
      ],
    },
    {
      n: 2, title: 'Đêm thứ hai',
      fridge: { '00': 4, '01': -6, '02': 4, '03': 4, '04': -2 },
      events: [
        { at: '23:00', type: 'talk', who: ['vy'], d: 'n2_open' },
        { at: '23:40', type: 'customer', who: 'nurse', d: 'n2_nurse' },
        { at: '00:30', type: 'phone', d: 'phone' },
        { at: '01:20', type: 'customer', who: 'pin', d: 'n2_pin', shadow: true },
        { at: '02:17', type: 'grandma', who: 'ba', d: 'n2_grandma' },
        { at: '02:45', type: 'woman', who: 'wom', d: 'n2_woman' },
        { at: '03:10', type: 'child', who: 'child', d: 'n2_child' },
        { at: '03:45', type: 'fakevy', who: ['vy'], d: 'n2_fakevy' },
        { at: '04:10', type: 'talk', who: ['vy'], d: 'n2_carving' },
      ],
    },
    {
      n: 3, title: 'Đêm cuối',
      fridge: { '00': 4, '01': -12, '02': 4, '03': -1, '04': 4 },
      events: [
        { at: '23:00', type: 'talk', who: ['bay', 'vy'], d: 'n3_open' },
        { at: '23:06', type: 'tip', d: 'n3_tip' },
        { at: '00:20', type: 'customer', who: 'taxi', d: 'n1_taxi' },
        { at: '01:05', type: 'fridgeEvent', who: ['vy'], d: 'n3_fridge' },
        { at: '02:17', type: 'grandma', who: 'ba', d: 'n3_grandma' },
        { at: '02:50', type: 'crawler', who: 'crawler', d: 'n3_crawler' },
        { at: '03:33', type: 'mirror', who: 'khoa', d: 'n3_mirror_end' },
        { at: '04:20', type: 'khoa', who: ['vy', 'khoa'], d: 'n3_khoa_back', if: 'flag:khoa_freed' },
      ],
      contract: 'n3_contract',
    },
  ];

  // ---------- Kịch bản phim (cắt cảnh) ----------
  // Mỗi phim: thời lượng (giây), các cảnh (shot) và phụ đề có giọng đọc [bắt đầu, kết thúc, người nói, câu]
  const films = {
    intro: {
      duration: 78, title: 'Mở đầu',
      shots: [
        { from: 0, to: 7, kind: 'card', card: 'city' },
        { from: 7, to: 18, kind: 'card', card: 'phone' },
        { from: 18, to: 30, kind: 'world', set: 'room' },
        { from: 30, to: 42, kind: 'world', set: 'alley' },
        { from: 42, to: 55, kind: 'world', set: 'storefront' },
        { from: 55, to: 68, kind: 'card', card: 'rules' },
        { from: 68, to: 78, kind: 'card', card: 'title' },
      ],
      subs: [
        [1.2, 6.5, 'sys', 'Thành phố. 22 giờ 41 phút.'],
        [8.0, 12.5, 'hai', 'Một năm trước tôi còn chạy xe. Sau vụ tai nạn, tôi chỉ còn lại món nợ…'],
        [12.8, 17.5, 'hai', '…và con bé.'],
        [19.0, 24.0, 'hai', 'Na bảy tuổi. Ngủ rồi mà tay vẫn nắm cái điện thoại cũ của tôi.'],
        [24.5, 29.5, 'hai', 'Nó chờ tôi gọi về. Đêm nào cũng chờ.'],
        [31.0, 36.0, 'hai', 'Một triệu một đêm. Không ai trả từng ấy tiền cho một ca trực bình thường.'],
        [36.5, 41.5, 'hai', 'Tôi biết chứ. Nhưng tôi vẫn đi.'],
        [44.0, 48.5, 'hai', 'Tiệm Đèn Khuya. Cuối hẻm 41. Cái đèn trước cửa sáng như chưa từng tắt.'],
        [49.5, 54.5, 'bay', 'Cậu Hải phải không? Vào đi.'],
        [56.0, 61.0, 'bay', 'Làm theo tờ này. Từng chữ một.'],
        [61.5, 67.0, 'bay', 'Làm đúng thì sáng ra có tiền. Làm sai thì… đừng làm sai.'],
      ],
    },
    morning1: {
      duration: 44, title: 'Sáng thứ nhất',
      shots: [
        { from: 0, to: 12, kind: 'world', set: 'dawn' },
        { from: 12, to: 26, kind: 'card', card: 'photo' },
        { from: 26, to: 37, kind: 'world', set: 'bike' },
        { from: 37, to: 44, kind: 'card', card: 'night2' },
      ],
      subs: [
        [1.0, 5.0, 'sys', '05:12. Một triệu đồng tiền mặt, gấp đôi, trong túi áo.'],
        [5.5, 11.5, 'vy', 'Anh Hải. Em nói được rồi. Ở ngoài này, nó không nghe thấy.'],
        [12.5, 18.0, 'vy', 'Anh trai em, Khoa. Năm ngoái anh ấy làm ca đêm ở tiệm này.'],
        [18.5, 25.5, 'vy', 'Một sáng, chú Bảy nói anh ấy đã nghỉ việc. Không ai hỏi gì thêm. Ai cũng như quên mất anh ấy.'],
        [26.5, 31.0, 'vy', 'Nhưng xe của anh ấy vẫn đậu ở đầu hẻm. Một năm rồi.'],
        [31.5, 36.5, 'vy', 'Anh không cần tin em. Chỉ cần… đừng nói với chú Bảy.'],
      ],
    },
    morning2: {
      duration: 46, title: 'Sáng thứ hai',
      shots: [
        { from: 0, to: 14, kind: 'card', card: 'call' },
        { from: 14, to: 38, kind: 'card', card: 'logbook' },
        { from: 38, to: 46, kind: 'card', card: 'night3' },
      ],
      subs: [
        [1.0, 6.5, 'na', 'Bố ơi, đêm qua bố có gọi cho con không? Có ai gọi bằng số của bố mà không nói gì hết.'],
        [7.0, 9.5, 'hai', 'Không, con. Bố không gọi.'],
        [10.0, 13.5, 'hai', 'Ngủ đi con. Mai bố mua bánh bao cho.'],
        [15.0, 20.0, 'hai', 'Trong kho, dưới đáy thùng giấy, tôi tìm thấy một cuốn sổ cũ.'],
        [20.5, 25.5, 'khoa', 'Đêm 41. Tủ số 3 lại âm. Tôi ghi 4. Tôi luôn ghi 4.'],
        [26.0, 30.5, 'khoa', 'Đêm 58. Có người trong gương. Tôi không quay lại.'],
        [31.0, 37.5, 'khoa', 'Nếu ai đọc được: tôi là Nguyễn Minh Khoa. Tôi đã từng ở đây.'],
      ],
    },
    end_true: {
      duration: 42, title: 'Kết thúc: Bình minh',
      shots: [
        { from: 0, to: 16, kind: 'world', set: 'dawnTrio' },
        { from: 16, to: 23, kind: 'world', set: 'busstop' },
        { from: 23, to: 30, kind: 'world', set: 'roomDay' },
        { from: 30, to: 42, kind: 'card', card: 'endTrue' },
      ],
      subs: [
        [1.0, 6.0, 'hai', 'Đèn cửa đã tắt. Lần đầu tiên sau một năm, tiệm Đèn Khuya chìm vào bóng tối.'],
        [6.5, 11.5, 'khoa', 'Trời sáng thật rồi. Tôi quên mất mặt trời trông như thế nào.'],
        [12.0, 15.5, 'vy', 'Mình về nhà thôi, anh hai.'],
        [17.0, 22.5, 'hai', 'Tôi vẫn nợ một trăm tám mươi hai triệu. Nhưng tôi về nhà bằng chính tên mình.'],
        [23.0, 29.0, 'na', 'Bố về rồi! Bố có mua bánh bao không?'],
      ],
    },
    end_normal: {
      duration: 36, title: 'Kết thúc: Hết ca',
      shots: [
        { from: 0, to: 14, kind: 'world', set: 'dawnAlone' },
        { from: 14, to: 26, kind: 'world', set: 'adAgain' },
        { from: 26, to: 36, kind: 'card', card: 'endNormal' },
      ],
      subs: [
        [1.0, 6.5, 'hai', 'Tôi sống sót qua ba đêm. Ba triệu đồng. Một tờ quy định tôi thuộc lòng.'],
        [7.0, 13.0, 'vy', 'Em sẽ quay lại. Đêm nay, đêm mai. Đến khi nào tìm thấy anh ấy.'],
        [15.0, 21.0, 'hai', 'Chiều hôm đó, trên cột điện đầu hẻm, lại có một tờ giấy mới.'],
      ],
    },
    end_dark: {
      duration: 36, title: 'Kết thúc: Nhân viên lâu năm',
      shots: [
        { from: 0, to: 9, kind: 'card', card: 'oneYear' },
        { from: 9, to: 24, kind: 'world', set: 'counterYear' },
        { from: 24, to: 36, kind: 'card', card: 'newRules' },
      ],
      subs: [
        [10.0, 15.0, 'hai', 'Nợ đã trả hết. Na được bà nội nuôi. Người ta nói tôi đi làm xa.'],
        [15.5, 22.0, 'hai', 'Tôi vẫn đứng đây. Mỗi đêm. Tôi không nhớ đã bao lâu rồi tôi không bước ra khỏi quầy.'],
        [25.0, 32.0, 'bay', 'Cậu mới phải không? Vào đi. Làm theo tờ này. Từng chữ một.'],
      ],
    },
    end_death: {
      duration: 24, title: 'Kết thúc: Tắt đèn',
      shots: [
        { from: 0, to: 14, kind: 'world', set: 'blackout' },
        { from: 14, to: 24, kind: 'card', card: 'endDeath' },
      ],
      subs: [
        [1.5, 6.0, 'voice', 'Anh đã phạm quá nhiều quy định. Tiệm giữ anh lại.'],
        [7.2, 10.0, 'vy', '(từ trên trần) Anh Hải… ngước lên đi…'],
        [11.6, 13.8, 'wom', 'Ở lại với tụi em.'],
      ],
    },
  };

  const endings = {
    true: { film: 'end_true', title: 'BÌNH MINH', text: 'Bạn đã gọi đúng một cái tên mà cả tiệm muốn xoá đi.' },
    normal: { film: 'end_normal', title: 'HẾT CA', text: 'Bạn sống sót, nhưng có người vẫn còn kẹt lại phía sau.' },
    dark: { film: 'end_dark', title: 'NHÂN VIÊN LÂU NĂM', text: 'Món nợ đã trả. Cái giá là tên của bạn.' },
    death: { film: 'end_death', title: 'TẮT ĐÈN', text: 'Quy định giữ người ta sống. Bạn đã không giữ quy định.' },
  };

  const D = { settings, characters, rules, products, dialogues, nights, films, endings };
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
  else root.CADEM_DATA = D;
})(typeof window !== 'undefined' ? window : this);
