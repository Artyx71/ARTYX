# Сопоставимые нейтральные CPU-кадры импортированных GLB: проверяется сам staging-экспорт.
import bpy, pathlib, math, sys, json
from mathutils import Vector, Quaternion
ROOT=pathlib.Path(__file__).resolve().parents[4];OUT=ROOT/'review/HF-04/quality-whale';ART=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(ART));from build_whale import xyz,tail_wave,STAGING

def scene(model):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(model),import_pack_images=True)
 objects=list(bpy.context.scene.objects)
 # Архив содержит позу последнего кадра, её нейтрализуем на тех же креплениях.
 for o in objects:
  if o.animation_data:o.animation_data_clear()
  if o.type=='MESH' and o.data.shape_keys:
   for key in o.data.shape_keys.key_blocks[1:]:key.slider_min=-1;key.value=0
   o.data.shape_keys.animation_data_clear()
  if o.name=='flukes':o.location=xyz((6.36,.24,0))
  if o.name=='dorsal_fin':o.location=xyz((2.16,0,0))
  if o.name in ['flukes','dorsal_fin','pectoral_0','pectoral_1']:
   o.rotation_mode='QUATERNION';o.rotation_quaternion=(1,0,0,0)
 s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=48;s.cycles.use_denoising=False
 s.render.resolution_x=1200;s.render.resolution_y=800;s.render.resolution_percentage=100
 s.world=bpy.data.worlds.new('Нейтральный фон');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.18,.18,.18,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.55
 s.view_settings.view_transform='Standard';s.view_settings.look='None';s.view_settings.exposure=0;s.view_settings.gamma=1
 for name,p,power,size in [('Ключ',(-6,7,12),2600,10),('Заполнение',(7,4,-8),1800,9),('Контур',(0,-6,5),1700,8)]:
  data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;o=bpy.data.objects.new(name,data);s.collection.objects.link(o);o.location=xyz(p);o.rotation_euler=(Vector(xyz((0,0,0)))-o.location).to_track_quat('-Z','Y').to_euler()
 data=bpy.data.cameras.new('Камера');cam=bpy.data.objects.new('Камера',data);s.collection.objects.link(cam);s.camera=cam;data.type='ORTHO'
 return objects,cam

def pose(objects,phase):
 stroke=phase+.12*math.sin(phase+.34)
 for o in objects:
  if o.type=='MESH' and o.data.shape_keys:
   keys=o.data.shape_keys.key_blocks
   if o.name=='humpback_body':keys[1].value=math.sin(stroke);keys[2].value=math.cos(stroke)
   if o.name.startswith('fluke_blade'):keys[1].value=math.sin(stroke-2.37)
  if o.name=='flukes':
   y=tail_wave(6.36,stroke);o.location=xyz((6.36,.24+y,0));slope=(tail_wave(6.361,stroke)-y)*1000;o.rotation_mode='XYZ';o.rotation_euler=(0,-math.atan(slope),0)
  if o.name=='dorsal_fin':
   y=tail_wave(2.16,stroke);o.location=xyz((2.16,y,0));slope=(tail_wave(2.161,stroke)-y)*1000;o.rotation_mode='XYZ';o.rotation_euler=(0,-math.atan(slope),0)
  if o.name.startswith('pectoral_') and o.type=='EMPTY':
   i=int(o.name[-1]);side=-1 if i==0 else 1
   rx=side*(.085+.24*math.sin(stroke-.74+i*.27));ry=side*.135*math.cos(stroke-.9);rz=.085*math.sin(stroke-.61)
   # Q Blender = C Q Three C^-1; углы Three XYZ переводятся матрицей смены базиса.
   c1,c2,c3=math.cos(rx/2),math.cos(ry/2),math.cos(rz/2);s1,s2,s3=math.sin(rx/2),math.sin(ry/2),math.sin(rz/2)
   qx=s1*c2*c3+c1*s2*s3;qy=c1*s2*c3-s1*c2*s3;qz=c1*c2*s3+s1*s2*c3;qw=c1*c2*c3-s1*s2*s3
   o.rotation_mode='QUATERNION';o.rotation_quaternion=Quaternion((qw,qx,-qz,qy))

views={'profile':((0,1,26),(.8,0,0),18),'head':((-10,3,12),(-4.4,.2,0),7),'ventral':((-2,-24,8),(-1,0,0),16),'fins':((-3,9,17),(-.8,-.5,0),13),'tail':((12,8,11),(6.7,.2,0),9),'distance':((0,1,50),(.8,0,0),60)}
if __name__=='__main__':
 for tag,model in [('lod1',ROOT/'review/HF-04/benthos-krill/archive-final/humpback.glb'),('lod0',STAGING/'humpback-lod0.glb'),('lod2',STAGING/'humpback-lod2.glb'),('lod2-pbr',STAGING/'humpback-lod2-pbr-comparison.glb')]:
  objects,cam=scene(model)
  for phase_id,phase in [('neutral',None),('stroke-up',math.pi/2),('stroke-down',3*math.pi/2)]:
   if '--poses-only' in sys.argv and phase is None:continue
   if tag=='lod2-pbr' and phase is not None:continue
   if phase is not None:pose(objects,phase)
   for view,(position,target,scale) in views.items():
    if phase is not None and view not in ['profile','fins','tail']:continue
    cam.location=xyz(position);cam.data.ortho_scale=scale;cam.rotation_euler=(Vector(xyz(target))-cam.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.render.filepath=str(OUT/f'{tag}-{phase_id}-{view}.png');bpy.ops.render.render(write_still=True)
