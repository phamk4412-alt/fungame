# Ma váy đỏ (đêm 1)

Mô hình gốc: bản Rodin toàn thân không có texture ("base (4).obj"). Ba script chạy bằng bpy 5.3 (`pip install bpy`), theo thứ tự:

1. `paintit.py` — tô màu đỉnh: váy đỏ (tối ở nếp gấp và gấu), tay trắng xám, tóc đen.
2. `split.py` — tách hai cánh tay khỏi thân váy (object `tay` / `than`).
3. `rig.py` — giảm lưới, dựng bộ xương `xuong` và 4 chuyển động `dung_tho`, `buoc_le`, `co_giat`, `lao_toi`, xuất GLB.

Đường dẫn trong script trỏ vào `/tmp/...` lúc làm; sửa lại cho máy của bạn. Nén cho game:

```
npx gltfpack -i ma-vay-do-xuong.glb -o public/cadem/models/ma-do.glb -cc -kn
```

Game nạp file này qua `public/cadem/reddress.js` (không dùng rig.js vì không bám khớp Actor).
