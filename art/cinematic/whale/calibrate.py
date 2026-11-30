import bpy,math,json,numpy as np
from pathlib import Path
from mathutils import Vector
out=Path('review/CR-01/asset-pivot/whale').resolve();bpy.ops.wm.open_mainfile(filepath=str(out/'humpback-studio.blend'))
scene=bpy.context.scene;mesh=bpy.data.objects['Humpback_Skin'];arm=bpy.data.objects['Humpback_Rig'];mat=mesh.data.materials[0];nodes=mat.node_tree.nodes;links=mat.node_tree.links;bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
for link in list(bs.inputs['Metallic'].links):links.remove(link)
bs.inputs['Metallic'].default_value=0
# Коэффициент шероховатости переписывается в фактическом G-канале карты, поэтому он сохраняется в GLB.
image=bpy.data.images.get('Image_1');pixel=np.empty(len(image.pixels),dtype=np.float32);image.pixels.foreach_get(pixel);rgba=pixel.reshape(-1,4);before=[float(rgba[:,1].min()),float(rgba[:,1].max()),float(rgba[:,1].mean())];rgba[:,1]=.46+.35*rgba[:,1];rgba[:,2]=0;image.pixels.foreach_set(pixel);image.update();image.filepath_raw=str(out/'textures/skin-roughness-calibrated.png');image.file_format='PNG';image.save();image.pack()
# Дорсальная ткань привязана к своей кости, подчинённой грудному отделу.
def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
count=0
for v in mesh.data.vertices:
 x,y,z=v.co;weight=smooth(.55,.92,z)*(1-smooth(.08,.24,abs(y)))*smooth(1.05,1.7,x)*(1-smooth(2.4,2.95,x))
 if weight<.001:continue
 existing=[(g.group,g.weight) for g in v.groups]
 for index,w in existing:mesh.vertex_groups[index].add([v.index],w*(1-weight),'REPLACE')
 mesh.vertex_groups['DORSAL'].add([v.index],weight,'REPLACE');count+=1
original=mesh.data
for obj in bpy.context.selected_objects:obj.select_set(False)
mesh.select_set(True);arm.select_set(True)
for name,ratio in [('lod0',1.),('lod1',.48),('lod2',.16)]:
 mesh.data=original.copy() if ratio<1 else original
 if ratio<1:
  arm.data.pose_position='REST';dec=mesh.modifiers.new('Export '+name,'DECIMATE');dec.ratio=ratio;bpy.context.view_layer.objects.active=mesh;bpy.ops.object.modifier_apply(modifier=dec.name);arm.data.pose_position='POSE'
 for t in arm.animation_data.nla_tracks:t.mute=False
 bpy.ops.export_scene.gltf(filepath=str(out/f'humpback-{name}-animated.glb'),use_selection=True,export_format='GLB',export_yup=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_frame_range=True,export_skins=True,export_apply=True)
 mesh.data=original
for t in arm.animation_data.nla_tracks:t.mute=t.name!='Humpback_Cruise'
scene.frame_set(1);bpy.ops.wm.save_as_mainfile(filepath=str(out/'humpback-studio.blend'))
scene.cycles.samples=24
for title,loc,target,scale in [('profile',(0,-20,3),(0,0,0),16.3),('three-quarter',(-12,-17,7),(-.2,0,0),16.2),('head',(-11,-12,3),(-4.2,0,.1),6.4)]:
 c=scene.camera;c.location=loc;c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler();c.data.ortho_scale=scale;scene.render.filepath=str(out/'studio'/f'{title}.png');bpy.ops.render.render(write_still=True)
report={'metallicLinked':bool(bs.inputs['Metallic'].links),'roughnessBefore':before,'roughnessAfter':[float(rgba[:,1].min()),float(rgba[:,1].max()),float(rgba[:,1].mean())],'dorsalWeightedVertices':count}
(out/'material-calibration.json').write_text(json.dumps(report,indent=2)+'\n');print(report)
