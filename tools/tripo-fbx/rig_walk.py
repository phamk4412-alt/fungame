"""Gắn xương cho Khénh bản Tripo (tư thế đang bước: chân phải trước, tay trái cầm cổ áo), tính trọng số theo khoảng cách
tới xương, làm hoạt ảnh đi bộ tại chỗ (góc chân tuyệt đối, trừ đi góc của tư thế gốc), quay video, xuất GLB.
    v/bin/python rig_walk.py IN.blend OUT_PREFIX"""
import bpy, sys, os, math, numpy as np
from mathutils import Vector, Quaternion
src, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=src)
sc = bpy.context.scene
me = [o for o in sc.objects if o.type == 'MESH'][0]

B = {  # tên: (đầu, đuôi, cha, bán kính ảnh hưởng, ưu tiên)
    'hips': ((0, 0.03, 0.84), (0, 0.03, 0.98), None, 0.24, 0.35),
    'spine': ((0, 0.03, 0.98), (0, 0.04, 1.45), 'hips', 0.30, 0.35),
    'neck': ((0, 0.04, 1.45), (0, 0.04, 1.58), 'spine', 0.10, 0.6),
    'head': ((0, 0.04, 1.58), (0, 0.06, 1.8), 'neck', 0.17, 1.0),
    'upperarm_L': ((0.17, 0.05, 1.44), (0.21, -0.14, 1.27), 'spine', 0.085, 1.0),
    'forearm_L': ((0.21, -0.14, 1.27), (0.07, -0.12, 1.52), 'upperarm_L', 0.08, 1.0),
    'upperarm_R': ((-0.17, 0.05, 1.44), (-0.21, 0.0, 1.13), 'spine', 0.085, 1.0),
    'forearm_R': ((-0.21, 0.0, 1.13), (-0.17, -0.02, 0.84), 'upperarm_R', 0.085, 1.0),
    'thigh_R': ((-0.09, 0.02, 0.92), (-0.09, -0.12, 0.5), 'hips', 0.13, 1.0),
    'shin_R': ((-0.09, -0.12, 0.5), (-0.08, -0.21, 0.11), 'thigh_R', 0.12, 1.0),
    'foot_R': ((-0.08, -0.21, 0.11), (-0.08, -0.36, 0.03), 'shin_R', 0.14, 1.0),
    'thigh_L': ((0.09, 0.05, 0.92), (0.09, 0.12, 0.5), 'hips', 0.13, 1.0),
    'shin_L': ((0.09, 0.12, 0.5), (0.08, 0.23, 0.11), 'thigh_L', 0.12, 1.0),
    'foot_L': ((0.08, 0.23, 0.11), (0.08, 0.1, 0.03), 'shin_L', 0.14, 1.0),
}

arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm); sc.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p, r, w) in B.items():
    eb = arm.edit_bones.new(n); eb.head = Vector(h); eb.tail = Vector(t)
for n, (h, t, p, r, w) in B.items():
    if p: arm.edit_bones[n].parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')

# trọng số: (1 - d/r)^2 * ưu tiên, chuẩn hoá; xa mọi xương thì theo thân
nv = len(me.data.vertices)
co = np.zeros(nv * 3); me.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
names = list(B)
W = np.zeros((nv, len(names)))
for i, n in enumerate(names):
    h, t, p, r, w = B[n]
    a, b = np.array(h), np.array(t)
    ab = b - a
    u = np.clip(((co - a) @ ab) / (ab @ ab), 0, 1)
    d = np.linalg.norm(co - (a + u[:, None] * ab), axis=1)
    W[:, i] = np.clip(1 - d / r, 0, 1) ** 2 * w
none = W.sum(1) < 1e-6
# đỉnh không gần xương nào: phần thấp (đế giày, gót) theo xương gần nhất; phần cao (áo choàng) theo thân
low = none & (co[:, 2] < 0.35)
if low.any():
    D = np.full((low.sum(), len(names)), 1e9)
    for i, n in enumerate(names):
        h, t = np.array(B[n][0]), np.array(B[n][1]); ab = t - h
        u = np.clip(((co[low] - h) @ ab) / (ab @ ab), 0, 1)
        D[:, i] = np.linalg.norm(co[low] - (h + u[:, None] * ab), axis=1)
    W[np.nonzero(low)[0], D.argmin(1)] = 1
