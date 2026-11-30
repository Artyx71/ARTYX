"""Создаёт редактируемый ледяной скульпт, PBR-карты, экспорт и нейтральные кадры."""

import bpy, sys, json, math, hashlib
from pathlib import Path
from mathutils import Vector
import numpy as np

ROOT = Path.cwd()
OUT = ROOT / "review/CR-01/asset-pivot/iceberg"
OUT.mkdir(parents=True, exist_ok=True)
STUDIO = OUT / "studio"
STUDIO.mkdir(exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 64
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 2
scene.cycles.transmission_bounces = 4
scene.cycles.caustics_reflective = False
scene.cycles.caustics_refractive = False
scene.cycles.use_denoising = False
scene.render.resolution_x = 960
scene.render.resolution_y = 740
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.view_settings.exposure = 0
scene.view_settings.gamma = 1
scene.world.color = (0.11, 0.11, 0.11)

maps = OUT / "textures"
maps.mkdir(exist_ok=True)
n = 1024
u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
noise = (
    0.47
    + 0.18 * np.sin(u * 79 + v * 42) * np.cos(u * 31 - v * 57)
    + 0.12 * np.sin(u * 213 - v * 187)
    + 0.05 * np.sin(u * 643 + v * 791)
)
lamina = np.exp(-(((np.sin(v * 37 + u * 4 + noise * 0.9)) / 0.13) ** 2))
rough = np.clip(0.23 + 0.21 * noise + 0.12 * lamina, 0.16, 0.69)
height = 0.007 * noise + 0.010 * lamina
hy, hx = np.gradient(height)
normal = np.stack((-hx * 180, -hy * 180, np.ones_like(u)), axis=-1)
normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
color = np.stack(
    (
        0.39 + 0.16 * noise - 0.07 * lamina,
        0.63 + 0.13 * noise - 0.06 * lamina,
        0.72 + 0.13 * noise - 0.02 * lamina,
    ),
    axis=-1,
)


def image(name, data):
    im = bpy.data.images.new(name, width=n, height=n, alpha=True)
    arr = np.ones((n, n, 4), dtype=np.float32)
    arr[:, :, :3] = data if data.ndim == 3 else data[:, :, None]
    im.pixels.foreach_set(arr.ravel())
    im.filepath_raw = str(maps / (name + ".png"))
    im.file_format = "PNG"
    im.save()
    im.pack()
    return im


albedo = image("dense_ice_basecolor", color)
roughmap = image("dense_ice_roughness", rough)
normalmap = image("dense_ice_normal", normal * 0.5 + 0.5)
roughmap.colorspace_settings.name = "Non-Color"
normalmap.colorspace_settings.name = "Non-Color"
mat = bpy.data.materials.new("Glacial dense ice · layered inclusions")
mat.use_nodes = True
nodes = mat.node_tree.nodes
nodes.clear()
links = mat.node_tree.links
out = nodes.new("ShaderNodeOutputMaterial")
bs = nodes.new("ShaderNodeBsdfPrincipled")
links.new(bs.outputs["BSDF"], out.inputs["Surface"])
bs.inputs["Metallic"].default_value = 0
bs.inputs["IOR"].default_value = 1.31
bs.inputs["Transmission Weight"].default_value = 0.14
bs.inputs["Subsurface Weight"].default_value = 0.075
bs.inputs["Subsurface Radius"].default_value = (0.12, 0.41, 0.70)
bs.inputs["Subsurface Scale"].default_value = 1.2
for im, key in [(albedo, "Base Color"), (roughmap, "Roughness")]:
    node = nodes.new("ShaderNodeTexImage")
    node.image = im
    node.extension = "REPEAT"
    links.new(node.outputs["Color"], bs.inputs[key])
node = nodes.new("ShaderNodeTexImage")
node.image = normalmap
node.extension = "REPEAT"
nm = nodes.new("ShaderNodeNormalMap")
nm.inputs["Strength"].default_value = 0.62
links.new(node.outputs["Color"], nm.inputs["Color"])
links.new(nm.outputs["Normal"], bs.inputs["Normal"])

raw = np.load(OUT / "sculpt.npz")
verts = raw["vertices"]
faces = raw["faces"]
# Перевод из метров ARTYX Y-up в Blender Z-up.
bverts = np.column_stack((verts[:, 0], -verts[:, 2], verts[:, 1]))
mesh = bpy.data.meshes.new("Fractured volumetric ice surface")
mesh.from_pydata(bverts.tolist(), [], faces.tolist())
mesh.update()
hero = bpy.data.objects.new("Ice mass", mesh)
bpy.context.collection.objects.link(hero)
hero.data.materials.append(mat)
hero["attribution"] = (
    "Upper surface adapted from Carlson et al. (2020), doi:10.5281/zenodo.4309942, CC BY 4.0; underwater sculpt and maps ARTYX. Uniform scale .52, sampled and blended heightfield."
)
bpy.context.view_layer.objects.active = hero
hero.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode="OBJECT")
uv = mesh.uv_layers.new(name="Ice surface metres")
for face in mesh.polygons:
    axis = max(range(3), key=lambda i: abs(face.normal[i]))
    dims = [i for i in range(3) if i != axis]
    for loop in face.loop_indices:
        co = mesh.vertices[mesh.loops[loop].vertex_index].co
        uv.data[loop].uv = (co[dims[0]] / 7.8, co[dims[1]] / 7.8)
    face.use_smooth = True

