"""Tach ca khoi anh be ca, va lai cho trong, tao mat na thac/nuoc.

Dung: python3 build_mask.py anh.png out_dir
Ra: out_dir/bg.jpg, out_dir/mask.png, out_dir/ca/*.png, out_dir/fish.json
Toa do ca/thac viet cho anh 1672x941 cua nguoi dung (anh khong luu trong repo).
"""
import json, os, sys
import cv2
import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
im = cv2.imread(SRC)
H, W = im.shape[:2]
os.makedirs(os.path.join(OUT, "ca"), exist_ok=True)

# (x0, y0, x1, y1, huong dau, cach tach)
FISH = [
    (805, 530, 1005, 645, "L", "grab"),   # koi
    (1362, 288, 1452, 362, "L", "color"), # than tien vang
    (806, 336, 862, 388, "R", "color"),   # than tien nho
    (1158, 334, 1226, 396, "L", "color"), # than tien soc
    (852, 405, 924, 448, "L", "grab"),    # ca vang
    (862, 485, 924, 522, "R", "grab"),
    (370, 482, 424, 520, "R", "grab"),
    (1078, 460, 1140, 500, "L", "grab"),  # ca vang chanh
    (1306, 346, 1366, 382, "L", "grab"),
]


def largest(m):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n <= 1:
        return m
    k = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])
    return np.where(lab == k, 255, 0).astype(np.uint8)


def grab(x0, y0, x1, y1, seed=0):
    cv2.setRNGSeed(seed)
    m = np.zeros((H, W), np.uint8)
    bg = np.zeros((1, 65)); fg = np.zeros((1, 65))
    cv2.grabCut(im, m, (x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4), bg, fg, 8, cv2.GC_INIT_WITH_RECT)
    m = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
    return cv2.morphologyEx(largest(m), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))


def color(x0, y0, x1, y1):
    c = im[y0:y1, x0:x1].astype(np.int32)
    b, g, r = c[..., 0], c[..., 1], c[..., 2]
    m = ((r > 105) | ((b + g + r) < 75)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    h, w = m.shape
    ff = m.copy(); fm = np.zeros((h + 2, w + 2), np.uint8)
    edge = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)] + [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    for px, py in edge:
        if ff[py, px] == 0:
            cv2.floodFill(ff, fm, (px, py), 128)
    m = largest(np.where(ff == 128, 0, 255).astype(np.uint8))
    full = np.zeros((H, W), np.uint8); full[y0:y1, x0:x1] = m
    return full


union = np.zeros((H, W), np.uint8)
meta = []
for i, (x0, y0, x1, y1, face, how) in enumerate(FISH):
    m = grab(x0, y0, x1, y1) if how == "grab" else color(x0, y0, x1, y1)
    seed = 1
    while how == "grab" and (m > 0).sum() < (x1 - x0) * (y1 - y0) * 0.2 and seed < 8:
        m = grab(x0, y0, x1, y1, seed)
        seed += 1
    union |= m
    ys, xs = np.where(m > 0)
    a0, a1, b0, b1 = xs.min() - 1, xs.max() + 2, ys.min() - 1, ys.max() + 2
    alpha = cv2.GaussianBlur(cv2.erode(m, np.ones((2, 2), np.uint8)).astype(np.float32), (3, 3), 0)
    rgba = np.dstack([im, alpha.astype(np.uint8)])[b0:b1, a0:a1]
    cv2.imwrite(os.path.join(OUT, "ca", f"ca{i}.png"), rgba)
    meta.append({"f": f"ca{i}", "w": int(a1 - a0), "h": int(b1 - b0), "face": face, "x": int(a0), "y": int(b0)})

# va cho ca cu: inpaint + chuyen chi tiet da tu vung ben canh cho con koi
dil = cv2.dilate(union, np.ones((9, 9), np.uint8))
bg = cv2.inpaint(im, dil, 7, cv2.INPAINT_TELEA).astype(np.float32)
src = im.astype(np.float32)
koi = cv2.dilate(grab(*FISH[0][:4]), np.ones((9, 9), np.uint8))
ys, xs = np.where(koi > 0)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
dx, dy = 560, 10
donor = src[y0 + dy:y1 + dy, x0 + dx:x1 + dx]
detail = donor - cv2.GaussianBlur(donor, (0, 0), 4)
reg = bg[y0:y1, x0:x1]
a = cv2.GaussianBlur((koi[y0:y1, x0:x1] > 0).astype(np.float32), (0, 0), 3)[..., None]
bg[y0:y1, x0:x1] = reg * (1 - a) + (cv2.GaussianBlur(reg, (0, 0), 2) + detail) * a
cv2.imwrite(os.path.join(OUT, "bg.jpg"), np.clip(bg, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 93])

# mat na: R = thac nuoc, G = long be, B = mat nuoc
mask = np.zeros((H, W, 3), np.float32)
falls = [(373, 255, 442, 360), (395, 360, 515, 532), (478, 505, 602, 548), (545, 540, 636, 605), (298, 255, 328, 318)]
f = src.mean(axis=2)
whiteish = ((f > 115) & (src[..., 0] > src[..., 2])).astype(np.float32)
for x0, y0, x1, y1 in falls:
    mask[y0:y1, x0:x1, 2] = np.maximum(mask[y0:y1, x0:x1, 2], whiteish[y0:y1, x0:x1])
mask[..., 2] = cv2.GaussianBlur(cv2.dilate(mask[..., 2], np.ones((7, 7), np.uint8)), (0, 0), 3.0)
mask[228:652, 166:1648, 1] = 1.0
mask[..., 1] = cv2.GaussianBlur(mask[..., 1], (0, 0), 6)
mask[205:262, 170:1645, 0] = 1.0
mask[..., 0] = cv2.GaussianBlur(mask[..., 0], (0, 0), 6)
# cv2 ghi BGR: kenh 2 -> R (thac), 1 -> G (long be), 0 -> B (mat nuoc)
cv2.imwrite(os.path.join(OUT, "mask.png"), np.clip(mask * 255, 0, 255).astype(np.uint8))
json.dump({"w": W, "h": H, "fish": meta}, open(os.path.join(OUT, "fish.json"), "w"), indent=1)
print("ok", len(meta), "ca")
