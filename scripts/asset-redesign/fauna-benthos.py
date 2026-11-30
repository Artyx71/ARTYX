"""Собирает колонию из ветвей музейного скана Paragorgia arborea USNM 1010787."""

import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.source.resolve()))
original, = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
original.data.materials[0].name = "Smithsonian NMNH · Paragorgia arborea USNM 1010787"
bounds = [original.matrix_world @ Vector(corner) for corner in original.bound_box]
bottom = min(point.z for point in bounds)
height = max(point.z for point in bounds) - bottom
points = (original.matrix_world @ vert.co for vert in original.data.vertices)
foot = [point for point in points if point.z < bottom + height * .04]
center = sum(foot, Vector((0, 0, 0))) / len(foot)
source_hash = sha256(args.source.read_bytes()).hexdigest()
branch_specs = [
    (-.24, .92, .30, -.03, 0.0),
    (.36, .70, -.64, .01, .11),
    (-.54, .63, .86, -.12, .10),
    (.50, .43, 1.59, .11, .08),
]

info = []
for tier, ratio in [("lod0", .037), ("field", .008)]:
    branch = original.copy()
    branch.data = original.data.copy()
    bpy.context.scene.collection.objects.link(branch)
    bpy.context.view_layer.objects.active = branch
    reducer = branch.modifiers.new("Упрощение музейного рельефа", "DECIMATE")
    reducer.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=reducer.name)
    items = []
    for sweep, size, turn, offset, base in branch_specs:
        item = branch.copy()
        item.data = branch.data.copy()
        bpy.context.scene.collection.objects.link(item)
        for vert in item.data.vertices:
            x, y, z = item.matrix_world @ vert.co - center
            t = max(0, (z + center.z - bottom) / height)
            taper = 1 - .68 * max(0, (t - .83) / .17) ** 1.4
            factor = size * taper / height
            vert.co = (
                (x * math.cos(turn) - y * math.sin(turn)) * factor + sweep * t ** 1.48 + offset,
                (x * math.sin(turn) + y * math.cos(turn)) * factor + (.04 * math.sin(turn)) * t,
                t * size + base,
            )
        item.parent = None
        item.matrix_world.identity()
        items.append(item)
    bpy.ops.object.select_all(action="DESELECT")
    for item in items:
        item.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
    bpy.ops.object.join()
    colony = bpy.context.view_layer.objects.active
    colony.name = "paragorgia_" + tier
    colony["sourceSha256"] = source_hash
    colony.data.calc_loop_triangles()
    info.append({"object": colony.name, "triangles": len(colony.data.loop_triangles)})
    bpy.data.objects.remove(branch, do_unlink=True)
bpy.data.objects.remove(original, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_format="GLB",
                          export_animations=False, export_tangents=True, export_extras=True)
print(json.dumps({"sourceSha256": source_hash, "models": info}))
