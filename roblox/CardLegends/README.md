# Card Legends — Alpha 0.2: đấu bài đầy đủ (Roblox)

Game nhập vai thu thập thẻ bài trên Roblox, viết bằng Luau, cấu trúc Rojo.
Bản này làm đúng phạm vi mục 12 của bản thiết kế: **một làng, một NPC hướng dẫn, một đấu
trường, 45 thẻ bài, deck 40 lá, đấu bài 1v1 theo lượt (máy chủ quyết định mọi thứ), phần
thưởng cơ bản và lưu dữ liệu bằng DataStore.**

Toàn bộ thẻ, tên, cốt truyện và luật ở đây là nội dung tự sáng tác, chỉ lấy cảm hứng từ thể
loại đấu bài cổ điển.

---

## Cách 1: Mở thẳng file `.rbxlx` (nhanh nhất)

1. Tải file `roblox/CardLegends/CardLegends.rbxlx` về máy (trên máy Windows của bạn đã có sẵn
   bản chép ở `Downloads\CardLegends.rbxlx`).
2. Nháy đúp file, hoặc trong Roblox Studio chọn **File → Open from File…** rồi chọn file.
3. Bấm **Play** (F5). Nhân vật xuất hiện ở quảng trường Làng Khởi Nguyên.

Ở chế độ Edit bạn đã thấy làng, đấu trường, núi, lâu đài phía xa. Nhà, cây, đá, đèn, NPC là
model thật lấy từ Creator Store (đã xoá hết script bên trong), nằm sẵn trong file place.

Lúc này game chạy được ngay, nhưng **chưa lưu tiến trình** (góc dưới màn hình có băng cảnh
báo màu cam). Muốn lưu, làm tiếp phần "Bật lưu dữ liệu" bên dưới.

## Cách 2: Dùng Rojo (để sửa code bằng VS Code)

1. Mở thư mục `roblox/CardLegends` trong VS Code (đã cài extension Rojo).
2. Mở terminal ở thư mục đó, chạy:
   ```
   rojo serve
   ```
3. Mở `CardLegends.rbxlx` trong Studio, bấm nút **Rojo → Connect** trong tab Plugins.
4. Sửa file `.luau` trong `src/` là Studio cập nhật ngay.

Bản đồ (làng, đấu trường, NPC) đã có sẵn trong file `.rbxlx`. Nếu bạn sync Rojo vào một place
trống, máy chủ sẽ tự dựng bản đồ khi bấm Play.

## Bật lưu dữ liệu (DataStore)

DataStore chỉ chạy với place đã publish:

1. Trong Studio: **File → Publish to Roblox** (tạo game mới, đặt tên tùy ý).
2. **Home → Game Settings → Security** → bật **Enable Studio Access to API Services** → Save.
3. Bấm Play lại. Băng cảnh báo màu cam biến mất nghĩa là đã lưu được.

Dữ liệu tự lưu mỗi 60 giây, khi rời game và khi server tắt. Nếu Roblox lỗi lúc tải, game vẫn
cho chơi nhưng **không ghi đè** dữ liệu cũ của bạn.

---

## Chơi thế nào

| Ở đâu | Làm gì |
|---|---|
| **Quảng trường** (giữa làng, có cột pha lê xanh) | Nói chuyện với **Trưởng Làng Lam** (bấm **E**): nghe luật, nhận nhiệm vụ, đấu tập |
| **Đấu Trường** (đi theo đường đá có đèn về phía bắc) | Thách đấu **Đấu Sĩ Kha** để nhận vàng + 1 thẻ ngẫu nhiên |
| **Bục A và Bục B** giữa Đấu Trường | Hai người chơi mỗi người đứng một bục → tự vào trận đấu với nhau |
| Nút **📖 Bộ Sưu Tập** (góc phải trên) | Xem thẻ, sửa deck 40–60 lá, mở gói 5 thẻ thẻ bằng vàng |

Nhiệm vụ đầu tiên: thắng 1 trận ở Đấu Trường rồi quay về gặp Trưởng Làng → +200 vàng.

### Luật đấu bài (bản đầy đủ)

