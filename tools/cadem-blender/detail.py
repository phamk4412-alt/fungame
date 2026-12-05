"""Chi tiết bề mặt: bản đồ độ cao (→ bản đồ pháp tuyến nướng bằng Cycles), độ nhám, và lớp tô kinh dị cho ma
(bầm, gân, máu khô, mốc, ướt). Mọi hàm nhận toạ độ texel P (m), pháp tuyến N, mã vùng pid."""
import numpy as np
from geo import smooth, gauss, noise3, fbm
from body import PART


def masks(C, J, P, pid):
    hipH, k = J['hipH'], J['k']
    z = P[:, 2]
    skinParts = np.isin(pid, [PART['head'], PART['ear'], PART['hand']])
    cloth = np.isin(pid, [PART['skirt'], PART['apron'], PART['collar'], PART['hood']])
    torso, arm, leg = pid == PART['torso'], pid == PART['arm'], pid == PART['leg']
    nb = J['neckBase']
    sl = C.get('sleeve', 0.3)
    S, Wr = J['SL'], J['WL']
    zEnd = S[2] - (S[2] - Wr[2]) * sl
    of = C.get('outfit')
    if of in ('rags', 'shade'):
        clothT = torso & (z < hipH + 0.02 * k)
    else:
        clothT = torso & (z < nb - (0.02 if of == 'gown' else -0.01))
    cloth |= clothT | (arm & (z > zEnd) & (sl > 0))
    if C.get('pants', 1) != 0:
        cloth |= leg & (z > J['AL'][2] + 0.02)
    skin = ~cloth & ~np.isin(pid, [PART['hair'], PART['frame'], PART['tag'], PART['foot']]) | skinParts
    if not C.get('shoes', True):
        skin |= pid == PART['foot']
    return dict(skin=skin & ~np.isin(pid, [PART['hair']]), cloth=cloth, hair=pid == PART['hair'])


def gore(C, J, P, N, pid, col, M):
    """Lớp tô cho ma: da mốc xám xanh, bầm tím, gân nổi, máu khô quanh miệng/mắt/móng, vết ướt sẫm."""
    if not C.get('ghost') or C.get('outfit') == 'shade':
        return col, np.zeros(len(P))
    s, hC = J['s'], J['hC']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    sk = M['skin']
    mot = fbm(P, 14, 4, 301)
    col = np.where(sk[:, None], col * (0.78 + 0.45 * mot)[:, None], col)
    # mảng tử ban (xanh tím) ở chỗ thấp và khớp
    livor = smooth(0.55, 0.75, fbm(P, 5, 3, 302)) * sk
    col = col * (1 - 0.45 * livor[:, None]) + np.array([0.18, 0.12, 0.22]) * 0.45 * livor[:, None]
    # gân xanh đen nổi rõ
    v1 = np.exp(-((fbm(P, 16, 3, 303) - 0.5) / 0.006) ** 2)
    v2 = np.exp(-((fbm(P, 31, 2, 304) - 0.5) / 0.005) ** 2) * 0.5
    region = smooth(0.45, 0.7, fbm(P, 3, 2, 310))   # gân chỉ hiện từng mảng, không phủ khắp người
    vein = np.clip(v1 + v2, 0, 1) * sk * region * C.get('veins', 1.0)
    col = col * (1 - 0.35 * vein[:, None]) + np.array([0.2, 0.14, 0.26]) * 0.35 * vein[:, None]
    # quầng mắt thâm tím + viền mắt đỏ
    for e in J['eyes']:
        d = np.sqrt(((x - e[0]) / 1.25) ** 2 + (z - e[2]) ** 2) / s
        ring = np.exp(-((d - 0.02) / 0.016) ** 2) * (pid == PART['head']) * (y < 0)
        rim = np.exp(-((d - 0.0135) / 0.003) ** 2) * (pid == PART['head']) * (y < 0)
        col = col * (1 - 0.6 * ring[:, None]) + np.array([0.14, 0.06, 0.12]) * 0.6 * ring[:, None]
        col = col * (1 - 0.35 * rim[:, None]) + np.array([0.35, 0.05, 0.05]) * 0.35 * rim[:, None]
    # nứt da khô
    crack = np.exp(-((noise3(P, 90, 305) - 0.5) / 0.012) ** 2) * smooth(0.5, 0.7, fbm(P, 4, 2, 306)) * sk
    col = col * (1 - 0.5 * crack[:, None])
    # máu khô: quanh miệng chảy xuống cằm, khoé mắt, đầu ngón tay
    head = pid == PART['head']
    mz = J['L']['mouth']
    hz = z - hC
    mouthBlood = head * np.exp(-(x / (0.02 * s)) ** 2) * (hz < mz) * (hz > mz - 0.06 * s) * smooth(0.35, 0.55, noise3(P * np.array([4, 4, 0.6]), 120, 307) + 0.25 * (1 - (mz - hz) / (0.06 * s)))
    finger = (pid == PART['hand']) * smooth(J['WL'][2] - 0.13 * J['k'], J['WL'][2] - 0.2 * J['k'], z)
    blood = np.clip(mouthBlood * C.get('mouthBlood', 0.8) + finger * 0.8, 0, 1)
    col = col * (1 - blood[:, None]) + np.array([0.16, 0.02, 0.015]) * blood[:, None] * (0.7 + 0.6 * noise3(P, 400, 308))[:, None]
    # vết ướt (sẫm hơn, bóng hơn)
    wet = smooth(0.55, 0.7, fbm(P * np.array([1, 1, 0.3]), 8, 3, 309))
    col = col * (1 - 0.25 * wet[:, None])
    return np.clip(col, 0, 1), np.clip(blood + wet * 0.6, 0, 1)


