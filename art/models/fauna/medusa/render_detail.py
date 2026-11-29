"""Сравнение прежнего и нового LOD 0 в одинаковом нейтральном свете, две фазы пульса."""
import argparse
import json
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('--before', required=True)
parser.add_argument('--after', required=True)
parser.add_argument('--evidence', required=True)
parser.add_argument('--draft', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
out = Path(args.evidence).resolve()
out.mkdir(parents=True, exist_ok=True)
records = []


def look(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


views = {
    'whole': ((3.2, -5, 1.5), (0, 0, -.65), 4.4),
    'bell': ((2.6, -4, 2.9), (0, 0, .25), 2.7),
}
for label, source in [('before', args.before), ('after', args.after)]:
    bpy.ops.wm.open_mainfile(filepath=str(Path(source).resolve()))
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if obj.type in ['LIGHT', 'CAMERA']:
            bpy.data.objects.remove(obj, do_unlink=True)
        elif obj.type in ['MESH', 'CURVE']:
            obj.hide_render = True
    root = next(obj for obj in scene.objects if obj.get('variant') == 'lod0')
    for obj in root.children_recursive:
        if obj.type == 'MESH':
            obj.hide_render = False
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 12 if args.draft else 24
    scene.cycles.seed = 0
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.transparent_max_bounces = 32
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 2
    scene.render.resolution_x = 540 if args.draft else 720
    scene.render.resolution_y = 720 if args.draft else 960
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0
    scene.view_settings.gamma = 1
    scene.use_nodes = False
    world = bpy.data.worlds.new('Нейтральный серый фон')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.07, .07, .07, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .7
    scene.world = world
    for name, position, power, size in [
        ('Главный белый софтбокс', (-3, -4, 5), 430, 4),
        ('Заполнение', (4, -2, 1), 160, 3),
        ('Свет кромки', (1, 3, 3), 400, 3),
    ]:
        light = bpy.data.lights.new(name, 'AREA')
        light.energy = power
        light.shape = 'DISK'
        light.size = size
        obj = bpy.data.objects.new(name, light)
        scene.collection.objects.link(obj)
        obj.location = position
        look(obj, (0, 0, -.4))
    camera = bpy.data.objects.new('Контрольная камера', bpy.data.cameras.new('Камера'))
    scene.collection.objects.link(camera)
    camera.data.type = 'ORTHO'
    camera.data.clip_start = .01
    camera.data.clip_end = 50
    scene.camera = camera
    for phase in [.9, 5.3]:
        stroke = .68 * math.sin(phase) + .32 * math.sin(2 * phase - .68)
        width = 1 + .096 * stroke
        weights = [math.cos(phase - .55), math.sin(phase - .55)]
        for obj in root.children_recursive:
            part = obj.get('part')
            if part == 'mesoglea':
                obj.scale = (width, width, 1 - .134 * stroke)
            elif part == 'trailing_tissues':
                obj.scale = (width, width, 1 - .024 * stroke)
            elif part in ['oral_arms', 'marginal_tentacles']:
                for key, weight in zip(['wave_cos', 'wave_sin'], weights):
                    obj.data.shape_keys.key_blocks[key].value = weight
        for view, (position, target, scale) in views.items():
            camera.location = position
            camera.data.ortho_scale = scale
            look(camera, target)
            image = out / f'{label}-{view}-{phase}.png'
            scene.render.filepath = str(image)
            if label!='before' or not image.exists():
                bpy.ops.render.render(write_still=True)
            records.append(dict(label=label, phase=phase, view=view, image=image.name,
                                camera=list(position), target=list(target), scale=scale))
            (out / 'render-progress.json').write_text(json.dumps(records, indent=2))
(out / 'studio-settings.json').write_text(json.dumps(dict(
    samples=scene.cycles.samples, resolution=[scene.render.resolution_x, scene.render.resolution_y],
    device='CPU', threads=2, seed=0, fog=False, compositor=False, denoise=False,
    viewTransform='Standard', frames=records,
), indent=2))
(out / 'render.exit').write_text('0\n')
