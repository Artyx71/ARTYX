import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from surface import Surface


def scene_setup():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False
    scene.use_nodes = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.resolution_x = 560
    scene.render.resolution_y = 360
    scene.render.resolution_percentage = 100
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 3
    world = bpy.data.worlds.new("Нейтральный фон")
    world.use_nodes = True
    world.node_tree.nodes.get("Background").inputs["Color"].default_value = (0.16, 0.16, 0.16, 1)
    scene.world = world
    camera_data = bpy.data.cameras.new("Контрольная камера")
    camera_data.type = "ORTHO"
    camera = bpy.data.objects.new("Контрольная камера", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene, camera


def model_from_snapshot(name, data):
    surface = Surface()
    surface.points = [(x, -z, y) for x, y, z in zip(
        data["position"][::3], data["position"][1::3], data["position"][2::3], strict=True,
    )]
    surface.faces = list(zip(data["index"][::3], data["index"][1::3], data["index"][2::3], strict=True))
    surface.colors = [(r, g, b, 1) for r, g, b in zip(
        data["color"][::3], data["color"][1::3], data["color"][2::3], strict=True,
    )]
    surface.uvs = [(0, 0)] * len(surface.points)
    return [surface.object(name, 0.48)]


def model_from_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [obj for obj in set(bpy.data.objects) - before if obj.type == "MESH"]


def main():
    parser = argparse.ArgumentParser(description="Парные Blender-кадры при одинаковой нейтральной постановке")
    parser.add_argument("--before", type=Path, required=True)
    parser.add_argument("--lod1", type=Path)
    parser.add_argument("--key", required=True)
    parser.add_argument("--lod0", type=Path, required=True)
    parser.add_argument("--lod2", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    args.output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene, camera = scene_setup()

    models = {
        "before": model_from_snapshot("Вход", json.loads(args.before.read_text())[args.key]),
        "lod0": model_from_glb(args.lod0),
        "lod2": model_from_glb(args.lod2),
    }
    if args.lod1:
        models["lod1"] = model_from_snapshot("LOD 1", json.loads(args.lod1.read_text())[args.key])
    corners = [obj.matrix_world @ Vector(corner)
               for objects in models.values() for obj in objects for corner in obj.bound_box]
    low = Vector(tuple(min(axis) for axis in zip(*corners)))
    high = Vector(tuple(max(axis) for axis in zip(*corners)))
    center = (low + high) / 2
    span = max(high - low)
    for direction, watts in [((-2.0, -2.5, 3.0), 155), ((1.7, 2.3, 1.65), 70)]:
        light_data = bpy.data.lights.new("Белая панель", "AREA")
        light = bpy.data.objects.new("Белая панель", light_data)
        scene.collection.objects.link(light)
        light_data.energy = watts * span * span
        light_data.size = 2 * span
        light.location = center + Vector(direction) * span
        light.rotation_euler = (center - light.location).to_track_quat("-Z", "Y").to_euler()
    views = {"side": (0.12, -4, 1.25), "three-quarter": (-2.0, -3.6, 2.4)}
    for view, direction in views.items():
        offset = Vector(direction) * span
        orientation = (-offset).to_track_quat("-Z", "Y")
        projected = [orientation.inverted() @ (corner - center) for corner in corners]
        left, right = min(p.x for p in projected), max(p.x for p in projected)
        bottom, top = min(p.y for p in projected), max(p.y for p in projected)
        aspect = scene.render.resolution_x / scene.render.resolution_y
        camera.data.ortho_scale = 1.15 * max(right - left, aspect * (top - bottom))
        crop_center = Vector(((left + right) / 2, (bottom + top) / 2, 0))
        camera.location = center + offset + orientation @ crop_center
        camera.rotation_euler = orientation.to_euler()
        for label, visible in models.items():
            for objects in models.values():
                for obj in objects:
                    obj.hide_render = obj not in visible
            scene.cycles.seed = 391
            scene.render.filepath = str(args.output / f"{view}-{label}.png")
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
