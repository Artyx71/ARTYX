"""Проверка подводных границ новых исходников на действующих координатах ARTYX."""
import argparse
import json
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

parser = argparse.ArgumentParser()
parser.add_argument("--ice", type=Path, required=True)
parser.add_argument("--whale", type=Path, required=True)
parser.add_argument("--probes", type=Path, required=True)
parser.add_argument("--output", type=Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
data = json.loads(args.probes.read_text())
axis = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
basis_inverse = axis.inverted()
bpy.ops.wm.open_mainfile(filepath=str(args.whale.resolve()))
whale_mesh = bpy.data.objects.get("Humpback_Skin")
assert whale_mesh and whale_mesh.type == "MESH", "Не найдена поверхность Humpback_Skin"
scene = bpy.context.scene

# Стратификация индексов сохраняет участки головы, плавников и хвоста.
poses = []
parts = 24
for phase in range(parts):
    scene.frame_set(1 + phase * 4)
    evaluated = whale_mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    interval = max(1, len(mesh.vertices) // 950)
    points = [evaluated.matrix_world @ mesh.vertices[i].co for i in range(0, len(mesh.vertices), interval)]
    evaluated.to_mesh_clear()
    poses.append(points)

known = set(scene.objects)
bpy.ops.import_scene.gltf(filepath=str(args.ice.resolve()))
blender_ice = [item for item in scene.objects if item not in known and item.type == "MESH"]
assert blender_ice, "В GLB нет геометрии ледника"
blocks = []
for bound in data["iceBlocks"]:
    pose = (
        Matrix.Translation(bound["position"])
        @ Matrix.Rotation(bound["yaw"], 4, "Y")
        @ Matrix.Diagonal(Vector((*bound["scale"], 1)))
    )
    transform = axis @ pose @ basis_inverse
    points, faces = [], []
    for item in blender_ice:
        item.data.calc_loop_triangles()
        offset = len(points)
        position = transform @ item.matrix_world
        points.extend(position @ vertex.co for vertex in item.data.vertices)
        faces.extend(tuple(offset + index for index in tri.vertices) for tri in item.data.loop_triangles)
    lower = Vector(tuple(min(p[d] for p in points) for d in range(3)))
    upper = Vector(tuple(max(p[d] for p in points) for d in range(3)))
    blocks.append((BVHTree.FromPolygons(points, faces, all_triangles=True), lower, upper))

ray = Vector((.8711, -.3629, .2873)).normalized()


def interior(tree, point):
    first = point
    count = 0
    for _ in range(32):
        hit = tree.ray_cast(first, ray)[0]
        if hit is None:
            return bool(count % 2)
        count += 1
        first = hit + ray * .0001
    raise ValueError("Слишком много пересечений луча с льдом")


def nearest(point):
    closest = 8.0
    for tree, lower, upper in blocks:
        if any(point[d] < lower[d]-closest or point[d] > upper[d]+closest for d in range(3)):
            continue
        in_bounds = all(lower[d] <= point[d] <= upper[d] for d in range(3))
        hit, normal, _, metres = tree.find_nearest(point) if in_bounds else tree.find_nearest(point, closest)
        if hit is None:
            continue
        if (point-hit).dot(normal) < -.0001 and interior(tree, point):
            return -metres
        closest = min(closest, metres)
    return closest


camera_results = [(nearest(axis @ Vector(shot["point"])), shot) for shot in data["cameras"]]
whale_min = (8.0, None)
inside = 0
part_inside = 0
samples = 0
hidden = {}
observer = axis @ Vector(data["whaleEye"])
for shot in data["whale"]:
    x, y, z, w = shot["orientation"]
    transform = axis @ (
        Matrix.Translation(shot["point"]) @ Quaternion((w, x, y, z)).to_matrix().to_4x4()
    ) @ basis_inverse
    phase = round(shot["stride"] * parts) % parts
    count = 0
    total = 0
    intersected = False
    for index, local in enumerate(poses[phase]):
        point = transform @ local
        distance = nearest(point)
        if distance < whale_min[0]:
            whale_min = (distance, shot["time"])
        if distance < 0:
            intersected = True
            part_inside += 1
        samples += 1
        if index % 24 == 0:
            total += 1
            delta = point - observer
            if any(tree.ray_cast(observer, delta.normalized(), delta.length-.001)[0] is not None
                   for tree, _, _ in blocks):
                count += 1
    inside += int(intersected)
    second = int(shot["time"])
    previous = hidden.get(second, (0, 0))
    hidden[second] = (previous[0]+count, previous[1]+total)
camera_min = min(camera_results, key=lambda item: item[0])
max_hidden = max((k/n, second) for second, (k, n) in hidden.items())
report = {
    "ice": args.ice.name, "whale": args.whale.name, "approxAnimationSamples": parts,
    "cameraSamples": len(camera_results), "cameraMinSignedM": camera_min[0], "cameraMinPose": camera_min[1],
    "whaleSurfaceSamples": samples, "whaleMinSignedM": whale_min[0], "whaleMinTime": whale_min[1],
    "whalePosesIntersecting": inside, "whaleSurfacePointsInside": part_inside,
    "maxWhaleOccludedFraction": max_hidden[0], "maxWhaleOccludedSecond": max_hidden[1],
}
args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(report, ensure_ascii=False))
