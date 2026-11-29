"""Технические парные кадры GLB: постоянные камера, свет, экспозиция и CPU seed."""
import argparse
import json
import sys
from pathlib import Path
from mathutils import Vector
import bpy

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--before',type=Path,required=True)
parser.add_argument('--after',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
args.output.mkdir(parents=True,exist_ok=True)
settings={'Blender':bpy.app.version_string,'engine':'CYCLES','device':'CPU','threads':2,'samples':24,'seed':73108,'resolution':[900,900],'DPR':1,'exposure':0,'view_transform':'AgX','runtimeMaterialOverrides':True,'views':{}}
for label,path in [('before',args.before),('after',args.after)]:
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    # Повторяем адресуемые значения runtime, не изменяя сам GLB.
    for material in bpy.data.materials:
        if not material.use_nodes:continue
        p=material.node_tree.nodes.get('Principled BSDF')
        if not p:continue
        if material.name.startswith('Salt-worn shell'):
            # В импортированном glTF базовый множитель задан белым; ставим runtime tint через MixRGB.
            links=list(p.inputs['Base Color'].links)
            if links:
                tree=material.node_tree;source=links[0].from_socket
                mix=tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY'
                mix.inputs[0].default_value=1;mix.inputs[2].default_value=(.41,.46,.44,1)
                tree.links.new(source,mix.inputs[1]);tree.links.new(mix.outputs[0],p.inputs['Base Color'])
        if material.name.startswith('Amber Fresnel emitter'):
            p.inputs['Emission Color'].default_value=(1,.21,.025,1)
            p.inputs['Emission Strength'].default_value=4.4
    scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.render.threads_mode='FIXED';scene.render.threads=2
    scene.cycles.samples=24;scene.cycles.seed=73108;scene.cycles.use_denoising=True
    scene.render.resolution_x=900;scene.render.resolution_y=900;scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX';scene.view_settings.exposure=0
    scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.16,.21,.26,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.45
    for name,position,energy,size,color in [('Key',(1,-4,6),900,5,(.80,.90,1)),('Rim',(-4,2,4),1000,4,(.65,.83,1)),('Fill',(4,3,2),600,3,(1,.87,.70))]:
        data=bpy.data.lights.new(name,'AREA');data.energy=energy;data.shape='DISK';data.size=size;data.color=color
        obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj);obj.location=position
        obj.rotation_euler=(Vector((0,0,.7))-obj.location).to_track_quat('-Z','Y').to_euler()
    camera_data=bpy.data.cameras.new('Technical camera');camera=bpy.data.objects.new('Technical camera',camera_data)
    scene.collection.objects.link(camera);scene.camera=camera
    for view,eye,target,ortho in [('overall',(5,-8,4),(.35,0,.6),4.1),('fasteners',(3,-4,3),(0,0,.99),1.45)]:
        camera.location=eye;camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler()
        camera_data.type='ORTHO';camera_data.ortho_scale=ortho
        settings['views'][view]={'eye':eye,'target':target,'ortho_scale':ortho}
        scene.render.filepath=str((args.output/f'{label}-{view}.png').resolve());bpy.ops.render.render(write_still=True)
(args.output/'settings.json').write_text(json.dumps(settings,indent=2)+'\n')
