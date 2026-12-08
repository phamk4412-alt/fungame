"""Tách các 'vật' trong một mô hình Tripo dạng bảng thiết kế: voxel hoá đỉnh, gom cụm liền nhau."""
import bpy, sys, numpy as np
import scipy.ndimage as nd
src, vox = sys.argv[-2], float(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
me = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
M = np.array(me.matrix_world)
n = len(me.data.vertices)
co = np.zeros(n * 3); me.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
lo = co.min(0)
idx = np.floor((co - lo) / vox).astype(int)
shape = idx.max(0) + 1
g = np.zeros(shape, bool); g[idx[:, 0], idx[:, 1], idx[:, 2]] = True
lab, k = nd.label(g, structure=np.ones((3, 3, 3)))
vl = lab[idx[:, 0], idx[:, 1], idx[:, 2]]
cnt = np.bincount(vl)
print('clusters', k)
for i in np.argsort(-cnt)[:12]:
    if i == 0: continue
    p = co[vl == i]
    print(i, cnt[i], 'min', p.min(0).round(2), 'max', p.max(0).round(2))
np.save(src + '.vl.npy', vl)
