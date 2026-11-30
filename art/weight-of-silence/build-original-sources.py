"""Создаёт авторские исходники ноутбука и колониальной формы для WS-02."""
import bpy
import hashlib
import json
import math
from mathutils import Vector
from pathlib import Path
import sys
out = Path(sys.argv[sys.argv.index('--') + 1])
out.mkdir(parents=True, exist_ok=True)
reports = []

def material(name, color, metallic=0, roughness=0.45, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    if emission:
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = emission
    return mat

def box(name, location, dimensions, mat, bevel=0, rotation=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new('Скруглённые кромки', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 3
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        obj.modifiers.new('Нормали фасок', 'WEIGHTED_NORMAL')
    obj.parent = parent
    return obj

def cylinder(name, location, radius, depth, mat, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius, depth=depth, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj

def save(name, description, front=True):
    scene = bpy.context.scene
    objects = [o for o in scene.objects if o.type == 'MESH']
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    rows = []
    for obj in objects:
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        rows.append({'name': obj.name, 'triangles': len(mesh.loop_triangles), 'vertices': len(mesh.vertices), 'materials': [m.name for m in mesh.materials], 'location': list(obj.location), 'dimensions': list(obj.dimensions)})
        evaluated.to_mesh_clear()
    for obj in scene.objects:
        obj.select_set(obj.type == 'MESH' or obj.type == 'EMPTY')
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=str(out / f'{name}.glb'), export_format='GLB', use_selection=True, export_yup=True)
    points = [o.matrix_world @ Vector(c) for o in objects for c in o.bound_box]
    lower = Vector(tuple((min((p[i] for p in points)) for i in range(3))))
    upper = Vector(tuple((max((p[i] for p in points)) for i in range(3))))
    center = (lower + upper) / 2
    radius = max(upper - lower)
    world = bpy.data.worlds.new('Нейтральная студия')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.06, 0.07, 0.08, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.45
    scene.world = world
    for label, direction, power, size in [('Ключ', (3, -4, 4), 600, 3), ('Заполнение', (-3, -2, 2), 220, 4), ('Контур', (0, 3, 4), 400, 3)]:
        light = bpy.data.lights.new(label, 'AREA')
        light.energy = power * radius * radius
        light.size = size * radius
        obj = bpy.data.objects.new(label, light)
        scene.collection.objects.link(obj)
        obj.location = center + Vector(direction) * radius
        obj.rotation_euler = (center - obj.location).to_track_quat('-Z', 'Y').to_euler()
    data = bpy.data.cameras.new('Студийная камера')
    data.type = 'ORTHO'
    data.ortho_scale = radius * 1.35
    cam = bpy.data.objects.new('Студийная камера', data)
    scene.collection.objects.link(cam)
    cam.location = center + Vector((1.7, -3.3, 1.4)) * radius
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.render.resolution_x = 800
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(out / f'{name}.png')
    scene.view_settings.view_transform = 'AgX'
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out / f'{name}.blend'))
    data = (out / f'{name}.glb').read_bytes()
    reports.append({'id': name, 'description': description, 'source': 'Авторский Blender/Python ARTYX', 'license': 'Существующие условия собственного кода ARTYX', 'status': 'CANDIDATE', 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(), 'triangles': sum((r['triangles'] for r in rows)), 'vertices': sum((r['vertices'] for r in rows)), 'boundsBlender': {'min': list(lower), 'max': list(upper)}, 'objects': rows})
bpy.ops.wm.read_factory_settings(use_empty=True)
metal = material('Анодированный алюминий', (0.35, 0.38, 0.4), 0.78, 0.31)
dark = material('Чёрный пластик', (0.016, 0.019, 0.022), 0.05, 0.42)
black = material('Щели и порты', (0.002, 0.003, 0.004), 0, 0.8)
display = material('Чистая поверхность дисплея', (0.006, 0.01, 0.017), 0.12, 0.25, 0.15)
feet = material('Резиновые опоры', (0.028, 0.03, 0.031), 0, 0.9)
box('Chassis', (0, 0, 0.009), (0.347, 0.236, 0.018), metal, 0.004)
box('Bottom seam', (0, 0, 0.0034), (0.343, 0.231, 0.0018), dark, 0.0014)
box('Keyboard well', (0, 0.014, 0.0182), (0.305, 0.103, 0.0017), black, 0.003)
pitch = 0.02
for row, count in enumerate([14, 14, 13, 12]):
    y = 0.056 - row * 0.019
    span = count * pitch
    for column in range(count):
        x = -span / 2 + pitch * (column + 0.5)
        box(f'Keycap {row + 1:02}-{column + 1:02}', (x, y, 0.02), (0.017, 0.015, 0.0024), dark, 0.0012)
for index, x in enumerate((-0.132, -0.110, -0.088, -0.066, 0.066, 0.088, 0.110, 0.132), start=1):
    box(f'Keycap lower-{index:02}', (x, -0.02, 0.02), (0.017, 0.015, 0.0024), dark, 0.0012)
box('Space key', (0, -0.02, 0.02), (0.099, 0.015, 0.0024), dark, 0.0014)
box('Trackpad', (0, -0.076, 0.0191), (0.126, 0.071, 0.0007), metal, 0.0025)
for side in [-1, 1]:
    box(f'Speaker grille {side}', (side * 0.158, 0.012, 0.0189), (0.009, 0.1, 0.0007), dark, 0.001)
    for row in range(26):
        box(f'Speaker slot {side}-{row}', (side * 0.158, -0.033 + row * 0.0035, 0.0195), (0.006, 0.00055, 0.00015), black, 0.00015)
    for y in [-0.037, 0.005, 0.046]:
        box(f'USB-C recess {side}-{y}', (side * 0.1735, y, 0.01), (0.0008, 0.0085, 0.0031), black, 0.0004)
for x in [-0.139, 0.139]:
    for y in [-0.084, 0.084]:
        cylinder('Rubber foot', (x, y, -0.0002), 0.0105, 0.0018, feet)
for x in [-0.115, 0.115]:
    cylinder('Hinge', (x, 0.107, 0.019), 0.007, 0.065, metal, (0, math.pi / 2, 0))
tilt = math.radians(12)
height = 0.211
hinge = Vector((0, 0.106, 0.019))
lidCenter = hinge + Vector((0, math.sin(tilt) * height / 2, math.cos(tilt) * height / 2))
lid = box('Display enclosure', lidCenter, (0.345, 0.006, 0.211), metal, 0.0032, (-tilt, 0, 0))
normal = Vector((0, -math.cos(tilt), math.sin(tilt)))
screenCenter = lidCenter + normal * 0.0037 + Vector((0, 0, 0.002))
bpy.ops.mesh.primitive_plane_add(size=1, location=screenCenter, rotation=(math.pi / 2 - tilt, 0, 0))
screen = bpy.context.object
screen.name = 'DisplaySurface'
screen.scale = (0.32, 0.18, 1)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
screen.data.materials.append(display)
for name, point in [('ScreenCenter', screenCenter), ('HingeCenter', hinge)]:
    marker = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(marker)
    marker.location = point
save('original-laptop', 'Алюминиевый ноутбук требуемой формы с открытой крышкой, отдельным дисплеем 0.32×0.18 м, клавишами, портами, шарнирами и опорами.')
bpy.ops.wm.read_factory_settings(use_empty=True)
tissue = material('Полупрозрачная ткань', (0.08, 0.14, 0.15), 0, 0.32)
shader = tissue.node_tree.nodes.get('Principled BSDF')
shader.inputs['Transmission Weight'].default_value = 0.58
shader.inputs['IOR'].default_value = 1.35
luminous = material('Рассеянный биолюминесцентный рисунок', (0.025, 0.11, 0.13), 0, 0.6, 0.35)
count = 13
for index in range(count):
    t = index / (count - 1)
    center = Vector((math.sin(t * math.pi * 1.25) * 0.21, (t - 0.5) * 2.5, math.sin(t * math.pi * 2) * 0.14))
    rings = 12
    segments = 20
    vertices = []
    faces = []
    scale = 0.12 * (0.55 + 0.45 * math.sin(math.pi * t) ** 0.6)
    for ring in range(rings + 1):
        u = ring / rings
        length = (u - 0.5) * 0.24
        radius = scale * math.sin(math.pi * u) ** 0.75 * (0.85 + 0.15 * math.cos(u * math.pi))
        for seg in range(segments):
            theta = seg * 2 * math.pi / segments
            p = center + Vector((radius * math.cos(theta), length, radius * math.sin(theta)))
            vertices.append(tuple(p))
    for ring in range(rings):
        for seg in range(segments):
            a = ring * segments + seg
            b = ring * segments + (seg + 1) % segments
            c = b + segments
            d = a + segments
            faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new('Органическая оболочка')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(f'Nectophore form {index:02}', mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(tissue)
    for p in mesh.polygons:
        p.use_smooth = True
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1, location=center)
    inner = bpy.context.object
    inner.name = f'Diffuse core {index:02}'
    inner.scale = (scale * 0.22, 0.087, scale * 0.22)
    inner.data.materials.append(luminous)
save('original-colonial-form', 'Авторская колониальная органическая форма по общему принципу последовательных плавательных модулей сифонофор. Геометрия и материалы созданы кодом ARTYX.')
(out / 'original-sources.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n')
