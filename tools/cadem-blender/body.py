"""Dựng thân người/ma từ tham số: trả về các mảnh lưới (verts, faces, mã vùng, trọng số xương) và bộ xương.
Toạ độ Blender: +X bên trái nhân vật, -Y phía trước, +Z lên trên, chân chạm z = 0."""
import numpy as np
from geo import tube, catmull, smooth, gauss, interp, noise3
from head import build_head, build_ear

# mã vùng (ghi vào thuộc tính 'part' để tô kết cấu)
PART = dict(torso=1, arm=2, hand=3, leg=4, foot=5, head=6, ear=7, hair=8, apron=9, skirt=10, frame=11, teeth=12, tag=13, hood=14, lens=15, eye=16, collar=17)


class Part:
    def __init__(self, name, v, f, part, weights, subdiv=1, mat='body'):
        self.name, self.v, self.f, self.part, self.w, self.subdiv, self.mat = name, np.asarray(v, float), f, part, weights, subdiv, mat
        self.keys = {}
        self.uv = None


def build(C):
    h = C['h']
    k = h / 1.7
    fem = C.get('female', False)
    thin = C.get('thin', 1.0)
    limb = C.get('limb', 1.0)
    s = C.get('head', (h / 7.5) / 0.236)
    legLen = 0.44 * k * limb
    hipH = 2 * legLen + 0.06 * k
    hC = h - 0.122 * s
    neckBase = hC - 0.112 * s - 0.05 * k * C.get('neck', 1.0)
    shZ = neckBase - 0.055 * k
    J = dict(hipH=hipH, hC=hC, neckBase=neckBase, shZ=shZ, s=s, k=k)
    parts = []

    # ---------------- thân ----------------
    if fem:
        RX = [(-0.2, 0.10), (-0.1, 0.16), (0.0, 0.175), (0.12, 0.165), (0.32, 0.125), (0.55, 0.14), (0.72, 0.148), (0.86, 0.158), (0.94, 0.13), (1.0, 0.07)]
        RY = [(-0.2, 0.07), (-0.1, 0.10), (0.0, 0.105), (0.12, 0.095), (0.32, 0.08), (0.55, 0.09), (0.72, 0.095), (0.86, 0.08), (0.94, 0.07), (1.0, 0.052)]
    else:
        RX = [(-0.2, 0.10), (-0.1, 0.152), (0.0, 0.165), (0.12, 0.158), (0.32, 0.148), (0.55, 0.162), (0.72, 0.176), (0.86, 0.186), (0.94, 0.15), (1.0, 0.075)]
        RY = [(-0.2, 0.07), (-0.1, 0.10), (0.0, 0.105), (0.12, 0.096), (0.32, 0.094), (0.55, 0.105), (0.72, 0.11), (0.86, 0.088), (0.94, 0.075), (1.0, 0.056)]
    tl = neckBase - hipH
    zs = np.concatenate([np.linspace(hipH - 0.2 * tl, neckBase, 22), np.linspace(neckBase, hC - 0.05 * s, 5)[1:]])
    t = (zs - hipH) / tl
    rx = interp(t, RX) * k * thin
    ry = interp(t, RY) * k * thin
    nk = zs > neckBase
    rx[nk] = 0.05 * s * C.get('neckW', 1.0)
    ry[nk] = 0.052 * s * C.get('neckW', 1.0)
    ny = np.where(nk, 0.02 * s * smooth(neckBase, neckBase + 0.05, zs), 0.0)
    rx *= C.get('wide', 1.0)
    belly = C.get('belly', 1.0) - 1
    ribs = C.get('ribs', 0)

    def tshape(i, ang, X, Y):
        m = np.ones_like(ang)
        front = np.clip(-np.sin(ang), 0, 1)
        back = np.clip(np.sin(ang), 0, 1)
        ti = t[i]
        m *= 1 - 0.06 * back * smooth(0.3, 0.7, ti)
        if belly > 0:
            m *= 1 + belly * 1.6 * front ** 2 * np.exp(-((ti - 0.35) / 0.17) ** 2)
        if fem:
            for sx in (-1, 1):
                m *= 1 + 0.22 * C.get('bust', 1.0) * np.exp(-((ti - 0.66) / 0.08) ** 2) * np.exp(-((np.cos(ang) - sx * 0.5) / 0.28) ** 2) * front
        if ribs:
            m *= 1 - ribs * 0.18 * front * np.exp(-((ti - 0.33) / 0.1) ** 2)  # bụng hóp
        return m

    v, f = tube(np.stack([np.zeros_like(zs), ny + 0.004, zs], 1), rx, ry, segs=24, caps=(True, False), shape=tshape)
    if ribs:  # xương sườn và cột sống lộ
        tt = (v[:, 2] - hipH) / tl
        ang = np.arctan2(v[:, 1], v[:, 0])
        rib = np.clip(np.sin((tt - 0.45) * 2 * np.pi * 7), 0, 1) ** 3 * smooth(0.42, 0.5, tt) * (1 - smooth(0.78, 0.86, tt))
        dirr = v[:, :2] / (np.linalg.norm(v[:, :2], axis=1, keepdims=True) + 1e-9)
        v[:, :2] += dirr * (ribs * 0.006 * rib)[:, None] * np.clip(1 - np.abs(v[:, 0]) / 0.03 * 0.0 + 0.0, 0, 1)[:, None] * (np.abs(np.cos(ang)) > -1)[:, None]
        spine = np.exp(-(v[:, 0] / 0.008) ** 2) * (v[:, 1] > 0) * (np.sin((tt) * 2 * np.pi * 9) * 0.5 + 0.5) * smooth(0.1, 0.3, tt) * (1 - smooth(0.9, 1.0, tt))
        v[:, 1] += ribs * 0.006 * spine
    w = torso_weights(v, J, C)
    parts.append(Part('torso', v, f, PART['torso'], w, subdiv=1))

    # ---------------- tay ----------------
    sx0 = interp(0.86, RX) * k * thin * C.get('wide', 1.0) - 0.045 * k
    armUp = 0.29 * k * limb
    armLo = 0.255 * k * limb
    for side in (1, -1):
        S = np.array([side * sx0, 0.006, shZ])
        E = S + np.array([side * 0.03 * k, 0.012, -armUp])
        Wr = E + np.array([side * 0.01 * k, -0.018, -armLo])
        J['S' + 'LR'[side < 0]] = S
        J['E' + 'LR'[side < 0]] = E
        J['W' + 'LR'[side < 0]] = Wr
        pts = catmull([S + np.array([-side * 0.035, 0, -0.008]), S, (S + E) / 2, E, (E + Wr) / 2, Wr], 4)
        # bán kính dọc tay
        tt = np.linspace(0, 1, len(pts))
        ar = interp(tt, [(0, 0.044), (0.2, 0.05), (0.42, 0.04), (0.58, 0.035), (0.7, 0.039), (1.0, 0.027)]) * k * thin * C.get('armW', 1.0)
        sleeve = C.get('sleeve', 0.3)  # 0 = cởi trần, 0.3 = ngắn, 1 = dài
        if sleeve > 0:
            z_end = S[2] - (Wr[2] - S[2]) * -sleeve
            add = np.where(pts[:, 2] > z_end, 0.006 + 0.005 * (sleeve < 0.9), 0.0)
            ar = ar + add
        ary = ar * np.where(tt > 0.6, 0.85, 1.0)
        v, f = tube(pts, ar, ary, segs=14, caps=(True, False), side=(0, 1, 0))
        w = arm_weights(v, J, side, C)
        parts.append(Part('arm', v, f, PART['arm'], w))
        # bàn tay
        d = (Wr - E) / np.linalg.norm(Wr - E)
        fl = C.get('finger', 1.0)
        palmL = 0.085 * k
        palm_pts = np.array([Wr + d * 0.005, Wr + d * palmL * 0.5, Wr + d * palmL])
        hv, hf = tube(palm_pts, np.array([0.014, 0.016, 0.014]) * k, np.array([0.03, 0.04, 0.038]) * k, segs=12, side=(1, 0, 0))
        hw = {'forearm' + side_tag(side): np.ones(len(hv))}
        parts.append(Part('hand', hv, hf, PART['hand'], hw))
        base = Wr + d * palmL * 0.92
        curl = np.array([-side, 0, 0]) * 0.35  # cong vào phía lòng bàn tay
        for i, (oy, ln) in enumerate([(-0.026, 0.078), (-0.009, 0.086), (0.009, 0.08), (0.025, 0.064)]):
            L = ln * k * fl
            p0 = base + np.array([0, oy * k, 0])
            p1 = p0 + d * L * 0.45 + curl * L * 0.2
            p2 = p1 + (d + curl * 0.9) / np.linalg.norm(d + curl * 0.9) * L * 0.55
            fp = catmull([p0, p1, p2], 3)
            fr = np.linspace(0.0092, 0.0068, len(fp)) * k * C.get('fingerW', 1.0)
            fv, ff = tube(fp, fr, fr, segs=8, caps=(False, True), cap_rings=2)
            parts.append(Part('finger', fv, ff, PART['hand'], {'forearm' + side_tag(side): np.ones(len(fv))}))
        # ngón cái
        p0 = Wr + d * palmL * 0.35 + np.array([-side * 0.008, -0.03 * k, 0])
        p1 = p0 + d * 0.03 * k + np.array([-side * 0.008, -0.012 * k, 0])
        p2 = p1 + d * 0.03 * k * fl + np.array([-side * 0.01, -0.004, 0])
        fp = catmull([p0, p1, p2], 3)
        fr = np.linspace(0.011, 0.0085, len(fp)) * k * C.get('fingerW', 1.0)
        fv, ff = tube(fp, fr, fr, segs=8, caps=(True, True), cap_rings=2)
        parts.append(Part('thumb', fv, ff, PART['hand'], {'forearm' + side_tag(side): np.ones(len(fv))}))

    # ---------------- chân ----------------
    for side in (1, -1):
        H = np.array([side * 0.084 * k * thin, 0.0, hipH])
        K = np.array([side * 0.086 * k * thin, -0.008, hipH - legLen])
        A = np.array([side * 0.082 * k * thin, 0.012, 0.075 * k])
        J['H' + 'LR'[side < 0]] = H
        J['K' + 'LR'[side < 0]] = K
        J['A' + 'LR'[side < 0]] = A
        pts = catmull([H + np.array([-side * 0.02, 0, 0.07]), H, H + (K - H) * 0.5, K, K + (A - K) * 0.4, A, A + np.array([0, 0, -0.04])], 4)
        tt = np.linspace(0, 1, len(pts))
        lr = interp(tt, [(0, 0.07), (0.18, 0.078), (0.35, 0.07), (0.5, 0.052), (0.62, 0.056), (0.85, 0.036), (1.0, 0.034)]) * k * thin * C.get('legW', 1.0)
        pants = C.get('pants', 1.0)
        if pants > 0:
            lr = lr + np.where(pts[:, 2] > A[2] + 0.02 + (1 - pants) * (hipH - A[2]), 0.008, 0) + 0.003
        calf = lambda i, ang, X, Y: 1 + 0.18 * np.clip(np.sin(ang), 0, 1) ** 2 * np.exp(-((tt[i] - 0.66) / 0.07) ** 2)
        v, f = tube(pts, lr, lr * 0.95, segs=16, caps=(True, False), shape=calf)
        parts.append(Part('leg', v, f, PART['leg'], leg_weights(v, J, side)))
        # bàn chân / giày
        shoe = C.get('shoes', True)
        fl_ = 0.2 * k * (1.06 if shoe else 1.0)
        fp = np.array([[A[0], A[1] + 0.05 * k, 0.04], [A[0], A[1] - 0.02, 0.045], [A[0] + side * 0.004, A[1] - fl_ * 0.55, 0.035], [A[0] + side * 0.008, A[1] - fl_ * 0.75, 0.028]])
        fp = catmull(fp, 3)
        tt2 = np.linspace(0, 1, len(fp))
        fw = interp(tt2, [(0, 0.035), (0.3, 0.042), (0.75, 0.048), (1, 0.04)]) * k * (1.08 if shoe else 0.95)
        fh = interp(tt2, [(0, 0.045), (0.3, 0.05), (0.75, 0.03), (1, 0.024)]) * k * (1.1 if shoe else 0.9)
        flat = lambda i, ang, X, Y: np.where(np.sin(ang) < 0, 0.75, 1.0)
        v, f = tube(fp, fw, fh, segs=14, shape=flat, side=(1, 0, 0))
        v[:, 2] = np.maximum(v[:, 2], 0.0)
        parts.append(Part('foot', v, f, PART['foot'], {'shin' + side_tag(side): np.ones(len(v))}))

    # ---------------- đầu ----------------
    hv, hf, keys, L = build_head(dict(C.get('face', {}), scale=s, female=fem))
    hv = hv + np.array([0, 0, hC])
    p = Part('head', hv, hf, PART['head'], {'head': np.ones(len(hv))}, subdiv=0)
    p.keys = {n: kv + np.array([0, 0, hC]) for n, kv in keys.items()}
    parts.append(p)
    J['L'] = L
    J['headV'], J['headF'] = hv, hf

    def torsoR(zq):
        tq = (np.asarray(zq) - hipH) / tl
        return interp(tq, RX) * k * thin * C.get('wide', 1.0), interp(tq, RY) * k * thin
    J['torsoR'] = torsoR
    J['tl'] = tl
    J['legLen'] = legLen
    for side in (1, -1):
        ev, ef = build_ear(s, side)
        ev = ev + np.array([0, 0, hC])
        parts.append(Part('ear', ev, ef, PART['ear'], {'head': np.ones(len(ev))}))
    J['eyes'] = []
    ex, ez = L['eye']
    for side in (1, -1):
        J['eyes'].append(np.array([side * ex, L['eyeY'], hC + ez]))
    J['eyeR'] = 0.0122 * s
    J['eyeDepth'] = C.get('eyeDepth', 0.0105)
    return parts, J


