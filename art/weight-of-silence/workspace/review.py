"""Проверяет рабочие ракурсы и снимает свет без изменения маршрута."""
import argparse,bpy,json,math,sys
from pathlib import Path
from mathutils import Vector
p=argparse.ArgumentParser();p.add_argument('--layout',choices=['wide','portrait'],default='wide');p.add_argument('--studio',action='store_true');p.add_argument('--seconds',nargs='+',type=int);p.add_argument('--before-laptop',action='store_true');a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
folder=Path('review/WS-05/workspace');data=json.loads((folder/'camera-probes.json').read_text());report=json.loads((folder/'build/assembly-report.json').read_text());bpy.ops.wm.open_mainfile(filepath=str(folder/'build/workspace-editable.blend'),load_ui=False)
scene=bpy.context.scene
if a.before_laptop:
 for obj in list(scene.objects):
  if obj.type=='MESH' and any(m.name.startswith(('Анодированный алюминий','Чёрный пластик','Щели и порты','Резиновые опоры','Runtime_screen_dark_glass'))for m in obj.data.materials if m):obj.hide_render=True
 old=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath='review/WS-02/assets/original/original-laptop.glb');donor=[o for o in bpy.data.objects if o not in old and o.type=='MESH'];display=next(o for o in donor if o.name.startswith('DisplaySurface'))
 center=sum((display.matrix_world@v.co for v in display.data.vertices),Vector())/len(display.data.vertices);delta=Vector((0,.15,.858))-center
 for obj in donor:
  matrix=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=matrix;obj.location+=delta
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16;scene.render.threads_mode='FIXED';scene.render.threads=3;scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG'
world=bpy.data.worlds.new('Чёрная пустота');world.use_nodes=True;world.node_tree.nodes['Background'].inputs['Color'].default_value=(.01,.015,.02,1);world.node_tree.nodes['Background'].inputs['Strength'].default_value=.14 if a.studio else .035;scene.world=world
root=Vector(report['originWorldThree'])
def local(v):
 d=Vector(v)-root;return Vector((d.x,-d.z,d.y))
def area(name,where,target,power,size,color):
 l=bpy.data.lights.new(name,'AREA');l.energy=power;l.shape='DISK';l.size=size;l.color=color;o=bpy.data.objects.new(name,l);scene.collection.objects.link(o);o.location=where;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Тёплый источник абажура',report['lampEmission']['localBlender'],(-.16,-.05,.75),24,.09,(1,.66,.37))
if a.studio:
 area('Нейтральный ключ',(2,-3,3),(0,0,.7),95,2,(.84,.9,1))
 area('Нейтральный контур',(-2,2,2),(0,0,.7),70,2,(.75,.85,1))
else:area('Слабое отражённое заполнение',(1,-2,2),(0,0,.8),5,2,(.44,.55,.72))
camdata=bpy.data.cameras.new('Камера действующего маршрута');camdata.sensor_fit='VERTICAL';camdata.sensor_height=36;cam=bpy.data.objects.new('Камера',camdata);scene.collection.objects.link(cam);scene.camera=cam
out=folder/('before' if a.before_laptop else ('studio' if a.studio else 'route'));out.mkdir(exist_ok=True)
for shot in data['shots']:
 if shot['layout']!=a.layout:continue
 if a.seconds and shot['second'] not in a.seconds:continue
 cam.location=local(shot['eye']);cam.rotation_euler=(local(shot['target'])-cam.location).to_track_quat('-Z','Y').to_euler();camdata.lens=18/math.tan(math.radians(shot['fov'])/2);camdata.clip_start=.005;scene.render.resolution_x=shot['width'];scene.render.resolution_y=shot['height'];scene.render.resolution_percentage=100
 scene.render.filepath=str(out/f'{a.layout}-{shot["second"]}.png');bpy.ops.render.render(write_still=True)
if a.studio:
 for name,eye,target,fov in [('details',(0,-.8,1.35),(-.10,-.02,.82),48),('side',(.9,-1.2,1.1),(0,0,.65),53)]:
  cam.location=eye;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();camdata.lens=18/math.tan(math.radians(fov)/2);scene.render.resolution_x=1280;scene.render.resolution_y=720;scene.render.filepath=str(out/f'{name}.png');bpy.ops.render.render(write_still=True)
