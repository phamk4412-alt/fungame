# Bể Cá Mơ Ước (Godot 4.7)

Game xây bể cá 3D: thả cá, trồng cây thủy sinh, đặt đá, lũa, lâu đài, rương báu,
đổi khung cảnh ngày/hoàng hôn/đêm... rồi dùng chính bể cá đó làm **hình nền động**
cho Windows, cá vẫn bơi trên màn hình nền.

Mọi thứ đều dựng bằng code và shader (không cần file mô hình ngoài).

## Mở game

1. Mở Godot 4.7 → **Import** → chọn file `project.godot` trong thư mục này → **Import & Edit**.
2. Bấm **F5** (hoặc nút ▶ góc phải trên) để chơi.

## Cách chơi

| Thao tác | Tác dụng |
|---|---|
| Thẻ **Cá** | Bấm thẻ để thả cá (cá Neon, Bảy Màu thả cả đàn). Bấm vào bể để thả thêm loài đang chọn |
| Thẻ **Cây thủy sinh / Đá & Lũa / Trang trí** | Chọn món rồi bấm lên nền cát để đặt |
| Thẻ **Khung cảnh** | Mẫu bể dựng sẵn (Rồng & Thác Nước, Thủy Sinh Tự Nhiên, bấm 2 lần) và ánh sáng: LED Xanh Đêm, các kiểu Thủy Sinh, Ngày Nhiệt Đới, Hoàng Hôn, Đêm Huyền Ảo, Hồ Ngọc Bích, Vực Sâu Phát Quang |
| Thẻ **Cho ăn** | Bấm vào bể để rắc thức ăn, cá bơi tới đớp |
| Thẻ **Dọn bớt** / Shift + bấm | Vớt cá hoặc dọn đồ |
| Chuột phải kéo | Xoay góc nhìn |
| Lăn chuột | Phóng to / thu nhỏ |
| R | Xoay món đồ gần chuột |
| F | Rắc thức ăn |
| P / Esc | Bật / tắt xem thử chế độ hình nền |
| K | Chụp ảnh bể (lưu vào thư mục Pictures) |
| L | Tạo gói hình nền Lively |
| H | Ẩn / hiện giao diện |
| F11 | Toàn màn hình |

Bể mặc định là bể phong cảnh LED xanh: núi đá đen có thác nước chảy, bonsai, thành cổ Nhật 4 tầng, cổng torii, đèn đá, tượng rồng quấn cột mắt phát sáng và tàu đắm; tủ đá marble viền LED có chữ neon. Mọi thứ dựng bằng code, không cần file model.

Bể cá tự lưu ở `%APPDATA%\Godot\app_userdata\BeCaMoUoc\be_ca.json`.

## Đặt làm hình nền động (Lively Wallpaper)

1. Cài **Lively Wallpaper** bản cài đặt từ GitHub:
   <https://github.com/rocksdanister/lively/releases> (file `lively_setup_x86_full_*.exe`).
   Bản trên Microsoft Store **không** chạy được hình nền dạng ứng dụng.
2. Trong game bấm nút **Tạo gói hình nền** (góc phải trên).
   Game tạo file `BeCa-HinhNen-Lively.zip` ngoài Desktop và mở thư mục chứa nó.
3. Kéo thả file zip đó vào cửa sổ Lively → bấm vào hình "Bể Cá Mơ Ước" để đặt làm hình nền.

Hình nền tự nạp lại bể mỗi khi bạn sửa bể trong game (3 giây kiểm tra một lần),
nên không cần tạo lại gói khi đổi cá hay đồ trang trí.
Ở chế độ hình nền game chạy 30 FPS cho nhẹ máy; bấm chuột lên màn hình nền để rắc thức ăn
(nếu Lively đang bật chuyển chuột cho hình nền).

### Nếu muốn xuất ra file .exe riêng

Godot → **Project → Export** → (lần đầu bấm *Manage Export Templates → Download and Install*)
→ chọn **Windows Desktop** → **Export Project** → lưu ở `build/BeCa.exe`.
Chạy `BeCa.exe`, bấm **Tạo gói hình nền** là gói chỉ chứa file exe này.

Chạy tay chế độ hình nền: `BeCa.exe -- --hinh-nen`
(hoặc `Godot.exe --path <thư mục này> -- --hinh-nen`).

## Cấu trúc

- `scripts/main.gd`: bể, camera, giao diện, lưu/nạp, chế độ hình nền, đóng gói Lively.
- `scripts/catalog.gd`: dữ liệu 10 loài cá, 15 món trang trí, 5 khung cảnh (chỉnh số ở đây).
- `scripts/fish.gd`: con cá tự bơi, đi theo đàn, ăn mồi.
- `scripts/fish_mesh.gd`: dựng hình cá 3D từ thông số.
- `scripts/decor.gd`: dựng cây, đá, lâu đài, rương báu, thợ lặn, nấm phát sáng...
- `shaders/`: nước, cát có vân sáng (caustics), cá uốn lượn, cây đung đưa, tia sáng.
