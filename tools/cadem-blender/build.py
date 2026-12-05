"""Dựng nhân vật Đèn Khuya trong Blender (chạy không cần giao diện):
    python -m venv v && v/bin/pip install bpy numpy
    v/bin/python tools/cadem-blender/build.py hai vy bay ... [--preview out_dir] [--out public/cadem/models] [--tex 2048]
Cần gltfpack (npm i -g gltfpack, đặt đường dẫn vào biến GLTFPACK) để nén file; không có thì xuất GLB chưa nén.
Mỗi nhân vật: lưới có xương (khớp tên giống Actor trong actors.js), shape key nét mặt,
kết cấu nướng (vị trí → tô màu bằng hàm + AO của Cycles), xuất GLB gọn (ảnh WebP)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh, addon_utils
from mathutils import Vector, Matrix
from body import build, bones, PART
from chars import CHARS
import paint

addon_utils.enable('cycles', default_set=True)
DECIMATE = 0.5


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable('cycles', default_set=True)


def mesh_obj(name, v, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in f) for f in faces])
    me.validate()
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def activate(ob, sel=True):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(sel)


def apply_subdiv(ob, lvl):
    if lvl <= 0:
        return
    m = ob.modifiers.new('sub', 'SUBSURF')
    m.levels = lvl
    m.render_levels = lvl
    activate(ob)
    bpy.ops.object.modifier_apply(modifier=m.name)


def add_part(p):
    ob = mesh_obj(p.name, p.v, p.f)
    me = ob.data
    for bname, w in p.w.items():
        vg = ob.vertex_groups.get(bname) or ob.vertex_groups.new(name=bname)
        for i, wi in enumerate(w):
            if wi > 1e-4:
                vg.add([i], float(wi), 'REPLACE')
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    attr = me.color_attributes.new('part', 'FLOAT_COLOR', 'CORNER')
    pid = p.part / 32.0
    for c in attr.data:
        c.color = (pid, 0, 0, 1)
    for poly in me.polygons:
        poly.use_smooth = True
    if p.uv is not None:
        uvl = me.uv_layers.new(name='UVMap')
        vi = np.zeros(len(me.loops), np.int64)
        me.loops.foreach_get('vertex_index', vi)
        uvl.data.foreach_set('uv', p.uv[vi].astype(np.float32).ravel())
    if p.keys:
        ob.shape_key_add(name='Basis', from_mix=False)
        for n, kv in p.keys.items():
            sk = ob.shape_key_add(name=n, from_mix=False)
            sk.data.foreach_set('co', kv.astype(np.float32).ravel())
            sk.value = 0.0
        ob.active_shape_key_index = 0
    apply_subdiv(ob, p.subdiv)
    if not p.keys and p.mat != 'hair' and len(ob.data.polygons) > 400 and DECIMATE < 1:
        m = ob.modifiers.new('dec', 'DECIMATE')
        m.ratio = DECIMATE
        activate(ob)
        bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def make_armature(B):
    arm = bpy.data.armatures.new('rig')
    ob = bpy.data.objects.new('rig', arm)
    bpy.context.scene.collection.objects.link(ob)
    activate(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (hd, tl, par) in B.items():
        eb = arm.edit_bones.new(name)
        eb.head = Vector(hd)
        eb.tail = Vector(tl)
        eb.roll = 0
    for name, (hd, tl, par) in B.items():
        if par:
            arm.edit_bones[name].parent = arm.edit_bones[par]
            arm.edit_bones[name].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def build_char(cid, out_dir, preview_dir=None, tex=None):
    global DECIMATE
    reset()
    C = CHARS[cid]
    DECIMATE = C.get('decimate', 0.5)
    tex = tex or C.get('tex', 2048)
    parts, J = build(C)
    import extras
    parts += extras.add(C, J)
    obs = [add_part(p) for p in parts if p.mat == 'body']
    others = [p for p in parts if p.mat != 'body']
    head = [o for o in obs if o.name.startswith('head')][0]
    activate(head)
    for o in obs:
        o.select_set(True)
    bpy.ops.object.join()
    body = head
    body.name = cid + '_body'
    rig = make_armature(bones(J))
    # mắt
    eyes = make_eyes(C, J, rig)
    # phần có vật liệu riêng (kính...)
    extra_obs = []
    for p in others:
        ob = add_part(p)
        extra_obs.append(ob)
    # UV + nướng + tô
    tex_img = paint.bake_and_paint(cid, C, J, body, tex)
    mat = paint.body_material(cid, C, tex_img)
    body.data.materials.clear()
    body.data.materials.append(mat)
    head = split_head(body, cid)
    for ob in extra_obs:
        ob.data.materials.append(paint.extra_material(C, ob.name))
    # gắn xương
    for ob in [body, head] + extra_obs:
        ob.parent = rig
        m = ob.modifiers.new('arm', 'ARMATURE')
        m.object = rig
    if preview_dir:
        paint.preview(cid, rig, preview_dir)
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, cid + '.glb')
    for o in bpy.context.scene.objects:
        o.select_set(o.type in ('MESH', 'ARMATURE'))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_skins=True, export_morph=True,
                              export_morph_normal=False, export_animations=False, export_image_format='WEBP', export_image_quality=82,
                              export_yup=True, export_apply=False, export_materials='EXPORT', export_extras=False, export_tangents=False)
    if os.environ.get('CADEM_BLEND'):
        # file .blend để chỉnh tay trong Blender (texture đóng gói bên trong)
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.environ['CADEM_BLEND'], cid + '.blend'), compress=True)
    gp = os.environ.get('GLTFPACK', '/tmp/gp/node_modules/.bin/gltfpack')
    if os.path.exists(gp):
        import subprocess, shutil
        tmp = path + '.raw.glb'
        shutil.move(path, tmp)
        subprocess.run([gp, '-i', tmp, '-o', path, '-cc', '-kn', '-km', '-ke'], check=True)
        os.remove(tmp)
    print('wrote', path, os.path.getsize(path))


def split_head(body, cid):
    """Tách phần đầu (có shape key nét mặt) khỏi thân để file nhẹ: shape key chỉ nằm trên đầu."""
    activate(body)
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(body.data)
    col = bm.loops.layers.float_color.get('part')
    for f in bm.faces:
        f.select = round(f.loops[0][col][0] * 32) == PART['head']
    bmesh.update_edit_mesh(body.data)
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    head = [o for o in bpy.context.selected_objects if o != body][0]
    head.name = cid + '_head'
    activate(body)
    bpy.ops.object.shape_key_remove(all=True)
    for ob in (body, head):
        ca = ob.data.color_attributes.get('part')
        if ca:
            ob.data.color_attributes.remove(ca)
    return head


def make_eyes(C, J, rig):
    r = J['eyeR']
    obs = []
    for i, c in enumerate(J['eyes']):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=r, location=(0, 0, 0))
        ob = bpy.context.active_object
        ob.name = 'eye' + 'LR'[i]
        me = ob.data
        for poly in me.polygons:
            poly.use_smooth = True
        # UV phẳng nhìn từ trước: tròng mắt ở giữa ảnh
        uv = me.uv_layers.new(name='UVMap')
        for loop in me.loops:
            co = me.vertices[loop.vertex_index].co
            uv.data[loop.index].uv = (0.5 + co.x / (2 * r), 0.5 + co.z / (2 * r))
        # hướng nhìn hơi ra ngoài
        ob.location = Vector(tuple(c + np.array([0, J['eyeDepth'] * J['s'], 0])))
        obs.append(ob)
    activate(obs[0])
    obs[1].select_set(True)
    bpy.ops.object.join()
    ob = obs[0]
    ob.name = 'eyes'
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(paint.eye_material(C))
    vg = ob.vertex_groups.new(name='head')
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
    ob.parent = rig
    m = ob.modifiers.new('arm', 'ARMATURE')
    m.object = rig
    return ob


if __name__ == '__main__':
    args = sys.argv[1:]
    out = 'public/cadem/models'
    prev = None
    tex = None
    ids = []
    i = 0
    while i < len(args):
        if args[i] == '--out':
            out = args[i + 1]; i += 2
        elif args[i] == '--preview':
            prev = args[i + 1]; i += 2
        elif args[i] == '--tex':
            tex = int(args[i + 1]); i += 2
        else:
            ids.append(args[i]); i += 1
    for cid in ids or list(CHARS):
        build_char(cid, out, prev, tex)
