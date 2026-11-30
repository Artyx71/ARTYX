"""Адаптирует открытые сканы и судовую оснастку для локальных координат ARTYX."""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

parser = argparse.ArgumentParser()
parser.add_argument("sources", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("route_probes", type=Path)
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
args.output.mkdir(exist_ok=True, parents=True)


def load(path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    return sorted(set(bpy.context.scene.objects) - before, key=lambda obj: obj.name)


def polyhaven(name):
    return load(args.sources / name / f"{name}_1k.gltf")


def bake(obj, transform):
    original = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    obj.data = obj.data.copy()
    obj.data.transform(transform @ original)


def translate(x, y, z):
    return Matrix.Translation((x, -z, y))


def place(obj, position, yaw=0, scale=1, offset=(0, 0, 0)):
    transform = translate(*position) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Scale(scale, 4)
    bake(obj, transform @ translate(*offset))


def export(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str((args.output / f"{name}-plain.glb").resolve()), use_selection=True,
        export_format="GLB", export_yup=True, export_animations=False, export_tangents=True,
    )
    result = {}
    for obj in objects:
        obj.data.calc_loop_triangles()
        result[obj.name] = len(obj.data.loop_triangles)
    return result


def scan_axes(obj):
    points = np.array([tuple(obj.matrix_world @ vertex.co) for vertex in obj.data.vertices])
    _, axes = np.linalg.eigh(np.cov(points[:, :2].T))
    across = axes[:, 1]
    across *= 1 if across[0] > 0 else -1
    outward = np.array((across[1], -across[0]))
    normal_matrix = obj.matrix_world.to_3x3().inverted().transposed()
    facing = sum(
        (normal_matrix @ face.normal).dot(Vector((*outward, 0))) * face.area for face in obj.data.polygons
    )
    if facing < 0:
        outward *= -1
        across *= -1
    inward = -outward
    projected = np.column_stack((points[:, :2] @ across, points[:, :2] @ inward, points[:, 2]))
    low, high = projected.min(axis=0), projected.max(axis=0)
    center = (low + high) * .5
    basis = Matrix(((across[0], across[1], 0), (inward[0], inward[1], 0), (0, 0, 1))).to_4x4()
    return basis, center, high - low


def cliff(source, label, center, size, yaw, pitch):
    frame, origin, span = scan_axes(source)
    obj = source.copy()
    bpy.context.collection.objects.link(obj)
    obj.name = label
    scale = Matrix.Diagonal(Vector((*(np.array(size) / span), 1)))
    bake(obj, translate(*center) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(pitch, 4, "X")
         @ scale @ Matrix.Translation(-Vector(origin)) @ frame)
    return obj


def tree(objects):
    vertices, faces = [], []
    for obj in objects:
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        obj.data.calc_loop_triangles()
        faces.extend(tuple(offset + i for i in tri.vertices) for tri in obj.data.loop_triangles)
    return BVHTree.FromPolygons(vertices, faces, all_triangles=True)


def reduce(obj, ratio):
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new("Упрощение скрытых креплений", "DECIMATE")
    modifier.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def clearance(bvh, selected, transform=Matrix.Identity(4)):
    distances = []
    for case in selected:
        point = transform @ translate(*case["point"]).translation
        distances.append((bvh.find_nearest(point)[3], case["label"], case["chapter"]))
    return {"samples": len(distances), "nearest": min(distances)}


routes = json.loads(args.route_probes.read_text())["cameras"]
bpy.ops.wm.read_factory_settings(use_empty=True)
strata = next(o for o in polyhaven("rock_face_01") if o.type == "MESH")
scarp = next(o for o in polyhaven("rock_face_02") if o.type == "MESH")
walls = [
    # Надводная фотограмметрия даёт реальные линии пластов. Их ось направлена вдоль разлома.
    cliff(strata, "Scan west bedding", (41.5, -120.4, -.2), (15.8, 5.0, 10.5), 1.39, -.36),
    cliff(scarp, "Scan west headwall", (38.5, -112.5, -13.4), (15.4, 5.4, 16.1), 1.15, -.13),
    cliff(strata, "Scan east scarp", (55.9, -123.1, -.4), (17.5, 5.2, 17.9), -1.20, .24),
    cliff(scarp, "Scan east buttress", (56.8, -117.9, -16.4), (14.0, 4.1, 22.0), -1.52, -.08),
]
rift_clearance = clearance(tree(walls), [case for case in routes if not case["bridge"]])
assert rift_clearance["nearest"][0] > .75, rift_clearance
rift = export("rift-faces", walls)

bpy.ops.wm.read_factory_settings(use_empty=True)
donors = {o.name: o for o in load(args.sources / "tevy-editable.glb") if o.type == "MESH"}
deck = []
for name, position, offset, yaw, scale in [
    ("net_drum_mesh", (4.45, .08, 2.67), (0, -1.80, 8.2), 0, .52),
    ("propeller_fittings", (10.12, -2.60, 0), (0, 2.05, 11.05), -math.pi / 2, .79),
    ("radar_scanner_mesh", (.86, 3.61, -.81), (0, -9.05, -6.3), 0, 1.05),
]:
    obj = donors[name]
    place(obj, position, yaw, scale, offset)
    deck.append(obj)
ship = export("ship-machinery", deck)

bpy.ops.wm.read_factory_settings(use_empty=True)
gear = []
for obj in polyhaven("utility_box_02"):
    if obj.type == "MESH":
        place(obj, (.984, 1.52, 1.57), -math.pi / 2, .35)
        gear.append(obj)
for obj in polyhaven("life_jacket"):
    if obj.type == "MESH":
        place(obj, (-1.045, 1.78, 1.27), math.pi / 2, .85)
        gear.append(obj)
for obj in polyhaven("industrial_wall_lamp"):
    if obj.type == "MESH":
        place(obj, (-2.22, 2.34, -2.82), scale=.82)
        glass = next(material for material in obj.data.materials if material.name.endswith("_glass"))
        light = next(node for node in glass.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
        # Матовый рассеиватель не требует отдельного прохода преломления всей сцены.
        for name, value in (("Transmission Weight", 0), ("Alpha", .82)):
            socket = light.inputs[name]
            for link in list(socket.links):
                glass.node_tree.links.remove(link)
            socket.default_value = value
        light.inputs["Emission Color"].default_value = (.82, .33, .092, 1)
        light.inputs["Emission Strength"].default_value = .68
        gear.append(obj)
for obj in polyhaven("vintage_radio_transceiver"):
    if obj.type != "MESH":
        continue
    suffix = obj.name.removeprefix("vintage_radio_transceiver")
    if suffix in ("", "_dial", "_speaker", "_speaker_plug", "_microphone", "_microphone_plug", "_cables"):
        place(obj, (-2.25, .972, -2.13), .11, 1.12)
        if suffix in ("", "_microphone", "_cables"):
            reduce(obj, .50)
        gear.append(obj)
interior = export("bridge-fittings", gear)

ship_to_world = translate(0, -49, -6) @ Matrix.Rotation(.16, 4, "X") @ Matrix.Rotation(.1, 4, "Y")
interior_clearance = clearance(tree(gear), [case for case in routes if case["bridge"] and case["chapter"] >= 6],
                               ship_to_world.inverted())
assert interior_clearance["nearest"][0] > .35, interior_clearance
report = {"blender": bpy.app.version_string, "rift": rift, "ship": ship, "interior": interior,
          "riftClearance": rift_clearance, "interiorClearance": interior_clearance}
(args.output / "scene-assets.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
