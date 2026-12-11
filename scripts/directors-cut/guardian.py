"""Страж. Обработка исходной скульптуры R3 и контроль ракурсов для Blender 4.5 LTS."""

import math
from math import sin, cos, exp
from pathlib import Path
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, noise, bvhtree

out = Path("review/DC/guardian").resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
source = sys.argv[-1] if "--" in sys.argv else "base"
bpy.ops.import_scene.gltf(filepath=str(out / f"{source}.glb"))
body = bpy.data.objects["Guardian_LOD0"]
bpy.context.view_layer.objects.active = body
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
print("габариты", body.dimensions[:])
body.data.materials.clear()
for uv in list(body.data.uv_layers):
    body.data.uv_layers.remove(uv)
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0001)
bm.to_mesh(body.data)
bm.free()
bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.shade_smooth()
print("вершин", len(body.data.vertices))


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def sculpt():
    # Новые поверхности на месте деформированных черт лица и фаланг. Сохраняем позу R3.
    # Сжимаем старые объёмы внутрь новых, сохраняя герметичность до ремеша.
    for vertex in body.data.vertices:
        p = vertex.co
        if p.z > 27.1:
            w = smooth(27.1, 29.3, p.z)
            p.z = 27.1 + (p.z - 27.1) * 0.12
            p.x *= 1.0 - w * 0.67
            p.y = (1.0 - 0.77 * w) * p.y - 0.77 * w
        if p.y < -9.93 and p.z > 10:
            p.y += 0.94 * (-9.93 - p.y) * smooth(10, 11.8, p.z)
    body.data.update()

    parts = [body]

    def capsule(a, b, w, d):
        a, b = Vector(a), Vector(b)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, location=(a + b) * 0.5)
        obj = bpy.context.object
        obj.scale = (w, d, (b - a).length * 0.5 + 0.24)
        obj.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
        parts.append(obj)

    for side in (-1, 1):
        # Проксимальная часть ладони касается колена, пальцы тяжело свешиваются.
        h = 0.03 if side > 0 else -0.40
        capsule((4.88 * side, -8.7, 11.06 + h), (4.65 * side, -10.07, 16.06 + h), 1.87, 2.01)
        capsule((4.23 * side, -6.76, 14.61 + h), (4.5 * side, -11.07, 14.14 + h), 1.83, 1.87)
        capsule((5.56 * side, -3, 26.24), (4.7 * side, -4.64, 18.3), 1.65, 1.66)
        capsule((4.25 * side, -8.25, 17.4 + h), (4.13 * side, -11.85, 16.3 + h), 1.2, 0.88)
        capsule((4.2 * side, -9.6, 17 + h), (4.23 * side, -12.84, 15.95 + h), 1.54, 0.85)
        capsule((3.45 * side, -10.08, 16.83 + h), (2.73 * side, -11.55, 15.91 + h), 0.48, 0.43)
        capsule((2.87 * side, -11.3, 16.05 + h), (2.45 * side, -12.19, 15.08 + h), 0.39, 0.40)
        for i in range(4):
            x = 3.09 + i * 0.79
            width = 0.406 - i * 0.022
            # На ближней руке безымянная фаланга обломана.
            offset = (0.10, 0.0, 0.22, 0.46)[i]
            end = (13.34, 12.95, 13.19, 13.98)[i]
            p0 = (x * side, -11.32, 16.35 + h - 0.23 * offset)
            p1 = ((x + 0.04) * side, -13.21 + offset, 15.48 + h)
            p2 = ((x + 0.03) * side, -13.61 + offset, end + h + 0.57)
            p3 = ((x - 0.11) * side, -13.28 + offset, end + h)
            capsule(p0, p1, width + 0.13, 0.45)
            if i == 2 and side == 1:
                capsule(p1, (x * side, -13.39, 14.78), width, 0.39)
                continue
            capsule((p1[0], p1[1] + 0.09, p1[2] + 0.16), p2, width, 0.38)
            capsule(p2, p3, width * 0.9, 0.30)
    # Сечение цельной наклонённой маски. Оставляем надбровную плоскость и след переносицы.
    capsule((0, -1.0, 24), (0, -1.4, 31), 2.57, 2.4)
    loops = [
        (27.55, 0.95, -3.23, -1.2),
        (27.95, 1.36, -4.20, -0.5),
        (28.62, 1.68, -4.77, 0.32),
        (29.6, 2.04, -5.13, 0.91),
        (30.7, 2.38, -5.24, 1.32),
        (31.4, 2.54, -5.16, 1.49),
        (32.06, 2.54, -5.09, 1.56),
        (33.22, 2.57, -4.55, 1.42),
        (34.1, 2.21, -3.94, 0.97),
        (34.68, 1.49, -3.14, 0.16),
        (35, 0.66, -2.36, -0.79),
    ]
    verts = []
    faces = []
    n = 72
    for j, (z, w, f, b) in enumerate(loops):
        for i in range(n):
            angle = i * math.tau / n
            a, c = sin(angle), cos(angle)
            x = w * a
            y = f + (b - f) * (0.5 - 0.5 * c)
            if c > 0:
                y += c * (0.035 * abs(x) + (0.09 if x < 0 else -0.025) * smooth(0, 2, abs(x)))
            verts.append((x, y, z + 0.065 * x))
            k = j * n + i
            if j:
                l = j * n + (i + 1) % n
                faces.append((k - n, l - n, l, k))
    faces.extend([tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))])
    mesh = bpy.data.meshes.new("Stone")
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new("Head", mesh)
    scene.collection.objects.link(obj)
    parts.append(obj)
    # Разорванная гряда за спиной объединяет отдельные скальные фрагменты в основание.
    rng = np.random.default_rng(746)
    for i, (x, y, z, sx, sy, sz) in enumerate(
        [
            (0, 1.2, 5, 8, 7, 9),
            (-5, 2, 9, 5.2, 6, 12),
            (5, 1.4, 9, 4.2, 6, 12),
            (-7, 2, 12, 3, 4, 13),
            (-9, 2, 10, 3.8, 4, 13),
            (-9, -1, 7, 3.8, 4, 8),
            (8, -1, 6, 3, 4, 8),
            (-5, -6, 5, 3, 4, 6),
            (3, -5, 4, 4, 5, 7),
            (6.6, -7.2, 2, 2.6, 5, 6),
            (-6, -9, 4, 3.5, 4.1, 6),
        ]
    ):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, location=(x, y, z))
        rock = bpy.context.object
        for vert in rock.data.vertices:
            vert.co = Vector(np.sign(vert.co) * np.abs(vert.co) ** 0.49 * rng.uniform(0.78, 1.09))
        rock.rotation_euler = (
            rng.uniform(-0.14, 0.24),
            rng.uniform(-0.3, 0.16),
            rng.uniform(-0.45, 0.1),
        )
        rock.scale = (sx, sy, sz)
        parts.append(rock)
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.data.remesh_voxel_size = 0.095
    body.data.use_remesh_preserve_volume = True
    bpy.ops.object.voxel_remesh()
    relax = body.modifiers.new("Эрозия", "SMOOTH")
    relax.factor = 0.76
    relax.iterations = 5
    bpy.ops.object.modifier_apply(modifier=relax.name)
    print("После ремеша", len(body.data.vertices), flush=True)

    def decimate(target):
        mod = body.modifiers.new("Детализация", "DECIMATE")
        mod.ratio = min(1.0, target / (2 * len(body.data.vertices)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    body.data.update()

    def field(point):
        return noise.noise(point, noise_basis="PERLIN_ORIGINAL")

    # Разветвлённые линии разломов повторяются в материале и в геометрии.
    normals = [v.normal.copy() for v in body.data.vertices]
    for v, nor in zip(body.data.vertices, normals):
        p = v.co.copy()
        x, y, z = p
        head = smooth(27, 29, z) * smooth(-1, -3, y)
        hand = smooth(11, 13, z) * smooth(18, 16, z) * smooth(-8, -10, y)
        d = abs(x + 0.40 * (z - 31) - 0.66 + 0.145 * sin(z * 2.7) + 0.043 * sin(z * 8.0))
        branch = abs(x - 0.45 * (z - 31) - 0.91 + 0.1 * sin(z * 4.8))
        r = field(p * 0.52) * 0.19 + field(p * 1.41) * 0.089 + field(p * 3.1) * 0.025
        r += 0.026 * sin(0.56 * x + 4 * z + field(p * 0.6))
        if head:
            # Остаток носовой массы, скошенная левая скула, сбитый висок.
            r += head * (
                0.24 * exp(-(((x + 0.08) / 0.41) ** 2) - ((z - 30.06) / 1.07) ** 2)
                - 0.09 * exp(-(((abs(x) - 0.85) / 0.64) ** 2) - ((z - 30.94) / 0.49) ** 2)
                - 0.35 * exp(-(((x + 1.66) / 0.94) ** 2) - ((z - 29.11) / 0.77) ** 2)
                - 0.37 * exp(-(((x - 1.6) / 0.83) ** 2) - ((z - 32.32) / 0.88) ** 2)
            )
            r -= head * (
                0.215 * exp(-((d / 0.152) ** 2))
                + 0.12 * exp(-((branch / 0.12) ** 2)) * smooth(0.8, 2, x)
            )
        else:
            r += 0.26 * field(p * 0.21)
            r -= 0.21 * exp(
                -((abs(z + 0.39 * x + 0.16 * y + 0.25 * sin(2 * x) - 25.2) / 0.21) ** 2)
            )
        v.co += nor * r * (1 - 0.83 * hand)
    body.data.update()
    relax = body.modifiers.new("Погашение сколов", "SMOOTH")
    relax.factor = 0.47
    relax.iterations = 2
    bpy.ops.object.modifier_apply(modifier=relax.name)
    # Второй проход закрывает пересечения в узких трещинах после смещения по нормали.
    body.data.remesh_voxel_size = 0.108
    bpy.ops.object.voxel_remesh()
    relax = body.modifiers.new("Полировка кромок", "SMOOTH")
    relax.factor = 0.55
    relax.iterations = 2
    bpy.ops.object.modifier_apply(modifier=relax.name)
    decimate(159000)
    bpy.ops.object.shade_smooth()
    bm = bmesh.new()
    bm.from_mesh(body.data)
    # Удаляем крошечные осколки, не связанные с монолитом.
    visited = set()
    todo = [max(bm.verts, key=lambda v: v.co.z)]
    while todo:
        v = todo.pop()
        if v not in visited:
            visited.add(v)
            todo.extend(e.other_vert(v) for e in v.link_edges)
    bmesh.ops.delete(bm, geom=list(set(bm.verts) - visited), context="VERTS")
    print("граничных рёбер", sum(not e.is_manifold for e in bm.edges), flush=True)
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    corners = []
    for polygon in body.data.polygons:
        for i in polygon.vertices:
            n = body.data.vertices[i].normal
            corners.append(n.copy() if polygon.normal.dot(n) > 0.45 else polygon.normal.copy())
    body.data.normals_split_custom_set(corners)
    body.name = "Guardian_LOD0"
    body.data.name = "Basalt cliff"
    print("Треугольников", len(body.data.polygons), "Габариты", body.dimensions[:], flush=True)


if source == "base" and "--" in sys.argv:
    sculpt()
    source = "sculpt"
stone = bpy.data.materials.new("Basalt")
stone.use_nodes = True
stone.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (
    0.31,
    0.35,
    0.34,
    1.0,
)
body.data.materials.append(stone)


def bake():
    # Косинусное распределение направлений, затенение на расстоянии восьми метров.
    tree = bvhtree.BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    colours = body.data.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
    body.data.color_attributes.active_color = colours
    directions = []
    for i in range(24):
        r = math.sqrt((i + 0.5) / 24)
        directions.append(Vector((r * cos(2.4 * i), r * sin(2.4 * i), math.sqrt(1 - r * r))))
    for vertex, colour in zip(body.data.vertices, colours.data):
        normal = vertex.normal
        position = vertex.co
        rot = normal.to_track_quat("Z", "Y")
        start = position + normal * 0.042
        blocked = 0
        for direction in directions:
            hit = tree.ray_cast(start, rot @ direction, 8.0)[3]
            if hit is not None:
                blocked += 1 - hit * 0.09
        sediment = smooth(0.15, 0.83, normal.z) * smooth(0.45, 1.3, position.z)
        vein = noise.noise(position * 0.45, noise_basis="PERLIN_ORIGINAL")
        ore = noise.noise(position * 1.52, noise_basis="PERLIN_ORIGINAL")
        shade = (1.0 - 0.84 * blocked / 24.0) ** 1.65 * (1 + 0.37 * vein + 0.22 * ore)
        colour.color = (
            shade * (0.156 + 0.075 * sediment),
            shade * (0.184 + 0.063 * sediment),
            shade * (0.183 + 0.034 * sediment),
            1,
        )
    stone.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (1, 1, 1, 1)
    stone.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = 0.79
    stone.use_backface_culling = True
    for name in ("ANCHOR_hand", "ANCHOR_face", "ANCHOR_base"):
        bpy.data.objects[name].select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(out / "stone.glb"),
        export_format="GLB",
        use_selection=True,
        export_vertex_color="ACTIVE",
        export_texcoords=False,
        export_animations=False,
    )
    print("Контроль", [(o.name, o.location[:]) for o in bpy.context.selected_objects], flush=True)


if source == "sculpt":
    bake()
    tree = stone.node_tree
    col = tree.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Patina"
    tree.links.new(col.outputs[0], tree.nodes["Principled BSDF"].inputs["Base Color"])


def lookat(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def stage():
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.max_bounces = 1
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 540
    scene.render.resolution_y = 420
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.world = bpy.data.worlds.new("Вода")
    scene.world.color = (0.042, 0.078, 0.099)
    for position, power, size, rgb in [
        ((13, -14, 48), 40000, 10, (0.80, 0.93, 1)),
        ((-25, 9, 38), 37000, 8, (0.38, 0.68, 0.85)),
        ((-16, -23, 18), 4800, 12, (0.57, 0.79, 0.92)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=position)
        light = bpy.context.object
        light.data.energy = power
        light.data.color = rgb
        light.data.size = size
        lookat(light, (0, -5, 24))
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    scene.camera = cam
    for name, position, target, angle in [
        ("statue", (16, -38, 14), (0, -5, 17), 69),
        ("hand", (10, -28, 10), (3, -15, 14), 42),
        ("face", (0, -18, 31), (0, -4, 31), 40),
        ("side", (-13, -12, 32), (0, -3, 31), 40),
    ]:
        cam.location = position
        cam.data.angle = math.radians(angle)
        lookat(cam, target)
        scene.render.filepath = str(out / f"{source}-{name}.jpg")
        bpy.ops.render.render(write_still=True)


stage()
