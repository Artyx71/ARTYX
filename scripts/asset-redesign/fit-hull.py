"""Извлекает рабочий корпус донора tevy и совмещает его со шпангоутами ARTYX."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import numpy as np

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("donor", type=Path)
parser.add_argument("probes", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
args.output.mkdir(parents=True, exist_ok=True)

# Высота палубы донора измерена на поперечных кольцах. Второй профиль задан палубой ARTYX.
donor_stations = [-15.94, -14.5, -12, -9.77, -7.43, -4.75, -.37, 2.60, 9.22, 14.51]
donor_deck = [2.28, 2.22, 2.08, 1.94, 1.82, 1.71, 1.62, 1.60, 1.57, 1.56]
stations = [-14, -13, -11, -8, -5, 1, 7, 10.5, 12]
beam = [.07, 1.35, 2.65, 3.62, 3.9, 4, 3.9, 3.25, 2.4]
sheer = [1.4, 1.08, .72, .32, .10, 0, 0, .15, .36]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.donor.resolve()))
donor = bpy.data.objects["body"]
material = donor.data.materials[0]
parts = bmesh.new()
parts.from_mesh(donor.data)
bmesh.ops.remove_doubles(parts, verts=list(parts.verts), dist=.00001)

# После сварки наружная оболочка остаётся одной связной компонентой.
remaining = set(parts.verts)
components = []
while remaining:
    component = [remaining.pop()]
    for vertex in component:
        for edge in vertex.link_edges:
            peer = edge.other_vert(vertex)
            if peer in remaining:
                remaining.remove(peer)
                component.append(peer)
    components.append(component)
shell = set(max(components, key=len))
assert len(shell) == 2480, len(shell)
original_faces = len({face for vertex in shell for face in vertex.link_faces})
assert original_faces == 4956, original_faces
bmesh.ops.delete(parts, geom=[v for v in parts.verts if v not in shell], context="VERTS")

for vertex in parts.verts:
    x, y, z = donor.matrix_world @ vertex.co
    vertex.co = (x, y, z - np.interp(y, donor_stations, donor_deck) - .035)

bmesh.ops.bisect_plane(parts, geom=list(parts.verts) + list(parts.edges) + list(parts.faces),
                      dist=1e-6, plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_outer=True)
bmesh.ops.delete(parts, geom=[v for v in parts.verts if not v.link_faces], context="VERTS")

lengths = [v.co.y for v in parts.verts]
lo, hi = min(lengths), max(lengths)
widths = defaultdict(float)
for v in parts.verts:
    if abs(v.co.z) < .015:
        row = round(v.co.y, 3)
        widths[row] = max(widths[row], abs(v.co.x))
profile_rows, profile_widths = zip(*sorted((y, w) for y, w in widths.items() if w > .04))
assert len(profile_rows) > 20

def envelope(y):
    near = [w for row, w in zip(profile_rows, profile_widths) if abs(row-y) < .36]
    return max(near) if near else np.interp(y, profile_rows, profile_widths)


# Узкая полоса под ватерлинией сохраняет посадку поручней и палубного борта.
# Ниже неё сохраняются кривизна скулы, форма форштевня и подъём днища донора.
for v in parts.verts:
    x, y, z = v.co
    length = np.interp(y, [lo, -7.3, .4, 8.65, hi], [-14, -7.3, 0, 7.2, 12])
    width = np.interp(length, stations, beam)
    height = np.interp(length, stations, sheer)
    local_beam = max(.10, envelope(y))
    transverse = np.clip(x / local_beam, -1.02, 1.02) * width
    v.co = (length, -transverse, height + z * .77 - .014)

bmesh.ops.triangulate(parts, faces=list(parts.faces))
# Нормали вычисляются после деформации. UV атласа остаются на исходных углах.
parts.normal_update()
output_mesh = bpy.data.meshes.new("Trawler hull")
parts.to_mesh(output_mesh)
parts.free()
bpy.ops.object.select_all(action="DESELECT")
body = bpy.data.objects.new("Trawler hull", output_mesh)
bpy.context.collection.objects.link(body)
material.name = "Trawler hull finish"
output_mesh.materials.append(material)
for polygon in output_mesh.polygons:
    polygon.use_smooth = True
body.select_set(True)
bpy.context.view_layer.objects.active = body

world_from_ship = Matrix.Translation((0, 6, -49)) @ Matrix.Rotation(.16, 4, "X") @ Matrix.Rotation(.1, 4, "Y")
ship_from_world = world_from_ship.inverted()
tree = BVHTree.FromPolygons([v.co for v in output_mesh.vertices], [p.vertices[:] for p in output_mesh.polygons],
                           all_triangles=True)
distances = defaultdict(list)
for probe in json.loads(args.probes.read_text())["cameras"]:
    x, y, z = probe["point"]
    position = ship_from_world @ Vector((x, -z, y))
    _, _, _, distance = tree.find_nearest(position)
    branch = "bridge" if probe["bridge"] else "exterior"
    distances[branch].append((distance, probe["label"], probe["chapter"]))
    if stations[0] <= position.x <= stations[-1] and abs(position.y) <= max(beam) * 1.02:
        assert position.z > np.interp(position.x, stations, sheer) + .3, (branch, probe, position)
clearance = {branch: {"samples": len(points), "minimum": min(points)}
             for branch, points in distances.items()}
assert all(result["minimum"][0] > .3 for result in clearance.values()), clearance

bpy.ops.export_scene.gltf(filepath=str((args.output / "trawler-hull.glb").resolve()),
                          export_format="GLB", use_selection=True, export_tangents=True,
                          export_animations=False)
report = {
    "blender": bpy.app.version_string,
    "editableDonorSha256": hashlib.sha256(args.donor.read_bytes()).hexdigest(),
    "sourceFaces": original_faces,
    "outputTriangles": len(output_mesh.polygons),
    "widthProfileRows": len(profile_rows),
    "cameraClearanceByBranch": clearance,
}
(args.output / "hull-fit.json").write_text(json.dumps(report, indent=2) + "\n")
