"""Собирает исходник Blender, проверяет сетку и снимает кадры в условиях V2."""
import argparse
import json
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=Path("review/CR-03/ice-v3"))
parser.add_argument("--samples", type=int, default=64)
parser.add_argument("--proof", action="store_true")
opts = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
root = opts.output.resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = opts.samples
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 2
scene.cycles.transmission_bounces = 4
scene.cycles.caustics_reflective = False
scene.cycles.caustics_refractive = False
scene.cycles.use_denoising = False
scene.render.use_compositing = False
scene.render.resolution_x = 960
scene.render.resolution_y = 740
scene.render.resolution_percentage = 65 if opts.proof else 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.world = bpy.data.worlds.new("Нейтральный фон")
scene.world.color = (.11, .11, .11)
studio = root / ("proof" if opts.proof else "studio")
studio.mkdir(exist_ok=True)

mesh_info = np.load(root / "shape.npz")
source = mesh_info["vertices"]
vertices = np.column_stack((source[:, 0], -source[:, 2], source[:, 1]))
mesh = bpy.data.meshes.new("Карнизы и сколотые пласты льда")
mesh.from_pydata(vertices.tolist(), [], mesh_info["faces"].tolist())
mesh.update()
hero = bpy.data.objects.new("Ice mass", mesh)
bpy.context.collection.objects.link(hero)
hero["attribution"] = "Above-water elevation adapted from Carlson et al., doi:10.5281/zenodo.4309942, CC BY 4.0; subaqueous sculpt by ARTYX, surface relief adapted from Hann et al., doi:10.18710/ZAJLVT, CC0."
editable = bmesh.new()
editable.from_mesh(mesh)
bmesh.ops.recalc_face_normals(editable, faces=editable.faces[:])
nonmanifold = sum(not edge.is_manifold for edge in editable.edges)
degenerate = sum(face.calc_area() < 1e-8 for face in editable.faces)
if nonmanifold or degenerate:
    raise ValueError(f"Нарушена геометрия ледника: {nonmanifold} рёбер, {degenerate} граней")
editable.to_mesh(mesh)
editable.free()

# Общая UV по долготе, шов разрезается только вдоль меридиана.
azimuth = np.mod(np.arctan2(source[:, 2], source[:, 0]), 2*np.pi)/(2*np.pi)
altitude = np.clip((source[:, 1]+40.16)/50.7, 0, 1)
uv = mesh.uv_layers.new(name="Ледовые пласты")
for poly in mesh.polygons:
    values = azimuth[list(poly.vertices)]
    if values.max()-values.min() > .5:
        values = values + (values < .5)
    for loop, vertex, u in zip(poly.loop_indices, poly.vertices, values):
        uv.uv[loop].vector = (u, altitude[vertex])
    poly.use_smooth = True

material = bpy.data.materials.new("Лёд · кристаллы, пузырьки и плотные пласты")
material.use_nodes = True
hero.data.materials.append(material)
tree = material.node_tree
surface = tree.nodes.get("Principled BSDF")
surface.inputs["IOR"].default_value = 1.31
surface.inputs["Transmission Weight"].default_value = .37
surface.inputs["Subsurface Weight"].default_value = .035
surface.inputs["Subsurface Radius"].default_value = (.14, .42, .68)
surface.inputs["Subsurface Scale"].default_value = .9
for name, colorspace, key in [
    ("basecolor.png", "sRGB", "Base Color"),
    ("roughness.png", "Non-Color", "Roughness"),
    ("normal.png", "Non-Color", "Normal"),
]:
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = bpy.data.images.load(str(root / "textures" / name), check_existing=True)
    node.image.colorspace_settings.name = colorspace
    node.image.pack()
    signal = node.outputs["Color"]
    if key == "Normal":
        normal = tree.nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = .54
        tree.links.new(signal, normal.inputs["Color"])
        signal = normal.outputs["Normal"]
    tree.links.new(signal, surface.inputs[key])

if not opts.proof:
    hero.select_set(True)
    bpy.context.view_layer.objects.active = hero
    bpy.ops.export_scene.gltf(
        filepath=str(root / "iceberg-v3.glb"), use_selection=True, export_format="GLB",
        export_yup=True, export_animations=False, export_texcoords=True,
        export_normals=True, export_materials="EXPORT", export_extras=True,
    )


def area(name, location, power, size):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = power
    light.shape = "DISK"
    light.size = size
    stage_light = bpy.data.objects.new(name, light)
    bpy.context.collection.objects.link(stage_light)
    stage_light.location = location
    stage_light.rotation_euler = (Vector((0, 0, -10)) - stage_light.location).to_track_quat("-Z", "Y").to_euler()
    return light


key = area("Broad neutral key", (-23, -38, 34), 27000, 26)
edge_light = area("Neutral edge", (28, 8, 15), 18000, 21)
fill = area("Soft studio fill", (-10, 20, -8), 9500, 27)
camera = bpy.data.objects.new("Studio camera", bpy.data.cameras.new("Studio camera"))
bpy.context.collection.objects.link(camera)
scene.camera = camera
camera.data.type = "ORTHO"
camera.data.lens = 48


def frame(eye, target, scale):
    camera.location = eye
    camera.rotation_euler = (Vector(target)-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = scale


overview = ((66, -88, 24), (0, 0, -10), 67)
underwater = ((41, -58, -6), (0, 0, -12), 40)
views = [("underwater", underwater)] if opts.proof else [
    ("overview", overview), ("underwater", underwater), ("backlight", underwater),
    ("thin-edge", ((42, -47, -13), (7.3, -8.0, -7.2), 21)),
]
if not opts.proof:
    frame(*overview)
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "iceberg-v3-studio.blend"))
for name, values in views:
    if name == "backlight":
        key.energy = 3500
        edge_light.energy = 48000
        fill.energy = 4200
    if name == "thin-edge":
        key.energy = 1000
        edge_light.energy = 94000
        fill.energy = 2000
    frame(*values)
    scene.render.filepath = str(studio / f"{name}.png")
    bpy.ops.render.render(write_still=True)
report = {
    "blender": bpy.app.version_string, "vertices": len(vertices), "triangles": len(mesh.polygons),
    "nonManifoldEdges": nonmanifold, "degenerateFaces": degenerate,
    "uv": "Цилиндрическая UV, один предсказуемый меридиональный шов",
    "materials": [m.name for m in mesh.materials], "textureSize": [1024, 1024],
    "samples": opts.samples, "views": dict(views),
}
(studio / "manifest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n")