# Замкнутость проверяется по фактической кратности рёбер.
edges = {}
for face in faces:
    for i in range(3):
        edge = tuple(sorted((int(face[i]), int(face[(i + 1) % 3]))))
        edges[edge] = edges.get(edge, 0) + 1
bad = sum(x != 2 for x in edges.values())
report = {
    "triangles": len(faces),
    "vertices": len(verts),
    "nonManifoldEdges": bad,
    "materials": 1,
    "textureSizes": [1024, 1024],
    "origin": [0, 0, 0],
    "scale": [1, 1, 1],
    "boundsThree": {"min": verts.min(0).tolist(), "max": verts.max(0).tolist()},
    "topology": "Замкнутая изоповерхность авторского объёмного поля",
    "renderer": "Cycles CPU 64 samples, Standard, no denoise/compositor/fog",
    "seed": 0,
}
(OUT / "model-report.json").write_text(
    json.dumps(report, ensure_ascii=False, indent=2) + "\n"
)

bpy.ops.object.select_all(action="DESELECT")
hero.select_set(True)
bpy.context.view_layer.objects.active = hero
bpy.ops.export_scene.gltf(
    filepath=str(OUT / "iceberg-candidate.glb"),
    use_selection=True,
    export_format="GLB",
    export_yup=True,
    export_animations=False,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_extras=True,
)

# Предыдущий GLB получает те же студийные свойства поверхности.
hero.hide_render = True
bpy.ops.import_scene.gltf(filepath=str(OUT / "before-plain.glb"))
before = [x for x in scene.objects if x.type == "MESH" and x != hero]
for obj in before:
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if not obj.data.uv_layers:
        uvb = obj.data.uv_layers.new(name="Ice comparison metres")
        for face in obj.data.polygons:
            axis = max(range(3), key=lambda i: abs(face.normal[i]))
            dims = [i for i in range(3) if i != axis]
            for loop in face.loop_indices:
                co = (
                    obj.matrix_world
                    @ obj.data.vertices[obj.data.loops[loop].vertex_index].co
                )
                uvb.data[loop].uv = (co[dims[0]] / 7.8, co[dims[1]] / 7.8)
    for face in obj.data.polygons:
        face.use_smooth = True


# Нейтральная студия освещает грани широкими белыми источниками.
def area(name, location, power, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    ob.location = location
    ob.rotation_euler = (
        (Vector((0, 0, -10)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    )


area("Broad neutral key", (-23, -38, 34), 27000, 26)
area("Neutral edge", (28, 8, 15), 18000, 21)
area("Soft studio fill", (-10, 20, -8), 9500, 27)
camdata = bpy.data.cameras.new("Studio camera")
cam = bpy.data.objects.new("Studio camera", camdata)
bpy.context.collection.objects.link(cam)
scene.camera = cam
camdata.type = "ORTHO"
camdata.lens = 48
views = {
    "overview": ((66, -88, 24), (0, 0, -10), 67),
    "underwater": ((41, -58, -6), (0, 0, -12), 40),
    "fracture": ((19, -41, -4), (2, -2, -11), 22),
}
if "--proof" in sys.argv:
    views = {"underwater": views["underwater"], "backlight": views["underwater"]}
for name, (eye, target, scale) in views.items():
    if name == "fracture":
        continue
    cam.location = eye
    cam.rotation_euler = (
        (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    )
    camdata.ortho_scale = scale
    if name == "backlight":
        bpy.data.lights["Broad neutral key"].energy = 3500
        bpy.data.lights["Neutral edge"].energy = 48000
        bpy.data.lights["Soft studio fill"].energy = 4200
    for version in (("after",) if "--proof" in sys.argv else ("before", "after")):
        if (
            version == "before"
            and (STUDIO / (version + "-" + name + ".png")).exists()
            and name in ("overview", "underwater")
        ):
            continue
        hero.hide_render = version == "before"
        for old in before:
            old.hide_render = version != "before"
        scene.render.filepath = str(STUDIO / (version + "-" + name + ".png"))
        bpy.ops.render.render(write_still=True)
hero.hide_render = False
for old in before:
    old.hide_render = True
    old.hide_set(True)
cam.location = (66, -88, 24)
cam.rotation_euler = (
    (Vector((0, 0, -10)) - cam.location).to_track_quat("-Z", "Y").to_euler()
)
camdata.ortho_scale = 67
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "iceberg-sculpt-studio.blend"))
print(json.dumps(report, ensure_ascii=False))
