"""Tóc, váy, tạp dề, cổ áo, kính, mũ trùm: các mảnh thêm vào thân."""
import numpy as np
from geo import tube, catmull, smooth, interp, noise3
from body import Part, PART, skirt_weights, norm_w


def vnormals(V, F):
    N = np.zeros_like(V)
    for f in F:
        a, b, c = V[f[0]], V[f[1]], V[f[2]]
        n = np.cross(b - a, c - a)
        for i in f:
            N[i] += n
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


def hairline(x, y, s):
    phi = np.degrees(np.arctan2(-y, np.abs(x)))
    return interp(phi, [(-90, -0.085), (-50, -0.065), (-15, 0.015), (0, 0.022), (25, 0.0), (45, 0.034), (70, 0.05), (90, 0.056)]) * s


def cap_shell(J, C, thick, region, clump=0.0):
    """Lớp tóc ôm sọ: lấy mặt lưới đầu trong vùng tóc, đẩy ra theo pháp tuyến."""
    V, F = J['headV'], J['headF']
    s, hC = J['s'], J['hC']
    x, y, z = V[:, 0], V[:, 1], V[:, 2] - hC
    m = region(x, y, z, s)
    keep = [f for f in F if max(m[i] for i in f) > 0.01]
    used = sorted(set(i for f in keep for i in f))
    remap = {o: n for n, o in enumerate(used)}
    N = vnormals(V, F)
    P = V[used].copy()
    mm = m[used]
    rough = noise3(P * 1.0, 60, 7) - 0.5
    off = 0.0012 + thick * mm * (1 + 0.5 * rough) + 0.004 * mm * smooth(0.02, 0.1, z[used])
    if clump:
        cl = noise3(P * np.array([1, 1, 2.5]), 90, 8)
        off = off + clump * mm * (cl - 0.35)
    P = P + N[used] * off[:, None]
    return Part('hair', P, [tuple(remap[i] for i in f) for f in keep], PART['hair'], {'head': np.ones(len(P))}, subdiv=1)


def ribbon(path, width, normal_ref):
    """Dải tóc dẹt theo đường path; normal_ref(p) = hướng 'ra ngoài' để dải nằm áp."""
    P = np.asarray(path)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    out = normal_ref(P)
    side = np.cross(T, out)
    side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
    w = np.asarray(width)[:, None]
    V = np.concatenate([P - side * w / 2, P + side * w / 2])
    n = len(P)
    F = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
    return V, F


