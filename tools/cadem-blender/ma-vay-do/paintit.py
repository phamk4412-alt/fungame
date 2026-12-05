import bpy, math, numpy as np, os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath='/mnt/project-files/base (4).obj')
ob=bpy.context.selected_objects[0]; bpy.context.view_layer.objects.active=ob; ob.name='ma_vay_do'
bpy.ops.object.transform_apply(rotation=True)
me=ob.data; n=len(me.vertices)
co=np.load('/tmp/paint/co.npy'); rough=np.load('/tmp/paint/rough.npy')
x,y,z=co[:,0]-0.015,co[:,1],co[:,2]
E_=np.zeros(len(me.edges)*2,np.int64); me.edges.foreach_get('vertices',E_); E_=E_.reshape(-1,2)
deg=np.bincount(E_.ravel(),minlength=n).astype(np.float32)+1
def smooth(a,it):
    for _ in range(it):
        s=a.copy(); np.add.at(s,E_[:,0],a[E_[:,1]]); np.add.at(s,E_[:,1],a[E_[:,0]]); a=s/deg[:,None] if a.ndim>1 else s/deg
    return a
front=((z>0.97)&(y<-0.03)&(np.abs(x)<0.12)&(rough>0.012)).astype(np.float32)
front=np.clip(smooth(front,10)*2.2,0,1)*((z>0.97)&(np.abs(x)<0.13))
endz=1.22+0.06*np.sin(x*90)+0.03*np.sin(x*230+1)      # mép tóc sau lưng lởm chởm
back=((y>0.0)&(z>endz)&(np.abs(x)<0.16+0.2*np.clip(z-1.4,0,1))).astype(np.float32)
hair=np.maximum.reduce([(z>1.56).astype(np.float32),front,back])
skin=((z>0.73)&(z<0.975)&(y<-0.055)&(np.abs(x)>0.175)).astype(np.float32)
hair=smooth(hair,3); skin=smooth(skin,3)
lin=lambda c: np.array(c)**2.2
red=lin((0.62,0.07,0.07)); dark=lin((0.25,0.01,0.015)); skinc=lin((0.80,0.81,0.80)); hairc=lin((0.03,0.03,0.035))
# váy: nếp gấp sẫm hơn, gấu váy và vùng dưới sẫm như thấm máu
cav=np.clip(rough*12,0,1)
t=np.clip(cav*0.6+np.clip((0.35-z)/0.35,0,1)*0.5,0,1)
col=red[None]*(1-t[:,None])+dark[None]*t[:,None]
col=col*(1-skin[:,None])+skinc[None]*skin[:,None]
col=col*(1-hair[:,None])+hairc[None]*hair[:,None]
attr=me.color_attributes.new('mau','FLOAT_COLOR','POINT')
attr.data.foreach_set('color',np.concatenate([col,np.ones((n,1))],1).astype(np.float32).ravel())
me.color_attributes.active_color=attr
mat=bpy.data.materials.new('mau'); mat.use_nodes=True; nt=mat.node_tree; b=nt.nodes['Principled BSDF']
ca=nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name='mau'; nt.links.new(ca.outputs['Color'],b.inputs['Base Color'])
b.inputs['Roughness'].default_value=0.6
me.materials.append(mat)
for p in me.polygons: p.use_smooth=True
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=24
sc.render.resolution_x, sc.render.resolution_y = 500, 900
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.25,0.25,0.27,1)
h=1.9; zc=0.95
l=bpy.data.lights.new('k','SUN'); l.energy=3; lo=bpy.data.objects.new('k',l); sc.collection.objects.link(lo); lo.rotation_euler=(0.8,0.3,0.4)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam
for ang,name in ((0,'f'),(60,'s'),(180,'b')):
    a=math.radians(ang); d=h*2.4
    cam.location=(math.sin(a)*d,-math.cos(a)*d,zc); cam.rotation_euler=(Vector((0,0,zc))-cam.location).to_track_quat('-Z','Y').to_euler(); cam.data.lens=50
    sc.render.filepath=f'/tmp/paint/c{name}.png'; bpy.ops.render.render(write_still=True)
bpy.ops.object.camera_add(); 
for o in list(sc.objects):
    if o.type!='MESH': bpy.data.objects.remove(o)
out='/mnt/project-files/ca-dem/ma-chan-thuc/ma-vay-do'
bpy.ops.wm.save_as_mainfile(filepath=out+'.blend',compress=True)
ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=out+'.glb',export_format='GLB',use_selection=True)
print('DONE')