- Mỗi bên **8000 LP**, deck **40–60 lá** (mỗi thẻ tối đa 3 bản; thẻ ghi "chỉ 1 bản" thì 1), rút **5 lá** khi bắt đầu.
- Mỗi lượt: **Rút bài → Chuẩn bị → Pha Chính 1 → Pha Chiến Đấu → Pha Chính 2 → Kết thúc**. Cuối lượt giữ tối đa 6 lá trên tay.
- Sân mỗi bên: **5 ô quái vật**, **5 ô Phép/Bẫy**, chồng **Deck** và **Mộ** (bấm nút 💀 Mộ để xem).
- Mỗi lượt được **triệu hồi 1 quái vật ở thế Công**, hoặc **úp 1 quái vật mặt xuống ở thế Thủ**.
  - Cấp 1–4: triệu hồi ngay. Cấp **5–6 hiến tế 1** quái vật của mình. Cấp **7 trở lên hiến tế 2**.
  - Quái vật úp: đối thủ không biết là lá gì. Từ lượt sau có thể **lật ngửa** sang thế Công. Bị tấn công thì
    nó tự lật lên. Lá có hiệu ứng **LẬT** (Bù Nhìn Canh Ruộng) kích hoạt khi bị lật.
  - Mỗi quái vật đổi thế 1 lần mỗi lượt, không đổi ở lượt vừa lên sân.
- **Phép** dùng ngay từ tay. **Phép Duy trì** (Tiếng Trống Trận) nằm lại trên sân. **Trang bị** gắn vào quái vật của mình.
- **Bẫy** phải úp trước, từ lượt sau **tự bật** khi đúng điều kiện: khi đối thủ tấn công (Lưới Gai, Lưới Thép,
  Gương Hồ, Núi Lửa) hoặc khi đối thủ triệu hồi quái vật mạnh (Hố Chông Tre). Mỗi đòn tấn công bật tối đa 1 bẫy.
- Đánh nhau:
  - Công đánh Công: bên ATK thấp hơn bị tiêu diệt, chủ của nó mất phần chênh lệch. Bằng nhau thì cả hai bị tiêu diệt.
  - Công đánh Thủ: ATK lớn hơn DEF thì quái thủ bị tiêu diệt (không ai mất LP, trừ khi kẻ tấn công có **Xuyên giáp**);
    ATK nhỏ hơn thì người tấn công mất phần chênh lệch.
  - Đối thủ không còn quái vật: tấn công trực tiếp vào LP. Quái vật **Đánh thẳng** thì đánh vào LP lúc nào cũng được.
    Quái vật **Song kích** tấn công 2 lần mỗi lượt.
- Người đi trước **không được tấn công ở lượt đầu tiên**. Mỗi lượt có **120 giây**.
- Thắng khi LP đối thủ về 0, hoặc đối thủ phải rút bài mà deck đã hết.

Người chơi cũ (deck 20 lá) khi vào game sẽ được bù đủ thẻ của bộ khởi đầu mới và nhận deck 40 lá; không mất thẻ nào.

### 45 thẻ bài

C001–C010 có model 3D riêng. C011–C045 tạm dùng lại model của một thẻ gốc (`Base` trong `CardData.luau`) và
được nhuộm màu riêng (`Tint`). Muốn thêm model riêng cho thẻ nào, đặt model tên đúng mã thẻ (ví dụ `C032`) vào
`ReplicatedStorage.CardLegendsModels` là game tự dùng.

