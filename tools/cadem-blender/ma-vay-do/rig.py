# Gắn xương + 4 chuyển động cho ma váy đỏ (Đèn Khuya).
import bpy, math, numpy as np, os, sys
from mathutils import Vector, Euler, Quaternion
OUT = '/tmp/rig/out'; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath='/tmp/rig/tach.blend')
ob = bpy.data.objects['than']; tay = bpy.data.objects['tay']
for o, r in ((ob, 0.12), (tay, 0.3)):
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True)
    m = o.modifiers.new('giam', 'DECIMATE'); m.ratio = r; bpy.ops.object.modifier_apply(modifier=m.name)
def coords(o):
    n = len(o.data.vertices); c = np.zeros(n * 3, np.float32); o.data.vertices.foreach_get('co', c); c = c.reshape(-1, 3)
    return c[:, 0] - 0.015, c[:, 1], c[:, 2]
X, Y, Z = coords(ob); ax = np.abs(X); me = ob.data
print('verts', len(X), len(tay.data.vertices))
def ss(a, b, t): t = np.clip((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
cx = 0.015
# ---- xương ----
B = {  # tên: (đầu, đuôi, cha)
 'root': ((cx, 0, 0), (cx, 0, 0.2), None),
 'hips': ((cx, 0, 0.95), (cx, 0, 1.08), 'root'),
 'spine': ((cx, 0, 1.08), (cx, 0, 1.27), 'hips'),
 'chest': ((cx, 0, 1.27), (cx, 0, 1.48), 'spine'),
 'neck': ((cx, 0, 1.48), (cx, -0.01, 1.58), 'chest'),
 'head': ((cx, -0.01, 1.58), (cx, -0.01, 1.85), 'neck'),
 'hair1': ((cx, -0.12, 1.58), (cx, -0.13, 1.38), 'head'),
 'hair2': ((cx, -0.13, 1.38), (cx, -0.13, 1.18), 'hair1'),
 'hair3': ((cx, -0.13, 1.18), (cx, -0.12, 0.98), 'hair2'),
}
for s, nm in ((1, 'L'), (-1, 'R')):
    B['shoulder.' + nm] = ((cx + s * 0.04, 0, 1.46), (cx + s * 0.17, 0, 1.46), 'chest')
    B['upperarm.' + nm] = ((cx + s * 0.185, -0.02, 1.45), (cx + s * 0.205, -0.03, 1.2), 'shoulder.' + nm)
    B['forearm.' + nm] = ((cx + s * 0.205, -0.03, 1.2), (cx + s * 0.205, -0.08, 0.97), 'upperarm.' + nm)
    B['hand.' + nm] = ((cx + s * 0.205, -0.08, 0.97), (cx + s * 0.205, -0.1, 0.78), 'forearm.' + nm)
    B['thigh.' + nm] = ((cx + s * 0.08, 0, 0.95), (cx + s * 0.08, 0, 0.5), 'hips')
    B['shin.' + nm] = ((cx + s * 0.08, 0, 0.5), (cx + s * 0.08, 0.01, 0.06), 'thigh.' + nm)
arm = bpy.data.armatures.new('xuong'); rig = bpy.data.objects.new('xuong', arm)
bpy.context.scene.collection.objects.link(rig)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for k, (h, t, p) in B.items():
    e = arm.edit_bones.new(k); e.head = h; e.tail = t
for k, (h, t, p) in B.items():
    if p: arm.edit_bones[k].parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
# ---- trọng số (vùng ảnh hưởng) ----
W = {}
def add(k, w): W[k] = W.get(k, 0) + w
head = ss(1.5, 1.6, Z)
hairF = ((Z > 0.97) & (Y < -0.03) & (ax < 0.12)).astype(float) * ss(1.62, 1.5, Z)
sideArm = ss(0.165, 0.188, ax) * ss(0.95, 1.0, Z) * ss(1.52, 1.44, Z)
hand = ((Z > 0.7) & (Z < 0.99) & (Y < -0.05) & (ax > 0.172)).astype(float)
armM = np.zeros_like(Z)   # tay đã tách thành vật riêng
body = 1 - np.clip(head + hairF + armM, 0, 1)
body = np.clip(body, 0, 1)
for s, nm in ((1, 'L'), (-1, 'R')):
    side = (X * s > 0).astype(float)
    a = armM * side
    add('upperarm.' + nm, a * ss(1.16, 1.24, Z))
    add('forearm.' + nm, a * ss(0.93, 1.0, Z) * ss(1.24, 1.16, Z))
    add('hand.' + nm, a * ss(1.0, 0.93, Z))
    # váy theo chân: mạnh ở bên ngoài, mờ dần vào giữa và lên hông
    lg = body * ss(-0.02, 0.1, X * s) * ss(1.0, 0.75, Z)
    add('thigh.' + nm, lg * ss(0.35, 0.6, Z))
    add('shin.' + nm, lg * ss(0.6, 0.35, Z))
lgsum = sum(W.get(k, 0) for k in ('thigh.L', 'thigh.R', 'shin.L', 'shin.R'))
rest = body - lgsum
rest = np.clip(rest, 0, 1)
add('hips', rest * ss(1.12, 1.02, Z))
add('spine', rest * ss(1.02, 1.12, Z) * ss(1.32, 1.22, Z))
add('chest', rest * ss(1.22, 1.32, Z))
add('neck', head * ss(1.62, 1.55, Z) * 0.6)
add('head', head * (1 - ss(1.62, 1.55, Z) * 0.6))
hf = hairF * 0.5   # nửa theo ngực để vải giữa các lọn tóc không bị kéo giãn
add('chest', hf * ss(1.15, 1.3, Z)); add('spine', hf * ss(1.3, 1.15, Z))
add('hair1', hf * ss(1.33, 1.43, Z))
add('hair2', hf * ss(1.13, 1.23, Z) * ss(1.43, 1.33, Z))
add('hair3', hf * ss(1.23, 1.13, Z))
def apply_w(o, W):
    tot = sum(W.values()) + 1e-6
    for k, w in W.items():
        vg = o.vertex_groups.new(name=k); w = w / tot
        for i in np.nonzero(w > 0.01)[0]: vg.add([int(i)], float(w[i]), 'REPLACE')
    o.parent = rig; md = o.modifiers.new('xuong', 'ARMATURE'); md.object = rig
apply_w(ob, W)
tX, tY, tZ = coords(tay); TW = {}
for sg, nm in ((1, 'L'), (-1, 'R')):
    sd = (tX * sg > 0).astype(float)
    TW['shoulder.' + nm] = sd * ss(1.42, 1.5, tZ) * 0.5
    TW['upperarm.' + nm] = sd * ss(1.16, 1.24, tZ) * (1 - ss(1.42, 1.5, tZ) * 0.5)
    TW['forearm.' + nm] = sd * ss(0.93, 1.0, tZ) * ss(1.24, 1.16, tZ)
    TW['hand.' + nm] = sd * ss(1.0, 0.93, tZ)
apply_w(tay, TW)
# ---- chuyển động ----
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='POSE')
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
def R(name, ex=0, ey=0, ez=0):
    pb = rig.pose.bones[name]; Bq = pb.bone.matrix_local.to_quaternion()
    q = Euler((math.radians(ex), math.radians(ey), math.radians(ez))).to_quaternion()
    pb.rotation_quaternion = Bq.inverted() @ q @ Bq
def key(f, interp=None):
    for pb in rig.pose.bones:
        pb.keyframe_insert('rotation_quaternion', frame=f); pb.keyframe_insert('location', frame=f)
def reset():
    for pb in rig.pose.bones: pb.rotation_quaternion = Quaternion(); pb.location = (0, 0, 0)
def loc(name, v):   # dời theo trục thế giới
    pb = rig.pose.bones[name]; pb.location = pb.bone.matrix_local.to_quaternion().inverted() @ Vector(v)
def limp():  # tay buông thõng hơi đong đưa
    pass
acts = {}
def clip(name, frames, fn, const=False):
    rig.animation_data_create(); a = bpy.data.actions.new(name); rig.animation_data.action = a
    for f in frames:
        reset(); fn(f); key(f)
    if const:
        for fc in a.fcurves if hasattr(a, 'fcurves') else []:
            for kp in fc.keyframe_points: kp.interpolation = 'CONSTANT'
    a.use_fake_user = True; acts[name] = (a, frames[0], frames[-1])
    tr = rig.animation_data.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, frames[0], a); tr.mute = True
    rig.animation_data.action = None
