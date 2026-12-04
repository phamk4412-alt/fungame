"""Đầu người nặn bằng hàm trên một quả cầu tứ giác (6 mặt lưới n×n).
Toạ độ Blender: +X bên trái nhân vật, -Y phía trước mặt, +Z lên trên; gốc ở giữa đầu (ngang mắt)."""
import numpy as np
from geo import smooth, gauss, interp


def quad_sphere(n):
    verts, faces, index = [], [], {}

    def vid(p):
        key = tuple(np.round(p, 6))
        if key not in index:
            index[key] = len(verts)
            verts.append(p)
        return index[key]

    g = np.linspace(-1, 1, n + 1)
    axes = [(0, 1, 2, 1), (0, 1, 2, -1), (1, 2, 0, 1), (1, 2, 0, -1), (2, 0, 1, 1), (2, 0, 1, -1)]
    for a, b, c, s in axes:
        ids = np.zeros((n + 1, n + 1), int)
        for i, u in enumerate(g):
            for j, v in enumerate(g):
                p = np.zeros(3)
                p[a], p[b], p[c] = u, v, s
                ids[i, j] = vid(p)
        for i in range(n):
            for j in range(n):
                q = (ids[i, j], ids[i + 1, j], ids[i + 1, j + 1], ids[i, j + 1])
                faces.append(q if s > 0 else q[::-1])
    V = np.array(verts)
    # phân bố đều hơn trên cầu (ánh xạ cube→sphere chuẩn)
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    S = np.stack([x * np.sqrt(1 - y * y / 2 - z * z / 2 + y * y * z * z / 3),
                  y * np.sqrt(1 - z * z / 2 - x * x / 2 + z * z * x * x / 3),
                  z * np.sqrt(1 - x * x / 2 - y * y / 2 + x * x * y * y / 3)], 1)
    return S, faces


def base_shape(U, P):
    ux, uy, uz = U[:, 0], U[:, 1], U[:, 2]
    phi = np.arcsin(np.clip(uz, -1, 1))
    th = np.arctan2(ux, -uy)  # 0 = phía trước
    z = 0.004 + 0.118 * np.sin(phi)
    cz = np.sqrt(np.clip(1 - ((z - 0.004) / 0.1185) ** 2, 0, 1))
    cz = np.where(z > 0.004, cz ** 0.6, cz ** 0.8)
    jawW = P.get('jaw', 1.0)
    W = interp(z, [(-0.12, 0.62), (-0.1, 0.7), (-0.08, 0.78), (-0.06, 0.84), (-0.03, 0.9), (0.0, 0.94), (0.03, 0.98), (0.07, 0.98), (0.12, 0.9)]) * 0.079
    W = W * np.where(z < -0.03, 1 + (jawW - 1) * smooth(-0.03, -0.08, z), 1)
    Fr = interp(z, [(-0.12, 0.7), (-0.1, 0.86), (-0.085, 0.92), (-0.06, 0.95), (-0.03, 0.97), (0.0, 0.97), (0.02, 1.0), (0.05, 1.0), (0.09, 0.98), (0.12, 0.96)]) * 0.1
    Bk = interp(z, [(-0.12, 0.25), (-0.09, 0.35), (-0.06, 0.55), (-0.03, 0.8), (0.0, 0.95), (0.04, 1.0), (0.08, 0.97), (0.12, 0.95)]) * 0.1
    nF = interp(z, [(-0.12, 1.6), (-0.09, 1.9), (-0.06, 2.3), (-0.02, 2.6), (0.04, 2.5), (0.1, 2.2)])
    sth, cth = np.sin(th), np.cos(th)
    frontH = cth > 0
    ex_f = 2 / nF
    x = np.where(frontH, W * np.sign(sth) * np.abs(sth) ** ex_f, W * sth) * cz
    y = np.where(frontH, -Fr * np.abs(cth) ** ex_f, Bk * np.abs(cth)) * cz
    y = y - 0.012 * smooth(-0.07, -0.1, z) * (1 - smooth(-0.105, -0.118, z)) * np.clip(cth, 0, 1) ** 2
    front = np.clip(cth, 0, 1) * (1 - np.abs(uz) * 0.3)
    return x, y, z, front


