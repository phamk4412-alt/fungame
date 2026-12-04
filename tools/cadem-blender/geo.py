"""Hình khối cơ bản cho nhân vật Đèn Khuya: ống (tube) theo đường tâm, đầu người nặn bằng hàm, nhiễu 3D."""
import numpy as np


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(x, z, cx, cz, sx, sz):
    return np.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2) / 2)


# ---------------- nhiễu giá trị 3D (dùng cho kết cấu) ----------------
def _hash(ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    h = h & 0xFFFFFFFF
    h = ((h ^ (h >> 15)) * 0x2C1B3C6D) & 0xFFFFFFFF
    h = ((h ^ (h >> 12)) * 0x297A2D39) & 0xFFFFFFFF
    h = h ^ (h >> 15)
    return (h & 0xFFFFFF) / float(0xFFFFFF)


def noise3(p, freq=1.0, seed=0):
    q = p * freq
    i = np.floor(q).astype(np.int64)
    f = q - i
    u = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(p, freq=1.0, oct=4, seed=0):
    s, a, tot = 0, 1.0, 0
    for o in range(oct):
        s = s + a * noise3(p, freq * (2 ** o), seed + o * 17)
        tot += a
        a *= 0.5
    return s / tot


# ---------------- ống theo đường tâm ----------------
def tube(points, rx, ry, segs=16, caps=(True, True), side=None, shape=None, cap_rings=4):
    """points: (N,3); rx, ry: bán kính theo trục ngang/trục sâu của từng vòng.
    side: vector tham chiếu cho trục 'ngang' (mặc định trục X thế giới).
    shape(i, ang, X, Y) -> hệ số nhân bán kính (mảng theo ang) để nặn mặt cắt.
    Trả về (verts, faces) dạng tứ giác/tam giác."""
    P = np.asarray(points, float)
    N = len(P)
    rx = np.broadcast_to(np.asarray(rx, float), (N,)).copy()
    ry = np.broadcast_to(np.asarray(ry, float), (N,)).copy()
    T = np.zeros_like(P)
    T[1:-1] = P[2:] - P[:-2]
    T[0] = P[1] - P[0]
    T[-1] = P[-1] - P[-2]
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = np.array(side if side is not None else (1.0, 0, 0))
    ang = np.linspace(0, 2 * np.pi, segs, endpoint=False)
    rings = []
    frames = []
    for i in range(N):
        X = ref - T[i] * np.dot(ref, T[i])
        if np.linalg.norm(X) < 1e-6:
            X = np.array([0, 1.0, 0]) - T[i] * T[i][1]
        X /= np.linalg.norm(X)
        Y = np.cross(T[i], X)
        m = shape(i, ang, X, Y) if shape else 1.0
        ring = P[i] + (np.cos(ang) * rx[i] * m)[:, None] * X + (np.sin(ang) * ry[i] * m)[:, None] * Y
        rings.append(ring)
        frames.append((X, Y))
    verts = list(np.concatenate(rings))
    faces = []
    for i in range(N - 1):
        for j in range(segs):
            a = i * segs + j
            b = i * segs + (j + 1) % segs
            faces.append((a, b, b + segs, a + segs))

    def cap(end):
        i = 0 if end == 0 else N - 1
        d = -T[i] if end == 0 else T[i]
        X, Y = frames[i]
        base = rings[i]
        prev = list(range(i * segs, i * segs + segs))
        r = max(rx[i], ry[i])
        lo = min(rx[i], ry[i])
        for k in range(1, cap_rings):
            a = k / cap_rings * np.pi / 2
            ring = P[i] + (base - P[i]) * np.cos(a) + d * lo * 0.9 * np.sin(a)
            idx = list(range(len(verts), len(verts) + segs))
            verts.extend(ring)
            for j in range(segs):
                p0, p1 = prev[j], prev[(j + 1) % segs]
                q0, q1 = idx[j], idx[(j + 1) % segs]
                faces.append((p1, p0, q0, q1) if end == 0 else (p0, p1, q1, q0))
            prev = idx
        tip = len(verts)
        verts.append(P[i] + d * lo * 0.9)
        for j in range(segs):
            p0, p1 = prev[j], prev[(j + 1) % segs]
            faces.append((p1, p0, tip) if end == 0 else (p0, p1, tip))

    if caps[0]:
        cap(0)
    if caps[1]:
        cap(1)
    return np.array(verts), faces


def catmull(points, n=8):
    """Nội suy đường cong mềm qua các điểm (Catmull-Rom), n điểm mỗi đoạn."""
    P = np.asarray(points, float)
    P = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for t in np.linspace(0, 1, n, endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return np.array(out)


def interp(z, table):
    """Nội suy tuyến tính trong bảng [(z, giá trị), ...] (z tăng dần)."""
    t = np.array(table, float)
    return np.interp(z, t[:, 0], t[:, 1])
