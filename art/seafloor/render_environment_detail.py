"""Парные нейтральные кадры окружения с постоянными камерой, масштабом и светом."""
import argparse
import json
from pathlib import Path
import sys
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--evidence', type=Path, default=ROOT/'review/FAUNA-V2/environment')
parser.add_argument('--asset', choices=['coastal-shelf','iceberg','amber-buoy'])
parser.add_argument('--draft', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
views = {
    'coastal-shelf': [('overview', (7,-8,5), (0,0,.25), 11.8), ('fracture', (5,-5,2.7), (1,0,.5), 3.8)],
    'iceberg': [('overview', (64,-82,38), (0,0,-10), 76), ('drainage', (28,-37,8), (2,-8,-8), 22)],
    'amber-buoy': [('overall', (5,-8,4), (.35,0,.6), 4.1), ('fasteners', (3,-4,3), (0,0,.99), 1.45)],
}
settings = {'engine':'Cycles CPU', 'samples':12 if args.draft else 24, 'threads':2, 'seed':0,
            'resolution':[640,448] if args.draft else [1000,700],
            'viewTransform':'Standard', 'fog':False, 'denoise':False, 'compositor':False, 'clay':True, 'views':views}
(args.evidence/'studio').mkdir(parents=True, exist_ok=True)
for name, shots in views.items():
    if args.asset and name != args.asset:
        continue
    before = ROOT/'review/HF-03/shelf/staging/coastal-shelf.glb' if name == 'coastal-shelf' else args.evidence/'before'/f'{name}.glb'
    for label, path in [('before', before), ('after', args.evidence/'staging'/f'{name}.glb')]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(path))
        scene = bpy.context.scene
        meshes = [obj for obj in scene.objects if obj.type == 'MESH']
        material = bpy.data.materials.new('Нейтральная глина')
        material.use_nodes = True
        shader = material.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (.38,.38,.38,1)
        shader.inputs['Roughness'].default_value = .72
        for obj in meshes:
            obj.data.materials.clear()
            obj.data.materials.append(material)
        scene.render.engine = 'CYCLES'
        scene.cycles.device = 'CPU'
        scene.cycles.samples = settings['samples']
        scene.cycles.seed = 0
        scene.cycles.use_denoising = False
        scene.render.threads_mode = 'FIXED'
        scene.render.threads = 2
        scene.render.resolution_x, scene.render.resolution_y = settings['resolution']
        scene.render.resolution_percentage = 100
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'
        scene.world = bpy.data.worlds.new('Нейтральное окружение')
        scene.world.use_nodes = True
        scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.24,.24,.24,1)
        scene.world.node_tree.nodes['Background'].inputs[1].default_value = .5
        factor = 20 if name == 'iceberg' else 1
        for label_light, position, energy in [('Ключ',(-4,-5,7),1100), ('Заполнение',(4,3,5),700)]:
            light = bpy.data.lights.new(label_light,'AREA')
            light.energy = energy * factor * factor
            light.shape = 'DISK'
            light.size = 5 * factor
            obj = bpy.data.objects.new(label_light,light)
            scene.collection.objects.link(obj)
            obj.location = Vector(position)*factor
            obj.rotation_euler = (-obj.location).to_track_quat('-Z','Y').to_euler()
        camera = bpy.data.objects.new('Камера',bpy.data.cameras.new('Камера'))
        scene.collection.objects.link(camera)
        scene.camera = camera
        camera.data.type = 'ORTHO'
        for view, eye, target, scale in shots:
            destination = args.evidence/'studio'/f'{name}-{label}-{view}.png'
            if destination.exists():
                continue
            camera.location = eye
            camera.rotation_euler = (Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler()
            camera.data.ortho_scale = scale
            scene.render.filepath = str(destination.resolve())
            bpy.ops.render.render(write_still=True)
(args.evidence/'studio/settings.json').write_text(json.dumps(settings,indent=2)+'\n')
