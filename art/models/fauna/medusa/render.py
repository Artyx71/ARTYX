"""Нейтральные CPU-пары медузы и трёх LOD в двух фазах с исходным запаздыванием."""
import argparse
import json
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse import pulse_scale, pulse_weights
p=argparse.ArgumentParser();p.add_argument('--source',required=True);p.add_argument('--evidence',required=True);p.add_argument('--draft',action='store_true');p.add_argument('--resume-unchanged',action='store_true')
a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);out=Path(a.evidence).resolve();out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(Path(a.source).resolve()))
scene=bpy.context.scene
for obj in list(scene.objects):
    if obj.type in ['LIGHT','CAMERA']:bpy.data.objects.remove(obj,do_unlink=True)
scene.cycles.seed=0
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=8 if a.draft else 32;scene.cycles.use_denoising=False;scene.cycles.use_adaptive_sampling=False;scene.cycles.transparent_max_bounces=32
scene.render.threads_mode='FIXED';scene.render.threads=2;scene.render.resolution_x=480 if a.draft else 720;scene.render.resolution_y=640 if a.draft else 960;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='Standard';scene.view_settings.look='None';scene.view_settings.exposure=0;scene.view_settings.gamma=1;scene.use_nodes=False
world=bpy.data.worlds.new('Нейтральный серый фон');world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.07,.07,.07,1);world.node_tree.nodes['Background'].inputs[1].default_value=.7;scene.world=world

def look(obj,target):obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
for name,position,power,size in [('Главный белый софтбокс',(-3,-4,5),430,4),('Заполнение',(4,-2,1),160,3),('Свет кромки',(1,3,3),400,3)]:
    light=bpy.data.lights.new(name,'AREA');light.energy=power;light.shape='DISK';light.size=size;o=bpy.data.objects.new(name,light);scene.collection.objects.link(o);o.location=position;look(o,(0,0,-.4))
camera=bpy.data.objects.new('Контрольная камера',bpy.data.cameras.new('Camera'));scene.collection.objects.link(camera);camera.location=(3.2,-5,1.5);look(camera,(0,0,-.65));camera.data.type='ORTHO';camera.data.ortho_scale=4.4;camera.data.clip_start=.01;camera.data.clip_end=50;scene.camera=camera
roots={o.get('variant'):o for o in scene.objects if o.get('variant')}
helpers={}
for label,root in roots.items():
    line=next((o for o in root.children_recursive if o.get('part')=='radial_canals'),None)
    if not line or len(line.data.polygons):continue
    # Только CPU отображение glTF LINES: геометрия helper никогда не входит в staging GLB.
    curve=bpy.data.curves.new('CPU_Lines_'+label,'CURVE');curve.dimensions='3D';curve.bevel_depth=.0016;curve.bevel_resolution=0
    for edge in line.data.edges:
        spline=curve.splines.new('POLY');spline.points.add(1)
        for i,index in enumerate(edge.vertices):spline.points[i].co=(*line.data.vertices[index].co,1)
    helper=bpy.data.objects.new('CPU_Lines_'+label,curve);scene.collection.objects.link(helper);helper.parent=line.parent;helper['renderHelperOnly']=True
    material=bpy.data.materials.new('CPU_Line_Material_'+label);material.use_nodes=True;bsdf=material.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Base Color'].default_value=(.665,.694,.509,1);bsdf.inputs['Roughness'].default_value=.32;bsdf.inputs['Alpha'].default_value=line.data.materials[0].diffuse_color[3];curve.materials.append(material);helpers[label]=helper

def pose(root,phase):
    for obj in root.children_recursive:
        part=obj.get('part')
        if part in ['mesoglea','trailing_tissues']:
            x,y,z=pulse_scale(part,phase);obj.scale=(x,z,y)
        if part in ['oral_arms','marginal_tentacles']:
            for key,weight in zip(['wave_cos','wave_sin'],pulse_weights(part,phase)):obj.data.shape_keys.key_blocks[key].value=weight
    return {'phase':phase,'bellScale':pulse_scale('mesoglea',phase),'stripsScale':pulse_scale('trailing_tissues',phase),'weights':{name:pulse_weights(name,phase) for name in ['oral_arms','marginal_tentacles']}}

records=[]
labels=['lod0'] if a.draft else ['before','lod0','lod1','lod2']
phases=[.9] if a.draft else [.9,5.3]
for label in labels:
    for phase in phases:
        for obj in scene.objects:
            if obj.type in ['MESH','CURVE']:obj.hide_render=True
        root=roots[label]
        for obj in root.children_recursive:
            if obj.type=='MESH':obj.hide_render=False
        if label in helpers:helpers[label].hide_render=False
        record=pose(root,phase);record['label']=label
        file=out/(label+'-phase-'+str(phase)+'.png');scene.render.filepath=str(file)
        if a.resume_unchanged and label in ['before','lod1'] and file.exists():record['reusedUnchanged']=True
        else:bpy.ops.render.render(write_still=True)
        records.append(record)
        (out/'render-progress.json').write_text(json.dumps(record,indent=2))
settings={'camera':{'position':[3.2,-5,1.5],'target':[0,0,-.65],'orthoScale':4.4},'resolution':[scene.render.resolution_x,scene.render.resolution_y],'samples':scene.cycles.samples,'cyclesSeed':scene.cycles.seed,'threads':2,'device':'CPU','viewTransform':'Standard','denoise':False,'fog':False,'compositor':False,'poses':records,'lineHelpers':'Только для CPU glTF LINES, bevel radius 0.0016; исключены из GLB и удалены из исходника после рендера'}
(out/'studio-settings.json').write_text(json.dumps(settings,indent=2))
for obj in list(helpers.values()):bpy.data.objects.remove(obj,do_unlink=True)
for root in roots.values():
    for obj in root.children_recursive:
        if obj.get('part') in ['mesoglea','trailing_tissues']:obj.scale=(1,1,1)
        if obj.get('part') in ['oral_arms','marginal_tentacles']:
            for key in ['wave_cos','wave_sin']:obj.data.shape_keys.key_blocks[key].value=0
        if obj.type=='MESH':obj.hide_render=root.get('variant')!='lod0'
if not a.draft:bpy.ops.wm.save_as_mainfile(filepath=str(out/'medusa.blend'),compress=True)
(out/'render.exit').write_text('0\n')
