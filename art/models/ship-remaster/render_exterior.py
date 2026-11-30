"""Сопоставимые нейтральные кадры исходного и детализированного экстерьера."""
import argparse
import sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[3]
parser=argparse.ArgumentParser()
parser.add_argument('--output',type=Path,default=ROOT/'review/HF-05/exterior/studio')
parser.add_argument('--model',type=Path,default=ROOT/'review/HF-05/exterior/staging/exterior-lod0.blend')
parser.add_argument('--variant',choices=['before','after'],required=True)
parser.add_argument('--draft',action='store_true')
parser.add_argument('--shot',choices=['overall','hull','hydraulics','hatch','stern'],required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
source=ROOT/'art/models/research-vessel.blend' if args.variant=='before' else args.model
bpy.ops.wm.open_mainfile(filepath=str(source))
scene=bpy.context.scene
for collection in list(scene.collection.children):
    if collection.name!='wreck-exterior' and not collection.name.startswith('HF05 authored exterior'):
        scene.collection.children.unlink(collection)
scene.frame_set(1)
scene.use_nodes=False
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=16 if args.draft else 48
scene.cycles.use_denoising=False
scene.render.use_compositing=False
scene.render.use_sequencer=False
scene.render.threads_mode='FIXED'
scene.render.threads=3
scene.render.resolution_x=640 if args.draft else 1100
scene.render.resolution_y=442 if args.draft else 760
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=0
scene.view_settings.gamma=1
world=bpy.data.worlds.new('HF05 neutral studio')
world.use_nodes=True
world.node_tree.nodes['Background'].inputs['Color'].default_value=(.19,.19,.19,1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value=.7
scene.world=world

def xyz(p):return Vector((p[0],-p[2],p[1]))

def area(name,position,target,energy,size):
    data=bpy.data.lights.new(name,'AREA');data.energy=energy;data.shape='DISK';data.size=size
    ob=bpy.data.objects.new(name,data);scene.collection.objects.link(ob)
    ob.location=xyz(position);ob.rotation_euler=(xyz(target)-ob.location).to_track_quat('-Z','Y').to_euler()

area('HF05 neutral key',(-4,15,12),(0,1,0),21000,12)
area('HF05 neutral fill',(12,8,-9),(0,1,0),13000,10)
area('HF05 neutral rim',(-10,10,-12),(0,0,0),18000,10)
shots={
 'overall':((25,17,27),(0,1,0),39),
 'hull':((-3,1.0,10),(-3,-.7,3.7),63),
 'hydraulics':((11.8,6.3,5.0),(6.3,3.9,.2),58),
 'hatch':((3.2,2.7,7.5),(-.4,1.25,2.9),58),
 'stern':((16,6.3,9),(6.7,1.7,0),53),
}
eye,target,lens=shots[args.shot]
camera=bpy.data.cameras.new('HF05 neutral camera');camera.lens=lens;camera.clip_start=.01;camera.clip_end=200
ob=bpy.data.objects.new('HF05 neutral camera',camera);scene.collection.objects.link(ob)
ob.location=xyz(eye);ob.rotation_euler=(xyz(target)-ob.location).to_track_quat('-Z','Y').to_euler()
scene.camera=ob
args.output.mkdir(parents=True,exist_ok=True)
scene.render.filepath=str(args.output/(args.shot+'-'+args.variant+'.png'))
bpy.ops.render.render(write_still=True)
