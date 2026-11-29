"""Снимает одинаковые нейтральные камеры без тумана, денойзера и композитинга."""
import argparse,sys
from pathlib import Path
import bpy
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[3]
p=argparse.ArgumentParser();p.add_argument('--model',type=Path,default=ROOT/'review/HF-06/rift/revision3/staging/rift-lod0.blend');p.add_argument('--foundation',type=Path,default=ROOT/'review/HF-06/rift/foundation.glb');p.add_argument('--output',type=Path,default=ROOT/'review/HF-06/rift/revision3/studio');p.add_argument('--variant',choices=['before','after'],required=True);p.add_argument('--shot',choices=['chip','escarpment','walls'],required=True);args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
if args.variant=='before':
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(args.foundation.resolve()))
else:bpy.ops.wm.open_mainfile(filepath=str(args.model.resolve()))
scene=bpy.context.scene;scene.use_nodes=False;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=48;scene.cycles.use_denoising=False;scene.render.use_compositing=False;scene.render.use_sequencer=False;scene.render.threads_mode='FIXED';scene.render.threads=3;scene.render.resolution_x=1100;scene.render.resolution_y=760;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=0;scene.view_settings.gamma=1
world=bpy.data.worlds.new('HF06 neutral world');world.use_nodes=True;world.node_tree.nodes['Background'].inputs['Color'].default_value=(.19,.19,.19,1);world.node_tree.nodes['Background'].inputs['Strength'].default_value=.7;scene.world=world

def xyz(p):return Vector((p[0],-p[2],p[1]))
def area(name,p,target,power,size):
 data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;ob=bpy.data.objects.new(name,data);scene.collection.objects.link(ob);ob.location=xyz(p);ob.rotation_euler=(xyz(target)-ob.location).to_track_quat('-Z','Y').to_euler()
area('HF06 neutral key',(57,-93,24),(43,-120,-4),20000,25)
area('HF06 neutral fill',(26,-104,14),(43,-123,-10),14000,20)
area('HF06 neutral rim',(45,-104,-64),(45,-124,-28),18000,22)
shots={'chip':((49,-114.6,8),(44.7,-117.4,.1),55),'escarpment':((52,-112.5,16),(41.5,-125,-12),36),'walls':((52,-109,-5),(47,-122,-55),32)}
eye,target,lens=shots[args.shot];data=bpy.data.cameras.new('HF06 neutral camera');data.lens=lens;data.clip_start=.02;data.clip_end=500;ob=bpy.data.objects.new('HF06 neutral camera',data);scene.collection.objects.link(ob);ob.location=xyz(eye);ob.rotation_euler=(xyz(target)-ob.location).to_track_quat('-Z','Y').to_euler();scene.camera=ob
args.output.mkdir(parents=True,exist_ok=True);scene.render.filepath=str(args.output/(args.shot+'-'+args.variant+'.png'));bpy.ops.render.render(write_still=True)