| Mã | Tên | Loại | Độ hiếm | Hệ | Cấp | ATK / DEF | Hiệu ứng |
|---|---|---|---|---|---|---|---|
| C001 | Tiểu Hỏa Linh | Quái vật | Phổ biến | Hỏa | 2 | 1200 / 600 | Đốm lửa tinh nghịch sinh ra từ mảnh Tinh Thạch Hỏa vỡ vụn. |
| C002 | Rùa Đá Rêu | Quái vật | Phổ biến | Thổ | 3 | 500 / 1800 | Mai đá phủ rêu trăm năm. Hợp để đứng thế Thủ chặn đòn. |
| C003 | Sói Gió Lốc | Quái vật | Hiếm | Phong | 4 | 1600 / 1000 | Chạy nhanh hơn cả tiếng hú của chính nó. |
| C004 | Thủy Linh Sứ | Quái vật | Hiếm | Thủy | 4 | 1400 / 1400 | Khi được triệu hồi: bạn hồi 500 LP. |
| C005 | Hiệp Sĩ Bình Minh | Quái vật | Sử thi | Quang | 4 | 1800 / 1200 | Thanh kiếm của anh sáng lên mỗi khi mặt trời mọc. |
| C006 | Long Vương Hắc Diệm | Quái vật | Huyền thoại | Ám | 6 | 2600 / 2000 | Cần hiến tế 1. Khi tiêu diệt quái vật đối thủ trong chiến đấu: gây 500 sát thương cho đối thủ. |
| C007 | Mảnh Tinh Thạch | Phép | Hiếm | Vô hệ | — | — | Rút 2 lá bài. |
| C008 | Lôi Phạt | Phép | Sử thi | Quang | — | — | Chọn 1 quái vật của đối thủ có ATK từ 1800 trở xuống: tiêu diệt nó. |
| C009 | Lưới Gai | Bẫy | Phổ biến | Thổ | — | — | Úp xuống sân. Từ lượt sau, khi đối thủ tấn công: tự bật lên, chặn đòn đó và kết thúc Pha Chiến Đấu của đối thủ. |
| C010 | Kiếm Tinh Thạch | Trang bị | Hiếm | Vô hệ | — | — | Chọn 1 quái vật của bạn: nó được +700 ATK cho đến khi rời sân. |
| C011 | Chim Lửa Non | Quái vật | Phổ biến | Hỏa | 3 | 1300 / 700 | Lông vũ vẫn còn tàn than đỏ, bay tới đâu cỏ cháy tới đó. |
| C012 | Pháp Sư Tro Tàn | Quái vật | Hiếm | Hỏa | 4 | 1500 / 1200 | Khi được triệu hồi: gây 500 sát thương cho đối thủ. |
| C013 | Sói Băng Bạc | Quái vật | Phổ biến | Thủy | 4 | 1800 / 1000 | Tiếng hú của nó làm mặt hồ đóng băng trong một đêm. |
| C014 | Rùa Thép Trấn Thành | Quái vật | Phổ biến | Thổ | 4 | 600 / 2100 | Mai thép khắc bùa trấn, đứng yên như núi trước cổng thành. |
| C015 | Bóng Ma Giếng Cổ | Quái vật | Hiếm | Ám | 3 | 1300 / 600 | Đánh thẳng: có thể tấn công trực tiếp vào LP đối thủ dù đối thủ có quái vật. |
| C016 | Bù Nhìn Canh Ruộng | Quái vật | Hiếm | Thổ | 2 | 400 / 1600 | LẬT: khi lá này được lật ngửa, tiêu diệt quái vật có ATK cao nhất của đối thủ. |
| C017 | Thợ Rèn Bánh Răng | Quái vật | Hiếm | Vô hệ | 4 | 1400 / 1400 | Khi được triệu hồi: tiêu diệt 1 lá Phép/Bẫy trên sân đối thủ. |
| C018 | Đom Đóm Báo Mộng | Quái vật | Phổ biến | Quang | 1 | 300 / 300 | Khi bị tiêu diệt trong chiến đấu: bạn rút 1 lá. |
| C019 | Võ Sĩ Đầu Trâu | Quái vật | Phổ biến | Thổ | 4 | 1900 / 600 | Lao lên trước, nghĩ sau. |
| C020 | Mèo Đen Đêm Rằm | Quái vật | Phổ biến | Ám | 2 | 800 / 500 | Khi bị tiêu diệt trong chiến đấu: gây 600 sát thương cho đối thủ. |
| C021 | Lính Máy Song Kích | Quái vật | Hiếm | Vô hệ | 3 | 1000 / 1000 | Song kích: có thể tấn công 2 lần mỗi Pha Chiến Đấu. |
| C022 | Thầy Lang Núi | Quái vật | Hiếm | Thổ | 4 | 1200 / 1800 | Khi được triệu hồi: lấy quái vật có ATK cao nhất trong Mộ của bạn lên tay. |
| C023 | Ninja Bóng Tre | Quái vật | Sử thi | Phong | 4 | 1600 / 900 | Đánh thẳng: có thể tấn công trực tiếp vào LP đối thủ dù đối thủ có quái vật. |
| C024 | Kiếm Khách Lang Thang | Quái vật | Hiếm | Phong | 4 | 1700 / 1200 | Xuyên giáp: đánh quái vật thế Thủ có DEF thấp hơn ATK của lá này thì đối thủ vẫn mất phần chênh lệch. |
| C025 | Nai Rừng Phát Sáng | Quái vật | Hiếm | Quang | 3 | 1100 / 1300 | Khi được triệu hồi: bạn rút 1 lá. |
| C026 | Kỳ Lân Lửa | Quái vật | Sử thi | Hỏa | 5 | 2300 / 1500 | Cần hiến tế 1. Khi được triệu hồi: gây 500 sát thương cho đối thủ. |
| C027 | Tướng Quân Giáp Vàng | Quái vật | Sử thi | Quang | 6 | 2400 / 2000 | Cần hiến tế 1. Xuyên giáp. |
| C028 | Cá Sấu Đầm Lầy | Quái vật | Sử thi | Thủy | 5 | 2100 / 1800 | Cần hiến tế 1. Khi được triệu hồi: tiêu diệt quái vật mạnh nhất của đối thủ có ATK từ 1500 trở xuống. |
| C029 | Phù Thủy Rừng Già | Quái vật | Sử thi | Phong | 6 | 2200 / 2100 | Cần hiến tế 1. Khi được triệu hồi: bạn rút 1 lá. |
| C030 | Người Khổng Lồ Đá | Quái vật | Hiếm | Thổ | 6 | 2500 / 1200 | Cần hiến tế 1. Được tạc từ cả một quả đồi. |
| C031 | Quạ Thần Bóng Tối | Quái vật | Sử thi | Ám | 5 | 2000 / 1000 | Cần hiến tế 1. Khi bị tiêu diệt trong chiến đấu: gây 800 sát thương cho đối thủ. |
| C032 | Thanh Long Biển Sâu | Quái vật | Huyền thoại | Thủy | 8 | 2900 / 2800 | Cần hiến tế 2. Khi được triệu hồi: tiêu diệt quái vật có ATK cao nhất của đối thủ. |
| C033 | Đại Thụ Cổ Thần | Quái vật | Huyền thoại | Phong | 7 | 2600 / 3000 | Cần hiến tế 2. Khi được triệu hồi: bạn hồi 2000 LP. |
| C034 | Thánh Long Bình Minh | Quái vật | Huyền thoại | Quang | 8 | 3000 / 2500 | Cần hiến tế 2. Khi được triệu hồi: tiêu diệt toàn bộ Phép/Bẫy trên sân đối thủ. |
| C035 | Mưa Sao Băng | Phép | Phổ biến | Hỏa | — | — | Gây 800 sát thương cho đối thủ. |
| C036 | Suối Hồi Sinh | Phép | Phổ biến | Thủy | — | — | Bạn hồi 1500 LP. |
| C037 | Đại Hồng Thủy | Phép | Huyền thoại | Thủy | — | — | Tiêu diệt toàn bộ quái vật trên sân (cả hai bên). Chỉ được 1 bản trong deck. |
| C038 | Gió Lốc Quét Sân | Phép | Hiếm | Phong | — | — | Chọn 1 lá Phép/Bẫy trên sân đối thủ: tiêu diệt nó. |
| C039 | Gọi Hồn Anh Linh | Phép | Sử thi | Ám | — | — | Triệu hồi đặc biệt quái vật có ATK cao nhất trong Mộ của bạn ở thế Công. Chỉ được 1 bản trong deck. |
| C040 | Tiếng Trống Trận | Phép (Duy trì) | Sử thi | Hỏa | — | — | DUY TRÌ: nằm lại trên sân. Mọi quái vật thế ngửa của bạn +300 ATK. |
| C041 | Giáp Linh Quy | Trang bị | Hiếm | Thủy | — | — | Chọn 1 quái vật của bạn: nó được +300 ATK và +800 DEF cho đến khi rời sân. |
| C042 | Hố Chông Tre | Bẫy | Hiếm | Thổ | — | — | Úp xuống sân. Từ lượt sau, khi đối thủ triệu hồi quái vật có ATK từ 1500 trở lên: tự bật, tiêu diệt quái vật đó. |
| C043 | Lưới Thép Phản Kích | Bẫy | Sử thi | Vô hệ | — | — | Úp xuống sân. Từ lượt sau, khi quái vật đối thủ tấn công: tự bật, tiêu diệt quái vật đang tấn công. |
| C044 | Gương Hồ Hoàn Trả | Bẫy | Sử thi | Thủy | — | — | Úp xuống sân. Từ lượt sau, khi quái vật đối thủ tấn công: tự bật, chặn đòn đó và gây cho đối thủ sát thương bằng một nửa ATK của nó. |
| C045 | Núi Lửa Phun Trào | Bẫy | Hiếm | Hỏa | — | — | Úp xuống sân. Từ lượt sau, khi quái vật đối thủ tấn công: tự bật, gây 1000 sát thương cho đối thủ (đòn tấn công vẫn tiếp tục). |

