"""Сравнение исходной колонии, первой попытки и согласованных LOD при общей камере."""
import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_comparison import scene_setup, model_from_snapshot, model_from_glb


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--asset', required=True)
    parser.add_argument('--compare-from', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    root = args.output.resolve()
    folder = root / 'studio' / args.asset
    folder.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene, camera = scene_setup()
    scene.cycles.samples = 16
    scene.render.resolution_x = 720
    scene.render.resolution_y = 520
    previous = args.compare_from or Path('review/HF-04/quality-benthos-krill/reframed/staging')
    models = {'before': model_from_glb(previous / f'{args.asset}_lod0.glb')}
    for lod in ((0,) if args.compare_from else (0, 1, 2)):
        models[f'lod{lod}'] = model_from_glb(root / 'staging' / f'{args.asset}_lod{lod}.glb')
    if args.compare_from is None:
        key = args.asset.replace('_', '-') + '-near'
        original = json.loads(Path('review/HF-04/benthos-krill/original-meshes.json').read_text())[key]
        models['original'] = model_from_snapshot('Исходная форма', original)
    bpy.context.view_layer.update()
    corners = [obj.matrix_world @ Vector(c) for group in models.values() for obj in group for c in obj.bound_box]
    low = Vector(tuple(min(c[i] for c in corners) for i in range(3)))
    high = Vector(tuple(max(c[i] for c in corners) for i in range(3)))
    center = (low + high) / 2
    span = max(high-low)
    for direction, watts in [((-2, -2.5, 3), 155), ((1.7, 2.3, 1.65), 70)]:
        data = bpy.data.lights.new('Нейтральная панель', 'AREA')
        light = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(light)
        data.energy = watts * span * span
        data.size = 2 * span
        light.location = center + Vector(direction) * span
        light.rotation_euler = (center-light.location).to_track_quat('-Z','Y').to_euler()
    views = {'side': (0.12, -4, 1.25), 'three-quarter': (-2, -3.6, 2.4)}
    if args.compare_from is None or args.asset.startswith(('coral', 'vase', 'finger')):
        views['root-cups'] = (-1.6, -3.6, 1.8)
    cameras = {}
    for view, direction in views.items():
        offset = Vector(direction) * span
        orientation = (-offset).to_track_quat('-Z','Y')
        projected = [orientation.inverted() @ (c-center) for c in corners]
        left, right = min(p.x for p in projected), max(p.x for p in projected)
        bottom, top = min(p.y for p in projected), max(p.y for p in projected)
        scale = 1.15 * max(right-left, 720/520 * (top-bottom))
        crop = Vector(((left+right)/2, (bottom+top)/2, 0))
        target = center + orientation @ crop
        if view == 'root-cups':
            target = Vector((0, 0, span*.22))
            scale *= .69
        camera.location = target + offset
        camera.rotation_euler = orientation.to_euler()
        camera.data.ortho_scale = scale
        cameras[view] = {'location': list(camera.location), 'rotation': list(camera.rotation_euler), 'scale': scale}
        for label, visible in models.items():
            for group in models.values():
                for obj in group:
                    obj.hide_render = obj not in visible
            scene.cycles.seed = 391
            scene.render.filepath = str(folder / f'{view}-{label}.png')
            bpy.ops.render.render(write_still=True)
    (folder / 'cameras.json').write_text(json.dumps(cameras, indent=2)+'\n')


if __name__ == '__main__':
    main()