def focus(U, P, targets):
    """Dồn đỉnh lưới về gần mắt và miệng (mật độ cao hơn ở chỗ cần chi tiết)."""
    x, y, z, _ = base_shape(U, P)
    B = np.stack([x, y, z], 1)
    for t, amt, rad in targets:
        f = U[np.argmin(((B - np.array(t)) ** 2).sum(1))]
        dd = ((U - f) ** 2).sum(1)
        w = amt * np.exp(-dd / rad ** 2)
        U = U + (f - U) * w[:, None]
        U /= np.linalg.norm(U, axis=1, keepdims=True)
    return U


def refine(U, faces, P):
    """Chia nhỏ lưới quanh mắt và miệng (bmesh), giữ nguyên trên mặt cầu."""
    import bmesh
    x, y, z, _ = base_shape(U, P)
    bm = bmesh.new()
    vs = [bm.verts.new(tuple(p)) for p in U]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    bm.verts.ensure_lookup_table()

    def region(i):
        if y[i] > -0.03:
            return 0
        if np.hypot(abs(x[i]) - 0.031, z[i] - 0.006) < 0.026:
            return 2
        if abs(x[i]) < 0.04 and -0.09 < z[i] < -0.035:
            return 1
        return 0

    reg = np.array([region(i) for i in range(len(U))])
    for cuts, lvl in ((1, 1), (1, 2)):
        sel = set()
        for f in bm.faces:
            if all(reg[v.index] >= lvl if v.index < len(reg) else True for v in f.verts) and min(reg[v.index] for v in f.verts if v.index < len(reg)) >= lvl:
                for e in f.edges:
                    sel.add(e)
        if sel:
            bmesh.ops.subdivide_edges(bm, edges=list(sel), cuts=cuts, use_grid_fill=True)
            bm.verts.ensure_lookup_table()
            bm.verts.index_update()
            # đỉnh mới: tính vùng theo đỉnh lân cận
            for v in bm.verts:
                v.co = v.co.normalized()
            Un = np.array([tuple(v.co) for v in bm.verts])
            xx, yy, zz, _ = base_shape(Un, P)
            x, y, z = xx, yy, zz
            reg = np.array([region(i) for i in range(len(Un))])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.verts.index_update()
    U2 = np.array([tuple(v.co) for v in bm.verts])
    F2 = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return U2, F2


