"""Собирает непрерывную бровку из двух открытых прибрежных сканов."""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

parser = argparse.ArgumentParser()
parser.add_argument("sources", type=Path)
parser.add_argument("base_details", type=Path)
parser.add_argument("route_probes", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.base_details.resolve()))
for obj in list(bpy.context.scene.objects):
    if obj.name.startswith("Scan west"):
        bpy.data.objects.remove(obj, do_unlink=True)


def place_cliff(asset, label, center, dimensions, yaw, lean, target_faces):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str((args.sources / asset / f"{asset}_1k.gltf").resolve()))
    obj, = [obj for obj in set(bpy.context.scene.objects) - before if obj.type == "MESH"]
    obj.name = label
    obj.data.calc_loop_triangles()
    low = Vector(tuple(min(c[i] for c in obj.bound_box) for i in range(3)))
    high = Vector(tuple(max(c[i] for c in obj.bound_box) for i in range(3)))
    span = high - low
    pivot = (high + low) * .5

    # После импорта Blender использует Z вверх, а наружная сторона исходного откоса обращена к -Y.
    orient = sum(-p.normal.y * p.area for p in obj.data.polygons)
    front = Matrix.Identity(4) if orient >= 0 else Matrix.Rotation(math.pi, 4, "Z")
    scale = Matrix.Diagonal(Vector((dimensions[0]/span.x, dimensions[1]/span.y, dimensions[2]/span.z, 1.0)))
    x, y, z = center
    obj.data.transform(Matrix.Translation((x, -z, y)) @ Matrix.Rotation(yaw, 4, "Z")
                       @ Matrix.Rotation(lean, 4, "X") @ scale @ front @ Matrix.Translation(-pivot))
    obj.data.update()
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new("Редукция фотограмметрии для WebGL", "DECIMATE")
    modifier.ratio = target_faces / len(obj.data.loop_triangles)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.data.calc_loop_triangles()
    return obj, orient


cliffs = [
    place_cliff("coastal_cliff_02", "Coastal scan west crown", (41.65, -123.15, -4.8),
                (34.0, 7.5, 16.4), 1.42, -.10, 43000),
    place_cliff("coastal_cliff_01", "Coastal scan downstream bedding", (40.0, -124.0, -36.0),
                (47.0, 6.8, 12.1), 1.59, .07, 23000),
]
for obj, _ in cliffs:
    assert len(obj.data.uv_layers) > 0
    assert obj.data.materials[0].node_tree
scans = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
vertices, faces = [], []
for obj in scans:
    offset = len(vertices)
    vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    obj.data.calc_loop_triangles()
    faces.extend(tuple(offset + index for index in t.vertices) for t in obj.data.loop_triangles)
tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
routes = json.loads(args.route_probes.read_text(encoding="utf-8"))["cameras"]
distances = []
for route in routes:
    if route["bridge"]:
        continue
    x, y, z = route["point"]
    distances.append((tree.find_nearest(Vector((x, -z, y)))[3], route["label"], route["chapter"]))
nearest = min(distances)
assert nearest[0] > .75, nearest

args.output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_format="GLB",
                          export_yup=True, export_tangents=True, export_animations=False)
report = {
    "blender": bpy.app.version_string,
    "triangles": {obj.name: len(obj.data.loop_triangles) for obj in scans},
    "scanFacingSums": {obj.name: round(facing, 4) for obj, facing in cliffs},
    "clearance": {"count": len(distances), "nearest": nearest}
}
args.output.with_suffix(".json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
