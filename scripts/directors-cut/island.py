"""Метровый масштаб, Blender 4.5 LTS. Приливный базальт, выветренные протоки, озёрца."""

import bpy
import bmesh
from math import sin, cos, tau, sqrt
from random import Random
from mathutils import Vector, noise, bvhtree
from pathlib import Path

scene_dir = Path("review/DC/island").resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
random = Random(1706)
scene = bpy.context.scene
plinth = 0.852
verts = []
indices = []


def smooth(a, b, x):
    q = max(0.0, min(1.0, (x - a) / (b - a)))
    return q * q * (3.0 - 2 * q)


def pattern(x, y, z):
    return noise.noise(Vector((x, y, z)), noise_basis="PERLIN_ORIGINAL")


# Уровень воды остаётся ниже столешницы при любой форме берегов.
pools = [
    (-1.085, -0.067, 0.328, 0.206, 0.813),
    (0.066, -0.932, 0.28, 0.126, 0.783),
    (0.97, 0.684, 0.162, 0.26, 0.803),
]


def basin(x, y):
    # Верхние 85,2 см под опорами мебели остаются горизонтальными.
    radius = sqrt((x / 1.94) ** 2 + (y / 1.56) ** 2)
    height = plinth
    crack = pattern(x * 2.7, y * 2.7, 1.31)
    rough = pattern(11 * x, 11 * y, 2.1)
    for cx, cy, sx, sy, water in pools:
        q = sqrt(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) + 0.18 * crack + 0.08 * rough
        height -= smooth(1.05, 0.65, q) * (plinth - water + 0.035)
    protection = smooth(0.92, 1.14, max(x / 0.95, -x / 0.8, y / 0.82, -y / 0.66))
    height += protection * (0.073 * crack + 0.015 * rough + 0.014 * pattern(x * 17, y * 17, 0.57))
    shore = radius + 0.065 * crack + 0.014 * rough
    height -= protection * (0.11 * smooth(0.70, 0.94, shore) + 0.07 * smooth(0.82, 1.0, shore))
    return height


def connect(last, count):
    for i in range(count):
        j = last + i
        k = last + (i + 1) % count
        indices.append((j - count, k - count, k, j))


def coast(angle):
    return (
        1
        + 0.08 * sin(angle * 3 + 0.6)
        + 0.081 * sin(7 * angle - 0.3)
        + 0.036 * sin(angle * 13 + 1.6)
        + 0.024 * cos(angle * 23 - 1)
    )


# Шельф собирается от середины к обрывам. Порода под водой продолжается ниже края отражения.
n = 140
verts.append((0, 0, plinth))
for j in range(1, 38):
    start = len(verts)
    for i in range(n):
        angle = i / n * tau
        radius = j / 37
        radius *= 1 + (coast(angle) - 1) * smooth(0.65, 1, radius)
        x = 1.94 * radius * cos(angle)
        y = 1.56 * radius * sin(angle)
        verts.append((x, y, basin(x, y)))
    if j > 1:
        connect(start, n)
    else:
        indices.extend([(0, i + 1, (i + 1) % n + 1) for i in range(n)])

for j in range(1, 18):
    start = len(verts)
    for i in range(n):
        angle = i / n * tau
        u = j / 17
        x, y, h = verts[1 + 36 * n + i]
        z = h * (1 - u) - 0.59 * u
        bed = (
            0.11 * sin(8 * z + 2 * x + y)
            + 0.033 * sin(27 * z + 0.85 * x)
            + 0.07 * pattern(x * 5, y * 5, z * 5)
        )
        shift = (bed + 0.27 * u) * smooth(0, 0.27, u)
        verts.append(
            (
                x + shift * cos(angle),
                y + shift * sin(angle),
                z + 0.023 * pattern(x * 11, y * 11, z * 6),
            )
        )
    connect(start, n)
indices.append(tuple(reversed(range(start, start + n))))