---

## Cấu trúc thư mục

```
roblox/CardLegends/
├── default.project.json      Cấu hình Rojo
├── CardLegends.rbxlx         File place mở thẳng trong Studio (đã có sẵn bản đồ)
├── src/
│   ├── shared/   → ReplicatedStorage.CardLegends
│   │   ├── CardData.luau     45 thẻ bài (đủ thuộc tính GDD 6.4)
│   │   ├── Config.luau       MỌI con số gameplay: LP, deck, thưởng, giá gói, deck máy…
│   │   └── DuelEngine.luau   Luật đấu bài, thuần logic, chỉ máy chủ gọi apply()
│   ├── server/   → ServerScriptService.CardLegends
│   │   ├── Main.server.luau  Khởi động: RemoteEvent, NPC, bục PvP
│   │   ├── DataService.luau  DataStore: retry, autosave, lưu khi rời/tắt server
│   │   ├── DuelService.luau  Quản lý trận, kiểm tra dữ liệu client, hết giờ, trao thưởng
│   │   ├── DuelAI.luau       Đối thủ máy (đi qua đúng luật như người thật)
│   │   └── WorldBuilder.luau Dựng làng, đấu trường, NPC, lâu đài, đảo bay, ánh sáng, Terrain
│   └── client/   → StarterPlayer.StarterPlayerScripts.CardLegends
│       ├── Ambient.luau      Tinh thể xoay, linh thú và chim bay (chỉ hiển thị)
│       ├── Main.client.luau  Nối giao diện với RemoteEvent
│       ├── DuelScreen.luau   Màn hình đấu bài
│       ├── Collection.luau   Bộ sưu tập, sửa deck, mở gói
│       ├── Hud.luau          Hồ sơ, thông báo, hộp thoại NPC, cách chơi
│       ├── CardView.luau     Vẽ lá bài
│       └── UI.luau           Tiện ích giao diện (co giãn cho PC và điện thoại)
├── tests/duel.spec.luau      46 bài kiểm thử luật đấu (chạy bằng Lune)
├── tools/build.luau          Tạo lại CardLegends.rbxlx (bản đồ khối dự phòng)
└── tools/sync-code.luau      Chép code mới vào một file .rbxlx có sẵn, giữ nguyên bản đồ và model
```