def height(C, J, P, N, pid, M):
    """Độ cao vi mô 0..1 (0,5 = phẳng)."""
    hC, s = J['hC'], J['s']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    h = np.full(len(P), 0.5)
    sk, cl, hr = M['skin'], M['cloth'], M['hair']
    ghost = C.get('ghost')
    # da: lỗ chân lông + nếp nhỏ
    pores = noise3(P, 2600, 401) - 0.5
    wr = np.abs(fbm(P * np.array([1, 1, 2.5]), 160, 3, 402) - 0.5)
    h += sk * (pores * 0.10 - wr * (0.35 if ghost else 0.12))
    if ghost and C.get('outfit') != 'shade':
        v = np.exp(-((fbm(P, 16, 3, 303) - 0.5) / 0.008) ** 2) + 0.5 * np.exp(-((fbm(P, 31, 2, 304) - 0.5) / 0.006) ** 2)
        h += sk * np.clip(v, 0, 1) * smooth(0.45, 0.7, fbm(P, 3, 2, 310)) * 0.2   # gân nổi
        crack = np.exp(-((noise3(P, 90, 305) - 0.5) / 0.012) ** 2) * smooth(0.5, 0.7, fbm(P, 4, 2, 306))
        h -= sk * crack * 0.4
    if C.get('ribs'):
        tl = J['tl']
        tt = (z - J['hipH']) / tl
        rib = np.clip(np.sin((tt - 0.45) * 2 * np.pi * 7), 0, 1) ** 2 * smooth(0.4, 0.5, tt) * (1 - smooth(0.8, 0.88, tt))
        h += (pid == PART['torso']) * rib * 0.9 * (y < 0.02)
        spine = np.exp(-(x / 0.01) ** 2) * (y > 0) * (np.sin(tt * 2 * np.pi * 9) * 0.5 + 0.5)
        h += (pid == PART['torso']) * spine * 0.6
        # xương đòn, khớp gối khuỷu nhô
        h += (pid == PART['torso']) * gauss(np.abs(x), z, 0.06, J['neckBase'] - 0.01, 0.04, 0.008) * (y < 0) * 0.6
    # mặt: nếp nhăn trán, rãnh môi
    head = (pid == PART['head']) & (y < 0)
    hz = z - hC
    age = C.get('age', 0) + (0.8 if ghost else 0)
    if age:
        fore = smooth(0.035 * s, 0.045 * s, hz) * (1 - smooth(0.075 * s, 0.085 * s, hz))
        warp = (fbm(P, 25, 2, 420) - 0.5) * 0.012 * s
        brk = smooth(0.35, 0.6, fbm(P * np.array([0.4, 1, 1]), 30, 2, 421))   # nếp đứt đoạn, không đều
        h -= head * fore * brk * np.exp(-((np.sin((hz + warp) / (0.0085 * s) * np.pi)) / 0.25) ** 2) * 0.16 * age
    mz = J['L']['mouth']
    lipz = np.abs(hz - mz) < 0.008 * s
    h -= head * lipz * (np.abs(x) < 0.024 * s) * (np.abs(np.sin(x / 0.0012)) < 0.25) * 0.15
    # vải: thớ dệt + nếp gấp
    of = C.get('outfit')
    weave = (np.sin(x * 2400 + y * 2400) * np.sin(z * 2400)) * 0.05
    folds = fbm(P * np.array([1.6, 1.6, 0.35 if of in ('gown', 'raincoat', 'shade', 'rags') else 0.8]), 9, 4, 410) - 0.5
    h += cl * (weave + folds * (0.9 if of in ('gown', 'raincoat', 'shade', 'rags') else 0.5))
    if of == 'raincoat':
        h += (pid == PART['hood']) * (fbm(P * np.array([1, 1, 0.6]), 14, 3, 413) - 0.5) * 1.2
        drops = smooth(0.82, 0.9, noise3(P, 700, 411))
        h += cl * drops * 0.3
    # tóc: rãnh sợi
    h += hr * (noise3(P * np.array([1, 1, 0.1]), 400, 412) - 0.5) * 0.15
    return np.clip(h, 0, 1)


def rough(C, J, P, N, pid, M, wet):
    r = np.full(len(P), 0.7)
    sk, cl, hr = M['skin'], M['cloth'], M['hair']
    r[sk] = 0.5 + 0.12 * (noise3(P[sk], 300, 501) - 0.5)
    if C.get('ghost'):
        r[sk] = 0.55 + 0.1 * (noise3(P[sk], 60, 503) - 0.5)
    r[cl] = 0.86
    if C.get('outfit') == 'raincoat':
        r[cl] = 0.22 + 0.15 * noise3(P[cl] * np.array([1, 1, 0.1]), 200, 502)
    if C.get('outfit') == 'shade':
        r[:] = 0.95
    r[hr] = 0.8
    r[pid == PART['frame']] = 0.25
    r = r * (1 - 0.4 * wet)
    return np.clip(r, 0.05, 1)
