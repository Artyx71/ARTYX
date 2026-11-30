import bpy,math,json
from pathlib import Path
from mathutils import Matrix,Vector
p=Path('review/CR-01/asset-pivot/whale')
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str((p/'source/grab3d.glb').resolve()))
o=next(o for o in bpy.context.scene.objects if o.type=='MESH');o.data.transform(Matrix.Rotation(-math.pi/2,4,'Z') @ o.matrix_world);o.matrix_world=Matrix.Identity(4)
for x in range(-7,8):
 v=[a.co for a in o.data.vertices if x-.2<a.co.x<x+.2 ]
 if v: print(x, min(a.z for a in v),max(a.z for a in v),sum(a.z for a in v)/len(v),max(abs(a.y) for a in v))
print('bbox', [list(x) for x in o.bound_box])
