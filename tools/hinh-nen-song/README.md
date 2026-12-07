# Hình nền sống từ ảnh bể cá

Biến một tấm ảnh bể cá thành hình nền động cho Lively Wallpaper: cá được tách ra khỏi ảnh và bơi qua lại (đuôi vẫy, quay đầu), thác chảy, mặt nước gợn, ánh sáng lung linh, bọt khí nổi lên.

Ảnh gốc không nằm trong repo (ảnh riêng của người dùng). Tọa độ cá và thác trong `build_mask.py` viết cho ảnh 1672x941 đó; ảnh khác thì sửa danh sách `FISH` và `falls`.

```
pip install opencv-python-headless numpy pillow
python3 build_mask.py anh.png out      # tách cá, vá chỗ trống, tạo mặt nạ
python3 pack.py out                    # ra out/BeCa-HinhNenSong-Lively.zip
```

Cài vào Lively: kéo file zip vào cửa sổ Lively (hoặc nút + > chọn file). Đây là hình nền kiểu web nên chạy được cả bản Lively trên Microsoft Store. Mở `out/goi/index.html` bằng trình duyệt để xem thử.

## Chơi

Đây là game nuôi cá nhỏ chạy ngay trên hình nền:

- **🍤 Cho ăn** (chế độ mặc định): bấm vào nước để rắc thức ăn. Cá đói bơi tới đớp, mỗi hạt được 2 xu. Cá no tự nhả 1 xu mỗi 20 giây, cá đói thì không.
- Bấm trúng một con cá: nó giật mình bơi vụt đi. Rê chuột lên cá để xem tên và độ no.
- **🥅 Vớt cá**: bấm vào cá để vớt, bán được nửa giá.
- **🛒 Cửa hàng**: mua thêm cá (tối đa 40 con), cá mới bơi vào từ mép bể.
- **✋ Gõ kính**: cả đàn giật mình. **💡 Tắt đèn**: bể tối, chỉ còn đèn LED, cá bơi chậm như ngủ.
- Thanh nút tự ẩn sau 5 giây không động chuột. Xu, đàn cá và đèn được lưu (localStorage).

Trong Lively, để bấm được vào hình nền: Cài đặt > Hình nền > Đầu vào hình nền (Wallpaper input) chọn **Chuột**, rồi bấm vào chỗ trống trên màn hình nền.

Số liệu luật chơi nằm trong `CAT` (tên, giá, tốc độ, số con ban đầu) và `LUAT` ở đầu phần game của `template.html`.