S = math.sin; P = math.pi
def idle(f):  # đứng thở, đầu nghiêng dần, tóc đung đưa, lơ lửng nhẹ
    t = f / 96 * 2 * P
    R('chest', ex=1.5 * S(t)); R('spine', ey=1.5 * S(t * 0.5))
    R('neck', ey=6 + 3 * S(t * 0.5), ex=6); R('head', ey=10 + 6 * S(t * 0.5), ex=8)
    for i, b in enumerate(('hair1', 'hair2', 'hair3')): R(b, ex=3 * S(t + i * 0.8), ey=2 * S(t * 0.5 + i))
    for s in ('L', 'R'): R('upperarm.' + s, ex=2 * S(t + (s == 'R'))); R('hand.' + s, ex=4 * S(t * 2 + 1))
    loc('root', (0, 0, 0.015 * S(t)))
def walk(f):  # bước lê: chân trong váy đá, hông lắc, tay rũ trễ nhịp, đầu gục lắc
    t = f / 48 * 2 * P
    for s, sg in (('L', 1), ('R', -1)):
        R('thigh.' + s, ex=-16 * sg * S(t)); R('shin.' + s, ex=10 * max(0, sg * S(t + 0.6)))
        R('upperarm.' + s, ex=18 * sg * S(t - 1.2), ez=sg * 4); R('forearm.' + s, ex=-14 * max(0, sg * S(t - 1.6))); R('hand.' + s, ex=8 * S(t * 2))
    R('hips', ey=5 * S(t), ez=6 * S(t)); R('spine', ey=-3 * S(t)); R('chest', ex=10, ey=-4 * S(t))
    R('neck', ex=12, ey=8 * S(t + 0.5)); R('head', ex=14, ey=12 * S(t + 0.9))
    for i, b in enumerate(('hair1', 'hair2', 'hair3')): R(b, ex=-6 + 5 * S(t * 2 + i), ey=4 * S(t + i))
    loc('root', (0, 0, 0.02 * abs(S(t))))