### Máy chủ quyết định mọi thứ

- Client chỉ gửi **ý định** ("triệu hồi lá số 12 ở thế Công"). Máy chủ kiểm tra kiểu dữ liệu,
  chặn spam, rồi `DuelEngine.apply` kiểm tra luật. Sai luật thì bị từ chối kèm lý do.
- Client chỉ nhận **bản nhìn** của mình: không thấy bài trên tay đối thủ, không thấy bẫy úp.
- Vàng, kinh nghiệm, thẻ, deck đều chỉ đổi trên máy chủ (`DataService`).

## Model trang trí (Creator Store)

Bản đồ đẹp nằm **trong file place**, không nằm trong code: Rojo chỉ đồng bộ script.

- `ServerStorage.CardLegendsAssets`: thư viện model mẫu (nhà, cây Yasu's Stylized Tree Pack,
  đá rêu, đèn, ghế, lâu đài, NPC pháp sư và hiệp sĩ). Mọi script lạ trong model đã bị xoá.
- `tools/studio/DressWorld.luau`: dán vào Command Bar của Studio (chế độ Edit) để đặt lại
  toàn bộ nhà, cây, đá, đèn, núi, ánh sáng. Chạy lại bao nhiêu lần cũng được.
- `tools/studio/SwapNPCs.luau`: thay NPC khối bằng nhân vật mặc đồ thật.

Sau khi chỉnh trong Studio nhớ **Ctrl+S** để lưu `CardLegends.rbxlx`. Nếu chỉ sync Rojo vào
place trống, máy chủ vẫn tự dựng bản đồ khối cũ (bản dự phòng).

## Dành cho người sửa code

Cài [Lune](https://github.com/lune-org/lune) và [Rojo](https://rojo.space), rồi trong thư mục
`roblox/CardLegends`:

```
lune run tests/duel.spec.luau                       # chạy kiểm thử luật
rojo build default.project.json -o build/code.rbxlx # gói code
lune run tools/sync-code.luau                        # chép code mới vào CardLegends.rbxlx, giữ bản đồ
lune run tools/sync-code.luau "C:/đường/dẫn/place.rbxlx"   # hoặc vào file place của bạn
lune run tools/build.luau                           # dựng bản đồ khối dự phòng (không có model Store)
```

Chỉnh cân bằng: sửa `src/shared/Config.luau` (LP, thưởng, giá gói, deck của máy) và
`src/shared/CardData.luau` (chỉ số thẻ). Thêm ảnh cho thẻ: điền `ArtworkId = "rbxassetid://..."`.

## Bước tiếp theo (theo lộ trình GDD)

- Alpha 0.2: nhiều deck, trang Shop, hiệu ứng mở gói đẹp hơn, ảnh minh họa cho thẻ.
- Đã xong: deck 40 lá, 45 thẻ, úp/lật, hiến tế 2, bẫy theo điều kiện.
- Tiếp theo: model 3D riêng cho C011–C045, cho người chơi tự chọn bật bẫy, thêm Fusion, vùng Darkwood Forest.
