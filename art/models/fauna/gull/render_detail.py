# Нейтральные кадры реальных GLB с численными поворотами текущего цикла, CPU без постобработки.
import bpy,math,pathlib,sys,json
from mathutils import Vector,Quaternion
ART=pathlib.Path(__file__).resolve().parent;ROOT=ART.parents[3]
OUT=pathlib.Path(sys.argv[sys.argv.index('--evidence')+1]);OUT.mkdir(parents=True,exist_ok=True)
BEFORE=pathlib.Path(sys.argv[sys.argv.index('--before')+1]);AFTER=pathlib.Path(sys.argv[sys.argv.index('--after')+1])
records=[]
MOTION=json.loads(pathlib.Path(sys.argv[sys.argv.index('--motion-poses')+1]).read_text()) if '--motion-poses' in sys.argv else None
PHASES=sys.argv[sys.argv.index('--phases')+1].split(',') if '--phases' in sys.argv else ['up','down']
VIEWS=sys.argv[sys.argv.index('--views')+1].split(',') if '--views' in sys.argv else ['three-quarter','under-sky','wing-detail']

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

views={'side':((0,.35,4),(-.03,.03,0),3.0),'three-quarter':((-2,2.5,3.5),(0,.03,0),3.0),'under-sky':((-.2,-2.8,2),(0,.03,0),3.0),'head':((-1,.35,.8),(-.29,.06,0),.78),'distance':((-2,2.5,3.5),(0,.03,0),10),'wing-detail':((-1.8,2.4,2.2),(0,.03,0),1.15)}
for tag,path in [('before',BEFORE),('after',AFTER)]:
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(path));objects={o.name:o for o in bpy.context.scene.objects};scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=24;scene.cycles.seed=0;scene.render.threads_mode='FIXED';scene.render.threads=2;scene.cycles.use_denoising=False;scene.render.resolution_x=1000;scene.render.resolution_y=700;scene.render.resolution_percentage=100
 scene.world=bpy.data.worlds.new('Нейтральный фон');scene.world.use_nodes=True;bg=scene.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(.24,.24,.24,1);bg.inputs[1].default_value=.65;scene.view_settings.view_transform='Standard';scene.view_settings.look='None';scene.view_settings.exposure=0;scene.view_settings.gamma=1
 for name,p,power,size in [('Ключ',(-3,5,4),330,5),('Заполнение',(3,2,-3),220,4)]:
  data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=xyz(p);o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
 data=bpy.data.cameras.new('Камера');cam=bpy.data.objects.new('Камера',data);scene.collection.objects.link(cam);scene.camera=cam;data.type='ORTHO'
 for phase in PHASES:
  if MOTION:
   for name,angles in MOTION[tag][phase].items():
    o=objects[name];o.rotation_mode='QUATERNION';o.rotation_quaternion=quat(*angles)
  else:pose(objects,phase)
  for view,(p,target,scale)in views.items():
   if view not in VIEWS:continue
   if '--detail-only' in sys.argv and view!='wing-detail':continue
   if phase!='glide'and view in ['head','distance']:continue
   if '--draft'in sys.argv and view=='distance':continue
   bg.inputs[0].default_value=(.68,.68,.68,1)if view=='under-sky'else(.24,.24,.24,1)
   bpy.context.view_layer.update()
   focus=Vector(xyz(target))
   if view=='wing-detail':
    focus=objects['gull_hand_0'].matrix_world@Vector((.1,.2,-.03))
    cam.location=focus+Vector(xyz(p))
   else:cam.location=xyz(p)
   cam.data.ortho_scale=scale;cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(OUT/f'{"draft-"if "--draft"in sys.argv else ""}{tag}-{phase}-{view}.png')
   if tag!='before' or not pathlib.Path(scene.render.filepath).exists():bpy.ops.render.render(write_still=True)

OUT.joinpath('studio-settings.json').write_text(json.dumps({'samples':24,'threads':2,'device':'CPU','fog':False,'compositor':False,'denoise':False,'viewTransform':'Standard','resolution':[1000,700],'phases':PHASES,'views':{k:v for k,v in views.items() if k in VIEWS}},indent=2))
OUT.joinpath('render.exit').write_text('0\n')
