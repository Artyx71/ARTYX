import bpy,sys,math,json
from pathlib import Path
from mathutils import Vector
root=Path('review/CR-01/asset-pivot/whale');root.mkdir(parents=True,exist_ok=True)
for source in ['grab3d','innerscene']:
 path=root/'source'/(source+'.glb')
 if not path.exists():continue
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
 meshes=[x for x in bpy.context.scene.objects if x.type=='MESH']
 for x in meshes:print(source,x.name,len(x.data.vertices),len(x.data.polygons),list(x.dimensions),[(m.name) for m in x.data.materials])
 points=[x.matrix_world@Vector(c) for x in meshes for c in x.bound_box]
 lo=Vector(tuple(min(p[i] for p in points) for i in range(3)));hi=Vector(tuple(max(p[i] for p in points) for i in range(3)));center=(lo+hi)/2;size=hi-lo
 scene=bpy.context.scene;scene.render.engine='BLENDER_EEVEE_NEXT';scene.render.resolution_x=960;scene.render.resolution_y=640;scene.render.resolution_percentage=100;scene.world.color=(.32,.32,.32);scene.view_settings.view_transform='Standard'
 for pos,power,scale in [((-.4,-.7,1),2000,9),((.6,.5,.4),1100,7),((.4,-.2,-.5),600,6)]:
  bpy.ops.object.light_add(type='AREA',location=center+Vector(pos)*max(size));light=bpy.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=scale;light.rotation_euler=(center-light.location).to_track_quat('-Z','Y').to_euler()
 for name,direction in [('a',Vector((1,-1,.6))),('b',Vector((-1,1,.6)))]:
  bpy.ops.object.camera_add(location=center+direction.normalized()*max(size)*1.25);cam=bpy.context.object;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=max(size)*1.25;scene.camera=cam;scene.render.filepath=str((root/(source+'-'+name+'.png')).resolve());bpy.ops.render.render(write_still=True)