def side_tag(side):
    return '_L' if side > 0 else '_R'


def norm_w(w):
    tot = sum(w.values())
    tot = np.where(tot < 1e-6, 1, tot)
    return {k: v / tot for k, v in w.items()}


def torso_weights(v, J, C):
    z, x = v[:, 2], v[:, 0]
    hipH, nb = J['hipH'], J['neckBase']
    hips = 1 - smooth(hipH - 0.02, hipH + 0.16, z)
    neck = smooth(nb - 0.015, nb + 0.04, z)
    spine = np.clip(1 - hips - neck, 0, 1)
    w = {'hips': hips, 'spine': spine, 'neck': neck}
    sx0 = abs(J.get('SL', [0.15])[0]) if 'SL' in J else 0.15
    for side, tag in ((1, '_L'), (-1, '_R')):
        sh = smooth(0.09, 0.16, side * x) * smooth(J['shZ'] - 0.13, J['shZ'] - 0.03, z) * (1 - smooth(J['shZ'] + 0.02, J['shZ'] + 0.06, z)) * 0.55
        w['upperarm' + tag] = sh
        th = smooth(0.0, 0.06, side * x) * (1 - smooth(hipH - 0.1, hipH + 0.02, z)) * 0.55
        w['thigh' + tag] = th
        for k_ in ('hips', 'spine', 'neck'):
            w[k_] = w[k_] * (1 - sh - th)
    return norm_w(w)


