# Card Legends — Bản chơi thử Alpha 0.1 (Roblox)

Game nhập vai thu thập thẻ bài trên Roblox, viết bằng Luau, cấu trúc Rojo.
Bản này làm đúng phạm vi mục 12 của bản thiết kế: **một làng, một NPC hướng dẫn, một đấu
trường, 10 thẻ bài, deck 20 lá, đấu bài 1v1 theo lượt (máy chủ quyết định mọi thứ), phần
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
| Nút **📖 Bộ Sưu Tập** (góc phải trên) | Xem thẻ, sửa deck 20 lá, mở gói thẻ bằng vàng |

Nhiệm vụ đầu tiên: thắng 1 trận ở Đấu Trường rồi quay về gặp Trưởng Làng → +200 vàng.

### Luật đấu bài (bản rút gọn)

- Mỗi bên **8000 LP**, deck **20 lá**, rút **5 lá** khi bắt đầu.
- Mỗi lượt: **Rút bài → Chuẩn bị → Pha Chính 1 → Pha Chiến Đấu → Pha Chính 2 → Kết thúc**.
- Mỗi lượt được **triệu hồi 1 quái vật**, ở **thế Công** hoặc **thế Thủ**.
  Quái vật **cấp 5 trở lên** phải **hiến tế** 1 quái vật của mình trên sân.
- Thẻ **Phép** và **Trang bị** dùng ngay từ tay. Thẻ **Bẫy** phải úp xuống trước; từ lượt sau
  nó **tự bật** khi đối thủ tấn công.
- Đánh nhau:
  - Công đánh Công: bên ATK thấp hơn bị tiêu diệt, chủ của nó mất phần chênh lệch. Bằng nhau thì cả hai bị tiêu diệt.
  - Công đánh Thủ: ATK lớn hơn DEF thì quái thủ bị tiêu diệt (không ai mất LP); ATK nhỏ hơn thì người tấn công mất phần chênh lệch.
  - Đối thủ không còn quái vật: tấn công trực tiếp vào LP.
- Người đi trước **không được tấn công ở lượt đầu tiên**. Mỗi lượt có **90 giây**.
- Thắng khi LP đối thủ về 0, hoặc đối thủ phải rút bài mà deck đã hết.

### 10 thẻ bài

| Mã | Tên | Loại | Độ hiếm | Hệ | Cấp | ATK / DEF | Hiệu ứng |
|---|---|---|---|---|---|---|---|
| C001 | Tiểu Hỏa Linh | Quái vật | Phổ biến | Hỏa | 2 | 1200 / 600 | — |
| C002 | Rùa Đá Rêu | Quái vật | Phổ biến | Thổ | 3 | 500 / 1800 | — |
| C003 | Sói Gió Lốc | Quái vật | Hiếm | Phong | 4 | 1600 / 1000 | — |
| C004 | Thủy Linh Sứ | Quái vật | Hiếm | Thủy | 4 | 1400 / 1400 | Khi triệu hồi: hồi 500 LP |
| C005 | Hiệp Sĩ Bình Minh | Quái vật | Sử thi | Quang | 4 | 1800 / 1200 | — |
| C006 | Long Vương Hắc Diệm | Quái vật | Huyền thoại | Ám | 6 | 2600 / 2000 | Cần hiến tế 1. Tiêu diệt quái vật trong chiến đấu: +500 sát thương |
| C007 | Mảnh Tinh Thạch | Phép | Hiếm | Vô hệ | — | — | Rút 2 lá |
| C008 | Lôi Phạt | Phép | Sử thi | Quang | — | — | Tiêu diệt 1 quái vật đối thủ có ATK ≤ 1800 |
| C009 | Lưới Gai | Bẫy | Phổ biến | Thổ | — | — | Chặn 1 đòn tấn công và kết thúc Pha Chiến Đấu của đối thủ |
| C010 | Kiếm Tinh Thạch | Trang bị | Hiếm | Vô hệ | — | — | +700 ATK cho 1 quái vật của bạn |

---

## Cấu trúc thư mục

```
roblox/CardLegends/
├── default.project.json      Cấu hình Rojo
├── CardLegends.rbxlx         File place mở thẳng trong Studio (đã có sẵn bản đồ)
├── src/
│   ├── shared/   → ReplicatedStorage.CardLegends
│   │   ├── CardData.luau     10 thẻ bài (đủ thuộc tính GDD 6.4)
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
├── tests/duel.spec.luau      26 bài kiểm thử luật đấu (chạy bằng Lune)
└── tools/build.luau          Tạo lại CardLegends.rbxlx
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
lune run tools/build.luau                           # dựng bản đồ khối dự phòng (không có model Store)
```

Chỉnh cân bằng: sửa `src/shared/Config.luau` (LP, thưởng, giá gói, deck của máy) và
`src/shared/CardData.luau` (chỉ số thẻ). Thêm ảnh cho thẻ: điền `ArtworkId = "rbxassetid://..."`.

## Bước tiếp theo (theo lộ trình GDD)

- Alpha 0.2: nhiều deck, trang Shop, hiệu ứng mở gói đẹp hơn, ảnh minh họa cho thẻ.
- Sau khi vòng đấu ổn định: deck 40 lá, thêm Fusion, vùng Darkwood Forest.
