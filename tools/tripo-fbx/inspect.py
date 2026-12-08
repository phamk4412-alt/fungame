import bpy, sys, os
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=sys.argv[-1])
for o in bpy.context.scene.objects:
    info = o.type
    if o.type == 'MESH':
        me = o.data
        info += f" verts={len(me.vertices)} faces={len(me.polygons)} mats={[m.name for m in me.materials if m]} uv={len(me.uv_layers)} vgroups={len(o.vertex_groups)}"
    if o.type == 'ARMATURE':
        info += f" bones={len(o.data.bones)} {[b.name for b in o.data.bones][:12]}"
    print('OBJ', o.name, info, 'dims', tuple(round(d,3) for d in o.dimensions))
print('ACTIONS', [(a.name, a.frame_range[:]) for a in bpy.data.actions])
for im in bpy.data.images:
    print('IMG', im.name, im.size[:], im.filepath, im.packed_file is not None)
for m in bpy.data.materials:
    print('MAT', m.name)