def arm_weights(v, J, side, C):
    tag = side_tag(side)
    S, E = J['S' + tag[1]], J['E' + tag[1]]
    z = v[:, 2]
    fore = smooth(E[2] + 0.035, E[2] - 0.035, z)
    sp = 0.5 * smooth(S[2] - 0.06, S[2] + 0.02, z)
    w = {'forearm' + tag: fore, 'upperarm' + tag: (1 - fore) * (1 - sp), 'spine': sp * (1 - fore)}
    return norm_w(w)


def leg_weights(v, J, side):
    tag = side_tag(side)
    H, K = J['H' + tag[1]], J['K' + tag[1]]
    z = v[:, 2]
    shin = smooth(K[2] + 0.05, K[2] - 0.05, z)
    hp = 0.6 * smooth(H[2] - 0.06, H[2] + 0.06, z)
    w = {'shin' + tag: shin, 'thigh' + tag: (1 - shin) * (1 - hp), 'hips': hp * (1 - shin)}
    return norm_w(w)


def skirt_weights(v, J):
    z, x = v[:, 2], v[:, 0]
    hipH = J['hipH']
    w = {'hips': np.ones(len(v))}
    low = smooth(hipH + 0.05, hipH - 0.3, z)
    for side, tag in ((1, '_L'), (-1, '_R')):
        w['thigh' + tag] = smooth(-0.02, 0.08, side * x) * low * 0.75
    w['hips'] = np.clip(1 - w['thigh_L'] - w['thigh_R'], 0.05, 1)
    sp = smooth(hipH + 0.05, hipH + 0.25, z)
    w['spine'] = sp
    w['hips'] *= 1 - sp
    return norm_w(w)


def bones(J):
    hipH, nb, hC, s = J['hipH'], J['neckBase'], J['hC'], J['s']
    B = {
        'hips': ((0, 0, hipH - 0.06), (0, 0, hipH + 0.02), None),
        'spine': ((0, 0, hipH + 0.02), (0, 0, nb), 'hips'),
        'neck': ((0, 0, nb), (0, 0, hC - 0.06 * s), 'spine'),
        'head': ((0, 0, hC - 0.06 * s), (0, 0, hC + 0.12 * s), 'neck'),
    }
    for t in 'LR':
        B['upperarm_' + t] = (tuple(J['S' + t]), tuple(J['E' + t]), 'spine')
        B['forearm_' + t] = (tuple(J['E' + t]), tuple(J['W' + t]), 'upperarm_' + t)
        B['thigh_' + t] = (tuple(J['H' + t]), tuple(J['K' + t]), 'hips')
        B['shin_' + t] = (tuple(J['K' + t]), tuple(J['A' + t]), 'thigh_' + t)
    return B