def basalt(x, y, radius, top, base, lean, elongation):
    # Чередование угловатых отдельностей и сглаженных сколами головок.
    sides = random.randint(5, 8)
    phase = random.random() * tau
    profile = []
    slope = random.uniform(-0.42, 0.51)
    for i in range(sides):
        a = (i + random.uniform(-0.11, 0.11)) / sides * tau + phase
        r = random.uniform(0.78, 1.14) * radius
        profile.append((r * cos(a) * elongation, r * sin(a)))
    for k, (fraction, scale) in enumerate(
        ((0, 0.53), (0.065, 0.94), (0.17, 1.0), (0.43, 1.03), (0.79, 1.12), (1, 1.02))
    ):
        first = len(verts)
        for dx, dy in profile:
            extent = random.uniform(0.92, 1.08) * scale
            h = (
                top
                + (base - top) * fraction
                + 0.91 * slope * dy
                + radius * random.uniform(-0.073, 0.073)
            )
            verts.append(
                (x + dx * extent + lean * fraction, y + dy * extent - 0.24 * lean * fraction, h)
            )
        if k:
            connect(first, sides)
        else:
            indices.append(tuple(range(first, first + sides)))
    indices.append(tuple(reversed(range(first, first + sides))))


# Левое крыло выступает в море, справа гряда опускается к зеркалу по ступеням.
for x, y, sx, sy, top, count in [
    (-1.58, 0.42, 0.49, 0.59, 0.78, 11),
    (-2.01, 0.26, 0.42, 0.39, 0.45, 10),
    (-2.46, 0.17, 0.55, 0.29, 0.26, 9),
    (-3.16, -0.05, 0.28, 0.19, 0.14, 4),
    (-1.78, -0.86, 0.55, 0.5, 0.76, 11),
    (-1.61, -1.52, 0.54, 0.42, 0.47, 8),
    (-1.71, -1.96, 0.53, 0.36, 0.21, 8),
    (-1.86, -2.43, 0.37, 0.31, 0.11, 6),
    (-0.79, -1.47, 0.38, 0.31, 0.57, 9),
    (0.26, -1.69, 0.55, 0.35, 0.32, 9),
    (-1.1, -1.34, 0.28, 0.36, 0.33, 7),
    (-0.44, -1.59, 0.23, 0.22, 0.21, 4),
    (0.77, -1.28, 0.39, 0.37, 0.37, 8),
    (1.42, -0.8, 0.51, 0.51, 0.58, 11),
    (1.96, -0.88, 0.41, 0.29, 0.19, 7),
    (1.61, 0.62, 0.44, 0.74, 0.72, 12),
    (1.85, 0.85, 0.39, 0.3, 0.44, 6),
    (0.47, 1.45, 0.51, 0.23, 0.71, 8),
    (-0.78, 1.56, 0.81, 0.36, 0.67, 9),
]:
    for i in range(count):
        u = (i + random.random()) / count
        angle = 2.4 * i
        px = x + sx * sqrt(u) * cos(angle)
        py = y + sy * sqrt(u) * sin(angle)
        radius = random.uniform(0.18, 0.36) * min(1.0, 0.51 + top) * (1.13 - 0.5 * u)
        cap = top * (1.12 - 0.47 * u) + random.uniform(-0.088, 0.11)
        basalt(px, py, radius, cap, -0.41, random.uniform(-0.16, 0.19), random.uniform(0.93, 1.44))

# Морская галька встречается полосами вдоль мокрой границы.
for i in range(41):
    a = random.random() * tau
    r = random.uniform(0.75, 0.85)
    x, y = r * 1.94 * cos(a), r * 1.56 * sin(a)
    for j in range(random.randint(1, 4)):
        dx = x + random.uniform(-0.12, 0.12)
        dy = y + random.uniform(-0.09, 0.09)
        if max(abs(dx), abs(dy)) < 1.07:
            continue
        if any(((dx - px) / sx) ** 2 + ((dy - py) / sy) ** 2 < 1.5 for px, py, sx, sy, _ in pools):
            continue
        s = random.uniform(0.016, 0.067)
        z = basin(dx, dy)
        basalt(dx, dy, s, z + s * 0.66, z - 0.14, 0.001, random.uniform(0.65, 1.8))


def material(name, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = roughness
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)
    return mat


