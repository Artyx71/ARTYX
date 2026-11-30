"""Готовит два LOD холодноводных губок Smithsonian NMNH для инстансов ARTYX."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("tretodictyum", type=Path)
parser.add_argument("staurocalyptus", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)

sources = [
    (args.tretodictyum, "Tretodictyum amchitkensis", "1196552", "vase_sponge", 1.10,
     "9938de6150a714b94e8560509de615f91dddcbab98d725427d4de7db4e6077f7"),
    (args.staurocalyptus, "Staurocalyptus tylotus", "1196561", "finger_sponge", .54,
     "d13b659a03a0a9da175e4f7987c504b73ccdacabf925397930710110dd68f2ed"),
]
targets = [("lod0", 3600), ("field", 1080)]
results = []

for path, species, accession, role, height, checksum in sources:
    assert sha256(path.read_bytes()).hexdigest() == checksum, path
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    original, = bpy.context.selected_objects
    original.name = species
    material = original.data.materials[0]
    material.name = f"Smithsonian NMNH · {species} USNM {accession}"
    surface = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    surface.inputs["Metallic"].default_value = 0
    surface.inputs["Roughness"].default_value = .83

    # Начало координат находится у опоры, чтобы посадка существующих инстансов не сместилась.
    points = [original.matrix_world @ vertex.co for vertex in original.data.vertices]
    bottom = min(point.z for point in points)
    depth = max(point.z for point in points) - bottom
    base = [point for point in points if point.z < bottom + depth * .08]
    center = sum(base, Vector()) / len(base)
    anchor = Vector((center.x, center.y, bottom))
    scale = height / depth
    original.data.calc_loop_triangles()
    source_triangles = len(original.data.loop_triangles)
    for tier, limit in targets:
        model = original.copy()
        model.data = original.data.copy()
        bpy.context.collection.objects.link(model)
        model.name = f"{role}_{tier}"
        model["sourceSha256"] = checksum
        model["collectionNumber"] = f"USNM {accession}"
        for vertex in model.data.vertices:
            vertex.co = (original.matrix_world @ vertex.co - anchor) * scale
        model.matrix_world.identity()
        bpy.context.view_layer.objects.active = model
        modifier = model.modifiers.new("Прореживание музейной сетки", "DECIMATE")
        modifier.use_collapse_triangulate = True
        modifier.ratio = limit / source_triangles
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        model.data.calc_loop_triangles()
        triangles = len(model.data.loop_triangles)
        assert limit * .95 <= triangles <= limit, (model.name, triangles, limit)
        results.append(dict(name=model.name, species=species, triangles=triangles,
                            sourceTriangles=source_triangles, sourceSha256=checksum))
    bpy.data.objects.remove(original, do_unlink=True)

bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_format="GLB",
                          export_animations=False, export_tangents=True, export_extras=True)
print(json.dumps(results, ensure_ascii=False, indent=2))
