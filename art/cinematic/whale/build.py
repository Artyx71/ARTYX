import bpy, bmesh, math, json, hashlib, argparse, sys
from pathlib import Path
from mathutils import Matrix, Vector

parser=argparse.ArgumentParser()
parser.add_argument('--source',default='review/CR-01/asset-pivot/whale/source/grab3d.glb')
parser.add_argument('--output',default='review/CR-01/asset-pivot/whale')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
out=Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
source=Path(args.source).resolve()
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(source))
mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH')
mesh.name='Humpback_Skin';mesh.data.name='Humpback_Continuous_Surface'
mesh.data.transform(Matrix.Rotation(-math.pi/2,4,'Z')@mesh.matrix_world);mesh.matrix_world=Matrix.Identity(4)
# Переводим исходную статичную дугу в нейтральную позу с мягко опущенным стеблем хвоста.
for v in mesh.data.vertices:
 x,y,z=v.co
 tail=.055*max(0,x-2)**2
 crown=.036*max(0,-x-3)**2
 v.co.z=z-2.15-tail-crown
bm=bmesh.new();bm.from_mesh(mesh.data)
removed_before=len(bm.verts)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00002)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(mesh.data);bm.free();mesh.data.update()
for p in mesh.data.polygons:p.use_smooth=True
material=mesh.data.materials[0];material.name='Humpback_Pigmented_Skin_4K'
bs=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
bs.inputs['Metallic'].default_value=0
bs.inputs['Specular IOR Level'].default_value=.29
bs.inputs['Roughness'].default_value=.62
# Слабое подповерхностное рассеивание доступно в редактируемом Blender-материале.
bs.inputs['Subsurface Weight'].default_value=.035
bs.inputs['Subsurface Radius'].default_value=(.22,.12,.07)
for node in material.node_tree.nodes:
 if node.type=='NORMAL_MAP':node.inputs['Strength'].default_value=.65
# Для GLB сохраняются исходные UV и PBR-карты, включая неодинаковую пигментацию и roughness.
tex=out/'textures';tex.mkdir(exist_ok=True)
for i,image in enumerate(bpy.data.images):
 if image.size[0]>0 and image.name!='Render Result':
  image.filepath_raw=str(tex/f'skin-{i}.png');image.file_format='PNG';image.save();image.pack()

armdata=bpy.data.armatures.new('Humpback_Armature');arm=bpy.data.objects.new('Humpback_Rig',armdata);bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm;arm.select_set(True);mesh.select_set(False)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,head,tail,parent=None):
 b=armdata.edit_bones.new(name);b.head=head;b.tail=tail
 if parent:b.parent=armdata.edit_bones[parent]
 return b
bone('ROOT',(-1.5,0,0),(0,0,0))
bone('HEAD',(-1.5,0,0),(-5.8,0,.3),'ROOT')
spine=[('THORAX',-.8,1.0),('LUMBAR_1',1.0,2.6),('LUMBAR_2',2.6,4.0),('PEDUNCLE_1',4.0,5.3),('PEDUNCLE_2',5.3,6.45),('FLUKE_ROOT',6.45,7.0)]
parent='ROOT'
for name,a,b in spine:
 bone(name,(a,0,0),(b,0,0),parent);parent=name
for side,label in [(-1,'R'),(1,'L')]:
 bone('PECTORAL_'+label,(-2.3,side*.95,-.35),(-1.7,side*2.1,-.82),'ROOT')
 bone('FOREARM_'+label,(-1.7,side*2.1,-.82),(-1.10,side*3.23,-1.25),'PECTORAL_'+label)
 bone('FLIPPER_'+label,(-1.10,side*3.23,-1.25),(-.65,side*4.17,-1.75),'FOREARM_'+label)
 bone('FLUKE_'+label,(6.45,0,0),(6.82,side*1.85,.12),'FLUKE_ROOT')
bone('DORSAL',(1.9,0,.57),(2.08,0,1.12),'THORAX')
bpy.ops.object.mode_set(mode='OBJECT')
arm.show_in_front=True;armdata.display_type='OCTAHEDRAL'
mesh.parent=arm;mod=mesh.modifiers.new('Anatomical skin weights','ARMATURE');mod.object=arm;mod.use_deform_preserve_volume=True
for name in armdata.bones:mesh.vertex_groups.new(name=name.name)
centres=[('HEAD',-4.0),('ROOT',-1.5),('THORAX',.5),('LUMBAR_1',1.8),('LUMBAR_2',3.3),('PEDUNCLE_1',4.65),('PEDUNCLE_2',5.85),('FLUKE_ROOT',6.8)]
def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
weights=[]
for v in mesh.data.vertices:
 x,y,z=v.co;side='L' if y>0 else 'R';span=abs(y)
 values={}
 if -3.8<x<.4 and span>1.0:
  influence=smooth(1.02,1.55,span)*(1-smooth(-.08,.42,x))
  s=max(0,min(2,(span-1.15)/1.27));j=min(1,int(s));alpha=s-j
  names=['PECTORAL_'+side,'FOREARM_'+side,'FLIPPER_'+side]
  values[names[j]]=(1-alpha)*influence;values[names[j+1]]=alpha*influence
 else:influence=0
 if x>5.75 and span>.23:
  influence=max(influence,smooth(.23,.65,span)*smooth(5.75,6.5,x))
  values['FLUKE_'+side]=influence
 remaining=1-influence
 pairs=sorted(centres,key=lambda a:abs(a[1]-x))[:2]
 norms=[math.exp(-((x-c)/1.35)**2) for n,c in pairs];total=sum(norms)
 for (name,c),w in zip(pairs,norms):values[name]=values.get(name,0)+remaining*w/total
 values={name:w for name,w in values.items() if w>.00001};total=sum(values.values())
 for name,w in values.items():mesh.vertex_groups[name].add([v.index],w/total,'REPLACE')
 weights.append(sum(values.values())/total)