import random
random.seed(3)
snaps = [(0, 0, 0)] + [(random.uniform(-45, 45), random.uniform(-25, 30), random.uniform(-30, 30)) for _ in range(8)]
def twitch(f):  # co giật: đầu bẻ gãy gập đột ngột, vai giật, ngón tay run
    k = min(len(snaps) - 1, f // 6); hx, hy, hz = snaps[k]
    jit = 1 if f % 2 else -1
    R('neck', ex=hx * 0.4, ey=hy * 0.5, ez=hz * 0.4); R('head', ex=hx, ey=hy, ez=hz)
    R('shoulder.L', ez=8 * (k % 2) * jit); R('shoulder.R', ez=-8 * ((k + 1) % 2) * jit)
    R('chest', ey=5 * jit * (k % 3 == 0)); R('spine', ex=6 * (k % 2))
    for s, sg in (('L', 1), ('R', -1)): R('upperarm.' + s, ex=-25 * ((k + (s == 'R')) % 3 == 0), ez=sg * 12 * (k % 2)); R('forearm.' + s, ex=-30 * (k % 2)); R('hand.' + s, ex=20 * jit, ez=10 * jit)
    for b in ('hair1', 'hair2', 'hair3'): R(b, ex=-hx * 0.3, ez=-hz * 0.2)
def lunge(f):  # lao tới: chồm người, hai tay vươn ra, đầu ngửa giật
    u = min(1, f / 10) ** 0.5 if f < 10 else 1
    R('hips', ex=6 * u); R('spine', ex=10 * u); R('chest', ex=14 * u)
    R('neck', ex=-12 * u); R('head', ex=-22 * u + (10 if f % 4 < 2 and f > 10 else 0), ez=(14 if f % 6 < 3 and f > 12 else -6) * u)
    for s, sg in (('L', 1), ('R', -1)):
        R('upperarm.' + s, ex=-80 * u, ez=sg * 8 * u); R('forearm.' + s, ex=-20 * u); R('hand.' + s, ex=-15 * u + 10 * S(f * 1.7), ez=sg * 10 * S(f))   # hai tay vươn ra chộp
    for i, b in enumerate(('hair1', 'hair2', 'hair3')): R(b, ex=(35 + 10 * i) * u)
    loc('root', (0, -0.55 * u, 0.04 * u))
clip('dung_tho', list(range(0, 97, 4)), idle)
clip('buoc_le', list(range(0, 49, 2)), walk)
clip('co_giat', list(range(0, 49, 1)), twitch)
clip('lao_toi', list(range(0, 37, 2)), lunge)
bpy.ops.object.mode_set(mode='OBJECT')
# hiển thị màu sẵn
for sc in bpy.data.screens:
    for a in sc.areas:
        for s in a.spaces:
            if s.type == 'VIEW_3D': s.shading.type = 'SOLID'; s.shading.color_type = 'VERTEX'
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/ma-vay-do-xuong.blend', compress=True)
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); tay.select_set(True); rig.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT + '/ma-vay-do-xuong.glb', export_format='GLB', use_selection=True, export_skins=True,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_apply=False)
import json; json.dump({k: [v[1], v[2]] for k, v in acts.items()}, open(OUT + '/acts.json', 'w'))
print('DONE', {k: v[1:] for k, v in acts.items()})
