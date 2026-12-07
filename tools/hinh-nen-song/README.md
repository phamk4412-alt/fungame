# Hình nền sống từ ảnh bể cá

Biến một tấm ảnh bể cá thành hình nền động cho Lively Wallpaper: cá được tách ra khỏi ảnh và bơi qua lại (đuôi vẫy, quay đầu), thác chảy, mặt nước gợn, ánh sáng lung linh, bọt khí nổi lên.

Ảnh gốc không nằm trong repo (ảnh riêng của người dùng). Tọa độ cá và thác trong `build_mask.py` viết cho ảnh 1672x941 đó; ảnh khác thì sửa danh sách `FISH` và `falls`.

```
pip install opencv-python-headless numpy pillow
python3 build_mask.py anh.png out      # tách cá, vá chỗ trống, tạo mặt nạ
python3 pack.py out                    # ra out/BeCa-HinhNenSong-Lively.zip
```

Cài vào Lively: kéo file zip vào cửa sổ Lively (hoặc nút + > chọn file). Đây là hình nền kiểu web nên chạy được cả bản Lively trên Microsoft Store. Mở `out/goi/index.html` bằng trình duyệt để xem thử.
