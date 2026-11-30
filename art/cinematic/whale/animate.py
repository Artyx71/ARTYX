import bpy,math,json,sys,argparse
from pathlib import Path
from mathutils import Vector
p=argparse.ArgumentParser();p.add_argument('--output',default='review/CR-01/asset-pivot/whale');args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
out=Path(args.output).resolve();bpy.ops.wm.open_mainfile(filepath=str(out/'humpback-studio.blend'))
scene=bpy.context.scene;arm=bpy.data.objects['Humpback_Rig'];mesh=bpy.data.objects['Humpback_Skin'];cam=scene.camera
frames=out/'animation-frames';frames.mkdir(exist_ok=True)
# Сохраняем чистые материалы для видеозаписи после диагностического рендера скелета.
materials=list(mesh.data.materials)
trans=bpy.data.materials.new('Rig inspection translucent skin');trans.use_nodes=True
n=trans.node_tree.nodes;n.clear();output=n.new('ShaderNodeOutputMaterial');mix=n.new('ShaderNodeMixShader');mix.inputs[0].default_value=.15
clear=n.new('ShaderNodeBsdfTransparent');skin=n.new('ShaderNodeBsdfPrincipled');skin.inputs['Base Color'].default_value=(.12,.16,.18,1);skin.inputs['Roughness'].default_value=.8
l=trans.node_tree.links;l.new(clear.outputs[0],mix.inputs[1]);l.new(skin.outputs[0],mix.inputs[2]);l.new(mix.outputs[0],output.inputs[0]);mesh.data.materials.clear();mesh.data.materials.append(trans)
mat=bpy.data.materials.new('Bone inspection');mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.8,.30,.055,1);bs.inputs['Emission Color'].default_value=(.8,.24,.045,1);bs.inputs['Emission Strength'].default_value=.8
bones=[]
for bone in arm.data.bones:
 a=arm.matrix_world@bone.head_local;b=arm.matrix_world@bone.tail_local;direction=b-a
 unit=direction.normalized();u=unit.cross(Vector((0,0,1))).normalized();v=unit.cross(u).normalized();mid=a+direction*.3;radius=min(.22,direction.length*.11)
 vertices=[a,b,mid+u*radius,mid+v*radius,mid-u*radius,mid-v*radius];faces=[(0,2,3),(0,3,4),(0,4,5),(0,5,2),(1,3,2),(1,4,3),(1,5,4),(1,2,5)]
 geo=bpy.data.meshes.new(bone.name);geo.from_pydata(vertices,[],faces);geo.update();obj=bpy.data.objects.new('VISIBLE_RIG_'+bone.name,geo);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat);bones.append(obj)
cam.location=(0,-20,4);cam.rotation_euler=(Vector((0,0,0))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=16
scene.cycles.samples=16;scene.render.resolution_x=1100;scene.render.resolution_y=730;scene.render.filepath=str(out/'studio/rig.png');bpy.ops.render.render(write_still=True)
for obj in bones:bpy.data.objects.remove(obj,do_unlink=True)
mesh.data.materials.clear()
for mat in materials:mesh.data.materials.append(mat)
cam.location=(-8,-19,6);cam.rotation_euler=(Vector((0,0,0))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=16.2
scene.render.engine='BLENDER_EEVEE_NEXT';scene.eevee.taa_render_samples=8;scene.render.resolution_x=640;scene.render.resolution_y=420;scene.render.resolution_percentage=100
for frame in range(1,97):
 scene.frame_set(frame);scene.render.filepath=str(frames/f'{frame:04}.png');bpy.ops.render.render(write_still=True)
scene.frame_set(1)
print('Animation frames completed')