W[none & ~low & (co[:, 2] >= 0.95), names.index('spine')] = 1
W[none & ~low & (co[:, 2] < 0.95), names.index('hips')] = 1
# mảnh rời (vỏ kiếm, dây, vạt áo) phần lớn theo thân thì cả mảnh theo thân: không bị chân kéo dãn
import scipy.sparse as _sp, scipy.sparse.csgraph as _cg
_e = np.zeros(len(me.data.edges) * 2, np.int64); me.data.edges.foreach_get('vertices', _e); _e = _e.reshape(-1, 2)
_k, _lab = _cg.connected_components(_sp.coo_matrix((np.ones(len(_e)), (_e[:, 0], _e[:, 1])), shape=(nv, nv)), directed=False)
core = [names.index(b) for b in ('hips', 'spine', 'neck', 'head')]
Wn = W / W.sum(1, keepdims=True)
coreshare = Wn[:, core].sum(1)
for c in range(_k):
    m = _lab == c
    if m.sum() < 5000 and coreshare[m].mean() > 0.6:
        z = co[m, 2].mean()
        W[m] = 0
        W[m, names.index('spine' if z >= 0.95 else 'hips')] = 1
# mỗi đỉnh chỉ thuộc MỘT chi (tay trái/phải, chân trái/phải): tránh tay dính đùi, hai ống quần dính nhau
CH = {'armL': ['upperarm_L', 'forearm_L'], 'armR': ['upperarm_R', 'forearm_R'],
      'legL': ['thigh_L', 'shin_L', 'foot_L'], 'legR': ['thigh_R', 'shin_R', 'foot_R']}
ci = {c: [names.index(b) for b in bs] for c, bs in CH.items()}
tot = np.stack([W[:, ix].sum(1) for ix in ci.values()], 1)
win = tot.argmax(1)
has = tot.max(1) > 0
for k, ix in enumerate(ci.values()):
    lose = has & (win != k)
    W[np.ix_(lose, ix)] = 0
owner = np.where(has, win, -1)
# thanh vỏ kiếm treo sau hông phải: đi theo hông, cắt khỏi ống quần
Wc = W / W.sum(1, keepdims=True)
rod = ((co[:, 0] < -0.1) & (co[:, 1] > 0.17) & (co[:, 2] > 0.3) & (co[:, 2] < 0.85)) | ((Wc[:, core].sum(1) > 0.5) & (co[:, 2] < 0.7))
print('rod verts', rod.sum())
W[rod] = 0
W[rod, names.index('hips')] = 1
owner[rod] = 99
W /= W.sum(1, keepdims=True)
# xoá các mặt nối hai chi khác nhau (màng do Tripo dính liền hai ống quần / tay với đùi)
import bmesh
bm = bmesh.new(); bm.from_mesh(me.data); bm.faces.ensure_lookup_table()
bad = []
for f in bm.faces:
    o = {owner[v.index] for v in f.verts} - {-1}
    if len(o) > 1:
        bad.append(f)
bmesh.ops.delete(bm, geom=bad, context='FACES_ONLY')
bm.to_mesh(me.data); bm.free()
print('removed bridge faces', len(bad))
for i, n in enumerate(names):
    vg = me.vertex_groups.new(name=n)
    for j in np.nonzero(W[:, i] > 0.01)[0]:
        vg.add([int(j)], float(W[j, i]), 'REPLACE')
me.parent = rig
md = me.modifiers.new('arm', 'ARMATURE'); md.object = rig


def ang(v):  # góc chân so với phương thẳng đứng, dương = hướng ra trước (-Y)
    return math.degrees(math.atan2(-v[1], -v[2]))


rest = {n: ang(np.array(B[n][1]) - np.array(B[n][0])) for n in ('thigh_L', 'thigh_R', 'shin_L', 'shin_R', 'foot_L', 'foot_R')}


def q(bone, axis, deg):
    M = rig.data.bones[bone].matrix_local.to_quaternion()
    return M.inverted() @ Quaternion(Vector(axis), math.radians(deg)) @ M