def strands(J, C, count, length, seed, front_cover=False, wmin=0.012, wmax=0.022, region=None, gap=None):
    """Lọn tóc dạng thẻ (card) có UV: u ngang lọn 0..1, v dọc theo lọn. gap(root) = True để chừa khe (lộ mắt)."""
    rng = np.random.default_rng(seed)
    s, hC, nb = J['s'], J['hC'], J['neckBase']
    allV, allF, allUV = [], [], []
    center = np.array([0, 0.005, hC])
    for i in range(count):
        # gốc tóc trên đỉnh/sau/hai bên đầu
        th = rng.uniform(0, 2 * np.pi)
        el = rng.uniform(0.15, 1.3)
        d = np.array([np.cos(th) * np.cos(el), np.sin(th) * np.cos(el), np.sin(el)])
        if region is not None and not region(d):
            continue
        root = center + d * np.array([0.08, 0.103, 0.12]) * s
        if gap is not None and gap((root - center) / s):
            continue
        outw = np.array([d[0], d[1], 0.0])
        if np.linalg.norm(outw) < 1e-3:
            outw = np.array([0, 0.3, 0])
        outw = outw / np.linalg.norm(outw)
        front = d[1] < -0.2
        L = length * rng.uniform(0.75, 1.1)
        pts = [root]
        p = root.copy()
        n = 16
        for j in range(1, n):
            t = j / (n - 1)
            # rơi qua mép đầu rồi thẳng xuống
            r_head = 0.105 * s if not front else 0.11 * s
            p = p + np.array([0, 0, -L / (n - 1)])
            hor = np.array([p[0] - center[0], p[1] - center[1], 0])
            rr = np.linalg.norm(hor)
            want = r_head * (1.0 + 0.25 * t) + 0.01 * rng.normal()
            if front_cover and front:
                want = 0.115 * s + 0.02 * t
            if rr < want and p[2] > hC - 0.2 * s:
                p[:2] = center[:2] + (hor[:2] / (rr + 1e-9)) * want
            if p[2] < nb + 0.05 and not front:
                # rơi xuống vai/lưng: đẩy ra ngoài thân
                tr = J['torsoR'](p[2])
                ex = (p[0] / (tr[0] + 0.03)) ** 2 + (p[1] / (tr[1] + 0.03)) ** 2
                if ex < 1:
                    p[:2] = p[:2] / np.sqrt(ex + 1e-9)
            p = p + rng.normal(0, 0.0025, 3) * np.array([1, 1, 0])
            pts.append(p.copy())
        pts = np.array(pts)
        w = np.linspace(rng.uniform(wmin, wmax), 0.004, len(pts)) * s
        V, F = ribbon(pts, w, lambda P: (P - center * np.array([1, 1, 0]) - np.array([0, 0, 0])) * np.array([1, 1, 0.15]))
        base = sum(len(v) for v in allV)
        allV.append(V)
        m = len(pts)
        u0 = rng.integers(0, 4) * 0.25   # mỗi lọn lấy 1 trong 4 cột của texture tóc
        lv = np.linspace(0, 1, m)
        allUV.append(np.stack([np.r_[np.full(m, u0 + 0.01), np.full(m, u0 + 0.24)], np.r_[lv, lv]], 1))
        allF += [tuple(i + base for i in f) for f in F]
    V = np.concatenate(allV)
    z = V[:, 2]
    sp = smooth(nb + 0.02, nb - 0.15, z) * 0.85
    pt = Part('strands', V, allF, PART['hair'], norm_w({'head': 1 - sp, 'spine': sp}), subdiv=0, mat='hair')
    pt.uv = np.concatenate(allUV)
    return pt


def fringe(J, C, count, seed):
    """Tóc mái lởm chởm: các lọn ngắn rủ xuống trán."""
    rng = np.random.default_rng(seed)
    s, hC = J['s'], J['hC']
    allV, allF = [], []
    for i in range(count):
        a = rng.uniform(-1.1, 1.1)
        root = np.array([np.sin(a) * 0.07, -np.cos(a) * 0.085, 0.085]) * s + np.array([0, 0, hC])
        tip = root + np.array([np.sin(a) * 0.012 + rng.normal(0, 0.006), -0.022 - 0.006 * rng.random(), -0.035 - 0.015 * rng.random()]) * s
        mid = (root + tip) / 2 + np.array([0, -0.012, 0.01]) * s
        pts = catmull([root, mid, tip], 3)
        r = np.linspace(0.0065, 0.0015, len(pts)) * s
        v, f = tube(pts, r, r * 0.5, segs=5, caps=(False, True), cap_rings=1)
        b = sum(len(x) for x in allV)
        allV.append(v)
        allF += [tuple(j + b for j in q) for q in f]
    V = np.concatenate(allV)
    return Part('fringe', V, allF, PART['hair'], {'head': np.ones(len(V))}, subdiv=0)


def skirt(J, C, z0, z1, r0, r1, wave, seed=1, tatter=0.0, segs=28, part='skirt'):
    zs = np.linspace(z0, z1, 12)
    tr = J['torsoR'](z0)
    t = (zs - z0) / (z1 - z0)
    rx = tr[0] + r0 + (r1 - r0) * t ** 1.3
    ry = tr[1] * 1.05 + r0 + (r1 - r0) * t ** 1.3 * 0.85
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6, 4)

    def sh(i, ang, X, Y):
        m = 1 + wave * t[i] * (np.sin(ang * 7 + ph[0]) * 0.6 + np.sin(ang * 11 + ph[1]) * 0.4)
        return m

    pts = np.stack([np.zeros_like(zs), np.zeros_like(zs) + 0.004, zs], 1)
    v, f = tube(pts, rx, ry, segs=segs, caps=(False, False), shape=sh)
    if tatter:
        last = np.arange(len(v) - segs, len(v))
        v[last, 2] += tatter * rng.uniform(0, 1, segs) * abs(z1 - z0) * 0.4
    return Part(part, v, f, PART[part], skirt_weights(v, J), subdiv=1)


