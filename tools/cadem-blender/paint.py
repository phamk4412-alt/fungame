"""UV, nướng (vị trí / pháp tuyến / vùng / AO) bằng Cycles, rồi tô kết cấu bằng hàm numpy; vật liệu; ảnh xem trước."""
import os, math
import numpy as np
import bpy, bmesh
from mathutils import Vector
from geo import smooth, gauss, noise3, fbm, interp
from body import PART

HEAD_UV = 2.6


def _uv(body, head_scale=1.0):
    bpy.context.view_layer.objects.active = body
    for o in bpy.context.selected_objects:
        o.select_set(False)
    body.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, scale_to_bounds=False)
    bm = bmesh.from_edit_mesh(body.data)
    uvl = bm.loops.layers.uv.active
    col = bm.loops.layers.float_color.get('part')
    # mật độ texel trung bình của smart project
    a3 = a2 = 0.0
    for f in bm.faces:
        a3 += f.calc_area()
        uv = [l[uvl].uv for l in f.loops]
        a2 += abs(sum(uv[i].x * uv[(i + 1) % len(uv)].y - uv[(i + 1) % len(uv)].x * uv[i].y for i in range(len(uv)))) / 2
    rho = math.sqrt(a2 / a3)
    for f in bm.faces:
        pid = round(f.loops[0][col][0] * 32)
        if pid == PART['head']:
            # chiếu trụ quanh đầu, đường nối ở sau gáy → mặt liền một mảnh
            us = []
            for l in f.loops:
                co = l.vert.co
                th = math.atan2(co.x, -co.y)
                us.append((th, co.z))
            ths = [t for t, _ in us]
            if max(ths) - min(ths) > math.pi:
                us = [((t + 2 * math.pi) if t < 0 else t, z_) for t, z_ in us]
            k = rho * HEAD_UV
            for l, (t, z_) in zip(f.loops, us):
                l[uvl].uv = (t * 0.085 * head_scale * k, z_ * k)
            continue
        kf = 1.4 if pid in (PART['hand'], PART['ear'], PART['hair']) else 1.0
        if kf != 1.0:
            for l in f.loops:
                l[uvl].uv = l[uvl].uv * kf
    bmesh.update_edit_mesh(body.data)
    bpy.ops.uv.pack_islands(rotate=True, margin=0.0025)
    bpy.ops.object.mode_set(mode='OBJECT')