FR = 32
act = bpy.data.actions.new('di_bo'); rig.animation_data_create(); rig.animation_data.action = act
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
X, Z, Y = (1, 0, 0), (0, 0, 1), (0, 1, 0)
for f in range(FR + 1):
    p = f / FR * 2 * math.pi
    s = math.sin(p)
    rot = {}
    for side, sg, ph in (('L', 1, 0.0), ('R', -1, 0.0)):
        th = 18 * s * sg                                       # đùi: trước +, sau -
        swing = max(0.0, sg * math.cos(p - 0.3))               # pha vung chân ra trước
        knee = 5 + 38 * swing ** 1.3                           # co gối nhiều nhất giữa pha vung
        sh = th - knee
        ft = 12 * swing                                        # mũi giày hếch lên khi vung
        dt = -(th - rest['thigh_' + side])
        ds = -(sh - rest['shin_' + side]) - dt
        df = -(ft - 0.0 - rest['foot_' + side] + rest['foot_' + side]) - dt - ds + -(0 - 0)  # bàn chân giữ gần nằm ngang
        df = -(sh - rest['shin_' + side]) * 0 - (dt + ds) + ft * -1
        rot['thigh_' + side] = [(X, dt)]
        rot['shin_' + side] = [(X, ds)]
        rot['foot_' + side] = [(X, df)]
    rot['hips'] = [(Z, 5 * s)]
    rot['spine'] = [(Z, -7 * s), (X, -2)]
    rot['head'] = [(Z, 3 * s)]
    rot['upperarm_R'] = [(X, 18 * s)]          # tay phải đánh ngược chân phải
    rot['forearm_R'] = [(X, -8 - 10 * max(0, -s))]
    rot['upperarm_L'] = [(X, -3 * s)]          # tay trái vẫn giữ cổ áo
    for pb in rig.pose.bones:
        qq = Quaternion()
        for axis, d in rot.get(pb.name, []):
            qq = q(pb.name, axis, d) @ qq
        pb.rotation_quaternion = qq
        pb.keyframe_insert('rotation_quaternion', frame=f + 1)
    hb = rig.pose.bones['hips']
    up = rig.data.bones['hips'].matrix_local.to_quaternion().inverted() @ Vector((0, 0, 1))
    hb.location = up * (0.025 * abs(math.cos(p)) - 0.02)
    hb.keyframe_insert('location', frame=f + 1)
tr = rig.animation_data.nla_tracks.new(); tr.name = 'di_bo'; tr.strips.new('di_bo', 1, act)
sc.frame_start, sc.frame_end = 1, FR
sc.render.fps = 24

# GLB có xương + hoạt ảnh
for o in sc.objects: o.select_set(o in (me, rig))
bpy.ops.export_scene.gltf(filepath=out + '.glb', export_format='GLB', use_selection=True, export_skins=True,
                          export_animations=True, export_animation_mode='ACTIONS', export_image_format='WEBP',
                          export_image_quality=85, export_yup=True)
print('glb', os.path.getsize(out + '.glb'))
bpy.ops.wm.save_as_mainfile(filepath=out + '.blend', compress=True)

if not os.environ.get('VIDEO'):
    sys.exit(0)
# video: hai góc (3/4 trước, nghiêng), mỗi góc 2 chu kỳ
import subprocess, tempfile, shutil
sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 540, 810
cam = sc.camera or bpy.data.objects['cam']
tmp = tempfile.mkdtemp(); k = 0
for angd in (30, 90):
    a = math.radians(angd)
    cam.location = Vector((math.sin(a) * 4.4, -math.cos(a) * 4.4, 0.95))
    cam.rotation_euler = (Vector((0, 0, 0.9)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 50
    for lp in range(2):
        for f in range(1, FR + 1):
            sc.frame_set(f); sc.render.filepath = os.path.join(tmp, f'{k:04d}.png'); bpy.ops.render.render(write_still=True); k += 1
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '24', '-i', os.path.join(tmp, '%04d.png'), '-c:v', 'libx264',
                '-pix_fmt', 'yuv420p', '-crf', '21', out + '-di-bo.mp4'], check=True)
shutil.rmtree(tmp)
print('video done')
