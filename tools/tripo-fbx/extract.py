"""Giữ cụm nhân vật chính, xoay mặt về -Y, đặt chân chạm đất, chỉnh chiều cao, giảm lưới, xuất GLB + .blend + ảnh 4 góc."""
import bpy, sys, os, math, numpy as np, bmesh
from mathutils import Vector, Matrix
src, cid, height, ratio, out = sys.argv[-5], int(sys.argv[-4]), float(sys.argv[-3]), float(sys.argv[-2]), sys.argv[-1]
name = os.path.basename(out)
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
me = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
vl = np.load(src + '.vl.npy')
# áp ma trận thế giới vào lưới, bỏ các Null
me.parent = None
me.data.transform(me.matrix_world)
me.matrix_world = Matrix.Identity(4)
for o in list(bpy.context.scene.objects):
    if o.type == 'EMPTY':
        bpy.data.objects.remove(o)
bm = bmesh.new(); bm.from_mesh(me.data)
bm.verts.ensure_lookup_table()
kill = [v for v in bm.verts if vl[v.index] != cid]
bmesh.ops.delete(bm, geom=kill, context='VERTS')
bm.to_mesh(me.data); bm.free()
co = np.array([v.co[:] for v in me.data.vertices])
lo, hi = co.min(0), co.max(0)
s = height / (hi[2] - lo[2])
c = (lo + hi) / 2
T = Matrix.Rotation(math.radians(-90), 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-c[0], -c[1], -lo[2])))
me.data.transform(T)
me.name = name
me.data.name = name
bpy.context.view_layer.objects.active = me; me.select_set(True)
print('faces before', len(me.data.polygons))
if ratio < 1:
    m = me.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=m.name)
print('faces after', len(me.data.polygons))
for p in me.data.polygons:
    p.use_smooth = True
# ảnh xem trước
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.85, 0.85, 0.87, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.5
sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sc.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = 560, 1000
tgt = Vector((0, 0, height * 0.5))
pv = out + '-preview'
os.makedirs(pv, exist_ok=True)
for nm, ang in (('truoc', 0), ('ba-phan-tu', 35), ('nghieng', 90), ('sau', 180)):
    a = math.radians(ang)
    cam.location = Vector((math.sin(a) * 4.6, -math.cos(a) * 4.6, height * 0.52))
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 50
    sc.render.filepath = os.path.join(pv, nm + '.png')
    bpy.ops.render.render(write_still=True)
sc.render.resolution_x = sc.render.resolution_y = 800
cam.location = Vector((0.1, -0.75, height - 0.12)); t2 = Vector((0, 0, height - 0.14))
cam.rotation_euler = (t2 - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 60
sc.render.filepath = os.path.join(pv, 'mat.png'); bpy.ops.render.render(write_still=True)
# GLB cho game (ảnh WebP), .blend để chỉnh
for o in sc.objects: o.select_set(o == me)
bpy.ops.export_scene.gltf(filepath=out + '.glb', export_format='GLB', use_selection=True, export_image_format='WEBP',
                          export_image_quality=85, export_yup=True, export_materials='EXPORT', export_animations=False)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=out + '.blend', compress=True)
print('done', out, os.path.getsize(out + '.glb'))