def apron(J, C):
    k, hipH, nb = J['k'], J['hipH'], J['neckBase']
    zt = hipH + J['tl'] * 0.66
    zb = hipH - 0.3 * k
    xs = np.linspace(-0.12, 0.12, 9) * k
    zs = np.linspace(zt, zb, 16)
    V = []
    for z in zs:
        zc = max(z, hipH - 0.02)
        rx, ry = J['torsoR'](zc)
        wscale = 0.75 if z > hipH + J['tl'] * 0.4 else 1.0
        for x in xs:
            xx = x * wscale
            yy = -ry * np.sqrt(max(0.0, 1 - (xx / (rx + 0.01)) ** 2)) - 0.009
            if z < hipH - 0.02:
                yy -= (hipH - 0.02 - z) * 0.15
            V.append((xx, yy, z))
    V = np.array(V)
    n = len(xs)
    F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(zs) - 1) for i in range(n - 1)]
    return Part('apron', V, F, PART['apron'], skirt_weights(V, J), subdiv=1)


def collar(J, C, open_front=True, height=0.02):
    nb, s = J['neckBase'], J['s']
    a0, a1 = (-np.pi / 2 + 0.5, 3 * np.pi / 2 - 0.5) if open_front else (-np.pi / 2, 3 * np.pi / 2)
    a = np.linspace(a0, a1, 24)
    r = 0.068 * s
    pts = np.stack([np.cos(a) * r, np.sin(a) * r * 1.05 + 0.004, np.full_like(a, nb + 0.012)], 1)
    v, f = tube(pts, 0.006, height / 2, segs=8, side=(0, 0, 1))
    w = norm_w({'neck': np.full(len(v), 0.4), 'spine': np.full(len(v), 0.6)})
    return Part('collar', v, f, PART['collar'], w, subdiv=1)


def glasses(J, C):
    s, hC = J['s'], J['hC']
    ex, ez = J['L']['eye']
    ey = J['L']['eyeY'] - 0.012 * s
    parts = []
    allV, allF = [], []

    def add(v, f):
        b = sum(len(x) for x in allV)
        allV.append(v)
        allF.extend(tuple(i + b for i in q) for q in f)

    lens = []
    for side in (1, -1):
        a = np.linspace(0, 2 * np.pi, 25)
        c = np.array([side * (ex + 0.002 * s), ey, hC + ez - 0.002 * s])
        ring = c + np.stack([np.cos(a) * 0.022 * s, np.zeros_like(a), np.sin(a) * 0.016 * s], 1)
        v, f = tube(ring, 0.0018 * s, 0.0018 * s, segs=6, caps=(False, False), side=(0, 1, 0))
        add(v, f)
        lv = [c + np.array([np.cos(t) * 0.021 * s, 0.0005, np.sin(t) * 0.015 * s]) for t in a[:-1]] + [c]
        lens.append((np.array(lv), [(i, (i + 1) % 24, 24) for i in range(24)]))
        temple = np.array([c + np.array([side * 0.022 * s, 0, 0.004 * s]), np.array([side * 0.075 * s, ey + 0.03 * s, hC + ez + 0.004 * s]), np.array([side * 0.077 * s, 0.02 * s, hC + ez - 0.012 * s])])
        v, f = tube(catmull(temple, 4), 0.0016 * s, 0.0016 * s, segs=6, caps=(True, True), cap_rings=1)
        add(v, f)
    bridge = np.array([[-(ex - 0.021 * s), ey - 0.001, hC + ez + 0.003 * s], [0, ey - 0.003 * s, hC + ez + 0.006 * s], [ex - 0.021 * s, ey - 0.001, hC + ez + 0.003 * s]])
    v, f = tube(catmull(bridge, 4), 0.0016 * s, 0.0016 * s, segs=6, caps=(False, False))
    add(v, f)
    V = np.concatenate(allV)
    parts.append(Part('frame', V, allF, PART['frame'], {'head': np.ones(len(V))}, subdiv=0))
    LV = np.concatenate([lens[0][0], lens[1][0]])
    LF = lens[0][1] + [tuple(i + 25 for i in q) for q in lens[1][1]]
    parts.append(Part('lens', LV, LF, PART['lens'], {'head': np.ones(len(LV))}, subdiv=0, mat='lens'))
    return parts


