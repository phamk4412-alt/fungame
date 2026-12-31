# ♠ Fungame: chơi bài cùng bạn bè (Poker và Xì dách, tối đa 6 người)

Các bàn chơi bài chạy trên trình duyệt. Mỗi người mở link trên máy tính hoặc điện thoại của mình là ngồi chung bàn, chơi realtime với nhau. Chip là chip ảo, không có tiền thật.

Hiện có 2 game, chọn khi tạo phòng mới:

- **♠ Poker** (Texas Hold'em): người chơi đấu với nhau.
- **🃏 Xì dách** (luật Việt Nam): ai muốn thì xin làm cái, không thì thay phiên nhau. Chơi một mình thì máy làm cái.

Vào phòng bằng link mời thì tự vào đúng game của phòng đó.

Ngoài ra có **🐟 Câu Cá Pixel** (bản cho iPhone, mở ở `/caucapixel/`) **🎣 Câu Cá 3D** (mở ở `/fish.html` hoặc bấm link ở sảnh) **✈️ Patrol** (mở ở `/patrol.html`) **🛩️ Sải Cánh** (mô phỏng bay chân thực, mở ở `/flight.html`) **🧑‍✈️ Cơ Trưởng** (lái máy bay chở khách, mở ở `/cotruong/`) **🏍️ Bẻ Cua** (ôm cua xe máy trên đèo, mở ở `/bachcua/`) **🏪 Đèn Khuya** (kinh dị ca đêm, mở ở `/cadem/`) **🪚 Đuổi Bắt** (trốn sát nhân cầm máy cưa, tối đa 6 người, mở ở `/duoibat/`) và **⚔️ Thao Trường Kỹ Năng** (6 thành viên, 18 chiêu hiệu ứng đánh hình nộm, mở ở `/thaotruong/`).

## Tính năng Poker

- Tối đa **6 người** một bàn. Nhiều phòng chạy cùng lúc, mỗi phòng có một mã riêng.
- Luật Texas Hold'em đầy đủ: small blind 10 / big blind 20, preflop → flop → turn → river → lật bài.
- Bỏ bài, check, theo, tố (kéo thanh để chọn số chip), all-in.
- Tự tính **side pot** khi có người all-in, chia đều khi hòa.
- Tự nhận diện tay bài: mậu thầu, đôi, thú, sám cô, sảnh, thùng, cù lũ, tứ quý, thùng phá sảnh.
- Mỗi lượt có **30 giây**, hết giờ tự check hoặc bỏ bài.
- Tải lại trang hay rớt mạng vẫn giữ ghế trong 60 giây.
- Hết chip phải ngồi chờ **3 phút**, sau đó mới bấm được **Mua lại 1000 chip** để chơi tiếp (đổi thời gian ở hằng số `BUST_WAIT_MS` trong `game.js`).
- Có khung chat và nhật ký từng ván. Chơi được trên điện thoại.

## Luật Xì dách

- Tối đa **6 người**, mỗi người có 1000 chip ảo.
- **Chọn làm cái:** ai muốn làm cái thì bấm **🎩 Xin làm cái** ở thanh trên cùng. Người đó giữ cái mọi ván (từ ván sau nếu đang chơi dở) cho tới khi bấm **Thôi làm cái**, hết chip hoặc rời bàn. Mỗi lúc chỉ một người giữ cái.
- **Thay phiên làm cái:** không ai xin làm cái thì mỗi ván một người làm nhà cái, lần lượt theo vòng ghế. Chỉ có một mình trong phòng thì máy làm cái (máy rút tới khi đủ 17 điểm rồi lật hết).
- Đầu ván có **15 giây** để các nhà con đặt cược (từ 10 đến 500 chip). Nhà cái không cược. Ai không cược thì ngồi ngoài ván đó.
- Mỗi người và nhà cái được 2 lá. Bài nhà cái úp, chỉ nhà cái xem được.
- **Tính điểm:** 2 đến 9 theo số, 10/J/Q/K là 10. Lá **A**: khi có 2 lá thì tính 10 hoặc 11, khi có 3 lá thì 1 hoặc 10, từ 4 lá trở lên chỉ tính 1.
- **Xì bàn** (2 lá A) ăn gấp 3. **Xì dách** (A với 10/J/Q/K) ăn gấp 2. Nhà con có xì bàn hay xì dách thì lật luôn, ăn ngay.
- Nhà cái có xì bàn hoặc xì dách thì lật ngay, ăn cả bàn theo tỉ lệ đó (nhà con có bài bằng thì hòa).
- Lần lượt từng nhà con (20 giây mỗi lượt) chọn **Rút bài** hoặc **Dằn bài**, tối đa 5 lá. Dưới **16 điểm là non**, phải rút tiếp.
- **Ngũ linh:** đủ 5 lá mà không quá 21 điểm, ăn gấp 2, chỉ thua xì bàn và xì dách. Hai bên cùng ngũ linh thì ai ít điểm hơn thắng.
- **Quắc:** quá 21 điểm. Bài quắc vẫn giấu tới lúc bị lật. Người quắc thì thua, nhưng nếu **nhà cái cũng quắc thì hòa**.
- **Lượt nhà cái** (45 giây mỗi bước): nhà cái tự quyết **rút thêm** hay dừng. Đủ **15 điểm** trở lên thì được **lật từng nhà** (bấm vào ghế nhà đó hoặc nút Lật tên người) (tính tiền riêng nhà đó ngay với bài hiện tại), rồi rút tiếp hay lật nhà khác tùy ý, hoặc bấm **Lật hết**. Nhà cái quắc hoặc đủ 5 lá thì phải lật hết.
- Hết giờ mà chưa chọn: nhà con non thì tự rút, đủ điểm thì tự dằn; nhà cái non thì tự rút, đủ điểm thì tự lật hết.
- Nhà cái chỉ đền được số chip đang có. Nhà cái rời bàn giữa ván thì ván đó hủy và trả lại tiền cược.
- Hết chip phải chờ 3 phút rồi mới mua lại được, như bên Poker.

Muốn đổi mức cược, thời gian hay tỉ lệ ăn, sửa các hằng số ở đầu file `xidach.js`.

## Sải Cánh

Mô phỏng bay máy bay cánh quạt 4 chỗ SC-4 (thiết kế riêng), góc nhìn buồng lái là mặc định. Mã ở `public/flight.html` và `public/flight/`:

- `physics.js` — mô hình bay 6 bậc tự do: lực nâng/lực cản theo góc tấn, thất tốc, cánh tà, trim, luồng gió cánh quạt qua đuôi, ba bánh xe có giảm xóc, phanh và lái bánh mũi; rơi khi hạ cánh mạnh hơn 4,5 m/s, chạm cánh/mũi xuống đất hoặc xuống nước. Thông số nằm trong `SPEC`.
- `terrain.js` — một hàm độ cao dùng chung cho vẽ và va chạm: thung lũng ruộng đồng, núi tuyết phía bắc, biển phía nam, hồ phía tây, sân bay ở gốc toạ độ (đường băng 36/18 dài 1 800 m).
- `world.js` — địa hình chia ô theo cây tứ phân, tô màu kiểu ảnh vệ tinh trong shader, bầu trời vật lý, mây, nước phản chiếu, rừng cây, thị trấn; 3 mức đồ hoạ và 3 thời điểm trong ngày.
- `plane.js`, `cockpit.js`, `gauges.js` — máy bay 3D có cánh lái chuyển động; buồng lái với 15 đồng hồ vẽ bằng Canvas, bản đồ GPS, cần lái kép, cần ga, la bàn từ.
- `airport.js`, `audio.js`, `main.js` — sân bay (vạch sơn, đèn PAPI, ống gió, nhà chứa), âm thanh tổng hợp, điều khiển bằng phím/chuột/cảm ứng/tay cầm.

Phím: `W`/`S` chúi/ngóc, `A`/`D` nghiêng, `Q`/`E` bánh lái hướng, `R`/`F` ga, `C`/`X` cánh tà, `[`/`]` trim, `Space` phanh, `V` đổi góc nhìn, kéo chuột để nhìn quanh. Kiểm thử: `tests/flight.test.js`.

### Sải Cánh bản Unity (`unity/SaiCanh/`)

Bản dựng trên Unity 6 với đồ hoạ chân thực hơn và **phải bay đúng quy trình**: bắt đầu từ buồng lái nguội, tự bật điện, bơm mồi, đề máy, nghe ATIS, gọi đài xin lăn, chạy thử động cơ, xin cất cánh… Toàn bộ thế giới được dựng bằng mã khi bấm Play, không cần tải tài nguyên.

- **Cài đặt:** Unity Hub → cài Unity 6 (6000.0 LTS) → *Add project from disk* → chọn `unity/SaiCanh` → mở rồi bấm Play (hoặc menu **Sải Cánh → Bay ngay**).
- **Thế giới:** 7×7 ô Unity Terrain (28 km), 8 lớp kết cấu (cỏ, ruộng, đất cày, rừng, đá, tuyết, cát), cây rừng 3 loài, cỏ chi tiết quanh sân bay, bầu trời vật lý, sương mù, mây tích, mặt nước có sóng và phản chiếu, thị trấn, sân bay đầy đủ vạch sơn, đèn, PAPI, đài VOR.
- **Buồng lái:** hơn 40 bộ phận bấm được bằng chuột (Master BAT/ALT, 8 công tắc đèn/bơm/sấy, điện tử, khoá từ có đề máy, bơm mồi, ga, hỗn hợp, sấy chế hoà khí, cánh tà, phanh đỗ, van xăng 4 vị trí, bánh trim, núm Kollsman, con quay hướng, HDG bug, OBS, COM/NAV, GPS, bộ phát đáp, thử đèn cảnh báo). 20 đồng hồ cơ học có kim thật.
- **Hệ thống:** điện 28 V, ắc quy hao khi không sạc, nhiên liệu trong ống, bơm mồi và ngập xăng, băng chế hoà khí, bơm chân không cho con quay, con quay trôi, áp kế theo QNH, VOR, ATIS 127.55, đài 118.30.
- **Quy trình:** 12 giai đoạn danh sách kiểm tra tự đánh dấu (phím K), chấm điểm lỗi quy trình, sổ tay bay trong game (phím M, nội dung ở `Assets/SaiCanh/Resources/SoTayBay.txt`).
- **Mã:** `Assets/SaiCanh/Scripts/` — `FlightModel.cs` (bản C# của `physics.js`), `AircraftSystems.cs`, `Cockpit.cs`, `Gauges.cs`, `TerrainBuilder.cs`, `AirportBuilder.cs`, `Environment.cs`, `Procedures.cs`, `EngineAudio.cs`, `FlightGame.cs`, `Hud.cs`. Shader ở `Assets/SaiCanh/Resources/`.

## Cơ Trưởng (lái máy bay chở khách)

Khác Sải Cánh (bay tự do), Cơ Trưởng là chuỗi **8 chuyến bay có điều kiện thắng thua** trên một quần đảo 76 km có 5 sân bay. Mã ở `public/cotruong/`.

- **Mục tiêu mỗi chuyến:** hạ cánh và dừng hẳn trên đường băng sân đến, khách hài lòng không dưới mức yêu cầu. Thua khi rơi, va núi, chạm đất quá mạnh, hạ cánh chưa thả càng, trượt khỏi đường băng, hạ nhầm sân, khách bất mãn hoặc trễ quá lâu.
- **3 sao:** đúng giờ, khách hài lòng từ 80%, chạm đất êm không quá 300 ft/phút. Có tiền lời lỗ (vé, thưởng đúng giờ, dầu, bồi thường).
- **Tiền của hãng** (màn hình Xưởng bay, luật ở `economy.js`, giá ở `data.js`):
  - *Tiền ban đầu:* mỗi người chơi có sẵn 500 triệu; ai đã chơi từ trước được cộng 500 triệu một lần.
  - *Sửa máy bay:* chạm đất trên 400 ft/phút, sét đánh, bay quá tốc làm hư máy bay; rơi là hư 100%. Hư từ 60% phải sửa mới được bay. Thiếu tiền thì ghi nợ nên không bao giờ bị kẹt.
  - *Nâng cấp* từng máy bay, mỗi món 3 bậc: động cơ, phanh, radar (tầm thấy giông 8 → 30 km), ghế êm.
  - *Mua máy bay:* bắt đầu với Cánh Bạc 72. Chuyến nào cũng bay được bằng máy bay mình có, máy bay lớn chở nhiều khách hơn. Thiếu tiền được mua ghi nợ, nhưng đang nợ quá 10 tỷ thì không mua được.
  - *Mua dầu trước chuyến:* 5 mức từ Sát nút tới Đầy bình. Nhiều dầu thì nặng và tốn tiền, dầu thừa hoàn 50%. Bỏ chuyến giữa đường vẫn mất tiền dầu.
  - *Điểm danh hàng ngày:* 7 ngày liên tiếp nhận từ 40 tới 240 triệu, bỏ một ngày thì về ngày 1. Tính theo ngày trên máy người chơi.
  - *Bản lưu* nằm trong trình duyệt từng người. Tăng `SAVE_VERSION` trong `data.js` là reset tiến trình của mọi người ở lần mở game kế tiếp; bản cũ được cất ở khoá `cotruong.save.old`.
- **Hành khách:** nghiêng quá 30°, giật g, leo/xuống quá gắt, trễ giờ đều làm khách bực. Đèn thắt dây (phím `B`) phải bật khi cất/hạ cánh và khi xóc; tắt lúc bay bằng yên tĩnh để tiếp viên phục vụ. Không thắt dây lúc xóc là có người bị thương. Có sự cố thì phát thanh trấn an (`K`).
- **Buồng lái 3D bấm được:** góc nhìn buồng lái (phím V) có bảng đồng hồ với màn hình PFD, ND, ECAM thật, FCU lái tự động (núm SPD/HDG/ALT, nút AP1, A/THR, LOC/APPR), bảng trần (ắc quy, APU, bơm dầu, đèn ngoài, biển thắt dây, gạt mưa, đèn trần), bệ cần ga (cần ga kéo được, phanh khí, cánh tà, ENG MASTER, ENG MODE, phanh đỗ, PA), cần càng và cần lái kéo bằng chuột. Rê chuột lên nút để xem tên và trạng thái.
- **Buồng lái lạnh:** chọn ở màn tóm tắt chuyến bay. Máy bay tắt hết, phải tự bật ắc quy, đèn beacon, bơm dầu, chạy APU, xoay ENG MODE, gạt ENG MASTER từng động cơ, bật đèn strobe/landing rồi nhả phanh đỗ. Nút cần bấm tiếp có vòng vàng, phím U để cơ phó làm giúp, lịch bay chờ tới khi nổ máy xong.
- **4 mức độ khó:** Dễ, Thường, Khó, Cơ Trưởng. Mức càng khó thì gió và nhiễu động mạnh hơn, khách khó tính hơn, lịch bay và dầu sát hơn, mất vòng dẫn đường và trợ lái; mức Cơ Trưởng tắt mọi bảo vệ nên máy bay có thể thất tốc và chắc chắn có sự cố bất ngờ.
- **Mở khóa:** mức Dễ mở sẵn cả 8 chuyến. Các mức khác phải hoàn thành chuyến trước.
- **10 chuyến bay có thật**, chỉ có ở mức Cơ Trưởng và mở sẵn: BA5390, AQ243, AC143 (Gimli), TS236, BA9, US1549, TA110, HCY522, SU593, WN1380. Độ cao, khoảng cách, thứ tự sự việc và máy bay giữ theo chuyến thật; sân bay là sân trong game đóng vai. Chuyến nào cũng cất cánh bình thường từ đường băng, bật `Z` để lái tự động leo, rồi sự cố mới xảy ra đúng giai đoạn như ngoài đời; chặng bay dài được chuyển cảnh sau khi leo qua 8.000 ft. Khi có chuyện, game chỉ báo máy bay đang bị gì, không gợi ý cách xử lý. Bảng thao tác (phím `1`–`6`, `O` để ẩn/hiện) luôn có đủ: mặt nạ oxy, APU, nổ lại động cơ, tắt động cơ trái/phải, công tắc điều áp. `N` tua nhanh tới ×8 và tự dừng trước khi sự cố xảy ra. Có thể đáp xuống nước (US1549) và đáp trên đê cỏ (TA110). Không tốn tiền, không làm hư máy bay của hãng, phụ cấp 75 triệu cho mỗi sao mới; sao không tính vào bằng lái. Cuối chuyến có phần kể lại chuyện ngoài đời kèm nguồn. Hai chuyến mà ngoài đời không ai sống sót (HCY522, SU593) để người chơi làm điều tổ lái đã không kịp làm. Dữ liệu ở `real.js`, luật sự cố ở `incidents.js`.
- **3 máy bay, mua bằng tiền và cần bằng lái theo sao:** Cánh Bạc 72 (có sẵn), Thân Hẹp 320 (5★, 350 triệu), Thân Rộng 350 (14★, 1,5 tỷ). Máy bay càng to càng nặng tay.
- **Sự cố và thời tiết:** gió ngang và xoáy sau núi, ổ giông có sét (hiện trên radar khi vào tầm), sương mù chỉ còn kim ILS, hỏng động cơ (giữ hướng bằng `Q`/`E`), cấp cứu phải chuyển hướng sân gần nhất, mất thủy lực (cánh tà kẹt, càng thả chậm).
- **Buồng lái:** màn hình PFD (chân trời, băng tốc độ có dải thất tốc, độ cao, ILS), bản đồ ND có radar thời tiết, lái tự động (`Z`, `J` bay tới điểm tiếp cận, `,` `.` `[` `]` `-` `=` chỉnh), tua nhanh `N`, giọng báo độ cao tiếng Anh như máy bay thật.

Phím: `W`/`S` chúi/ngóc, `A`/`D` nghiêng, `Q`/`E` bàn đạp, `R`/`F` ga (giữ `F` trên đất để đảo chiều lực đẩy), `G` càng, `C`/`X` cánh tà, `Space` phanh, `L` phanh khí, `V` góc nhìn, `M` bản đồ lớn, `P` tạm dừng. Có điều khiển cảm ứng trên điện thoại.

Mã: `data.js` (máy bay, độ khó, sân bay, chuyến bay — mọi con số cân bằng), `terrain.js` (địa hình, đường băng, ILS, gió), `sim.js` (mô hình bay luật lái điện tử, không cần Three.js), `flight.js` (luật chơi: hài lòng, sự cố, kết quả), `economy.js` (hãng bay: sửa, nâng cấp, mua máy bay), `world.js` + `models.js` (cảnh 3D, máy bay), `hud.js` (PFD, ND), `audio.js`, `main.js`. Kiểm thử `tests/cotruong.test.js` có một phi công tự động bay trọn cả 8 chuyến, và một phi công khác (`tests/cotruong-robot-real.js`) bay trọn 10 chuyến có thật.

## Đèn Khuya (kinh dị ca đêm)

Mở ở `/cadem/`. Bạn là Hải, người cha đơn thân nợ 182 triệu, nhận ca đêm 23:00 – 05:00 ở tiệm tạp hoá 24h **Đèn Khuya** cuối hẻm 41 với lương 1 triệu/đêm. Trên quầy có tờ **9 quy định**: đèn cửa phải sáng, khách không có bóng thì nói "Hết hàng rồi ạ", tủ mát số 3 luôn ghi 4°C, điện thoại bàn reo thì đừng nghe, trẻ em sau 3 giờ không phải khách, thấy người sau lưng trong gương thì đừng quay lại… Phạm quy là mất một ngọn nến; tắt hết 4 ngọn là "tắt đèn".

- **3 đêm**, đồng hồ chạy theo giờ trong game (1 giờ = 48 giây, đứng yên khi đang nói chuyện).
- **NPC nói chuyện có lựa chọn**: chú Bảy (chủ tiệm), Vy (làm cùng ca, đang tìm anh trai Khoa), bà cụ áo tím, người áo mưa, thằng bé gõ cửa kính… Giọng đọc tiếng Việt bằng giọng có sẵn của máy (Chrome/Edge/Android/iPhone thường có), luôn kèm phụ đề.
- **Nhiều loại ma**: người áo mưa không mặt, cô gái tóc dài không bóng (đêm 2), "Vy" giả bước vào từ ngoài mưa (đêm 2), thứ bò ngược trên trần gọi bằng giọng Vy (đêm 3), đám bóng đen áp vào kính khi tắt đèn sớm, bóng chỉ hiện trên camera an ninh. Giữa các sự kiện còn có những chuyện nhỏ (dấu tay trên kính, tiếng gõ trong kho, đèn chớp thấy ai đứng trước quầy…), dày dần theo đêm và số lần phạm quy.
- **Mô hình 3D cô gái tóc dài** (`public/cadem/models/co-gai-toc-dai.bin`): tượng bán thân làm bằng Hyper3D Rodin, rút gọn từ 500 nghìn xuống 30 nghìn tam giác và tô màu theo đỉnh (mô hình gốc không có texture). Nó lao vào mặt khi bạn phạm quy với cô gái tóc dài, áp mặt vào kính tủ số 3 và cửa kính, làm chân dung trong khung thoại, và xuất hiện trong phim Tắt đèn.
- **Nhân vật dựng bằng Blender** (`public/cadem/models/*.glb`): Hải, Vy, chú Bảy, Khoa, cô gái tóc dài, thứ bò trên trần, bóng đen mắt đỏ và người áo mưa có thân liền khối, mặt nặn chi tiết (mí mắt ôm nhãn cầu, mũi, môi, tai), tóc, quần áo có hoa văn và vết bẩn, kết cấu nướng bằng Cycles, xương khớp với mọi dáng đi/ngồi/bò/bám trần của game và 4 nét mặt (cười, buồn, cười toác, há miệng). Khung thoại dùng chân dung chụp từ chính mô hình 3D; Vy giả, thứ bò trên trần, người áo mưa và Khoa lao thẳng vào mặt khi hù. Mỗi file chỉ 0,4–0,5 MB (nén meshopt).
  Dựng lại: `python -m venv v && v/bin/pip install bpy numpy pillow`, `npm i -g gltfpack`, rồi `GLTFPACK=$(which gltfpack) v/bin/python tools/cadem-blender/build.py hai vy --out public/cadem/models --preview /tmp/xem` (không ghi tên thì dựng cả 8). Tham số từng nhân vật nằm trong `tools/cadem-blender/chars.py`.
- **Hù doạ**: phạm quy là khuôn mặt ma lao vào màn hình kèm tiếng thét (tắt được trong Cài đặt, khi đó chỉ chớp đỏ). Còn 2 ngọn nến trở xuống thì tim đập to dần và đèn đỏ khẩn cấp nhấp nháy.
- **Việc ca đêm**: quét hàng, thối tiền, ghi sổ nhiệt độ mỗi giờ, nhìn camera an ninh và gương cầu, tắt đèn rồi mới mở khoá lúc 05:00.
- **Phim cắt cảnh**: mở đầu, hai buổi sáng, 4 kết thúc (Bình minh, Hết ca, Nhân viên lâu năm, Tắt đèn). Giữ Space để bỏ qua; xem lại ở menu "Xem lại phim".
- Xuất phim ra MP4: chạy `npx http-server public -p 8791` rồi `node tools/cadem-video.js intro ra.mp4` (cần Playwright và ffmpeg). Xem riêng một phim: `/cadem/film.html?f=intro`.
- Mã: `public/cadem/` — `data.js` (truyện, quy định, hội thoại, kịch bản phim), `logic.js` (luật thuần, có test `tests/cadem.test.js`), `world.js` (tiệm 3D), `actors.js` (người và ma 3D), `scare.js` (hù doạ), `cine.js` (phim), `game.js` (vòng chơi).

## Patrol

Đồ chơi lái chiến đấu cơ pixel art, một file duy nhất `public/patrol.html` (không thư viện, không ảnh; chỉ tải font Google). Thế giới là height field lặp liền mạch sinh bằng web worker lúc tải, ray-march trong fragment shader WebGL2; buồng lái và HUD vẽ bằng Canvas 2D. Chữ trong game bằng tiếng Anh.

Điều khiển: chuột lái (bay tự do mọi hướng: nhào lộn, bay ngửa), Q/E = bánh lái, bấm = lộn vòng, giữ chuột trái = đốt sau, chuột phải hoặc F = bắn tên lửa, Space = đổi góc nhìn (từ trên, bám đuôi, buồng lái). Có nút cảm ứng trên điện thoại. Âm thanh tắt sẵn, bật ở góc phải.

**Chọn máy bay:** Kestrel (cân bằng), Heron (cánh tam giác, nhanh nhất), Wasp (nhẹ, xoay nhanh nhất, ít máu), Bison (chậm, nhiều máu, 6 tên lửa). Thông số nằm ở bảng `PLANES` đầu phần GAME trong `patrol.html`; máu phía server ở `patrol/server.js`.

**Chơi nhiều người:** nhập tên và **mã phòng** ở màn hình đầu; ai cùng mã phòng thì bay chung một bầu trời (tối đa 12 người/phòng), thấy tên và khoảng cách của nhau, khóa mục tiêu rồi bắn tên lửa. Mỗi phát trúng mất 55 máu; bị bắn hạ hoặc đâm vào núi/mặt nước là chết, 4 giây sau hồi sinh. Góc trái hiện bảng điểm (hạ/chết) và tin tức trận. Khi phòng chỉ có mình bạn sẽ có 2 máy bay tập bắn (DRONE) bay cùng. Mạng chạy qua WebSocket của `server.js` với tin nhắn `pt:*` (`patrol/server.js`); mở file trực tiếp không có server thì vẫn chơi được với drone.

### Patrol trên TestFlight (app iOS, khóa màn hình ngang)

Vỏ app ở `apps/patrol-ios/` (Capacitor 8, mã app `com.fungame.patrol`, chỉ iPhone, chỉ chạy khi cầm ngang, ẩn thanh trạng thái). App chứa sẵn `patrol.html` và phông chữ nên mở được cả khi không có mạng (bay với drone tập); có mạng thì vào phòng chơi trên server Render (`wss://fungame-xait.onrender.com`), chung phòng với người chơi trên web. Nút cảm ứng né tai thỏ khi cầm ngang.

Dùng chung tài khoản Apple, khóa API và nhóm biến `apple` trên Codemagic với Câu Cá Pixel (xem mục TestFlight ở phần Câu Cá Pixel). Chỉ thêm:

1. Đăng ký Bundle ID `com.fungame.patrol` ở <https://developer.apple.com/account/resources/identifiers/list>.
2. App Store Connect → Ứng dụng → **+** → Ứng dụng mới: iOS, tên `Patrol Pixel Sky` (tên trên App Store phải chưa ai dùng; tên hiện dưới icon vẫn là "Patrol"), Bundle ID ở bước 1, SKU `patrol`.
3. Codemagic → **Start new build** → nhánh `main` → workflow **Patrol → TestFlight**.

Sửa game ở `public/patrol.html` thì web đổi ngay, app cần build lại bước 3. Thử trên máy Mac: `cd apps/patrol-ios && npm ci && npm run sync && npx cap open ios`.

## Trùng Sinh: 30 Giây (sinh tồn zombie trong chung cư)

Mở `/trungsinh.html`. Bạn sống lại đúng **30 giây trước khi đại dịch zombie bùng phát** trong một khu chung cư 2 toà (toà A 4 tầng, toà B 3 tầng), và nhớ được một chỗ cất đồ quý từ kiếp trước. Sống qua **5 ngày đêm**: ban ngày lục tủ lạnh, tủ bếp, tủ quần áo, thùng đồ nghề; ban đêm điện chập chờn, zombie nhanh hơn và lùng sang các tầng có người. Đồ ăn cạn dần, đói thì mất máu. Sau đêm thứ 5, trực thăng cứu hộ đáp xuống sân thượng nhưng **chỉ có 2 chỗ**, nên ai cũng phải tranh giành.

Hình ảnh 3D low-poly nhìn chéo (Three.js từ CDN): tường phía trước nhân vật tự hạ thấp như nhà búp bê, đèn hành lang chập chờn, đèn pin ban đêm, thành phố cháy bên dưới.

Điều khiển: WASD đi, Shift chạy (nhanh nhưng ồn), giữ Q đi rón rén (chậm mà im), chuột để nhắm, click (giữ để đánh liên tục) hoặc Space để đánh hay bắn, G để đóng hoặc mở cửa, H để ẩn bảng phím, Tab để đổi thanh trạng thái ở góc trái dưới sang ký ức kiếp trước và ngược lại (đầu trận ký ức hiện giữa màn hình 5 giây rồi thu về đó), E để lục đồ hay leo lên trực thăng, phím 1–6 để ăn, uống, băng bó, đóng ván chặn cửa, cầm vũ khí trong túi hoặc ném bom xăng về phía chuột, C để chế tạo, giữ X rồi bấm 1–6 để vứt đồ trong túi (X + 0 vứt vũ khí đang cầm, hoặc bấm chuột phải vào ô đồ), F để mời hoặc nhận liên minh, B để phản bội. Sau khi dịch bùng thì đánh được cả người ngoài liên minh; ai chết sẽ rơi hết đồ thành đống cho người khác nhặt.

- **Máu và thức ăn:** mỗi người có 100 máu và thanh thức ăn tối đa 100. Băng gạc hồi 30 máu. Khi thức ăn trên 90 thì cứ 2 giây hồi 1 máu; đói về 0 thì mất máu dần.
- **Vứt đồ:** món vứt ra nằm thành đống dưới chân, ai cũng nhặt được, nên dùng để dọn túi hoặc đưa đồ cho đồng minh. Súng, nỏ đã vứt thì nhặt lại không kèm đạn mới.
- **Viền trắng:** trỏ tâm vào người, zombie hoặc tủ, đống còn đồ thì thứ đó có viền trắng. Bị tường hay cửa đóng che thì không hiện viền. Bấm E thì lục đúng thứ đang sáng viền nếu với tới, không thì lục thứ gần nhất.
- **Xem người khác sau khi chết:** bấm chuột trái để chuyển sang người còn sống tiếp theo, chuột phải để quay lại người trước (người thật xếp trước, hàng xóm máy xếp sau). Người đang xem chết thì tự chuyển sang người kế. Khi mọi người thật đều đã chết thì trận kết thúc luôn, trừ lúc trực thăng đang đón.
- **Bản đồ nhỏ** chỉ hiện bạn, zombie, cửa và đồ; không hiện người chơi khác, kể cả đồng minh.
- **Lục rương:** mở tủ ra là một lưới ô, mỗi món hiện đúng kích thước nhưng bị che đen, có kính lúp xoay. Đồ hiện ra lần lượt, đồ càng xịn chờ càng lâu (mì 0,6 giây, rìu 2,6 giây). Két sắt phải cạy 8 giây (ồn) nếu không nhớ mật mã.
- **Tiếng động:** zombie chỉ nhìn thấy ở gần; xa hơn thì chúng nghe tiếng chạy, tiếng đánh, đập cửa, nổ bom rồi tìm tới. Vòng tròn dưới chân cho biết mình đang ồn tới đâu.
- **Chế tạo:** ống nước + dao = giáo (đánh xa), chai rỗng + mảnh vải = bom xăng (vùng lửa 6 giây), mảnh vải + chai nước = băng gạc.
- **Sự kiện mỗi đêm** (không trùng nhau): mất điện, cháy hành lang một tầng, zombie khổng lồ phá cửa nhanh, đài phát thanh báo thùng tiếp tế, cúp nước.
- **Liên minh và phản bội:** tối đa 3 người một nhóm, đồng minh không đánh trúng nhau, nhưng trực thăng chỉ 2 chỗ. Hàng xóm máy hung hăng sẽ trở mặt trên sân thượng.
- **Khoá cửa nhà (phím G):** đứng gần cửa căn hộ bấm G để đóng. Ai đóng là chủ cửa: chỉ chủ và liên minh của chủ đi qua được, người khác và zombie bị chặn. Cửa có độ bền (60, mỗi lớp ván gỗ thêm 110, tối đa 2 lớp); ai không vào được thì đánh, bắn hoặc ném bom xăng cho vỡ. Cửa vỡ thì mở toang và phải đóng ván mới sửa được. Phản bội liên minh là mất quyền qua cửa; chủ cửa chết thì đồng minh còn sống giữ cửa.
- **14 loại vũ khí:** tay không, chảo gang, dao bếp, búa đinh, gậy bóng chày, giáo, xà beng, mã tấu, rìu cứu hoả, kiếm katana (chém 3 mục tiêu), cưa máy (rất nhanh nhưng rất ồn), nỏ (bắn xa, gần như im lặng, dùng tên), súng lục và súng săn (6 viên toả ra, dùng chung hộp đạn). Súng ồn nên kéo zombie tới; hết đạn thì đập bằng báng. Búa, xà beng, rìu và cưa máy phá cửa nhanh nhất. Thêm pháo nổ: ném ra kêu 6 giây để dụ zombie đi chỗ khác. Chế thêm được bó tên (ống nước) và pháo (chai + ống nước).
- **Toà B bên cạnh:** toà A 4 tầng, toà B 3 tầng, toà nào cũng có sân thượng. Bạn bắt đầu ở toà A; toà B (căn B101–B306) có đồ chưa ai đụng tới. Từ **ngày 2**, người toà bên bắc **cầu tạm** nối hai sân thượng và **tấm ván** qua cửa sổ cuối hành lang tầng 3 (toà A) sang tầng 3 (tầng trên cùng) toà B. Trước đó lối qua bị rào "🚧 MỞ TỪ NGÀY 2". Trực thăng vẫn chỉ đáp ở sân thượng toà A.
- **Cống ngầm bí mật:** tầng 1 mỗi toà có nắp cống ở cuối hành lang và một nắp cống giấu **ngay trong căn 105**. Đi xuống là tới đường cống tối, nước đọng, có ngách và hộp đồ giấu (súng lục, đạn, tên, pháo). Qua cống đi được sang toà kia từ ngày 1, và chui lên thẳng trong căn 105 mà không cần qua cửa khoá. Zombie cũng biết đi đường cống.
- **Ký ức trùng sinh:** mỗi lần chết bạn nhớ thêm một điều (mật mã két sắt, biết trước sự kiện đêm, biết ai hung hăng, nhớ thêm chỗ cất đồ, có sẵn băng gạc). Ký ức lưu trong trình duyệt và mang sang các trận sau.

**Chơi cùng bạn bè:** nhập cùng **mã toà nhà** (tối đa 6 người), chủ phòng bấm bắt đầu. Chỗ còn trống có hàng xóm do máy điều khiển (biết lục đồ, trốn và chặn cửa ban đêm, kẻ hung hăng sẽ đánh người yếu). Server giữ zombie, máu và đồ đạc (`trungsinh/sim.js`, mạng `ts:*` trong `trungsinh/server.js`); mọi thông số chơi nằm ở `trungsinh/config.js`. Khi chạy thử có thể đặt `TS_TIME_SCALE=8` cho thời gian trôi nhanh và `TS_GOD=1` để người chơi thật không chết.

## Lá Chắn Ngôn Từ (5 giây trước nút Gửi)

Gameshow chống bạo lực mạng cho sân khấu: laptop nối máy chiếu, mở `/lachan/` (hoặc mở thẳng file `public/lachan/index.html`, không cần server, không cần Wi-Fi). Giao diện mô phỏng mạng xã hội của Minh Anh, một sinh viên bị "bóc phốt" sai sự thật; các đội giữ thanh **Chỉ số Tinh thần** không về 0.

- **Màn 1 · Soi Bóng Tối:** 5 bình luận, phân loại Góp ý xây dựng (phím A) hay Bạo lực mạng (phím B), có giải thích sau mỗi câu.
- **Màn 2 · Cơn Bão Bình Luận:** 60 giây, bình luận ác ý trôi lên ngày càng nhanh; chọn đúng kỹ năng cho bình luận MỤC TIÊU: 1 Chụp bằng chứng, 2 Chặn & Báo cáo, 3 Khóa bình luận, 4 Cầu cứu hỗ trợ. Bình luận chạm đỉnh làm Tinh thần giảm.
- **Màn 3 · 5 Giây Đảo Ngược:** vào vai bạn cùng lớp, 3 tình huống trong nhóm chat, chọn 1 trong 3 cách phản hồi (phím 1–3) để hồi Tinh thần cho Minh Anh.
- HP về 0 thì phát cảnh kết thúc: tin nhắn cuối của Minh Anh không ai trả lời, sáng hôm sau chỗ ngồi của bạn ấy trong lớp bỏ trống, rồi tới màn **Hậu quả của bạo lực mạng** (với người bị bắt nạt, với người bắt nạt) kèm Tổng đài 111. Cảnh này cố ý không mô tả chuyện gì đã xảy ra. Hết game với HP trên 50% thì phát **kết thúc có hậu**: cả lớp nhắn động viên, sáng hôm sau Minh Anh đi học, cô điểm danh "Dạ, có ạ!", bạn ấy cười nói vui vẻ với mọi người, rồi tới màn vinh danh (vỗ tay, pháo giấy). Nội dung hai cảnh nằm ở `endings.scene` và `endings.goodScene` trong `data.json`.

### Video mở đầu

Mở `/lachan/intro.html` (hoặc bấm **🎬 VIDEO MỞ ĐẦU** ở màn hình chính, hay nút cùng tên ở phòng chờ Đấu Trường) để chiếu video 80 giây trước khi chơi. Xem hết video sẽ tự vào thẳng Đấu Trường (mở từ phòng chờ thì quay lại đúng phòng cũ, mã phòng giữ nguyên). Video gồm: vụ "bóc phốt" sai sự thật, cơn mưa bình luận làm Tinh thần của Minh Anh tụt, rồi trò chơi này để làm gì (Nhận ra, Tự vệ, Lên tiếng), cách chơi ba màn và đếm ngược 5 giây. Space tạm dừng, ← → tua 5 giây, M tắt tiếng, F toàn màn hình. Nội dung chữ lấy từ `data.json`.

**Video riêng của từng màn:** trong Đấu Trường, câu đầu của mỗi màn mở bằng một video khoảng 30 giây trên máy chiếu (điện thoại hiện "Nhìn lên màn hình lớn"): Màn 1 kính lúp soi từng bình luận, Màn 2 bình luận đổ về như bão kèm 4 kỹ năng, Màn 3 nhóm chat lớp lúc nửa đêm và bạn là Hoàng Nam. Hết video tự vào câu hỏi; MC bấm Space để bỏ qua. Tắt bằng `settings.arena.roundVideos: false`. Xem riêng: `intro.html?v=r1` (r2, r3). Mỗi màn có giao diện riêng trên cả máy chiếu và điện thoại: Màn 1 xanh lạnh như đèn soi 🔍, Màn 2 tím bão có mưa và chớp ⛈️, Màn 3 hồng cam hoàng hôn ⏪.

Xuất thành file MP4 (1920×1080, có nhạc nền) để gửi trước hoặc chiếu không cần mạng: `node tools/lachan-intro-video.js la-chan-ngon-tu-mo-dau.mp4` (thêm `--video r1|r2|r3` cho video từng màn; cần Playwright và ffmpeg).

### Đấu Trường (cả lớp chơi bằng điện thoại)

Mở `/lachan/arena.html` trên máy chiếu (hoặc bấm **👥 ĐẤU TRƯỜNG** ở màn hình chính). Màn hình hiện mã QR và mã phòng 4 ký tự; khán giả quét QR hoặc vào `/lachan/play.html` trên điện thoại, nhập tên, chọn đội (hoặc để tự xếp cho đều). Cần server đang chạy (bản trên Render) và điện thoại có mạng.

- 13 câu: 5 câu Màn 1, 5 bình luận Màn 2 (chọn kỹ năng), 3 tình huống Màn 3. Mỗi câu 20 giây, trả lời càng nhanh càng nhiều điểm (1000 → 500). Màn 3 chấm theo mức phương án giúp Minh Anh hồi phục.
- Đội xếp hạng theo **điểm trung bình mỗi người**, nên đội đông hay ít người đều công bằng. Màn chiếu hiện số người đã trả lời, số người chọn từng đáp án, giải thích và top 5 cá nhân.
- **Mỗi đội giữ một thanh Tinh thần riêng** (hiện cạnh tên đội), tính theo câu trả lời của thành viên đội đó; thanh lớn ở giữa là của cả lớp. Kết thúc khi hết câu hoặc khi mọi đội đều về 0. Đội trên 50% thì thắng.
- **Mỗi đội một cái kết trên điện thoại:** đội thắng xem kết có hậu, đội thua xem cảnh kết thúc buồn và màn hậu quả (có số 111, bấm để gọi). Xem xong bấm "Xem kết quả của bạn" để thấy điểm và hạng.
- **Máy chiếu luôn chiếu kết có hậu** kèm bảng xếp hạng ghi rõ đội nào giữ được, đội nào chưa. MC bấm **🌧️ Chiếu kết buồn** để cả lớp cùng xem kết buồn và hậu quả (bấm lại để về kết có hậu).
- MC: Space để bắt đầu / công bố đáp án / sang câu sau. Bấm 2 lần vào tên một người trong phòng chờ để mời ra (ví dụ tên không phù hợp). Mất mạng thì tự nối lại, điểm vẫn giữ.
- Chỉnh thời gian, điểm, mức tăng giảm Tinh thần ở `settings.arena` trong `data.json`.

Phím MC: Space tiếp tục, P tạm dừng, F toàn màn hình, M âm thanh, H về màn hình chính. Chọn đội đang chơi ở góc trên; bảng điểm 4 đội lưu trong trình duyệt. Máy chiếu 4:3 (1024×768) dùng bố cục 2 cột, không phải cuộn trang. Âm thanh tổng hợp bằng Web Audio, avatar vẽ bằng SVG, không tải gì từ mạng.

**Sửa nội dung:** toàn bộ câu hỏi, bình luận, đáp án, điểm cộng/trừ, tốc độ, tên đội nằm trong `public/lachan/data.json`. Sửa xong chạy `node public/lachan/build-data.js` để cập nhật `data.js` (bản sao dùng khi mở bằng file://). `npm test` kiểm tra dữ liệu hợp lệ.

## Câu Cá Pixel (bản cho iPhone)

Game câu cá pixel dọc màn hình cho điện thoại, mở ở `/caucapixel/` (trang chủ có nút **🐟 Câu Cá Pixel**). Vào game bằng tên và mã PIN 4 đến 8 số: tên mới tự tạo tài khoản, lần sau vào lại bằng đúng tên và mã đó.

- **Sảnh Chính (nhìn từ trên xuống):** kéo cần điều khiển ở bất kỳ đâu trên màn hình để đi lại. Sảnh có **Chợ Cá** (bán cá trong giỏ lấy xu), **Tiệm Xe** (mua xe), **Tiệm Đồ Câu** (cần, mồi, nâng cấp, trang trí) và **Bảng Tin & Lão Ngư** (bảng thi tuần). Bốn góc và hai đầu đường có 6 cổng dẫn ra 6 bản đồ câu cá.
- **Bản đồ câu cá:** mỗi bản đồ cỡ vừa, có đường vòng và 3 vũng nước. Mỗi vũng có bộ cá riêng (ví dụ Ao Sen, Mương Ruộng, Hồ Đình Làng ở Ao Làng). Chạy tới mép nước có cột mốc rồi bấm nút **🎣 Câu ở ...**. Vũng thứ 3 của mỗi bản đồ là nơi thủy quái ở. Bấm **🚗 Rời chỗ câu** để lái tiếp.
- **Giỏ cá và xe:** cá câu được bỏ vào giỏ, không ra xu ngay. Giỏ đầy thì phải về Chợ Cá bán. Có 6 kiểu đi lại: Đi Bộ (giỏ 10), Xe Đạp Cào Cào, Xe Cub 50, Xe Ba Gác (giỏ 50), Xe Jeep Địa Hình, Xe Bán Tải. Xe nhanh hơn thì đi lẹ, xe to thì chở được nhiều cá. Ban đêm xe bật đèn pha.
- **Mỗi bản đồ một bố cục riêng, nhiều tầng đất (vách và bậc đá):** Ao Làng có đình làng trên gò, cây đa, ao sen, mương giữa ruộng lúa, rặng tre giấu miếu nhỏ. Sông Quê có cầu ngói, bến đò, cù lao có đá kê chân, vườn cam, vực sâu trên gò. Suối Thác Rừng có ba tầng, thác đổ từ hồ trên xuống vũng chân thác, tượng đá cổ. Biển Đảo có hải đăng quét đèn ban đêm, cầu tàu dài, làng chài, xác tàu, cua và cá heo. Hồ Băng có mặt hồ đóng băng đi lại được với lỗ khoan câu cá, tháp băng cổ. Hang Dung Nham có sông dung nham, cầu đá, đền đá đen của thủy quái, kho đá quý giấu trong khe đá.
- **Thế giới sống động:** cây lay theo gió, nước gợn và chảy, sóng vỗ bờ biển, dung nham sôi, cực quang ở Hồ Băng, đom đóm và sương mù ban đêm, hoàng hôn nhuộm cam, NPC đi dạo ở sảnh, vật quý (rương báu, đá quý, tinh thể) phát sáng. Suối Thác Rừng có một lối mòn bí mật dẫn tới miếu cổ. Trên máy tính, bản đồ mở rộng ngang và đi bằng WASD hoặc phím mũi tên, bấm E/Enter để tương tác.
- **Cách câu:** giữ màn hình để lấy đà (thước lực lên xuống), thả tay để quăng. Quăng càng xa càng dễ gặp cá quý. Phao chìm và hiện dấu **!** thì chạm thật nhanh. Sau đó giữ để nâng thanh xanh, thả để nó rơi, giữ con cá nằm trong thanh cho tới khi đầy thước bên trái.
- **6 chỗ câu:** Ao Làng (miễn phí), Sông Quê (400 xu), Suối Thác Rừng (900), Biển Đảo (1.800), Hồ Băng Cực Quang (3.500), Hang Dung Nham (7.000). Mỗi chỗ có cảnh riêng: lũy tre, thuyền chài, thác nước, đá vôi, núi tuyết có cực quang ban đêm, hang nham thạch có tàn lửa bay.
- **48 loài cá** chia 4 độ hiếm, cộng 4 món rác vui (dép tổ ong, lon nước, ủng, chai thư bí ẩn có kèm xu). Một số loài chỉ cắn câu ban ngày hoặc ban đêm theo giờ Việt Nam thật; trời đổi theo giờ thật và thỉnh thoảng mưa.
- **Thủy quái:** câu đủ 15 con ở một chỗ thì thủy quái của chỗ đó cắn câu (6 con, mỗi chỗ một con). Trận kéo khó hơn hẳn, màn hình rung, cá quẫy mạnh. Thua thì phải câu thêm 5 con để gọi lại.
- **Cửa hàng:** 5 cần câu; 4 loại mồi (giun miễn phí, tôm, thính, mồi vàng) đổi tỉ lệ cá; nâng cấp Máy Câu, Dây Câu, Phao Nhạy mỗi thứ 5 cấp; trang trí cầu ván và nhân vật: 6 mũ, 5 áo, 3 thú cưng (mèo, chó, vịt bơi), 2 loại đèn, chậu hoa, ô dù, radio.
- **Nhiệm vụ hằng ngày:** 3 nhiệm vụ mỗi ngày, mỗi người một bộ, xong thì nhận xu.
- **Sự kiện:** Giờ Vàng 12h-13h và 20h-21h điểm x2; Cá của ngày điểm x3 (cả team cùng một con); cuối tuần cá Quý, Huyền thoại dễ gặp hơn.
- **Sổ Cá:** loài đã câu hiện hình, chưa câu chỉ hiện bóng đen kèm gợi ý.
- **Thi Đấu Tuần:** điểm tuần là tổng điểm cá câu được (tính lúc câu, chưa cần bán), tính lại từ 0h thứ Hai giờ Việt Nam. Bảng hiện Vua câu tuần trước và con cá giá trị nhất tuần. Ai câu được cá Quý, Huyền thoại hoặc hạ thủy quái thì cả team nhận thông báo.

Máy chủ quyết định cá nào cắn câu và cân nặng (`pixelfish/logic.js`), điện thoại chỉ lo phần quăng và kéo, nên khó gian lận điểm. Mọi số liệu (cá, cần, mồi, nâng cấp, trang trí, nhiệm vụ, sự kiện) nằm trong `pixelfish/data.js`. Người chơi lưu trong bảng `pixelfish_players` của cùng database `DATABASE_URL` (bảng tự tạo khi server chạy).

**Cài lên iPhone như app:** mở link game trong Safari, bấm nút **Chia sẻ** rồi **Thêm vào MH chính**. Game có icon riêng, mở toàn màn hình, không thanh địa chỉ.

### Đưa lên TestFlight (app iOS thật cho cả team)

Vỏ app iOS nằm ở `apps/caucapixel-ios/` (Capacitor 8, mã app `com.fungame.caucapixel`). App chứa sẵn file game trong máy, còn dữ liệu người chơi vẫn lưu ở máy chủ Render (`fungame-xait.onrender.com`), nên người chơi trên app và trên web dùng chung tài khoản và bảng thi tuần. Không cần máy Mac: [Codemagic](https://codemagic.io) (máy Mac trên mạng, gói miễn phí 500 phút/tháng) chạy `codemagic.yaml` để build, ký và tải lên TestFlight. Cách khác là GitHub Actions (`.github/workflows/caucapixel-testflight.yml`). Script `apps/caucapixel-ios/build-testflight.sh` chạy được trên bất kỳ máy Mac nào có Xcode.

Các bước chỉ chủ tài khoản Apple làm được (làm một lần):

1. Đăng ký **Apple Developer Program** (99 USD/năm) tại <https://developer.apple.com/programs/enroll/> bằng Apple ID đã bật xác thực 2 lớp. Apple duyệt thường trong 1-2 ngày.
2. Vào <https://developer.apple.com/account/resources/identifiers/list>, bấm **+** → App IDs → App, nhập Bundle ID `com.fungame.caucapixel` (nếu đã có người dùng thì đổi mã khác, rồi sửa `appId` trong `apps/caucapixel-ios/capacitor.config.json` và `PRODUCT_BUNDLE_IDENTIFIER` trong `ios/App/App.xcodeproj/project.pbxproj`).
3. Vào <https://appstoreconnect.apple.com> → Ứng dụng → **+** → Ứng dụng mới: nền tảng iOS, tên `Câu Cá Pixel` (tên phải chưa ai dùng trên App Store; trùng thì thêm chữ, ví dụ `Câu Cá Pixel Team`), ngôn ngữ Tiếng Việt, chọn Bundle ID ở bước 2, SKU `caucapixel`.
4. App Store Connect → Người dùng và quyền truy cập → **Tích hợp** → App Store Connect API → Khóa nhóm → tạo khóa quyền **Admin**. Tải file `AuthKey_XXXX.p8` (chỉ tải được một lần), ghi lại **Key ID** và **Issuer ID**.
5. Lấy **Team ID** (10 ký tự) ở <https://developer.apple.com/account> → Membership details.
6. Vào <https://codemagic.io/signup>, đăng nhập bằng GitHub, bấm **Add application** → GitHub → repo `fungame` → chọn loại **codemagic.yaml**. Trong app vừa thêm, mở tab **Environment variables**, thêm 4 biến vào cùng nhóm tên `apple`, tick **Secure**: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (dán toàn bộ nội dung file .p8, kể cả dòng BEGIN/END). (Nếu dùng GitHub Actions thì thêm 4 mục cùng tên vào repo → Settings → Secrets and variables → Actions.)

Mỗi lần muốn ra bản mới:

7. Trên Codemagic bấm **Start new build**, chọn nhánh `main` và workflow **Câu Cá Pixel → TestFlight**. Mất khoảng 10-20 phút. Số build tự tăng theo lần chạy. (GitHub Actions: tab Actions → Run workflow.)
8. Chờ Apple xử lý bản build 5-30 phút, rồi vào App Store Connect → app → **TestFlight**. Câu hỏi mã hóa đã trả lời sẵn trong app (không dùng mã hóa riêng).
9. Mời người chơi:
   - **Thử nội bộ** (tối đa 100 người, không cần Apple duyệt): thêm họ làm người dùng App Store Connect (vai trò bất kỳ), rồi thêm vào nhóm thử nội bộ.
   - **Thử bên ngoài** (tối đa 10.000 người, chỉ cần email hoặc link công khai): tạo nhóm bên ngoài, thêm bản build. Bản đầu tiên phải qua Apple duyệt beta (thường dưới 1 ngày).
10. Mỗi người cài app **TestFlight** từ App Store, mở thư mời hoặc link, bấm Cài đặt. Bản TestFlight dùng được 90 ngày, sau đó chạy lại bước 7.

Lưu ý: sửa game ở `public/caucapixel/` thì web đổi ngay, còn app cần chạy lại bước 7. Máy chủ Render gói miễn phí ngủ khi không ai chơi, nên lần mở đầu có thể chờ 30-60 giây. Build thử trên máy Mac: `cd apps/caucapixel-ios && npm ci && npm run sync && npx cap open ios`.

Tạo lại icon app sau khi đổi hình cá: chạy server rồi `node tools/caucapixel/make-icons.js http://localhost:3000`.

## Câu Cá 3D

Game câu cá 3D chạy ngay trên trình duyệt, mở ở `/fish.html` (trang chủ có nút **🎣 Câu Cá 3D**). Đăng ký bằng tên và mật khẩu, tiến trình lưu lâu dài trên server.

- **4 hồ:** Hồ Sen Làng Quê (có sẵn), Hồ Rừng Thông (sáng sớm sương mù), Vịnh Đá Vôi (cột đá vôi, thuyền buồm), Hồ Băng Cực Quang (tuyết rơi, đêm có cực quang). Mở khóa bằng xu.
- **28 loài cá**, 4 độ hiếm: Thường, Hiếm, Sử thi, Huyền thoại. Mỗi loài chỉ ra ở một hồ và vào một số giờ nhất định (bình minh, ban ngày, hoàng hôn, ban đêm). **Một ngày trong game dài 24 phút**, mọi người thấy cùng một giờ.
- **Cách câu:** giữ nút (hoặc phím Space) để lấy đà, thả ra để quăng, kéo màn hình để chọn hướng. Chờ phao chìm hẳn rồi bấm giật cần, bấm sớm là cá chạy. Khi kéo cá, bên phải màn hình hiện một thanh dọc: giữ Space, giữ chuột hoặc giữ nút để nâng thanh trắng, thả ra thì nó rơi xuống. Phải giữ que cá màu xám luôn nằm trong thanh trắng thì thanh tiến trình đầy dần, que ra ngoài thì tiến trình tụt, tụt hết là cá sổng. Cá càng to, càng khỏe, càng hiếm thì que chạy nhanh và hay lao xa hơn, thanh trắng ngắn hơn; cần xịn giúp thanh trắng dài hơn và kéo nhanh hơn.
- **Cửa hàng:** 4 loại cần (càng xịn càng chịu được cá khỏe, kéo nhanh và may mắn hơn), 4 loại mồi (mồi xịn ra cá hiếm nhiều hơn), thùng đá to hơn. Bán cá lấy xu.
- **Vô hạn tiền:** mọi người chơi đều có tiền ∞, mua cần, mồi, hồ, thùng đá không bị trừ tiền. Muốn bật lại kinh tế thì đổi `UNLIMITED_MONEY` trong `fish/api.js` thành `false`.
- **Chơi cùng bạn bè:** ai đứng cùng hồ sẽ thấy nhau trên các cầu câu bên cạnh, thấy phao và cần cong khi bạn đang kéo cá. Cả server thấy tin "vừa câu được cá hiếm". Có bảng xếp hạng cá to nhất, câu nhiều nhất và kỷ lục từng loài. Góc trên trái luôn hiện hạng của mình, người đứng đầu và hai người sát bên, điểm là tổng giá trị cá đã câu.
- **Hình ảnh:** mặc định là góc nhìn thứ nhất, thấy hai tay cầm cần và máy câu, cần cong theo sức cá; nút 🎥 đổi sang góc nhìn thứ ba thấy cả người. Mặt nước phản chiếu có gợn sóng theo phao, bầu trời vật lý đổi màu theo giờ, sao, trăng, đèn lồng, đom đóm, bóng đổ, cỏ cây lay theo gió, cây bụt mọc rủ rêu đứng trong nước, ánh sáng loá (bloom). Thỉnh thoảng trời đổ mưa (mọi người cùng hồ thấy mưa cùng lúc): mây xám, sương mù dày, hạt mưa rơi và tiếng mưa. Trong ⚙️ Cài đặt chọn chất lượng Thấp, Vừa hoặc Cao; điện thoại mặc định là Vừa.

Muốn đổi loài cá, giá cần, mồi hay độ dài một ngày trong game, sửa `fish/logic.js`.

### Lưu dữ liệu (bắt buộc khi chạy trên Render)

Tiến trình câu cá phải còn nguyên qua nhiều ngày, nên game cần một cơ sở dữ liệu Postgres. Server đọc địa chỉ từ biến môi trường `DATABASE_URL` và tự tạo bảng `fish_players` khi chạy lần đầu.

Cách miễn phí đơn giản nhất là [Neon](https://neon.tech):

1. Đăng ký Neon (đăng nhập bằng GitHub được), tạo project mới, chọn vùng **Singapore** cho gần Việt Nam.
2. Ở trang project, bấm **Connect** và sao chép chuỗi kết nối dạng `postgresql://...neon.tech/neondb?sslmode=require`.
3. Vào [Render](https://dashboard.render.com), mở service `fungame`, chọn **Environment → Add Environment Variable**: Key là `DATABASE_URL`, Value là chuỗi vừa chép. Bấm **Save**, Render tự khởi động lại.

Supabase hay Postgres của Render cũng dùng được, chỉ cần dán chuỗi kết nối vào `DATABASE_URL`. Lưu ý Postgres miễn phí của Render bị xóa sau 30 ngày.

Không có `DATABASE_URL` thì game lưu vào file `data/fish.json`. Cách này chỉ hợp khi chạy trên máy mình, vì trên Render mỗi lần server khởi động lại là mất hết.

## Cách chạy

Cần cài [Node.js](https://nodejs.org) bản 18 trở lên.

```bash
git clone https://github.com/phamk4412-alt/fungame.git
cd fungame
npm install
npm start
```

Mở trình duyệt vào **http://localhost:3000**, nhập tên, chọn game, để trống mã phòng rồi bấm **Vào bàn** để tạo phòng mới.

Muốn đổi cổng thì chạy `PORT=8080 npm start` (Windows PowerShell: `$env:PORT=8080; npm start`).

## Mời bạn bè vào chơi

Trong bàn, bấm **📋 Sao chép link mời** rồi gửi link cho bạn bè (Zalo, Messenger...). Bạn bè mở link, nhập tên là ngồi vào bàn. Poker cần từ 2 người trở lên, Xì dách thì 1 người cũng chơi được (máy làm cái). Bấm **▶ Bắt đầu chơi**, từ ván thứ hai trở đi bài được chia tự động.

Link chỉ dùng được khi bạn bè truy cập được vào máy đang chạy server. Có 3 cách:

### 1. Cùng mạng Wi‑Fi

Tìm địa chỉ IP của máy bạn (Windows: `ipconfig`, macOS/Linux: `ifconfig` hoặc `ip addr`), ví dụ `192.168.1.5`. Bạn bè cùng Wi‑Fi mở `http://192.168.1.5:3000`. Nếu không vào được, hãy cho phép Node.js qua tường lửa (Windows Firewall).

### 2. Chơi qua Internet ngay từ máy của bạn (nhanh nhất)

Dùng công cụ "đường hầm" để tạo link công khai trỏ về máy bạn. Giữ `npm start` đang chạy, mở thêm một cửa sổ terminal:

```bash
# Cách A: Cloudflare Tunnel (miễn phí, không cần đăng ký)
npx cloudflared tunnel --url http://localhost:3000

# Cách B: ngrok (cần tạo tài khoản miễn phí tại ngrok.com)
ngrok http 3000
```

Lệnh sẽ in ra một link dạng `https://xxxx.trycloudflare.com`. Mở link đó, tạo phòng, bấm **Sao chép link mời** và gửi cho bạn bè. Máy bạn phải bật trong lúc chơi.

### 3. Đưa lên mạng để chơi bất cứ lúc nào (Render, miễn phí)

1. Vào [render.com](https://render.com), đăng nhập bằng GitHub.
2. Chọn **New → Web Service**, chọn repo `fungame`.
3. Điền Build Command `npm install`, Start Command `npm start`, chọn gói **Free**.
4. Bấm **Create Web Service**, chờ vài phút là có link dạng `https://fungame-xxxx.onrender.com` để gửi bạn bè.

Gói miễn phí sẽ "ngủ" khi không có ai vào, lần đầu mở có thể mất khoảng 30 giây để khởi động lại. Railway, Fly.io hay VPS chạy Node cũng dùng được tương tự (server hỗ trợ WebSocket và đọc cổng từ biến `PORT`).

## Cách chơi nhanh (Poker)

- Mỗi người được chia 2 lá úp. Trên bàn lần lượt lật 3 lá (flop), 1 lá (turn), 1 lá (river).
- Ghép 5 lá đẹp nhất từ 2 lá của mình và 5 lá trên bàn. Tay mạnh nhất ăn pot.
- Đến lượt mình (khung tên sáng vàng), chọn **Bỏ bài**, **Check/Theo**, **Tố** hoặc **All-in**.

## Cấu trúc mã nguồn

| File | Nội dung |
| --- | --- |
| `server.js` | Server HTTP + WebSocket, quản lý phòng |
| `game.js` | Luật Poker: chia bài, vòng cược, side pot, chia tiền |
| `handeval.js` | Chấm điểm tay bài Poker |
| `xidach.js` | Luật Xì dách: thay phiên làm cái, đặt cược, rút/dằn, lật từng nhà, tính tiền |
| `store.js` | Lưu người chơi Câu cá 3D vào Postgres (hoặc file khi chạy trên máy) |
| `fish/logic.js` | Luật Câu cá 3D: hồ, loài cá, giờ trong ngày, cần, mồi, thùng đá |
| `fish/api.js` | API `/api/fish/`: đăng ký, quăng câu, kéo cá, bán, mua, bạn bè cùng hồ, xếp hạng |
| `public/fish.html`, `public/fish/` | Giao diện Câu cá 3D: cảnh hồ (`world.js`), cá, người, cần, dây (`models.js`), hiệu ứng, âm thanh, vòng chơi (`main.js`) |
| `pixelfish/` | Câu Cá Pixel: số liệu (`data.js`), luật (`logic.js`), API `/api/caucapixel/` (`api.js`) |
| `public/caucapixel/` | Giao diện Câu Cá Pixel: cảnh pixel (`scene.js`), hình cá (`sprites.js`), vòng chơi (`game.js`) |
| `public/` | Giao diện (HTML, CSS, JS), Câu Cá 3D ở `fish.html` (Three.js tải từ CDN) |
| `trungsinh/`, `public/trungsinh.html`, `public/trungsinh/` | Trùng Sinh: 30 Giây: mô phỏng (`sim.js`), thông số (`config.js`), mạng (`server.js`), hình ảnh 3D (`game.js`) |
| `duoibat/`, `public/duoibat/` | Đuổi Bắt: luật trận (`sim.js`), người chơi máy (`bots.js`), mạng (`server.js`); thông số (`config.js`), hai bản đồ (`map.js`, `chungcu.js`) và phần va chạm, tìm đường chung (`mapcore.js`), cảnh 3D của từng bản đồ (`world.js`, `world-chungcu.js`), nhân vật (`actors.js`), vật phẩm (`items.js`), âm thanh (`audio.js`), chiếu mượt người khác khi mạng giật (`playback.js`), vòng chơi (`main.js`) |
| `test.js`, `fish/test.js` | Kiểm thử: `npm test` mô phỏng 2000 ván Poker, 2000 ván Xì dách và luật Câu cá 3D |

Muốn đổi số chip ban đầu, mức blind hay thời gian mỗi lượt, sửa các hằng số ở đầu file `game.js`.

## Đuổi Bắt (`/duoibat/`)

Trốn sát nhân ban đêm, góc nhìn thứ nhất, low-poly, tối đa 6 người một phòng. Thiếu người thì máy chơi thay (chủ phòng tắt được).

Có 2 bản đồ, chủ phòng chọn ở phòng chờ, hoặc trong màn Tạm dừng để đổi cho trận sau:

- **Xóm và rừng:** 128 × 64 m, một xóm nhỏ kế bên rừng rậm.
- **Chung cư:** toà nhà cũ 3 tầng và sân thượng, hai cầu thang ở hai đầu, có sân trước và ngõ sau. Căn hộ thông nhau nên không có ngõ cụt. Người trốn trèo qua lan can ban công tầng 2 nhảy xuống sân được, và trèo qua lan can cầu thang để nhảy xuống tầng dưới; sát nhân thì phải đi cầu thang. 10 chỗ nấp: 6 tủ gỗ, 2 thùng rác lớn, 1 bụi rậm, 1 bồn nước rỗng trên sân thượng. Máy cưa có thể rơi ở bất kỳ tầng nào, màn hình báo tên tầng.

1. **30 giây đầu:** 6 người xuất phát rải rác trên map và chạy tự do.
2. **Máy cưa rơi xuống:** rơi ở một chỗ ngẫu nhiên trên map (ở xóm thì 7% là rơi xuống ao, phải lội ra giành), cột sáng cam báo chỗ rơi. Ai chạm vào trước sẽ thành sát nhân, cả phòng được báo tên. Sau 25 giây không ai nhặt thì nó về tay người đứng gần nhất.
3. **5 phút truy sát:** sát nhân cần chém trúng 2 nhát mới hạ được một người (nhát đầu làm bị thương). Mỗi lần dùng, trúng hay trượt, máy cưa phải hồi 5 giây. Sát nhân chạy gần bằng người trốn (chậm hơn chưa tới 2%) nhưng tuột sức nhanh hơn 25% và hồi sức chậm hơn (người trốn hồi nhanh hơn 20%); đi bộ thì nhanh hơn 7%. Hạ hết thì sát nhân thắng, hết giờ còn ai sống thì phe trốn thắng. Người bị hạ xem người khác chơi tiếp. **30 giây cuối** mọi người còn sống hiện sáng xuyên tường cho cả phòng thấy, kể cả người đang nấp (người trốn màu vàng, sát nhân màu đỏ).
4. **10 chỗ nấp** rải khắp map (tủ gỗ, đống rơm, gốc cây rỗng, bụi rậm, hang đá), mỗi chỗ một người. Người trốn thấy chỗ nấp có viền sáng, sát nhân thì không. Sát nhân lục chỗ nấp mất 0,9 giây, có người trong đó thì lôi ra và tính một nhát (máy cưa chưa hồi thì chỉ lôi ra). Nấp quá 20 giây thì phát ra tiếng. Sát nhân cũng tự nấp được, tối đa 10 giây rồi tự chui ra, khi đó máy cưa im tiếng.
5. **Ao sen** (chỉ có ở Xóm và rừng) lội qua được nhưng chậm đi 30%, và tiếng lội nước vang khá xa. Có 7 lá sen để nhảy qua mà không bị chậm: đứng trên một lá quá 1 giây thì rơi xuống nước, rơi rồi phải lên bờ mới nhảy lại được.
6. **Dò tìm:** sát nhân bấm `Q` (điện thoại: nút khói đỏ), một luồng khói đỏ chỉ về phía người trốn gần nhất trong bán kính 30 m suốt 7 giây, kể cả người đang nấp. Càng gần khói càng đậm. Hồi chiêu 40 giây.
7. **Leo trèo:** chỉ người trốn leo được. Đứng sát một vật rồi bấm `Space` để leo lên: tường gạch, rào tre, bàn ghế, giường, xe bò, đống củi, chồng gạch, chuồng gà, lưng trâu, chum nước, thân cây đổ, tảng đá, ở chung cư còn có xe hơi, xe máy, máy giặt, thùng hàng. Sát nhân đứng dưới chém tới người ở cao khoảng 1,5 m. Tảng đá cao hơn thế nên cưa không với tới, nhưng đứng đó 4 giây là trượt xuống, và phải chờ 5 giây mới leo lại đá được.
8. **Dây bẫy:** 3 cuộn dây thép gai nằm ở chỗ ngẫu nhiên trên map, chỉ sát nhân thấy và nhặt được; nhặt một cuộn thì 20 giây sau cuộn khác rơi. Sát nhân đứng trước hai bề mặt đối diện cách nhau tối đa 2 m rồi bấm `R` (điện thoại: chạm cuộn dây trong kho đồ), đứng yên 1 giây là căng xong sợi dây cách sàn nửa mét. Hồi chiêu 25 giây, tối đa 3 bẫy cùng lúc, căng thêm thì bẫy cũ nhất mất. Người trốn vướng dây thì khựng 0,5 giây rồi đi chậm 30% trong 2 giây, không mất máu, sát nhân được báo chỗ. Sập một lần là dây mất. Người trốn thấy được sợi dây và nhảy qua được; sát nhân đi qua không sao.
9. Sát nhân rời phòng thì máy cưa rơi lại cho người khác nhặt.
10. **Rớt mạng:** nhân vật được giữ 15 giây, nối lại kịp thì chơi tiếp đúng chỗ cũ.
11. **Góc phải trên:** số phiên bản (`version` trong `public/duoibat/config.js`, tăng mỗi lần đưa bản mới lên web; trang đang mở bản cũ thì hiện lời nhắc tải lại), số hình mỗi giây, độ trễ mạng, và lần đứt đường truyền lâu nhất trong 10 giây qua. Dưới 40 hình/giây là máy vẽ không kịp (game tự giảm độ nét), hiện chữ "đứt" là do mạng.

Dưới màn hình có thanh kho đồ 5 ô. Người trốn đi ngang vật phẩm thì tự nhặt, bấm phím `1` đến `5` (điện thoại: chạm vào ô) để dùng. Sát nhân chỉ có máy cưa và dây thép gai; ai thành sát nhân hoặc bị hạ thì đồ đang cầm rơi lại.

| Vật phẩm | Mỗi trận | Tác dụng |
|---|---|---|
| Băng gạc | 2 | Đứng yên 6 giây thì lành một nhát; di chuyển hay bị chém thì phải băng lại |
| Nước tăng lực | 4 | Nhanh hơn 15% trong 10 giây |
| Pháo | 4 | Ném tới 16 m, nổ sau 1,5 giây để đánh lạc hướng |
| Tro | 4 | Ném trong 5,5 m, sát nhân mù 3 giây; hết mù thì 5 giây không mù lại được |

Phím: `W A S D` đi, `Shift` chạy (tốn sức), `Space` nhảy hoặc leo, `C` ngồi (đi không ra tiếng), `F` ra vào chỗ nấp, `1`–`5` dùng vật phẩm, sát nhân: chuột trái chém, `E` lục chỗ nấp, `Q` dò tìm, `R` căng dây bẫy, `Enter` nhắn tin. Điện thoại có cần gạt và nút bấm. Đổi thời gian, tốc độ, tầm chém, độ giỏi của máy trong `public/duoibat/config.js`. Kiểm thử: `tests/duoibat.test.js`.

## Thao Trường Kỹ Năng (`public/thaotruong/`)

Trang thử chiêu cho đội 6 người (Khénh, Hoàng, N.Q.Nam, T.Q.Khải, L.H.Nhân, Ken). Phím 1–6 đổi người, Q · W · R tung chiêu, nút "Trình diễn tất cả" chạy lần lượt 18 chiêu.

- `app.js`: cảnh, hiệu ứng, 18 chiêu; `anim.js`: điều khiển khung xương (tư thế, chạy, thở, bám sàn, giới hạn biên độ từng người trong `LIMS`).
- `models/*.glb`: mô hình Tripo đã gắn xương. Áo khoác dính liền tay nên tay chỉ cử động nhẹ.
- `lib/`: Three.js 0.160 chép sẵn (chỉ các file cần), chạy được không cần mạng.

## 🏍️ Bẻ Cua

Game ôm cua xe máy trên đèo, chơi một mình ngay trong trình duyệt, mở ở `/bachcua/`. Mã ở `public/bachcua/`.

- **4 con đèo**: Đèo Mây Trắng (sáng, cua thoải), Đèo Chín Khúc (9 cua tay áo chồng nhau trên sườn núi thông), Đèo Gió Biển (hoàng hôn sát biển), Đèo Sương Đêm (ban đêm, mưa, đường trơn, chỉ có đèn pha). Có huy chương ở đèo trước mới mở đèo sau.
- **3 xe**: Xe số 110, Côn tay 150, Phân khối lớn 600, khác nhau tốc độ, độ bám và góc nghiêng tối đa.
- **Lái**: W/↑ ga, S/↓ phanh, A D/← → đổ xe (thả phím thì xe giữ góc, bấm phím bên kia để dựng xe), Shift ép cua sâu hơn, V đổi góc nhìn, R chạy lại, Esc tạm dừng. Có tay cầm và nút cảm ứng trên điện thoại.
- **Vật lý**: góc nghiêng quyết định độ gắt của cua (tan góc nghiêng = gia tốc ngang / g). Lốp có giới hạn bám, phanh hoặc ga khi đang nghiêng sẽ ăn vào phần bám đó. Vào cua quá nhanh thì văng ra lề, đâm lan can, vách núi hoặc lao xuống vực, rồi dựng xe lại lùi 30 m.
- **Điểm bẻ cua**: tính theo góc nghiêng và tốc độ trong mỗi khúc cua, chạm gối (từ khoảng 40°) nhân 1,6, qua cua sạch liên tiếp thì chuỗi điểm tăng. Huy chương tính theo thời gian, mốc lấy từ người lái tự động chạy thử.
- **Bóng mờ**: lượt nhanh nhất mỗi đèo được lưu trong trình duyệt và chạy cùng lượt sau.

Mã: `data.js` (xe, đèo, luật — mọi con số cân bằng), `track.js` (dựng đường từ danh sách đoạn, độ cao, cua, lan can, địa hình san theo đường), `physics.js` (mô hình xe và người lái tự động, không cần Three.js), `world.js` + `models.js` (cảnh 3D, xe và người lái), `audio.js`, `main.js`. Kiểm thử `tests/bachcua.test.js` cho người lái tự động chạy hết 4 đèo với cả 3 xe.
