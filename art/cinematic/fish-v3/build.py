"""Приведение сельди и сайки к осям, материалам и масштабу стаи ARTYX."""

import argparse
import json
import sys
from math import pi
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, default=Path("review/CR-03/sourcing/fauna"))
parser.add_argument("--output", type=Path, default=Path("review/CR-03/fish-v3"))
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
output = args.output.resolve()
output.mkdir(parents=True, exist_ok=True)


def make_map(name, pixels):
    height, width, _ = pixels.shape
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(pixels.astype(np.float32).ravel())
    image.filepath_raw = str(output / f"{name}.png")
    image.file_format = "PNG"
    image.save()
    image.pack()
    return image


def fish_material(mesh, species, cod):
    material = mesh.data.materials[0]
    tree = material.node_tree
    bsdf = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
    color = bsdf.inputs["Base Color"].links[0].from_node
    source = color.image
    w, h = source.size
    pixels = np.empty(w * h * 4, dtype=np.float32)
    source.pixels.foreach_get(pixels)
    rgba = pixels.reshape((h, w, 4))
    lights = rgba[:, :, :3] @ np.array((.24, .62, .14), dtype=np.float32)
    opaque = rgba[:, :, 3] > .90
    local = sum(np.roll(lights, (y, x), axis=(0, 1)) for x, y in ((-2, 0), (2, 0), (0, -2), (0, 2))) * .25
    contrast = np.where(opaque, np.clip(lights - local, -.11, .11), 0.)
    roughness = np.ones_like(rgba)
    roughness[:, :, :3] = np.clip((.65 if cod else .50) - .11 * lights + .24 * contrast, .35, .71)[:, :, None]
    roughness[:, :, 2] = .06 if cod else .13
    normal = np.ones_like(rgba)
    gy, gx = np.gradient(contrast)
    normal[:, :, 0] = .5 - .37 * gx
    normal[:, :, 1] = .5 - .37 * gy

    def texture(label, data):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = make_map(f"{species}-{label}", data)
        return node

    orm = tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(texture("roughness-metal", roughness).outputs["Color"], orm.inputs["Color"])
    tree.links.new(orm.outputs["Green"], bsdf.inputs["Roughness"])
    tree.links.new(orm.outputs["Blue"], bsdf.inputs["Metallic"])
    bump = tree.nodes.new("ShaderNodeNormalMap")
    bump.inputs["Strength"].default_value = .52
    tree.links.new(texture("scale-normal", normal).outputs["Color"], bump.inputs["Color"])
    tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    # Граница плавников остаётся в альфа-маске и сортируется вместе с непрозрачной стаей.
    threshold = tree.nodes.new("ShaderNodeMath")
    threshold.operation = "GREATER_THAN"
    threshold.inputs[1].default_value = .26
    tree.links.new(color.outputs["Alpha"], threshold.inputs[0])
    tree.links.new(threshold.outputs[0], bsdf.inputs["Alpha"])
    bsdf.inputs["Specular IOR Level"].default_value = .32 if cod else .49
    material.use_backface_culling = False
    source.filepath_raw = str(output / f"{species}-basecolor.png")
    source.file_format = "PNG"
    source.save()
    source.pack()


def adapt(species, cod):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    filename = args.source.resolve() / f"{species}.glb"
    bpy.ops.import_scene.gltf(filepath=str(filename))
    fish = next(obj for obj in bpy.context.scene.objects if obj.type == "MESH")
    fish.name = "Polar_cod" if cod else "Atlantic_herring"
    fish.data.transform(Matrix.Rotation(pi, 4, "Z") @ fish.matrix_world)
    fish.matrix_world = Matrix.Identity(4)
    vertices = fish.data.vertices
    bottom = Vector((min(v.co[d] for v in vertices) for d in range(3)))
    top = Vector((max(v.co[d] for v in vertices) for d in range(3)))
    scale = 1.167 / (top.x - bottom.x)
    for vertex in vertices:
        vertex.co.x = -.551 + (vertex.co.x - bottom.x) * scale
        vertex.co.y = (vertex.co.y - (bottom.y + top.y) * .5) * scale * (.95 if cod else .8)
        vertex.co.z = (vertex.co.z - (bottom.z + top.z) * .5) * scale
    fish.data.validate(clean_customdata=False)
    for face in fish.data.polygons:
        face.use_smooth = True
    fish_material(fish, species, cod)
    bpy.context.view_layer.objects.active = fish
    fish.select_set(True)
    fish.data.calc_loop_triangles()
    counts = {"near": len(fish.data.loop_triangles)}

    def export(suffix):
        bpy.ops.export_scene.gltf(filepath=str(output / f"{species}-{suffix}.glb"),
                                  use_selection=True, export_format="GLB",
                                  export_yup=True, export_animations=False, export_tangents=True)

    export("near")
    file = output / f"{species}.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(file))
    if not cod:
        decimate = fish.modifiers.new("Уровень стаи", "DECIMATE")
        decimate.ratio = .095
        bpy.ops.object.modifier_apply(modifier=decimate.name)
        fish.data.calc_loop_triangles()
        counts["field"] = len(fish.data.loop_triangles)
        export("field")
    return counts


summary = {species: adapt(species, cod) for species, cod in (("clupea_harengus", False), ("boreogadus_saida", True))}
(output / "geometry.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