def hood(J, C):
    V, F = J['headV'], J['headF']
    s, hC = J['s'], J['hC']
    c = np.array([0, 0.012 * s, hC + 0.005 * s])
    x, y, z = V[:, 0], V[:, 1], V[:, 2] - hC
    face = (y < -0.02 * s) & (np.abs(x) < 0.06 * s) & (z < 0.06 * s) & (z > -0.13 * s)
    keep = [f for f in F if not any(face[i] for i in f)]
    used = sorted(set(i for f in keep for i in f))
    remap = {o: n for n, o in enumerate(used)}
    P = (V[used] - c) * np.array([1.32, 1.22, 1.18]) + c + np.array([0, 0.012, 0.012])
    zz = P[:, 2] - hC
    P[:, 0] *= np.where(zz < -0.05 * s, 1 + (-0.05 * s - zz) * 3, 1)
    w = norm_w({'head': smooth(hC - 0.16 * s, hC - 0.04 * s, P[:, 2]) + 0.05, 'neck': 1 - smooth(hC - 0.16 * s, hC - 0.04 * s, P[:, 2])})
    return Part('hood', P, [tuple(remap[i] for i in f) for f in keep], PART['hood'], w, subdiv=1)


def add(C, J):
    out = []
    s, hC, hipH, k = J['s'], J['hC'], J['hipH'], J['k']
    hs = C.get('hair', 'short')
    if hs == 'short':
        out.append(cap_shell(J, C, 0.009, lambda x, y, z, s: smooth(0.0, 0.012 * s, z - hairline(x, y, s)), clump=0.006))
        out.append(fringe(J, C, 26, 7))
    elif hs == 'pony':
        out.append(cap_shell(J, C, 0.0045, lambda x, y, z, s: smooth(0.0, 0.01 * s, z - hairline(x, y, s) + 0.006 * s)))
        tail = catmull(np.array([[0, 0.085, 0.035], [0, 0.125, 0.0], [0, 0.135, -0.08], [0, 0.13, -0.18], [0.005, 0.115, -0.27]]) * s + np.array([0, 0, hC]), 5)
        tt = np.linspace(0, 1, len(tail))
        r = (0.022 + 0.012 * np.sin(np.pi * np.clip(tt * 1.4, 0, 1)) - 0.02 * tt ** 2) * s
        v, f = tube(tail, r, r * 0.8, segs=14, caps=(True, True), cap_rings=2, shape=lambda i, ang, X, Y: 1 + 0.12 * np.sin(ang * 9 + i))
        z = v[:, 2]
        sp = smooth(J['neckBase'] + 0.05, J['neckBase'] - 0.08, z) * 0.6
        out.append(Part('tail', v, f, PART['hair'], norm_w({'head': 1 - sp, 'spine': sp})))
        a = np.linspace(0, 2 * np.pi, 13)
        ring = np.stack([np.cos(a) * 0.016 * s, 0.1 * s + np.sin(a) * 0.014 * s, np.full_like(a, 0.03 * s)], 1) + np.array([0, 0.02 * s, hC])
        v, f = tube(ring, 0.0045 * s, 0.0045 * s, segs=6, caps=(False, False), side=(0, 0, 1))
        out.append(Part('tie', v, f, PART['tag'], {'head': np.ones(len(v))}, subdiv=0))
        # tóc mái hai bên má
        for side in (1, -1):
            p = np.array([[side * 0.045, -0.085, 0.055], [side * 0.066, -0.075, 0.0], [side * 0.068, -0.06, -0.06]]) * s + np.array([0, 0, hC])
            v, f = tube(catmull(p, 4), np.linspace(0.006, 0.002, 9) * s, np.linspace(0.003, 0.0015, 9) * s, segs=6, caps=(False, True), cap_rings=1)
            out.append(Part('bang', v, f, PART['hair'], {'head': np.ones(len(v))}))
    elif hs == 'bald':
        def ring(x, y, z, s):
            phi = np.degrees(np.arctan2(-y, np.abs(x)))
            lower = interp(phi, [(-90, -0.07), (-30, -0.05), (0, -0.006), (40, 0.012)]) * s
            return smooth(0.0, 0.008 * s, z - lower) * (1 - smooth(0.03 * s, 0.05 * s, z)) * smooth(0.035 * s, 0.015 * s, -y)
        out.append(cap_shell(J, C, 0.005, ring, clump=0.003))
    elif hs == 'curtain':
        out.append(cap_shell(J, C, 0.006, lambda x, y, z, s: smooth(-0.01 * s, 0.01 * s, z - hairline(x, y, s) + 0.02 * s)))
        eg = C.get('hairGap')
        gap = (lambda r: eg[0] < r[0] < eg[1] and r[1] < 0) if eg else None
        out.append(strands(J, C, 300, 0.78 * J['k'], 5, wmin=0.03, wmax=0.05, gap=lambda r: gap and gap(r) and r[1] < -0.04))
        # tóc trước mặt: rủ thẳng xuống, rẽ một khe để lộ con mắt trái đang nhìn
        # lớp tóc đỉnh đầu che da đầu
        out.append(strands(J, C, 90, 0.74 * J['k'], 13, wmin=0.03, wmax=0.045, region=lambda d: d[2] > 0.95))
        out.append(strands(J, C, 110, 0.6 * J['k'], 9, front_cover=True, wmin=0.022, wmax=0.036, region=lambda d: d[1] < -0.35 and d[2] > 0.25, gap=gap))
    elif hs == 'strands':
        out.append(strands(J, C, 40, 0.42, 3, wmin=0.012, wmax=0.022, region=lambda d: d[2] > 0.4))
    elif hs == 'hood':
        out.append(hood(J, C))
    of = C.get('outfit')
    tl = J['tl']
    if of == 'jacket':
        out.append(collar(J, C, True, 0.035))
    elif of == 'uniform':
        out.append(apron(J, C))
        out.append(collar(J, C, True, 0.02))
    elif of == 'plaid':
        out.append(collar(J, C, True, 0.024))
        out.append(skirt(J, C, hipH + 0.08 * k, hipH - 0.03 * k, 0.012 if not C.get('belly') else 0.03, 0.03, 0.01, segs=24))
    elif of == 'gown':
        out.append(skirt(J, C, hipH + 0.18 * k, 0.04, 0.008, 0.2, 0.08, seed=4, tatter=0.15))
    elif of == 'raincoat':
        out.append(skirt(J, C, hipH + 0.1 * k, hipH - J['legLen'] * 0.95, 0.018, 0.09, 0.05, seed=2))
        out.append(collar(J, C, False, 0.05))
    elif of == 'rags':
        out.append(skirt(J, C, hipH + 0.06 * k, hipH - 0.2 * k, 0.012, 0.04, 0.12, seed=6, tatter=0.8))
    elif of == 'shade':
        out.append(skirt(J, C, hipH + 0.2 * k, 0.15, 0.01, 0.12, 0.15, seed=8, tatter=0.6))
    if C.get('glasses'):
        out += glasses(J, C)
    return out
