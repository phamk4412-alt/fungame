"""Dựng nhân vật P.D.Khénh (chỉ huy, 1m78, 21 tuổi) bằng Blender, không cần giao diện.
Dựa trên bộ dựng người của Đèn Khuya (tools/cadem-blender), thêm: tóc anime, kính gọng chữ nhật,
áo choàng đen lót đỏ, cổ áo đứng viền đỏ, đai lưng + khóa đồng, dây đùi + túi chiến thuật,
dây trang trí vàng, cầu vai, găng tay, giày chiến đấu cổ cao, viền đỏ dọc quần.
    python -m venv v && v/bin/pip install bpy numpy
    v/bin/python tools/khenh-blender/khenh.py --out OUT_DIR --preview PREVIEW_DIR [--blend BLEND_DIR]"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'cadem-blender'))
import numpy as np
import bpy
from mathutils import Vector
import chars, extras, paint, build
from geo import tube, catmull, smooth, interp, noise3
from body import Part, PART, norm_w

BLACK = (0.035, 0.034, 0.038)
RED = (0.62, 0.05, 0.05)

chars.CHARS['khenh'] = dict(
    h=1.78, sleeve=1.0, outfit='military', hair='anime', glasses=False, gear=True,
    skin=(0.93, 0.80, 0.70), hairCol=(0.025, 0.024, 0.03), shirt=BLACK, inner=(0.06, 0.06, 0.065),
    pantsCol=(0.04, 0.04, 0.045), shoe=(0.025, 0.025, 0.027), iris=(0.22, 0.14, 0.09), thin=0.95, wide=1.02,
    head=0.97, tex=2048, face=dict(brow=0.9, jaw=1.25, nose=0.95, cheek=0.7, chin=1.05, lips=0.85, bags=0.0))


# ---------------------------------------------------------------- hình khối
def box(c, ax, ay, az, hx, hy, hz):
    """Hộp có tâm c và 3 trục (đơn vị) ax, ay, az, nửa kích thước hx, hy, hz."""
    V = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                V.append(c + sx * hx * ax + sy * hy * ay + sz * hz * az)
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return np.array(V), F


class Acc:
    """Gom nhiều mảnh lưới thành một Part."""
    def __init__(self):
        self.V, self.F, self.W = [], [], []

    def add(self, v, f, w):
        b = sum(len(x) for x in self.V)
        self.V.append(np.asarray(v, float))
        self.F += [tuple(int(i) + b for i in q) for q in f]
        self.W.append(w if isinstance(w, dict) else {w: 1.0})

    def part(self, name, pid=PART['tag'], subdiv=0):
        V = np.concatenate(self.V)
        names = sorted(set(n for w in self.W for n in w))
        W = {n: np.concatenate([np.full(len(v), w.get(n, 0.0)) for v, w in zip(self.V, self.W)]) for n in names}
        return Part(name, V, self.F, pid, W, subdiv=subdiv, mat='gear')


def head_ellipsoid(J):
    V = J['headV']
    hC = J['hC']
    up = V[V[:, 2] > hC - 0.02]
    c = np.array([0.0, (up[:, 1].max() + up[:, 1].min()) / 2, (up[:, 2].max() + (hC - 0.02)) / 2 - 0.01])
    r = np.array([np.abs(up[:, 0]).max(), (up[:, 1].max() - up[:, 1].min()) / 2, (up[:, 2].max() - c[2])])
    return c, r


def push_out(P, c, r, m):
    """Đẩy các điểm ra ngoài khối elip (c, r*(1+m))."""
    q = (P - c) / (r * (1 + m))
    d = np.linalg.norm(q, axis=1)
    k = np.maximum(1.0, 1.0 / np.maximum(d, 1e-6))
    return c + (q * k[:, None]) * (r * (1 + m))


# ---------------------------------------------------------------- tóc anime
def anime_hair(J, C):
    """Tóc đen rối kiểu anime: lớp ôm sọ + ~90 lọn nhọn dẹt, mái lệch phủ trán và chạm gọng kính."""
    s, hC = J['s'], J['hC']
    c, r = head_ellipsoid(J)
    rng = np.random.default_rng(31)
    out = [extras.cap_shell(J, C, 0.012, lambda x, y, z, s: smooth(0.0, 0.012 * s, z - extras.hairline(x, y, s)), clump=0.005)]
    acc = Acc()

    def lock(root_dir, flow, L, w, curl=0.0, lift=0.012, twist=0.0):
        d = root_dir / np.linalg.norm(root_dir)
        root = c + d * r * 0.97
        n = 7
        pts = [root]
        p = root.copy()
        fl = flow / np.linalg.norm(flow)
        for i in range(1, n):
            t = i / (n - 1)
            dd = fl + np.array([0, 0, -1.0]) * t * 1.1 + d * (lift * 8) * (1 - t) ** 2
            dd /= np.linalg.norm(dd)
            p = p + dd * L / (n - 1)
            pts.append(p.copy())
        P = np.array(pts)
        P = push_out(P, c, r, 0.07 + lift * 2)
        P = catmull(P, 3)
        tt = np.linspace(0, 1, len(P))
        wid = w * (1 - tt ** 1.6) ** 0.9 + 0.0012
        th = wid * 0.45
        side = np.cross(fl, d)
        v, f = tube(P, wid, th, segs=6, caps=(False, True), cap_rings=1, side=side)
        acc.add(v, f, 'head')

    # đỉnh đầu: các lọn hướng ra sau và xuống hai bên, xù lên
    for i in range(46):
        az = rng.uniform(0, 2 * np.pi)
        el = rng.uniform(0.25, 1.25)
        d = np.array([np.cos(az) * np.cos(el), np.sin(az) * np.cos(el), np.sin(el)])
        if d[1] < -0.55 and d[2] < 0.6:
            continue
        out_h = np.array([d[0], d[1], 0.0])
        out_h /= np.linalg.norm(out_h) + 1e-9
        flow = out_h * 0.9 + np.array([0, 0.35, -0.2]) + rng.normal(0, 0.15, 3)
        lock(d, flow, rng.uniform(0.08, 0.12) * s, rng.uniform(0.022, 0.032) * s, lift=rng.uniform(0.004, 0.01))
    # gáy + hai bên tai: lọn ngắn chĩa xuống
    for i in range(26):
        az = rng.uniform(-0.2, np.pi + 0.2)  # nửa sau (y > 0)
        el = rng.uniform(-0.15, 0.35)
        d = np.array([np.cos(az) * np.cos(el), np.sin(az) * np.cos(el), np.sin(el)])
        flow = np.array([d[0] * 0.3, d[1] * 0.4, -1.0]) + rng.normal(0, 0.15, 3)
        lock(d, flow, rng.uniform(0.05, 0.085) * s, rng.uniform(0.014, 0.02) * s, lift=0.006)
    # tóc mai trước tai
    for sx in (-1, 1):
        for j in range(3):
            d = np.array([sx * 0.92, -0.25 - 0.12 * j, 0.15])
            lock(d, np.array([sx * 0.1, -0.15, -1.0]), (0.07 + 0.012 * j) * s, 0.016 * s, lift=0.004)
    # mái: phủ trán, rẽ lệch sang phải nhân vật (-x), chóp lọn chạm trên kính
    for i in range(24):
        a = rng.uniform(-1.0, 1.0)
        d = np.array([np.sin(a) * 0.8, -0.62, 0.72 + rng.uniform(-0.04, 0.1)])
        sweep = -0.35 + 0.5 * a
        flow = np.array([sweep + rng.normal(0, 0.12), -0.45, -1.0])
        lock(d, flow, rng.uniform(0.07, 0.095) * s, rng.uniform(0.02, 0.028) * s, lift=0.006)
    out.append(acc.part('hairlocks', PART['hair']))
    out[-1].mat = 'body'
    out[-1].subdiv = 0
    return out


# ---------------------------------------------------------------- kính chữ nhật
def rect_glasses(J, C):
    s, hC = J['s'], J['hC']
    ex, ez = J['L']['eye']
    ey = J['L']['eyeY'] - 0.014 * s
    fr = Acc()
    lens = Acc()
    a = np.linspace(0, 2 * np.pi, 33)
    W, H, pw = 0.02 * s, 0.0115 * s, 6.0
    for side in (1, -1):
        c = np.array([side * (ex + 0.003 * s), ey, hC + ez - 0.001 * s])
        sx = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / pw)
        sz = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / pw)
        ring = c + np.stack([sx * W, np.abs(sx) * 0.004 * s, sz * H], 1)
        v, f = tube(ring, 0.0013 * s, 0.0016 * s, segs=6, caps=(False, False), side=(0, 1, 0))
        fr.add(v, f, 'head')
        lv = np.vstack([ring[:-1] * 0.985 + c * 0.015, c])
        lens.add(lv, [(i, (i + 1) % 32, 32) for i in range(32)], 'head')
        temple = np.array([c + np.array([side * W, 0.004 * s, 0.006 * s]), np.array([side * 0.079 * s, ey + 0.035 * s, hC + ez + 0.006 * s]),
                           np.array([side * 0.08 * s, 0.03 * s, hC + ez - 0.014 * s])])
        v, f = tube(catmull(temple, 4), 0.0014 * s, 0.0024 * s, segs=6, caps=(True, True), cap_rings=1)
        fr.add(v, f, 'head')
    bridge = np.array([[-(ex - W + 0.003 * s), ey + 0.0005, hC + ez + 0.004 * s], [0, ey - 0.003 * s, hC + ez + 0.006 * s], [ex - W + 0.003 * s, ey + 0.0005, hC + ez + 0.004 * s]])
    v, f = tube(catmull(bridge, 4), 0.0013 * s, 0.0013 * s, segs=6, caps=(False, False))
    fr.add(v, f, 'head')
    p1 = fr.part('metal_frame')
    p2 = lens.part('lens')
    p2.mat = 'lens'
    return [p1, p2]


# ---------------------------------------------------------------- áo choàng
def cape(J, C):
    """Áo choàng vai: mở phía trước, phủ vai và tay, dài tới gối, vạt sau dài hơn và lởm chởm.
    Hai lớp: ngoài đen (pháp tuyến ra ngoài), lót đỏ (pháp tuyến vào trong); viền đỏ dọc mép."""
    k, nb, shZ, hipH = J['k'], J['neckBase'], J['shZ'], J['hipH']
    kneeZ = J['KL'][2]
    # mặt cắt dọc (bán kính ngang R, độ cao z)
    prof = np.array([[0.072, nb + 0.03], [0.12, shZ + 0.045], [0.2, shZ + 0.02], [0.245, shZ - 0.04],
                     [0.255, shZ - 0.16], [0.258, hipH + 0.12], [0.27, hipH - 0.05], [0.3, kneeZ + 0.06]])
    prof[:, 0] *= k / 1.047
    prof = catmull(prof, 5)
    nv = len(prof)
    NA = 64
    rows = []
    for i, (R, z) in enumerate(prof):
        t = i / (nv - 1)
        open_half = np.radians(30 + 14 * t ** 0.8)
        a = np.linspace(-np.pi / 2 + open_half, 3 * np.pi / 2 - open_half, NA)
        back = np.clip(np.sin(a), 0, 1)
        depth = 0.56 + 0.06 * back
        x = np.cos(a) * R
        y = np.sin(a) * R * depth + 0.012
        # nếp gấp dọc ở thân dưới
        fold = 1 + 0.035 * smooth(0.35, 1.0, t) * np.sin(a * 9 + 0.7)
        x *= fold
        y *= fold
        zz = np.full_like(a, z)
        if i == nv - 1:  # vạt sau dài hơn, mép răng cưa
            zz = zz - 0.14 * k * back ** 1.5 - 0.03 * k * np.abs(np.sin(a * 6.5)) * (0.4 + back)
        rows.append(np.stack([x, y, zz], 1))
    G = np.array(rows)  # (nv, NA, 3)
    # pháp tuyến thô để đẩy lớp lót vào trong
    V = G.reshape(-1, 3)
    F = [(i * NA + j, i * NA + j + 1, (i + 1) * NA + j + 1, (i + 1) * NA + j) for i in range(nv - 1) for j in range(NA - 1)]
    radial = np.concatenate([V[:, :2], np.zeros((len(V), 1))], 1)
    radial /= np.linalg.norm(radial, axis=1, keepdims=True) + 1e-9
    Vin = V - radial * 0.006
    Fin = [(a, d, c_, b) for a, b, c_, d in F]

    def wts(P):
        z = P[:, 2]
        hipw = smooth(hipH + 0.15, hipH - 0.1, z)
        return norm_w({'spine': 1 - hipw, 'hips': hipw})

    outer = Part('cape_out', V, F, PART['skirt'], wts(V), subdiv=1, mat='gear')
    inner = Part('cape_in', Vin, Fin, PART['skirt'], wts(Vin), subdiv=1, mat='gear')
    # viền đỏ dọc hai mép trước và mép dưới
    trim = Acc()
    for col in (0, NA - 1):
        pts = G[:, col] - np.array([0, 0.001, 0])
        v, f = tube(pts, 0.007 * k, 0.003 * k, segs=6, caps=(False, False))
        trim.add(v, f, 'spine')
    v, f = tube(G[-1] + np.array([0, 0, 0.004]), 0.004 * k, 0.004 * k, segs=6, caps=(False, False), side=(0, 0, 1))
    trim.add(v, f, 'hips')
    tp = trim.part('red_trim')
    # phù hiệu la bàn 8 cánh ở lưng
    star = Acc()
    zc = shZ - 0.22 * k
    ic = int(np.argmin(np.abs(prof[:, 1] - zc)))
    jc = NA // 2
    cen = G[ic, jc] + np.array([0, 0.004, 0])
    pts = [cen]
    for m in range(16):
        ang = m * np.pi / 8
        rr = (0.075 if m % 4 == 0 else (0.03 if m % 2 == 1 else 0.05)) * k
        pts.append(cen + np.array([np.cos(ang) * rr, 0.0, np.sin(ang) * rr]))
    P = np.array(pts)
    # áp lên mặt cong của áo choàng
    Rz = interp(P[:, 2], sorted(zip(prof[:, 1], prof[:, 0])))
    dep = 0.62
    P[:, 1] = np.sqrt(np.clip((Rz * dep) ** 2 - (P[:, 0] * dep) ** 2, 0, None)) + 0.012 + 0.005
    star.add(P, [(0, (m % 16) + 1, ((m + 1) % 16) + 1)[::-1] for m in range(16)], 'spine')
    ring = cen + np.stack([np.cos(np.linspace(0, 2 * np.pi, 33)) * 0.04 * k, np.zeros(33), np.sin(np.linspace(0, 2 * np.pi, 33)) * 0.04 * k], 1)
    Rz = interp(ring[:, 2], sorted(zip(prof[:, 1], prof[:, 0])))
    ring[:, 1] = np.sqrt(np.clip((Rz * dep) ** 2 - (ring[:, 0] * dep) ** 2, 0, None)) + 0.018
    v, f = tube(ring, 0.0025 * k, 0.0012 * k, segs=5, caps=(False, False), side=(0, 1, 0))
    star.add(v, f, 'spine')
    sp = star.part('silver_emblem')
    return [outer, inner, tp, sp], G, prof


# ---------------------------------------------------------------- đồ phụ
def gear(J, C):
    k, nb, shZ, hipH, s = J['k'], J['neckBase'], J['shZ'], J['hipH'], J['s']
    parts = []
    # cổ áo đứng cao: ngoài đen, trong đỏ, viền đỏ trên mép
    a = np.linspace(-np.pi / 2 + 0.55, 3 * np.pi / 2 - 0.55, 40)
    col = Acc()
    red = Acc()
    for j, (r0, r1) in enumerate([(0.078, 0.084)]):
        rows = []
        for z, rr in ((nb - 0.005, 0.076), (nb + 0.025, 0.07), (nb + 0.05, 0.071), (nb + 0.065, 0.075)):
            rows.append(np.stack([np.cos(a) * rr * s, np.sin(a) * rr * s * 1.02 + 0.006, np.full_like(a, z)], 1))
        Gc = np.array(rows)
        n = len(a)
        F = [(i * n + jj, i * n + jj + 1, (i + 1) * n + jj + 1, (i + 1) * n + jj) for i in range(3) for jj in range(n - 1)]
        V = Gc.reshape(-1, 3)
        col.add(V, F, {'neck': 0.5, 'spine': 0.5})
        rad = np.concatenate([V[:, :2], np.zeros((len(V), 1))], 1)
        rad /= np.linalg.norm(rad, axis=1, keepdims=True)
        red.add(V - rad * 0.003, [(p, sq, r_, q) for p, q, r_, sq in F], {'neck': 0.5, 'spine': 0.5})
        v, f = tube(Gc[-1], 0.004, 0.004, segs=6, caps=(False, False))
        red.add(v, f, {'neck': 0.5, 'spine': 0.5})
        for side in (0, -1):
            v, f = tube(Gc[:, side], 0.004, 0.004, segs=6, caps=(False, False))
            red.add(v, f, {'neck': 0.5, 'spine': 0.5})
    parts.append(col.part('black_collar'))

    # đai lưng chính + đai hông chéo + khóa đồng
    leather = Acc()
    metal = Acc()
    epa = Acc()
    gold = Acc()
    tr = J['torsoR']
    for zb, tilt, wdt in ((hipH + 0.035 * k, 0.0, 0.022 * k), (hipH - 0.02 * k, 0.045, 0.018 * k)):
        aa = np.linspace(0, 2 * np.pi, 49)
        z = zb + tilt * np.cos(aa) * k
        rx, ry = tr(z)
        pts = np.stack([np.cos(aa) * (rx + 0.012), np.sin(aa) * (ry * 1.06 + 0.012) + 0.004, z], 1)
        v, f = tube(pts, 0.0035, wdt / 2, segs=6, caps=(False, False), side=(0, 0, 1))
        leather.add(v, f, 'hips')
        fy = -(ry[12] * 1.06 + 0.016) + 0.004
        fx_ = 0.0 if tilt == 0 else 0.0
        bc = np.array([fx_, fy - 0.002, zb + tilt * np.cos(-np.pi / 2) * k])
        v, f = box(bc, np.array([1, 0, 0]), np.array([0, 1, 0]), np.array([0, 0, 1]), 0.022 * k, 0.004, wdt / 2 + 0.004)
        gold.add(v, f, 'hips')
        v, f = box(bc + np.array([0, -0.004, 0]), np.array([1, 0, 0]), np.array([0, 1, 0]), np.array([0, 0, 1]), 0.012 * k, 0.002, wdt / 2 - 0.002)
        leather.add(v, f, 'hips')

    # dây đùi + túi chiến thuật (đùi phải, thêm một túi ở hông trái)
    for side, nstrap in ((-1, 2), (1, 0)):
        tag = 'L' if side > 0 else 'R'
        H, K = J['H' + tag], J['K' + tag]
        for tq in ([0.28, 0.55][:nstrap]):
            cpt = H + (K - H) * tq
            rr = 0.074 * k * (1 - 0.35 * tq) + 0.012
            aa = np.linspace(0, 2 * np.pi, 33)
            pts = cpt + np.stack([np.cos(aa) * rr, np.sin(aa) * rr * 0.95, np.zeros_like(aa)], 1)
            v, f = tube(pts, 0.003, 0.011 * k, segs=6, caps=(False, False), side=(0, 0, 1))
            leather.add(v, f, 'thigh_' + tag)
            v, f = box(cpt + np.array([side * rr, -0.01, 0]), np.array([0, 1, 0]), np.array([1, 0, 0]), np.array([0, 0, 1]), 0.01 * k, 0.005, 0.013 * k)
            metal.add(v, f, 'thigh_' + tag)
        if nstrap:
            cpt = H + (K - H) * 0.42
            rr = 0.074 * k * 0.85 + 0.012
            pc = cpt + np.array([side * (rr + 0.022 * k), -0.01, 0])
            ax_ = np.array([0, 1, 0])
            v, f = box(pc, ax_, np.array([1, 0, 0]), np.array([0, 0, 1]), 0.05 * k, 0.025 * k, 0.065 * k)
            leather.add(v, f, 'thigh_' + tag)
            v, f = box(pc + np.array([side * 0.004, 0, 0.055 * k]), ax_, np.array([1, 0, 0]), np.array([0, 0, 1]), 0.053 * k, 0.028 * k, 0.016 * k)
            leather.add(v, f, 'thigh_' + tag)
            v, f = box(pc + np.array([side * 0.026 * k, 0, 0.035 * k]), ax_, np.array([1, 0, 0]), np.array([0, 0, 1]), 0.008 * k, 0.003, 0.012 * k)
            metal.add(v, f, 'thigh_' + tag)
        else:
            rx, ry = tr(hipH + 0.0)
            pc = np.array([side * (rx + 0.03), -0.02, hipH - 0.03 * k])
            v, f = box(pc, np.array([0, 1, 0]), np.array([1, 0, 0]), np.array([0, 0, 1]), 0.04 * k, 0.022 * k, 0.05 * k)
            leather.add(v, f, 'hips')
            v, f = box(pc + np.array([side * 0.022 * k, 0, 0.03 * k]), np.array([0, 1, 0]), np.array([1, 0, 0]), np.array([0, 0, 1]), 0.007 * k, 0.003, 0.01 * k)
            metal.add(v, f, 'hips')

    # dây trang trí vàng: từ vai phải vòng xuống ngực, hai vòng võng
    S = J['SR']
    p0 = np.array([S[0] * 0.8, -0.04, shZ + 0.02])
    for drop, endx in ((0.11, -0.01), (0.17, 0.0)):
        p2 = np.array([endx, -0.0, shZ - 0.07 * k])
        ctrl = [p0, (p0 + p2) / 2 + np.array([0, 0, -drop * k]), p2]
        P = catmull(ctrl, 10)
        rx, ry = tr(P[:, 2])
        P[:, 1] = -np.sqrt(np.clip(1 - (P[:, 0] / (rx + 0.06)) ** 2, 0.05, 1)) * (ry * 1.06 + 0.02)
        # chuỗi hạt
        for q in P[::1]:
            v, f = tube(np.array([q - np.array([0.0035, 0, 0]), q + np.array([0.0035, 0, 0])]), 0.0032, 0.0032, segs=6, caps=(True, True), cap_rings=1)
            gold.add(v, f, 'spine')
    # cúc đồng trên ngực, cầu vai
    for zq in (shZ - 0.07 * k, shZ - 0.15 * k):
        rx, ry = tr(zq)
        aa = np.linspace(0, 2 * np.pi, 13)
        c0 = np.array([-0.0, -(ry * 1.06 + 0.012), zq])
        ring = c0 + np.stack([np.cos(aa) * 0.007, np.zeros_like(aa), np.sin(aa) * 0.007], 1)
        v, f = tube(ring, 0.003, 0.003, segs=6, caps=(False, False), side=(0, 1, 0))
        gold.add(v, f, 'spine')
    for tag in 'LR':
        S = J['S' + tag]
        sd = np.sign(S[0])
        c0 = np.array([sd * 0.165 * k, 0.012, shZ + 0.052])
        ax_ = np.array([sd, 0, -0.42]) / np.hypot(1, 0.42)
        nz_ = np.cross(ax_, np.array([0, 1, 0])) * sd
        v, f = box(c0, ax_, np.array([0, 1, 0]), nz_, 0.05 * k, 0.032 * k, 0.005)
        epa.add(v, f, 'spine')
        v, f = box(c0 + ax_ * 0.05 * k, ax_, np.array([0, 1, 0]), nz_, 0.004, 0.033 * k, 0.006)
        red.add(v, f, 'spine')
        aa = np.linspace(0, 2 * np.pi, 13)
        ring = c0 - ax_ * 0.02 * k + nz_ * 0.006 + np.stack([np.cos(aa) * 0.006, np.sin(aa) * 0.006, np.zeros_like(aa)], 1)
        v, f = tube(ring, 0.0028, 0.0028, segs=6, caps=(False, False), side=(0, 0, 1))
        gold.add(v, f, 'spine')
    # giày chiến đấu: cổ giày + 3 đai ngang + đế dày
    for tag in 'LR':
        A = J['A' + tag]
        K = J['K' + tag]
        for zz, rr, hh in ((A[2] + 0.17 * k, 0.05 * k, 0.012), (A[2] + 0.11 * k, 0.047 * k, 0.008), (A[2] + 0.06 * k, 0.046 * k, 0.008), (A[2] + 0.01 * k, 0.048 * k, 0.008)):
            aa = np.linspace(0, 2 * np.pi, 25)
            cc = A + (K - A) * ((zz - A[2]) / (K[2] - A[2]))
            ring = np.array([cc[0], cc[1], zz]) + np.stack([np.cos(aa) * rr, np.sin(aa) * rr * 0.95, np.zeros_like(aa)], 1)
            v, f = tube(ring, 0.004, hh, segs=6, caps=(False, False), side=(0, 0, 1))
            leather.add(v, f, 'shin_' + tag)
        # đế
        sd = np.sign(A[0])
        v, f = box(np.array([A[0] + sd * 0.006, A[1] - 0.07 * k, 0.009]), np.array([1, 0, 0]), np.array([0, 1, 0]), np.array([0, 0, 1]), 0.046 * k, 0.122 * k, 0.009)
        leather.add(v, f, 'shin_' + tag)
    parts += [leather.part('leather_gear'), metal.part('metal_gear'), gold.part('gold_gear'), epa.part('black_epaulette'), red.part('red_collar')]
    return parts


_orig_add = extras.add


def add_patched(C, J):
    if C.get('outfit') != 'military':
        return _orig_add(C, J)
    out = anime_hair(J, C)
    out += rect_glasses(J, C)
    cp, _, _ = cape(J, C)
    out += cp
    out += gear(J, C)
    return out


extras.add = add_patched

# ---------------------------------------------------------------- tô màu
_orig_clothes = paint.clothes


def clothes_patched(C, J, P, N, pid, col, big, mid, fine):
    if C.get('outfit') != 'military':
        return _orig_clothes(C, J, P, N, pid, col, big, mid, fine)
    C2 = dict(C, outfit='jacket')
    col = _orig_clothes(C2, J, P, N, pid, col, big, mid, fine)
    k, hipH, nb = J['k'], J['hipH'], J['neckBase']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    torso = pid == PART['torso']
    arm = pid == PART['arm']
    leg = pid == PART['leg']
    hand = pid == PART['hand']
    red = np.array(RED)
    blk = np.array(BLACK) * (0.9 + 0.2 * mid)[:, None]
    # áo quân phục đen: ghi đè khóa kéo/túi của 'jacket'
    up = torso & (z > hipH + 0.05 * k) & (z < nb + 0.01)
    col[up] = blk[up]
    sl = arm & (z < 10)
    col[sl] = blk[sl]
    # vạt chéo cài khuy lệch (viền đỏ) + 2 sọc đỏ dọc phía trước
    diag = up & (y < 0) & (np.abs(x - (0.03 * k - (z - (nb - 0.05 * k)) * 0.25)) < 0.004)
    col[diag] = red
    for sx in (-1, 1):
        st = up & (y < 0) & (np.abs(x - sx * 0.11 * k) < 0.0035) & (z < nb - 0.12 * k)
        col[st] = red
    # cổ tay áo viền đỏ
    for tag in 'LR':
        W = J['W' + tag]
        cuff = arm & (np.abs(z - (W[2] + 0.05 * k)) < 0.004)
        col[cuff] = red
    # quần đen viền đỏ hai bên ống
    A = J['AL']
    pant = leg & (z > A[2] + 0.2 * k)
    outward = N[:, 0] * np.sign(x)
    stripe = pant & (outward > 0.93)
    col[stripe] = red
    stripe2 = pant & (outward > 0.80) & (outward < 0.86)
    col[stripe2] = red * 0.85
    # giày cổ cao (ống quần nhét vào giày)
    boot = leg & (z < A[2] + 0.2 * k)
    col[boot] = np.array([0.02, 0.02, 0.022]) * (0.85 + 0.3 * mid)[boot, None]
    # găng tay da đen, có đường may
    gl = hand | (arm & (z < J['WL'][2] + 0.035 * k))
    gc = np.array([0.03, 0.03, 0.032]) * (0.8 + 0.4 * mid)[:, None]
    col[gl] = gc[gl]
    return col


paint.clothes = clothes_patched

_orig_extra = paint.extra_material


def mat(name, base, rough, metal=0.0, cull=True, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    try:
        b.inputs['Specular IOR Level'].default_value = spec
    except Exception:
        pass
    m.use_backface_culling = cull
    return m


def extra_patched(C, name):
    if name.startswith('cape_out'):
        return mat('cape_black', (0.03, 0.03, 0.034), 0.7)
    if name.startswith('cape_in'):
        return mat('cape_red', (0.42, 0.03, 0.035), 0.65)
    if name.startswith('red_'):
        return mat('red_trim', RED, 0.55, cull=False)
    if name.startswith('black_'):
        return mat('black_cloth', (0.03, 0.03, 0.034), 0.7)
    if name.startswith('leather'):
        return mat('leather', (0.02, 0.019, 0.02), 0.32, cull=False)
    if name.startswith('gold'):
        return mat('gold', (0.86, 0.64, 0.3), 0.28, metal=1.0, cull=False)
    if name.startswith('metal') or name.startswith('silver'):
        return mat('silver', (0.62, 0.62, 0.64), 0.3, metal=1.0, cull=False)
    m = _orig_extra(C, name)
    if name.startswith('lens'):
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (0.2, 0.22, 0.25, 1)
        b.inputs['Alpha'].default_value = 0.15
    return m


paint.extra_material = extra_patched


# ---------------------------------------------------------------- ảnh xem trước
def preview(cid, rig, out_dir, keys=None):
    os.makedirs(out_dir, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 32
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    w = sc.world or bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.16, 0.17, 0.19, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.35
    h = 1.78
    # sàn
    bpy.ops.mesh.primitive_plane_add(size=12)
    fl = bpy.context.active_object
    fl.data.materials.append(mat('floor', (0.22, 0.22, 0.24), 0.8))
    for nm, loc, en in (('key', (-1.6, -2.4, h + 0.9), 420), ('rim', (1.8, 2.0, h + 0.4), 300), ('fill', (2.2, -1.8, 1.0), 120)):
        ld = bpy.data.lights.new(nm, 'AREA')
        ld.energy = en
        ld.size = 2.0
        lo = bpy.data.objects.new(nm, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, h * 0.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 560, 1000
    tgt = Vector((0, 0, h * 0.5))
    for name, ang in (('truoc', 0), ('nghieng', 90), ('sau', 180), ('ba-phan-tu', 35)):
        a = math.radians(ang)
        cpos = Vector((math.sin(a) * 4.6, -math.cos(a) * 4.6, h * 0.52))
        cam.location = cpos
        cam.rotation_euler = (tgt - cpos).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = 50
        sc.render.filepath = os.path.join(out_dir, f'{cid}-{name}.png')
        bpy.ops.render.render(write_still=True)
    sc.render.resolution_x, sc.render.resolution_y = 800, 800
    cpos = Vector((0.18, -0.7, h - 0.1))
    t2 = Vector((0, 0, h - 0.13))
    cam.location = cpos
    cam.rotation_euler = (t2 - cpos).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 60
    sc.render.filepath = os.path.join(out_dir, f'{cid}-mat.png')
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(fl)


paint.preview = preview

if __name__ == '__main__':
    args = sys.argv[1:]
    out = args[args.index('--out') + 1] if '--out' in args else 'out'
    prev = args[args.index('--preview') + 1] if '--preview' in args else None
    if '--blend' in args:
        os.environ['CADEM_BLEND'] = args[args.index('--blend') + 1]
        os.makedirs(os.environ['CADEM_BLEND'], exist_ok=True)
    build.build_char('khenh', out, prev)
