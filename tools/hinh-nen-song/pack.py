"""Dong goi hinh nen song cho Lively (web wallpaper, Type 1).

Dung: python3 pack.py out_dir   (out_dir do build_mask.py tao ra)
Ra: out_dir/goi/index.html (tu chua anh dang data URI), LivelyInfo.json, va out_dir/BeCa-HinhNenSong-Lively.zip
"""
import base64, json, os, sys, zipfile
from PIL import Image

OUT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
meta = json.load(open(os.path.join(OUT, "fish.json")))


def uri(path, mime):
    return f"data:{mime};base64," + base64.b64encode(open(path, "rb").read()).decode()


data = {
    "w": meta["w"], "h": meta["h"],
    "bg": uri(os.path.join(OUT, "bg.jpg"), "image/jpeg"),
    "mask": uri(os.path.join(OUT, "mask.png"), "image/png"),
    "fish": [dict(f, src=uri(os.path.join(OUT, "ca", f["f"] + ".png"), "image/png")) for f in meta["fish"]],
}
html = open(os.path.join(HERE, "template.html"), encoding="utf-8").read().replace("__DATA__", json.dumps(data))
goi = os.path.join(OUT, "goi")
os.makedirs(goi, exist_ok=True)
open(os.path.join(goi, "index.html"), "w", encoding="utf-8").write(html)
info = {
    "AppVersion": "2.0.0.0", "Title": "Bể Cá Rồng - Hình Nền Sống",
    "Desc": "Cá bơi, thác chảy, bọt khí nổi trên ảnh bể cá rồng.", "Author": "Bể Cá Mơ Ước",
    "License": "", "Contact": "", "Type": 1, "FileName": "index.html", "Preview": "", "Thumbnail": "thumbnail.jpg",
    "Arguments": "", "IsAbsolutePath": False,
}
json.dump(info, open(os.path.join(goi, "LivelyInfo.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
im = Image.open(os.path.join(OUT, "bg.jpg")).convert("RGB")
im.thumbnail((480, 270))
im.save(os.path.join(goi, "thumbnail.jpg"), quality=88)
zp = os.path.join(OUT, "BeCa-HinhNenSong-Lively.zip")
with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
    for n in ("index.html", "LivelyInfo.json", "thumbnail.jpg"):
        z.write(os.path.join(goi, n), n)
print(zp, os.path.getsize(zp))