def make(name, verts, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return obj


basalt_mat = material("DC Basalt", 0.72)
body = make("Quiet Beyond rock shelf", verts, indices, basalt_mat)
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
for face in bm.faces:
    face.smooth = True
for edge in bm.edges:
    edge.smooth = edge.calc_face_angle(2.0) < 0.56
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(body.data)
bm.free()
body.data.update()
bpy.context.view_layer.update()
# Вершинное затенение сохраняется в одном геометрическом буфере с камнем.
tree = bvhtree.BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
colours = body.data.color_attributes.new(name="Lava", type="BYTE_COLOR", domain="POINT")
body.data.color_attributes.active_color = colours
rays = []
for i in range(20):
    r = sqrt((i + 0.5) / 20)
    rays.append(Vector((r * cos(2.4 * i), r * sin(2.4 * i), sqrt(1 - r * r))))
for vertex, colour in zip(body.data.vertices, colours.data):
    p = vertex.co
    x, y, z = p
    nrm = vertex.normal
    rot = nrm.to_track_quat("Z", "Y")
    start = p + nrm * 0.002
    occlusion = 0
    for direction in rays:
        hit = tree.ray_cast(start, rot @ direction, 0.7)[3]
        if hit is not None:
            occlusion += 1 - hit
    tint = pattern(x * 7, y * 7, z * 9)
    value = (1 - 0.84 * occlusion / 20) ** 1.55 * (
        0.85 + 0.22 * tint + 0.43 * pattern(x * 2, y * 2, z * 4)
    )
    colour.color = (0.121 * value, 0.138 * value, 0.147 * value, 1)
print("Площадка", body.dimensions[:], len(body.data.polygons), "треугольников")

pool_mat = material("DC tide pools", 0.11)
pool_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (
    0.014,
    0.025,
    0.027,
    1,
)
verts = []
indices = []
for x, y, sx, sy, level in pools:
    offset = len(verts)
    for i in range(28):
        verts.append((x + sx * 1.16 * cos(tau * i / 28), y + sy * 1.16 * sin(tau * i / 28), level))
    indices.append(tuple(range(offset, offset + 28)))
water = make("Tide pools", verts, indices, pool_mat)
bpy.ops.export_scene.gltf(
    filepath=str(scene_dir / "shelf.glb"),
    export_format="GLB",
    export_vertex_color="ACTIVE",
    export_texcoords=False,
    export_animations=False,
)

# Превью без браузера с теми же положениями лампы и камер.
nodes = basalt_mat.node_tree.nodes
colour = nodes.new("ShaderNodeVertexColor")
colour.layer_name = "Lava"
basalt_mat.node_tree.links.new(colour.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
scene.render.engine = "CYCLES"
scene.cycles.samples = 6
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.render.resolution_x = 860
scene.render.resolution_y = 480
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "JPEG"
scene.world = bpy.data.worlds.new("Океан")
scene.world.color = (0.075, 0.105, 0.131)
bpy.ops.mesh.primitive_plane_add(size=70)
mirror = material("Вода", 0.07)
mirror.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (
    0.008,
    0.013,
    0.024,
    1.0,
)
bpy.context.object.data.materials.append(mirror)
bpy.ops.object.light_add(type="POINT", location=(-0.377, 0.534, 2.295))
lamp = bpy.context.object
lamp.data.energy = 170
lamp.data.color = (1, 0.69, 0.36)
lamp.data.shadow_soft_size = 0.23
bpy.ops.object.light_add(type="AREA", location=(1, 5, 3))
rim = bpy.context.object
rim.data.energy = 360
rim.data.color = (0.36, 0.62, 0.75)
rim.visible_glossy = False
rim.data.size = 6
rim.rotation_euler = (-rim.location).to_track_quat("-Z", "Y").to_euler()
bpy.ops.object.camera_add()
cam = bpy.context.object
scene.camera = cam
for name, position, target, angle in [
    ("arrival", (-6, -8, 1.9), (0, 0.4, 0.79), 0.97),
    ("edge", (-2.45, -4.32, 2.76), (0, 0.17, 0.56), 1.25),
]:
    cam.location = position
    cam.data.angle = angle
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(scene_dir / f"{name}.jpg")
    bpy.ops.render.render(write_still=True)