def _bake(body, img, kind, src=None, samples=1):
    mat = bpy.data.materials.get('bakemat') or bpy.data.materials.new('bakemat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    if src == 'pos':
        tc = nt.nodes.new('ShaderNodeTexCoord')
        nt.links.new(tc.outputs['Object'], em.inputs['Color'])
    elif src == 'nrm':
        g = nt.nodes.new('ShaderNodeNewGeometry')
        nt.links.new(g.outputs['Normal'], em.inputs['Color'])
    elif src == 'part':
        ca = nt.nodes.new('ShaderNodeVertexColor')
        ca.layer_name = 'part'
        nt.links.new(ca.outputs['Color'], em.inputs['Color'])
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    nt.nodes.active = tex
    tex.select = True
    body.data.materials.clear()
    body.data.materials.append(mat)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.render.bake.margin = 6
    sc.render.bake.margin_type = 'EXTEND'
    sc.render.bake.use_clear = True
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    if kind == 'AO':
        sc.world = sc.world or bpy.data.worlds.new('w')
        sc.world.light_settings.distance = 0.25
        bpy.ops.object.bake(type='AO')
    else:
        bpy.ops.object.bake(type='EMIT')
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def bake_and_paint(cid, C, J, body, tex):
    _uv(body, J['s'])
    imgs = {}
    for n in ('pos', 'nrm', 'part', 'ao'):
        imgs[n] = bpy.data.images.new('bake_' + n, tex, tex, float_buffer=True, alpha=False)
        imgs[n].colorspace_settings.name = 'Non-Color'
    pos = _bake(body, imgs['pos'], 'EMIT', 'pos')
    nrm = _bake(body, imgs['nrm'], 'EMIT', 'nrm')
    part = _bake(body, imgs['part'], 'EMIT', 'part')
    bpy.context.scene.cycles.samples = 48
    ao = _bake(body, imgs['ao'], 'AO', samples=48)
    if os.environ.get('CADEM_DEBUG'):
        from PIL import Image as _I
        _I.fromarray((np.clip(ao[::-1, :, 0], 0, 1) * 255).astype(np.uint8)).save('/tmp/prev/ao.png')
        _I.fromarray((np.clip(part[::-1, :, 0] * 4, 0, 1) * 255).astype(np.uint8)).save('/tmp/prev/part.png')
    for im in imgs.values():
        bpy.data.images.remove(im)
    P = pos[..., :3].reshape(-1, 3)
    N = nrm[..., :3].reshape(-1, 3)
    pid = np.round(part[..., 0].reshape(-1) * 32).astype(int)
    A = ao[..., 0].reshape(-1)
    rgb = np.zeros((len(P), 3), np.float32)
    m = pid > 0
    rgb[m] = texture(C, J, P[m], N[m], pid[m], A[m])
    import detail
    M = detail.masks(C, J, P[m], pid[m])
    rgb[m], wet = detail.gore(C, J, P[m], N[m], pid[m], rgb[m], M)
    hgt = np.full(len(P), 0.5, np.float32)
    hgt[m] = detail.height(C, J, P[m], N[m], pid[m], M)
    rgh = np.full(len(P), 0.7, np.float32)
    rgh[m] = detail.rough(C, J, P[m], N[m], pid[m], M, wet)
    global MAPS
    MAPS = {'normal': _bake_normal(body, hgt, tex, cid, C), 'rough': _save(cid + '_rm', np.stack([np.zeros_like(rgh), rgh, np.zeros_like(rgh)], 1), tex, True)}
    img = bpy.data.images.new(cid + '_tex', tex, tex, alpha=False)
    # sRGB
    px = np.concatenate([np.clip(rgb, 0, 1), np.ones((len(P), 1), np.float32)], 1)  # màu tô thẳng theo sRGB
    img.pixels.foreach_set(px.ravel())
    path = os.path.join('/tmp', cid + '_tex.png')
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return img


MAPS = {}


def _save(name, rgb, tex, linear=False):
    img = bpy.data.images.new(name, tex, tex, alpha=False)
    if linear:
        img.colorspace_settings.name = 'Non-Color'
    px = np.concatenate([np.clip(rgb, 0, 1), np.ones((len(rgb), 1), np.float32)], 1).astype(np.float32)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join('/tmp', name + '.png')
    img.file_format = 'PNG'
    img.save()
    return img


def _bake_normal(body, hgt, tex, cid, C):
    """Bản đồ pháp tuyến (không gian tiếp tuyến) nướng từ độ cao qua nút Bump."""
    himg = bpy.data.images.new('height', tex, tex, float_buffer=True, alpha=False)
    himg.colorspace_settings.name = 'Non-Color'
    himg.pixels.foreach_set(np.concatenate([hgt[:, None]] * 3 + [np.ones((len(hgt), 1))], 1).astype(np.float32).ravel())
    nimg = bpy.data.images.new(cid + '_nrm', tex, tex, alpha=False)
    nimg.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new('bakeN')
    mat.use_nodes = True
    nt = mat.node_tree
    b = nt.nodes['Principled BSDF']
    ht = nt.nodes.new('ShaderNodeTexImage'); ht.image = himg; ht.interpolation = 'Cubic'
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 1.0
    bump.inputs['Distance'].default_value = C.get('bump', 0.0025)
    nt.links.new(ht.outputs['Color'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    tgt = nt.nodes.new('ShaderNodeTexImage'); tgt.image = nimg
    nt.nodes.active = tgt
    body.data.materials.clear(); body.data.materials.append(mat)
    sc = bpy.context.scene
    sc.cycles.samples = 4
    sc.render.bake.normal_space = 'TANGENT'
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.bake(type='NORMAL')
    nimg.filepath_raw = os.path.join('/tmp', cid + '_nrm.png')
    nimg.file_format = 'PNG'
    nimg.save()
    bpy.data.images.remove(himg)
    return nimg


# ---------------- tô màu ----------------
def mix(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) else t
    return a * (1 - t) + b * t


def texture(C, J, P, N, pid, A):
    n = len(P)
    s, hC, hipH, k = J['s'], J['hC'], J['hipH'], J['k']
    skin = np.array(C['skin'], np.float32)
    col = np.tile(skin, (n, 1))
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    big = fbm(P, 6, 3, 1)
    mid = fbm(P, 40, 3, 2)
    fine = noise3(P, 700, 3)
    # ---- da ----
    col *= (0.9 + 0.2 * big)[:, None] * (0.95 + 0.1 * mid)[:, None]
    blush = np.array([1.06, 0.82, 0.8])
    hx, hy, hz = x, y, z - hC
    isHead = pid == PART['head']
    isEar = pid == PART['ear']
    hand = pid == PART['hand']
    red = np.zeros(n)
    red += 0.6 * hand * smooth(J['WL'][2] - 0.08 * k, J['WL'][2] - 0.2 * k, z)
    red += 0.5 * isEar
    ex, ez = J['L']['eye']
    mz = J['L']['mouth']
    front = smooth(0.0, 0.5, -N[:, 1])
    for sx in (-1, 1):
        red += isHead * 0.7 * gauss(hx, hz, sx * 0.042 * s, -0.025 * s, 0.018 * s, 0.014 * s) * front
    red += isHead * 0.6 * gauss(hx, hz, 0, -0.036 * s, 0.01 * s, 0.008 * s)
    if not C.get('ghost'):
        col = mix(col, col * blush, np.clip(red, 0, 1) * 0.55)
    if C.get('ghost') and C.get('outfit') != 'shade':
        # gân xanh tím dưới da
        vein = np.exp(-((fbm(P, 22, 3, 9) - 0.5) / 0.012) ** 2)
        col = mix(col, col * np.array([0.55, 0.62, 0.72]), vein * 0.55)
        col = mix(col, col * np.array([0.8, 0.78, 0.7]), smooth(0.45, 0.8, mid) * 0.5)
    # ---- mặt ----
    col = face(C, J, P, N, pid, col, isHead, front, mid, fine)
    # ---- quần áo ----
    col = clothes(C, J, P, N, pid, col, big, mid, fine)
    # ---- tóc ----
    hair = pid == PART['hair']
    if hair.any():
        hc = np.array(C['hairCol'], np.float32)
        streak = noise3(P * np.array([1, 1, 0.12]), 900, 11) * 0.6 + noise3(P, 250, 12) * 0.4
        hcol = hc * (0.55 + 0.9 * streak)[:, None]
        hcol += (0.08 + 0.4 * hc.mean()) * smooth(0.4, 0.95, N[:, 2])[:, None] * (0.5 + streak)[:, None] * (0.08 if C.get('ghost') else 0.5)
        if hc.mean() > 0.5:   # tóc bạc lẫn sợi đen
            hcol = mix(hcol, hc * 0.35, smooth(0.6, 0.8, noise3(P, 600, 13)) * 0.5)
        col[hair] = hcol[hair]
    # AO + bẩn
    col *= (0.38 + 0.62 * A ** 1.2)[:, None]
    if C.get('outfit') == 'shade':
        col = np.tile(np.array(C['skin'], np.float32), (n, 1)) * (0.6 + 1.2 * mid)[:, None] * (0.5 + 0.5 * A)[:, None]
        col += np.array([0.03, 0.0, 0.0]) * smooth(0.6, 0.9, big)[:, None]
    return np.clip(col, 0, 1)


def face(C, J, P, N, pid, col, isHead, front, mid, fine):
    s, hC = J['s'], J['hC']
    x, y, z = P[:, 0], P[:, 1], P[:, 2] - hC
    ex, ez = J['L']['eye']
    mz = J['L']['mouth']
    fem = C.get('female')
    H = isHead & (y < 0.0)
    hcol = np.array(C['hairCol'], np.float32)
    # môi
    mw = 0.024 * s * C.get('face', {}).get('mouthW', 1.0)
    bow = 0.0015 * s * np.exp(-(x / (0.006 * s)) ** 2)
    up = ((x / mw) ** 2 + ((z - mz - 0.0035 * s) / (0.0065 * s + bow)) ** 2)
    lo = ((x / (mw * 0.92)) ** 2 + ((z - mz + 0.0045 * s) / (0.0075 * s)) ** 2)
    lipM = np.clip(1 - np.minimum(up, lo), 0, 1) ** 0.6 * H
    lipc = np.array(C.get('lipsCol', (C['skin'][0] * 0.78, C['skin'][1] * 0.5, C['skin'][2] * 0.48)), np.float32)
    if C.get('ghost'):
        lipc = np.array([0.32, 0.3, 0.33])
    col = mix(col, lipc * (0.85 + 0.3 * mid)[:, None], lipM * 0.9)
    # khe miệng (khi há/cười toác thì dải này giãn ra thành lỗ tối)
    wb = 0.0011 * s if not C.get('grin') else 0.0042 * s
    band = np.clip(1 - (x / (mw * (1.05 if not C.get('grin') else 1.0))) ** 2, 0, 1)
    mouth = (np.abs(z - mz) < wb * band + 0.0002) & H & (np.abs(x) < mw * 1.02)
    mcol = np.array([0.09, 0.02, 0.02])
    col[mouth] = mcol
    if C.get('grin'):
        teeth = mouth & (np.sin(x / (0.0042 * s) * np.pi) > -0.2) & (np.abs(z - mz) > 0.0006 * s)
        col[teeth] = np.array([0.62, 0.58, 0.44]) * (0.8 + 0.3 * fine[teeth, None])
    # lông mày
    for sx in (-1, 1):
        u = (sx * x - 0.012 * s) / (0.043 * s)
        zb = ez + 0.0175 * s + 0.004 * s * np.sin(np.clip(u, 0, 1) * np.pi * 0.9) - 0.003 * s * np.clip(u - 0.7, 0, 1)
        th = (0.0028 if fem else 0.0042) * s * (1.1 - 0.6 * np.clip(u, 0, 1)) * C.get('face', {}).get('brow', 1.0) ** 0.3
        bmask = smooth(th, th * 0.45, np.abs(z - zb)) * smooth(0, 0.08, u) * smooth(1.0, 0.85, u) * H
        streak = noise3(P * np.array([0.2, 1, 1.6]), 1400, 21)
        bcol = hcol * 0.9 + 0.03 if hcol.mean() < 0.5 else hcol * 0.7
        col = mix(col, bcol, np.clip(bmask * (0.55 + 0.6 * streak), 0, 1))
    # mắt: viền mi + nếp mí + quầng
    r = J['eyeR']
    for c in J['eyes']:
        cc = c + np.array([0, J['eyeDepth'] * s, 0]) - np.array([0, 0, hC])
        d = np.sqrt((x - cc[0]) ** 2 + (y - cc[1]) ** 2 + (z - cc[2]) ** 2) - r
        upper = z > cc[2] - 0.0025 * s
        lash = (d < 0.0016 * s) & H
        col = np.where((lash & upper)[:, None], np.array([0.04, 0.03, 0.03]), col)
        col = np.where((lash & ~upper)[:, None], col * 0.6, col)
        crease = (d > 0.0025 * s) & (d < 0.005 * s) & (z > cc[2] + 0.004 * s) & H
        col = np.where(crease[:, None], col * 0.82, col)
        bags = gauss(x, z, cc[0], cc[2] - 0.011 * s, 0.012 * s, 0.006 * s) * H
        tint = np.array([0.72, 0.6, 0.62])
        col = mix(col, col * tint, bags * (0.25 + 0.35 * C.get('tired', 0.0)))
        if C.get('hollow'):
            hole = np.exp(-(((x - cc[0]) ** 2 + (z - cc[2]) ** 2) / (0.016 * s) ** 2)) * H
            col = mix(col, np.array([0.01, 0.01, 0.012]), np.clip(hole * 1.5, 0, 1))
            # vệt đen chảy từ mắt xuống
            tear = np.exp(-((x - cc[0] - 0.002 * s * np.sin(z * 300)) / (0.0018 * s)) ** 2) * (z < cc[2]) * (z > cc[2] - 0.07 * s) * H
            col = mix(col, np.array([0.06, 0.0, 0.0]), np.clip(tear * (1 - (cc[2] - z) / (0.08 * s)), 0, 1))
        if C.get('glow'):
            hole = np.exp(-(((x - cc[0]) ** 2 + (z - cc[2]) ** 2) / (0.02 * s) ** 2)) * H
            col = mix(col, np.array([0.0, 0.0, 0.0]), np.clip(hole * 1.3, 0, 1))
    # râu lún phún
    st = C.get('stubble', 0)
    if st and not fem:
        jaw = smooth(mz + 0.02 * s, mz + 0.005 * s, z) * (1 - lipM) * smooth(-0.02, 0.05, -y) * smooth(0.0, 0.03, 0.06 - np.abs(x) / s + 0.02)
        jaw = np.maximum(jaw, gauss(x, z, 0, mz + 0.011 * s, 0.017 * s, 0.003 * s) * (1 - lipM))
        jaw *= isHead
        dots = smooth(0.45, 0.75, noise3(P, 2400, 31))
        col = mix(col, col * np.array([0.55, 0.55, 0.6]), jaw * (0.35 + 0.5 * dots) * st)
    # nếp nhăn tuổi già
    age = C.get('age', 0)
    if age:
        fore = smooth(ez + 0.03 * s, ez + 0.04 * s, z) * (1 - smooth(ez + 0.07 * s, ez + 0.08 * s, z)) * H
        lines = np.exp(-((np.sin((z + 0.002 * np.sin(x * 200)) / (0.0075 * s) * np.pi)) / 0.15) ** 2)
        col = mix(col, col * 0.7, fore * lines * 0.5 * age)
        for sx in (-1, 1):
            cf = gauss(x, z, sx * 0.058 * s, ez, 0.008 * s, 0.012 * s) * H
            rays = np.exp(-((np.sin(np.arctan2(z - ez, sx * x - 0.05 * s) * 9)) / 0.25) ** 2)
            col = mix(col, col * 0.72, cf * rays * 0.6 * age)
            nl = np.exp(-((np.abs(x) - (0.021 + 0.25 * np.clip(ez - 0.035 * s - z, 0, 1)) * s) / (0.0015 * s)) ** 2) * (z < -0.035 * s) * (z > mz - 0.008 * s) * H
            col = mix(col, col * 0.75, nl * 0.6 * age)
        spots = smooth(0.8, 0.86, noise3(P, 180, 41)) * isHead * age
        col = mix(col, col * np.array([0.8, 0.68, 0.58]), spots * 0.35)
    # mũi: lỗ mũi tối
    for sx in (-1, 1):
        nos = gauss(x, z, sx * 0.007 * s, -0.041 * s, 0.003 * s, 0.0018 * s) * H
        col = mix(col, np.array([0.12, 0.05, 0.04]), np.clip(nos * 1.4, 0, 1) * smooth(-0.2, 0.3, -N[:, 2]))
    return col


def clothes(C, J, P, N, pid, col, big, mid, fine):
    s, hC, hipH, k = J['s'], J['hC'], J['hipH'], J['k']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    of = C.get('outfit')
    shirt = np.array(C.get('shirt', (0.5, 0.5, 0.5)), np.float32)
    pants = np.array(C.get('pantsCol', (0.15, 0.15, 0.15)), np.float32)
    shoe = np.array(C.get('shoe', (0.1, 0.1, 0.1)), np.float32)
    weave = (0.92 + 0.12 * fine)[:, None] * (0.9 + 0.2 * mid)[:, None]
    nb = J['neckBase']
    torso = pid == PART['torso']
    arm = pid == PART['arm']
    leg = pid == PART['leg']
    foot = pid == PART['foot']
    # vùng áo trên thân: tới cổ (cổ áo chữ V với áo đồng phục / sơ mi)
    vneck = (y < 0) & (np.abs(x) < 0.03 * k * np.clip((z - (nb - 0.09 * k)) / (0.09 * k), 0, 1)) & (z > nb - 0.09 * k)
    shirtM = torso & (z < nb + 0.01)
    if of in ('uniform', 'plaid'):
        shirtM &= ~vneck
    if of in ('rags', 'shade'):
        shirtM = torso & (z < hipH + 0.02 * k)
    if of == 'gown':
        shirtM = torso & (z < nb - 0.02 * k) & ~((y < 0) & (z > nb - 0.07 * k - 0.04 * k * (1 - (x / (0.08 * k)) ** 2)))
    sl = C.get('sleeve', 0.3)
    S = J['SL']
    Wr = J['WL']
    zEnd = S[2] - (S[2] - Wr[2]) * sl
    sleeveM = arm & (z > zEnd) & (sl > 0)
    garment = shirtM | sleeveM | (pid == PART['collar']) | (pid == PART['skirt']) | (pid == PART['hood'])
    base = shirt
    gc = np.tile(base, (len(P), 1)) * weave
    if of == 'plaid':
        u = x / 0.028 + 0.3
        v = z / 0.028
        stripeA = (np.abs(np.sin(u * np.pi)) < 0.22) | (np.abs(np.sin(v * np.pi)) < 0.22)
        stripeB = (np.abs(np.sin(u * np.pi * 0.5 + 0.8)) < 0.08) | (np.abs(np.sin(v * np.pi * 0.5 + 0.8)) < 0.08)
        gc = np.where(stripeA[:, None], mix(gc, np.array([0.72, 0.66, 0.54]) * weave, 0.55), gc)
        gc = np.where(stripeB[:, None], np.array([0.35, 0.08, 0.06]) * weave, gc)
        btn = torso & (np.abs(x) < 0.006) & (np.abs(np.sin(z / 0.07 * np.pi)) < 0.12) & (y < 0)
        gc[btn] = np.array([0.85, 0.82, 0.75])
    if of == 'jacket':
        zip_ = torso & (np.abs(x) < 0.004) & (y < 0)
        gc[zip_] = np.array([0.45, 0.45, 0.47])
        inner = torso & (np.abs(x) < 0.04 * k) & (y < 0) & (z > nb - 0.12 * k)
        gc[inner] = np.array(C.get('inner', (0.6, 0.6, 0.6))) * weave[inner]
        for sx in (-1, 1):
            pk = torso & (np.abs(x - sx * 0.08 * k) < 0.045 * k) & (np.abs(z - (hipH + 0.1 * k)) < 0.045 * k) & (y < 0)
            edge = pk & ((np.abs(np.abs(x - sx * 0.08 * k) - 0.045 * k) < 0.004) | (np.abs(np.abs(z - (hipH + 0.1 * k)) - 0.045 * k) < 0.004))
            gc[edge] *= 0.55
        cuff = arm & (z < zEnd + 0.05 * k)
        gc[cuff] *= 0.75
        gc *= (0.95 + 0.15 * smooth(0.55, 0.8, big))[:, None]  # sờn bạc
    if of == 'uniform':
        plack = torso & (np.abs(x) < 0.012) & (y < 0) & (z > nb - 0.11 * k)
        gc[plack] *= 0.85
    if of == 'raincoat':
        wet = noise3(P * np.array([1, 1, 0.08]), 200, 51)
        gc *= (0.8 + 0.4 * wet)[:, None]
        seam = (np.abs(x) < 0.003) | (np.abs(np.abs(x) - 0.13 * k) < 0.003)
        gc[seam & garment] *= 0.6
    if of in ('gown', 'rags', 'shade') or C.get('dirt'):
        dirt = smooth(0.5, 0.85, fbm(P, 9, 4, 61)) * C.get('dirt', 1.0)
        dirt += smooth(0.5, 0.0, z) * 0.6 * (of == 'gown')
        gc = mix(gc, gc * np.array([0.55, 0.47, 0.36]), np.clip(dirt, 0, 1))
    if C.get('blood'):
        b = smooth(0.66, 0.74, fbm(P, 14, 4, 71)) * (smooth(hipH + 0.45 * k, hipH + 0.2 * k, z) + smooth(0.35, 0.0, z))
        drip = np.exp(-((np.sin(x * 140 + 1.3) - 0.97) / 0.02) ** 2) * smooth(0.65, 0.4, z) * (z > 0.05)
        drip *= smooth(0.62, 0.72, noise3(P * np.array([1, 1, 0]), 5, 72))  # chỉ vài vệt chảy
        gc = mix(gc, np.array([0.22, 0.01, 0.01]), np.clip(b + drip * 0.6, 0, 1))
    if of == 'gown':
        # vải mỏng: hằn thớ dọc
        gc *= (0.9 + 0.12 * noise3(P * np.array([1, 1, 0.1]), 120, 81))[:, None]
    col = np.where(garment[:, None], gc, col)
    # quần
    if C.get('pants', 1) != 0:
        A = J['AL']
        pantsM = leg & (z > A[2] + 0.02)
        pc = np.tile(pants, (len(P), 1)) * weave
        crease = np.exp(-((np.abs(x) - 0.088 * k) / 0.004) ** 2) * (y < 0)
        pc *= (1 - 0.25 * crease)[:, None]
        pc *= (0.85 + 0.25 * smooth(0.5, 0.8, big))[:, None]
        col = np.where(pantsM[:, None], pc, col)
        col = np.where((torso & (z < hipH + 0.02 * k))[:, None] & (of not in ('gown',)), pc, col)
        belt = torso & (np.abs(z - (hipH + 0.03 * k)) < 0.012 * k) & (of in ('plaid', 'uniform', 'jacket'))
        col[belt] = np.array([0.06, 0.05, 0.045])
        bk = belt & (np.abs(x) < 0.02) & (y < 0)
        col[bk] = np.array([0.6, 0.55, 0.4])
    # giày / chân trần
    if C.get('shoes', True):
        sc = np.tile(shoe, (len(P), 1)) * (0.9 + 0.2 * mid)[:, None]
        sole = foot & (z < 0.012)
        sc[sole] = np.array([0.2, 0.19, 0.18]) if shoe.mean() < 0.5 else np.array([0.5, 0.5, 0.5])
        col = np.where(foot[:, None], sc, col)
        sock = leg & (z < J['AL'][2] + 0.03) & (z > 0.06 * k)
        col[sock] = np.array([0.1, 0.1, 0.1]) if of != 'plaid' else col[sock]
    else:
        toes = foot & (y < J['AL'][1] - 0.12 * k)
        nail = toes & (np.abs(np.sin(x * 420)) > 0.8) & (z > 0.018)
        col[nail] = col[nail] * 0.6 + np.array([0.1, 0.1, 0.08])
        mud = foot & (z < 0.03)
        col[mud] = col[mud] * 0.35
    # tạp dề + bảng tên
    ap = pid == PART['apron']
    if ap.any():
        ac = np.array([0.9, 0.91, 0.89]) * weave * (0.92 + 0.1 * noise3(P * np.array([1, 1, 0.2]), 60, 91))[:, None]
        if C.get('dirt'):
            ac = mix(ac, ac * np.array([0.6, 0.55, 0.45]), smooth(0.55, 0.85, fbm(P, 10, 3, 92)))
        zt = hipH + J['tl'] * 0.66
        tag = ap & (np.abs(x - 0.045 * k) < 0.028) & (np.abs(z - (zt - 0.045)) < 0.011)
        ac[tag] = np.array([0.95, 0.72, 0.12])
        txt = tag & (np.abs(z - (zt - 0.045)) < 0.004) & (np.abs(np.sin(x * 900)) > 0.4) & (np.abs(x - 0.045 * k) < 0.022)
        ac[txt] = np.array([0.1, 0.08, 0.05])
        pocket = ap & (np.abs(z - (hipH - 0.05 * k)) < 0.05 * k) & (np.abs(x) < 0.09 * k)
        ac[pocket & (np.abs(np.abs(z - (hipH - 0.05 * k)) - 0.05 * k) < 0.004)] *= 0.7
        ac[pocket & (np.abs(x) < 0.003)] *= 0.75
        col = np.where(ap[:, None], ac, col)
    fr = pid == PART['frame']
    col[fr] = np.array([0.05, 0.045, 0.04])
    tg = pid == PART['tag']
    col[tg] = np.array([0.5, 0.06, 0.08])
    return col


# ---------------- vật liệu ----------------
def body_material(cid, C, img):
    m = bpy.data.materials.new(cid + '_mat')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tx = nt.nodes.new('ShaderNodeTexImage')
    tx.image = img
    nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.35 if C.get('outfit') == 'raincoat' else 0.62
    if C.get('outfit') == 'shade':
        bsdf.inputs['Specular IOR Level'].default_value = 0.05   # bóng đen hút sáng
    bsdf.inputs['Metallic'].default_value = 0.0
    if MAPS:
        rm = nt.nodes.new('ShaderNodeTexImage'); rm.image = MAPS['rough']
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(rm.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
        nm = nt.nodes.new('ShaderNodeTexImage'); nm.image = MAPS['normal']
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(nm.outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    m.use_backface_culling = False
    return m


def hair_image(C, W=256, H=1024, seed=21):
    """Texture lọn tóc: 4 cột, mỗi cột ~16 sợi mảnh, gốc dày, ngọn so le, kênh alpha = sợi."""
    rng = np.random.default_rng(seed)
    v = (np.arange(H) + 0.5) / H
    col = np.zeros((H, W, 3), np.float32)
    al = np.zeros((H, W), np.float32)
    base = np.array(C.get('hairCol', (0.02, 0.02, 0.02)), np.float32)
    x = np.arange(W)
    for c in range(4):
        for k in range(18):
            cx = c * W / 4 + rng.uniform(4, W / 4 - 4)
            wob = rng.uniform(0.6, 2.4) * np.sin(v * rng.uniform(4, 11) + rng.uniform(0, 6)) + rng.uniform(-3, 3) * v ** 2
            wid = rng.uniform(0.7, 1.9) * (1 - 0.55 * v)
            end = rng.uniform(0.62, 1.0)
            fade = np.clip((end - v) / 0.08, 0, 1)
            d = np.abs(x[None, :] - (cx + wob)[:, None])
            a = np.clip(wid[:, None] + 0.5 - d, 0, 1) * fade[:, None]
            # lọn có thể tách/bết
            a *= (0.75 + 0.25 * rng.random())
            sh = rng.uniform(0.4, 1.1)
            c3 = base * sh + 0.012 * np.exp(-((v - rng.uniform(0.1, 0.5)) / 0.06) ** 2)[:, None]
            m = a > al
            col[m] = np.broadcast_to(c3[:, None, :], (H, W, 3))[m]
            al = np.maximum(al, a)
    # gốc dày đặc hơn
    al = np.maximum(al, np.clip(1 - v / 0.12, 0, 1)[:, None] * 0.9 * (np.mod(x, W // 4) > 2)[None, :])
    col[al > 0] = np.maximum(col[al > 0], base * 0.8)
    img = bpy.data.images.new('hairtex', W, H, alpha=True)
    px = np.concatenate([col, al[..., None]], 2)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.filepath_raw = '/tmp/hairtex.png'
    img.file_format = 'PNG'
    img.save()
    return img


def hair_material(C):
    m = bpy.data.materials.new('hair_mat')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = hair_image(C)
    rnd = nt.nodes.new('ShaderNodeMath'); rnd.operation = 'ROUND'
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    nt.links.new(t.outputs['Alpha'], rnd.inputs[0])
    nt.links.new(rnd.outputs[0], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = 0.55
    try:
        b.inputs['Specular IOR Level'].default_value = 0.3
    except Exception:
        pass
    try:
        m.surface_render_method = 'DITHERED'
    except Exception:
        m.blend_method = 'CLIP'
    m.use_backface_culling = False
    return m


def extra_material(C, name):
    if name.startswith('strands'):
        return hair_material(C)
    m = bpy.data.materials.new(name + '_mat')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    if name.startswith('lens'):
        b.inputs['Base Color'].default_value = (0.75, 0.82, 0.9, 1)
        b.inputs['Roughness'].default_value = 0.05
        b.inputs['Alpha'].default_value = 0.22
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            m.blend_method = 'BLEND'
    return m


def eye_material(C):
    S = 256
    yy, xx = np.mgrid[0:S, 0:S]
    u = (xx + 0.5) / S - 0.5
    v = (yy + 0.5) / S - 0.5
    r = np.sqrt(u * u + v * v)
    a = np.arctan2(v, u)
    iris = np.array(C.get('iris', (0.2, 0.12, 0.06)))
    sclera = np.array([0.88, 0.85, 0.8]) if not C.get('ghost') else np.array([0.72, 0.74, 0.68])
    col = np.tile(sclera, (S, S, 1))
    vein = (np.abs(np.sin(a * 23 + r * 30)) < 0.05) & (r > 0.33)
    col[vein] = col[vein] * 0.85 + np.array([0.12, 0.0, 0.0])
    col *= (1 - 0.25 * np.clip((r - 0.3) / 0.2, 0, 1))[..., None]
    ir = 0.27
    fib = 0.75 + 0.35 * np.abs(np.sin(a * 37)) * np.abs(np.sin(a * 13 + 1))
    ic = iris * fib[..., None] * (0.7 + 0.6 * (r / ir))[..., None]
    col = np.where((r < ir)[..., None], ic, col)
    col = np.where(((r > ir - 0.02) & (r < ir))[..., None], ic * 0.35, col)
    col = np.where((r < 0.09)[..., None], np.array([0.01, 0.01, 0.01]), col)
    if C.get('glow'):
        col = np.tile(np.array(C['glow']), (S, S, 1)) * (0.6 + 0.4 * (r < 0.3))[..., None]
    img = bpy.data.images.new('eye_tex', S, S, alpha=False)
    px = np.concatenate([col, np.ones((S, S, 1))], 2).astype(np.float32)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = '/tmp/eye_tex.png'
    img.file_format = 'PNG'
    img.save()
    m = bpy.data.materials.new('eye_mat')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tx = nt.nodes.new('ShaderNodeTexImage')
    tx.image = img
    nt.links.new(tx.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.08
    if C.get('glow'):
        nt.links.new(tx.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 4.0
    return m


# ---------------- ảnh xem trước ----------------
def preview(cid, rig, out_dir, keys=None):
    os.makedirs(out_dir, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 640, 900
    sc.view_settings.view_transform = 'Standard'
    w = sc.world or bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.03, 0.035, 0.04, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    body = [o for o in sc.objects if o.type == 'MESH' and o.name.endswith('_body')][0]
    h = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    for nm, loc, en in (('key', (-1.2, -2.0, h + 0.4), 160), ('rim', (1.4, 1.5, h + 0.2), 140), ('fill', (1.6, -1.6, 0.8), 40)):
        ld = bpy.data.lights.new(nm, 'AREA')
        ld.energy = en
        ld.size = 1.5
        lo = bpy.data.objects.new(nm, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, h * 0.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    shots = [('full', Vector((0.9, -3.2, h * 0.55)), Vector((0, 0, h * 0.5)), 40),
             ('face', Vector((0.22, -0.75, h - 0.1)), Vector((0, 0, h - 0.12)), 55)]
    for name, cpos, tgt, lens in shots:
        cam.location = cpos
        cam.rotation_euler = (tgt - cpos).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = os.path.join(out_dir, f'{cid}-{name}.png')
        bpy.ops.render.render(write_still=True)
    # ảnh 'không khí': tối, đèn lạnh hắt từ dưới, viền đỏ mờ (gần cách nhìn trong game)
    for o in [o for o in sc.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.004, 0.005, 0.006, 1)
    for nm, loc, en, colr, sz in (('under', (0.25, -0.9, h - 0.75), 55, (0.75, 0.88, 1.0), 0.25),
                                  ('red', (-0.9, 0.9, h + 0.1), 30, (1.0, 0.12, 0.08), 0.6)):
        ld = bpy.data.lights.new(nm, 'AREA')
        ld.energy = en
        ld.size = sz
        ld.color = colr
        lo = bpy.data.objects.new(nm, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, h - 0.12)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    for name, cpos, tgt, lens in (('mood', Vector((0.12, -0.62, h - 0.14)), Vector((0, 0, h - 0.16)), 50),
                                  ('moodfull', Vector((0.5, -2.4, h * 0.6)), Vector((0, 0, h * 0.55)), 35)):
        cam.location = cpos
        cam.rotation_euler = (tgt - cpos).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = os.path.join(out_dir, f'{cid}-{name}.png')
        bpy.ops.render.render(write_still=True)
    if keys and body.data.shape_keys:
        for kn in keys:
            for kb in body.data.shape_keys.key_blocks:
                kb.value = 1.0 if kb.name == kn else 0.0
            name, cpos, tgt, lens = shots[1]
            cam.location = cpos
            cam.rotation_euler = (tgt - cpos).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(out_dir, f'{cid}-face-{kn}.png')
            bpy.ops.render.render(write_still=True)
        for kb in body.data.shape_keys.key_blocks:
            kb.value = 0.0
