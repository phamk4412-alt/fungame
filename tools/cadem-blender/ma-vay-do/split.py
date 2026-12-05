# Tách hai tay (tay áo + bàn tay) khỏi thân váy, vá lỗ hở.
import bpy, bmesh, numpy as np
bpy.ops.wm.open_mainfile(filepath='/mnt/project-files/ca-dem/ma-chan-thuc/ma-vay-do.blend')
ob = bpy.data.objects['ma_vay_do']; me = ob.data
n = len(me.vertices)
co = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
X = co[:, 0] - 0.015; Y = co[:, 1]; Z = co[:, 2]; ax = np.abs(X)
thr = np.interp(Z, [0.95, 1.0, 1.15, 1.25, 1.4, 1.47, 1.52], [0.172, 0.168, 0.172, 0.185, 0.19, 0.185, 0.2])
arm = (Z > 0.95) & (Z < 1.52) & (ax > thr)
hand = (Z > 0.7) & (Z <= 0.95) & (Y < -0.05) & (ax > 0.172)
A = arm | hand
print('arm verts', A.sum())
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
bm.faces.ensure_lookup_table()
sel = [f for f in bm.faces if sum(A[v.index] for v in f.verts) >= 2]
keep = set(f.index for f in sel)
bm2 = bm.copy()
# thân: xoá mặt tay, vá lỗ
bmesh.ops.delete(bm, geom=sel, context='FACES_ONLY')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
r = bmesh.ops.holes_fill(bm, edges=bm.edges, sides=0)
bmesh.ops.triangulate(bm, faces=r['faces'])
bm.to_mesh(me); bm.free()
# tay: giữ mặt tay
bm2.faces.ensure_lookup_table()
bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in keep], context='FACES')
r = bmesh.ops.holes_fill(bm2, edges=bm2.edges, sides=0); bmesh.ops.triangulate(bm2, faces=r['faces'])
me2 = me.copy(); bm2.to_mesh(me2); bm2.free()
tay = bpy.data.objects.new('tay', me2); bpy.context.scene.collection.objects.link(tay)
ob.name = 'than'
def clean(o, minv):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    seen = set(); drop = []
    for v in bm.verts:
        if v.index in seen: continue
        st = [v]; isl = []; seen.add(v.index)
        while st:
            u = st.pop(); isl.append(u)
            for e in u.link_edges:
                w = e.other_vert(u)
                if w.index not in seen: seen.add(w.index); st.append(w)
        if len(isl) < minv: drop += isl
    bmesh.ops.delete(bm, geom=drop, context='VERTS'); bm.to_mesh(o.data); bm.free()
    print('clean', o.name, len(drop))
clean(ob, 3000); clean(tay, 800)
for o in (ob, tay):
    for p in o.data.polygons: p.use_smooth = True
print('than', len(ob.data.vertices), 'tay', len(tay.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/rig/tach.blend', compress=True)