def build_head(P):
    """P: tham số khuôn mặt. Trả về verts, faces, shape keys {tên: verts}, mốc (landmarks)."""
    s = P.get('scale', 1.0)
    fem = P.get('female', False)
    U, faces = quad_sphere(P.get('res', 30))
    U, faces = refine(U, faces, P)
    x, y, z, front = base_shape(U, P)
    V = np.stack([x, y, z], 1) * s
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    fr = smooth(0.15, 0.6, front)  # chỉ nặn mặt trước
    front = front
    L = {}
    eyeX, eyeZ = 0.0315 * s, 0.006 * s
    L['eye'] = (eyeX, eyeZ)
    d = np.zeros(len(V))  # độ nhô ra trước (dương = ra trước, -Y)
    S2 = s
    # trán + cung mày
    d += P.get('brow', 1.0) * 0.0045 * S2 * (gauss(x, z, -0.03 * s, 0.025 * s, 0.018 * s, 0.006 * s) + gauss(x, z, 0.03 * s, 0.025 * s, 0.018 * s, 0.006 * s))
    # hốc mắt
    for sx in (-1, 1):
        d -= 0.004 * S2 * gauss(x, z, sx * eyeX, eyeZ, 0.016 * s, 0.009 * s)
        d -= 0.004 * S2 * gauss(x, z, sx * eyeX, eyeZ + 0.004 * s, 0.02 * s, 0.012 * s)
        # gò má
        d += P.get('cheek', 1.0) * 0.006 * S2 * gauss(x, z, sx * 0.042 * s, -0.022 * s, 0.016 * s, 0.014 * s)
        # túi dưới mắt
        d += P.get('bags', 0.3) * 0.0025 * S2 * gauss(x, z, sx * eyeX, eyeZ - 0.014 * s, 0.012 * s, 0.003 * s)
        # cánh mũi
        d += 0.0085 * S2 * gauss(x, z, sx * 0.0125 * s, -0.036 * s, 0.0055 * s, 0.0055 * s)
        # rãnh mũi-má
        d -= 0.0025 * S2 * gauss(np.abs(x) - (0.022 + 0.008 * np.clip((-0.04 * s - z) / (0.03 * s), 0, 1)) * s, z, 0, -0.05 * s, 0.003 * s, 0.014 * s)
    # sống mũi + đầu mũi
    nose = P.get('nose', 1.0)
    zn = np.clip((eyeZ - z) / (0.042 * s), 0, 1)  # 0 ở gốc mũi → 1 ở đầu mũi
    noseW = (0.0068 + 0.0055 * zn ** 2) * s
    prof = 0.006 + 0.0135 * zn ** 1.5
    inside = (z < eyeZ + 0.004 * s) & (z > -0.046 * s)
    d += nose * S2 * prof * np.exp(-(x / noseW) ** 2 / 2) * np.where(inside, smooth(-0.046 * s, -0.036 * s, z), 0)
    d += nose * 0.005 * S2 * gauss(x, z, 0, -0.036 * s, 0.0095 * s, 0.007 * s)
    # môi
    mz = -0.062 * s
    L['mouth'] = mz
    lip = P.get('lips', 1.0)
    mw = 0.024 * s * P.get('mouthW', 1.0)
    d += lip * 0.0055 * S2 * gauss(x, z, 0, mz + 0.0045 * s, mw * 0.8, 0.004 * s)
    d += lip * 0.006 * S2 * gauss(x, z, 0, mz - 0.006 * s, mw * 0.75, 0.0045 * s)
    d -= 0.0025 * S2 * gauss(x, z, 0, mz, mw * 0.95, 0.0012 * s)
    d -= 0.002 * S2 * gauss(x, z, 0, mz + 0.013 * s, 0.003 * s, 0.004 * s)  # nhân trung
    # rãnh dưới môi + cằm
    d -= 0.0025 * S2 * gauss(x, z, 0, mz - 0.017 * s, 0.014 * s, 0.003 * s)
    d += P.get('chin', 1.0) * 0.007 * S2 * gauss(x, z, 0, mz - 0.033 * s, 0.014 * s, 0.01 * s)
    cand = np.where(y < 0, (x - eyeX) ** 2 + (z - eyeZ) ** 2, 1e9)
    L['eyeY'] = float(V[np.argmin(cand), 1])
    V[:, 1] -= d * fr
    # mí mắt ôm lấy nhãn cầu: ngoài khe mắt da phủ trước nhãn cầu, trong khe da lùi ra sau
    er, ed = 0.0122 * s, P.get('eyeDepth', 0.0105) * s
    L['eyeR'] = er
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    open_ = P.get('eyeOpen', 1.0)
    for sx in (-1, 1):
        cx, cy, cz_ = sx * eyeX, L['eyeY'] + ed, eyeZ
        dx, dz = x - cx, z - cz_
        rho = np.sqrt(dx ** 2 + dz ** 2)
        ys = cy - np.sqrt(np.clip(er ** 2 - rho ** 2, 0, None))
        u = sx * dx / (0.0148 * s)
        dzp = dz - 0.0016 * s * u - 0.0006 * s
        hh = 0.0064 * s * open_ * (1 - 0.18 * u) * np.clip(1 - u ** 2, 0, 1) ** 0.5 + 1e-6
        q = np.sqrt(u ** 2 + (dzp / hh) ** 2 * (np.abs(u) < 1)) + (np.abs(u) >= 1) * 2
        mask = (y < 0) & (front > 0.3)
        wl = smooth(er * 1.35, er * 0.85, rho) * mask
        ylid = ys - 0.0016 * s - 0.0012 * s * (dz > 0)
        y = y + (np.minimum(y, ylid) - y) * wl
        wi = smooth(1.12, 0.92, q) * mask * (rho < er)
        y = y * (1 - wi) + (ys + 0.0025 * s) * wi
    V[:, 1] = y
    # ---- shape keys ----
    keys = {}
    x, y, z = V[:, 0], V[:, 1], V[:, 2]

    def corner(sx):
        return gauss(x, z, sx * mw, mz, 0.011 * s, 0.009 * s) * fr

    sm = V.copy()
    for sx in (-1, 1):
        w = corner(sx)
        sm[:, 0] += sx * 0.004 * s * w
        sm[:, 2] += 0.0055 * s * w
        sm[:, 1] += 0.002 * s * w
        wc = gauss(x, z, sx * 0.038 * s, -0.03 * s, 0.014 * s, 0.012 * s) * fr
        sm[:, 2] += 0.002 * s * wc
        sm[:, 1] -= 0.0015 * s * wc
    keys['smile'] = sm
    sd = V.copy()
    for sx in (-1, 1):
        w = corner(sx)
        sd[:, 2] -= 0.0045 * s * w
        wb = gauss(x, z, sx * 0.013 * s, 0.024 * s, 0.009 * s, 0.006 * s) * fr
        sd[:, 2] += 0.004 * s * wb
    keys['sad'] = sd
    # cười toác tới mang tai
    gr = V.copy()
    band = np.exp(-((z - mz) / (0.012 * s)) ** 2 / 2) * fr * smooth(0.0, 0.1, front)
    ax = np.abs(x)
    stretch = np.clip(ax / mw, 0, 1.6)
    gr[:, 0] += np.sign(x) * band * np.clip(ax, 0, mw * 1.4) * 1.1
    gr[:, 2] += band * 0.012 * s * stretch ** 2
    gr[:, 1] += band * 0.006 * s * stretch ** 2
    keys['grin'] = gr
    # há miệng (hàm trễ xuống)
    op = V.copy()
    jaw = smooth(mz + 0.001 * s, mz - 0.003 * s, z) * smooth(-0.1, 0.25, front) * (1 - smooth(0.06 * s, 0.075 * s, np.abs(x)))
    op[:, 2] -= 0.024 * s * jaw
    op[:, 1] += 0.006 * s * jaw
    keys['open'] = op
    L['scale'] = s
    return V, faces, keys, L


def build_ear(s, side):
    """Tai: khối dẹt có vành và hõm tai, áp vào hai bên đầu."""
    U, F = quad_sphere(5)
    v = U * np.array([0.0065, 0.018, 0.03])
    out = v[:, 0] > 0
    r2 = (v[:, 1] / 0.018) ** 2 + (v[:, 2] / 0.03) ** 2
    v[:, 0] -= out * 0.007 * np.exp(-r2 / 0.35) * (1 - 0.6 * (v[:, 2] < -0.012))
    v[:, 1] += 0.003 * (v[:, 2] / 0.03) ** 2
    if side < 0:
        v[:, 0] = -v[:, 0]
        F = [f[::-1] for f in F]
    tilt = 0.25
    yy = v[:, 1] * np.cos(tilt) - v[:, 2] * np.sin(tilt) * -1
    zz = v[:, 2] * np.cos(tilt) + v[:, 1] * np.sin(tilt) * -1
    v[:, 1], v[:, 2] = yy, zz
    v[:, 0] += side * (0.0755 + 0.004 * (v[:, 1] > 0)) 
    v[:, 1] += 0.012
    v[:, 2] += -0.018
    return v * s, F
