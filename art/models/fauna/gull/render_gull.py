# Нейтральные кадры реальных GLB с численными поворотами текущего цикла, CPU без постобработки.
import bpy,math,pathlib,sys
from mathutils import Vector,Quaternion
ART=pathlib.Path(__file__).resolve().parent;ROOT=ART.parents[3];OUT=ROOT/'review/HF-04/quality-gull';STAGE=OUT/'staging'

def xyz(p):return (p[0],-p[2],p[1])
def quat(rx,ry,rz):
 c1,c2,c3=math.cos(rx/2),math.cos(ry/2),math.cos(rz/2);s1,s2,s3=math.sin(rx/2),math.sin(ry/2),math.sin(rz/2)
 x=s1*c2*c3+c1*s2*s3;y=c1*s2*c3-s1*c2*s3;z=c1*c2*s3+s1*s2*c3;w=c1*c2*c3-s1*s2*s3
 return Quaternion((w,x,-z,y))

def pose(objects,phase):
 beat={'glide':0,'up':math.pi/2,'down':3*math.pi/2}[phase];burst=0 if phase=='glide' else 1
 for i,side in enumerate([-1,1]):
  w=objects['gull_wing_'+str(i)];h=objects['gull_hand_'+str(i)];w.rotation_mode=h.rotation_mode='QUATERNION';w.rotation_quaternion=quat(side*(-.15+.52*burst*math.sin(beat)),0,0);h.rotation_quaternion=quat(side*(.14+.34*burst*math.sin(beat-.86)),side*(.015+.17*burst*(.5+.5*math.cos(beat))),0)
 tail=objects['gull_tail'];tail.rotation_mode='QUATERNION';tail.rotation_quaternion=quat(0,0,.055*math.sin(.5)+.06*burst*math.cos(beat-.7))

views={'side':((0,.35,4),(-.03,.03,0),3.0),'three-quarter':((-2,2.5,3.5),(0,.03,0),3.0),'under-sky':((-.2,-2.8,2),(0,.03,0),3.0),'head':((-1,.35,.8),(-.29,.06,0),.78),'distance':((-2,2.5,3.5),(0,.03,0),10)}
for tag in (['baseline-close','gull-lod0'] if '--draft' in sys.argv else ['baseline-close','gull-lod0','gull-lod1','gull-lod2']):
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(STAGE/(tag+'.glb')));objects={o.name:o for o in bpy.context.scene.objects};scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=12 if '--draft'in sys.argv else 40;scene.cycles.use_denoising=False;scene.render.resolution_x=1000;scene.render.resolution_y=700;scene.render.resolution_percentage=100
 scene.world=bpy.data.worlds.new('Нейтральный фон');scene.world.use_nodes=True;bg=scene.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(.24,.24,.24,1);bg.inputs[1].default_value=.65;scene.view_settings.view_transform='Standard';scene.view_settings.look='None';scene.view_settings.exposure=0;scene.view_settings.gamma=1
 for name,p,power,size in [('Ключ',(-3,5,4),330,5),('Заполнение',(3,2,-3),220,4)]:
  data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=xyz(p);o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
 data=bpy.data.cameras.new('Камера');cam=bpy.data.objects.new('Камера',data);scene.collection.objects.link(cam);scene.camera=cam;data.type='ORTHO'
 for phase in (['glide']if '--draft'in sys.argv else ['glide','up','down']):
  pose(objects,phase)
  for view,(p,target,scale)in views.items():
   if phase!='glide'and view in ['head','distance']:continue
   if '--draft'in sys.argv and view=='distance':continue
   bg.inputs[0].default_value=(.68,.68,.68,1)if view=='under-sky'else(.24,.24,.24,1)
   cam.location=xyz(p);cam.data.ortho_scale=scale;cam.rotation_euler=(Vector(xyz(target))-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(OUT/f'{"draft-"if "--draft"in sys.argv else ""}{tag}-{phase}-{view}.png');bpy.ops.render.render(write_still=True)