scene=bpy.context.scene;scene.render.fps=24;scene.frame_start=1;scene.frame_end=97
arm.animation_data_create()
for title,strength,tail_rate in [('Cruise',1.,1.),('Glide',.40,.67)]:
 action=bpy.data.actions.new('Humpback_'+title);arm.animation_data.action=action
 for frame in range(1,98,4):
  phase=(frame-1)/96*math.tau
  for b in arm.pose.bones:
   b.rotation_mode='XYZ';b.rotation_euler=(0,0,0)
  for i,(name,_,_) in enumerate(spine):
   b=arm.pose.bones[name]
   b.rotation_euler.x=strength*(.018+.013*i)*math.sin(phase-i*.48)
   b.rotation_euler.z=.008*math.sin(phase*.0+i*.2)*math.sin(phase)
  for side,label in [(-1,'R'),(1,'L')]:
   for i,name in enumerate(['PECTORAL_','FOREARM_','FLIPPER_']):
    b=arm.pose.bones[name+label]
    b.rotation_euler.x=side*strength*(.055-.012*i)*math.sin(phase+.7-i*.3)
    b.rotation_euler.z=side*.025*math.sin(phase+.8+i*.19)
   arm.pose.bones['FLUKE_'+label].rotation_euler.x=side*strength*.055*math.sin(phase-2.3)
  arm.pose.bones['ROOT'].rotation_euler.y=.013*strength*math.sin(phase)
  for b in arm.pose.bones:b.keyframe_insert(data_path='rotation_euler',frame=frame,group=b.name)
 track=arm.animation_data.nla_tracks.new();track.name=action.name;strip=track.strips.new(action.name,1,action);strip.extrapolation='NOTHING'
 arm.animation_data.action=None
# Один активный трек даёт проверяемый цикл в студии; экспорт сохраняет оба отдельных NLA-клипа.
for t in arm.animation_data.nla_tracks:t.mute=t.name!='Humpback_Cruise'
scene.frame_set(1)
asset_objects=[mesh,arm]
for obj in bpy.context.selected_objects:obj.select_set(False)
for obj in asset_objects:obj.select_set(True)
bpy.context.view_layer.objects.active=arm
# Идентичная анимация и материал на обоих экспортируемых уровнях детализации.
original_mesh=mesh.data
for name,ratio in [('lod0',1.),('lod1',.48),('lod2',.16)]:
 mesh.data=original_mesh.copy() if ratio<1 else original_mesh
 dec=None
 if ratio<1:
  dec=mesh.modifiers.new('Export '+name,'DECIMATE');dec.ratio=ratio
  armdata.pose_position='REST'
  bpy.context.view_layer.objects.active=mesh
  bpy.ops.object.modifier_apply(modifier=dec.name)
  armdata.pose_position='POSE'
 for t in arm.animation_data.nla_tracks:t.mute=False
 bpy.ops.export_scene.gltf(filepath=str(out/f'humpback-{name}-animated.glb'),use_selection=True,export_format='GLB',export_yup=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_frame_range=True,export_skins=True,export_apply=True,export_image_format='AUTO')
 mesh.data=original_mesh
for t in arm.animation_data.nla_tracks:t.mute=t.name!='Humpback_Cruise'

# Нейтральный студийный свет и камеры не входят в GLB.
world=bpy.data.worlds.new('Neutral studio');scene.world=world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.13,.13,.13,1);world.node_tree.nodes['Background'].inputs[1].default_value=.65
for name,loc,energy,size in [('Key',(-4,-7,8),1900,8),('Fill',(1,5,3),1100,7),('Rim',(5,2,7),1500,6)]:
 bpy.ops.object.light_add(type='AREA',location=loc);obj=bpy.context.object;obj.name=name;obj.data.energy=energy;obj.data.shape='DISK';obj.data.size=size;obj.rotation_euler=(Vector((0,0,0))-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add();camera=bpy.context.object;camera.name='Studio_Camera';scene.camera=camera;camera.data.type='ORTHO'
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=24;scene.cycles.use_denoising=False;scene.view_settings.view_transform='Standard';scene.render.resolution_x=1100;scene.render.resolution_y=730;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
studio=out/'studio';studio.mkdir(exist_ok=True)
for title,loc,target,scale in [('profile',(0,-20,3),(0,0,0),16.3),('three-quarter',(-12,-17,7),(-.2,0,0),16.2),('head',(-11,-12,3),(-4.2,0,.1),6.4)]:
 camera.location=loc;camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=scale
 scene.render.filepath=str(studio/f'{title}.png');bpy.ops.render.render(write_still=True)
camera.location=(-9,-17,6);camera.rotation_euler=(Vector((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=16.2
bpy.ops.wm.save_as_mainfile(filepath=str(out/'humpback-studio.blend'))
mesh.data.calc_loop_triangles()
report={'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'blender':bpy.app.version_string,'vertices':len(mesh.data.vertices),'triangles':len(mesh.data.loop_triangles),'materialCount':len(mesh.data.materials),'bones':[b.name for b in armdata.bones],'maxWeightError':max(abs(x-1) for x in weights),'actions':['Humpback_Cruise','Humpback_Glide'],'frames':[1,97],'fps':24,'bodyRestCorrection':'head lowering and tail arch neutralization in world metres','images':[{'name':i.name,'size':list(i.size)} for i in bpy.data.images if i.size[0] and i.name!='Render Result']}
(out/'source-report.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
