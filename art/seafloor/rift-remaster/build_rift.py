"""Создаёт слоистые уступы и талус в исходной мировой системе, метры, Y вверх."""
import argparse, hashlib, json, math, random, statistics, sys
from collections import Counter
from pathlib import Path
import bpy
from mathutils import Vector, Matrix
ROOT = Path(__file__).resolve().parents[3]
parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=ROOT / 'review/HF-06/rift/revision3/staging')
parser.add_argument('--lod', choices=['lod0', 'lod1', 'lod2'], default='lod0')
parser.add_argument('--baseline', type=Path, default=ROOT / 'review/HF-06/baseline/models/rift.glb')
parser.add_argument('--foundation', type=Path, default=ROOT / 'review/HF-06/rift/foundation.glb')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
LOD = int(args.lod[-1])
OUT = args.output.resolve()
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
# Замороженный импорт восстанавливает стыки и исходный материал без сетевых запросов.
bpy.ops.import_scene.gltf(filepath=str(args.foundation.resolve()))
foundation = list(scene.objects)
for ob in foundation:
    if ob.type == 'MESH':
        ob.name = 'Fractured_basalt_shelves'
material = next((ob.data.materials[0] for ob in foundation if ob.type == 'MESH'))
extras = bpy.data.collections.new('HF06 authored geology ' + args.lod)
scene.collection.children.link(extras)
SEED = 6115001

def xyz(p):
    return Vector((p[0], -p[2], p[1]))

class Rock:

    def __init__(self, name):
        self.name = name
        self.vertices = []
        self.faces = []

    def vertex(self, p):
        self.vertices.append(tuple(xyz(p)))
        return len(self.vertices) - 1

    def face(self, indices):
        self.faces.append(tuple(indices))

    def object(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        mesh.materials.append(material)
        uv = mesh.uv_layers.new(name='HF06 rock metre projection')
        uv_axes = {}
        for polygon in mesh.polygons:
            polygon.use_smooth = True
            n = polygon.normal
            axes = (0, 1) if abs(n.z) > 0.7 else (1, 2) if abs(n.x) > abs(n.y) else (0, 2)
            for loop in polygon.loop_indices:
                uv_axes[loop] = axes
                p = mesh.vertices[mesh.loops[loop].vertex_index].co
                uv.data[loop].uv = (p[axes[0]] * 0.29 + 0.5, p[axes[1]] * 0.29 + 0.5)
        mesh.set_sharp_from_angle(angle=math.radians(23))
        mesh.calc_loop_triangles()
        # Фиксируем исходную диагональ неплоских полигонов и UV каждого угла.
        # Меняются только направление обхода и знак нормали авторской оболочки.
        positions = [tuple(vertex.co) for vertex in mesh.vertices]
        triangles = [tuple(triangle.vertices) for triangle in mesh.loop_triangles]
        corner_uv = [tuple(uv.data[index].uv) for triangle in mesh.loop_triangles for index in (triangle.loops[0], triangle.loops[2], triangle.loops[1])]
        corner_axes = [uv_axes[index] for triangle in mesh.loop_triangles for index in (triangle.loops[0], triangle.loops[2], triangle.loops[1])]
        outward = bpy.data.meshes.new(self.name + ' outward')
        outward.from_pydata(positions, [], [(a, c, b) for a, b, c in triangles])
        outward.materials.append(material)
        outward.update()
        out_uv = outward.uv_layers.new(name='HF06 rock metre projection')
        outward.attributes.new(name='HF06 UV projection U', type='INT', domain='CORNER')
        outward.attributes.new(name='HF06 UV projection V', type='INT', domain='CORNER')
        # После добавления CustomData повторно получаем RNA: старые указатели Blender могут устареть.
        out_uv = outward.uv_layers['HF06 rock metre projection']
        axis_u = outward.attributes['HF06 UV projection U']
        axis_v = outward.attributes['HF06 UV projection V']
        for index, value in enumerate(corner_uv):
            out_uv.data[index].uv = value
            axis_u.data[index].value = corner_axes[index][0]
            axis_v.data[index].value = corner_axes[index][1]
        for polygon in outward.polygons:
            polygon.use_smooth = True
        outward.set_sharp_from_angle(angle=math.radians(23))
        bpy.data.meshes.remove(mesh)
        outward.name = self.name
        mesh = outward
        ob = bpy.data.objects.new(self.name, mesh)
        extras.objects.link(ob)
        return ob

# Форма каждого камня состоит из настоящих различающихся сечений, сколотых рёбер и расколотой кровли.
# Радиальные ряды кровли описывают глубокую V-образную щель и обломанный край, а не плоскую сетку.
def fractured_block(builder, center, radii, seed, kind='slab'):
    rng = random.Random(seed)
    cx, cy, cz = center
    rx, h, rz = radii
    n = (48, 18, 10)[LOD] if kind == 'slab' else (16, 14, 8)[LOD]
    layers = (18, 7, 4)[LOD] if kind == 'slab' else (6, 5, 3)[LOD]
    angle = rng.uniform(-0.16, 0.16)
    phase = rng.uniform(0, math.tau)
    outline = []
    for j in range(n):
        a = j * math.tau / n
        # Угловатая ромбическая отдельность с несколькими реальными выбоинами.
        power = 4.5 if kind == 'slab' else 2.6
        dx = math.copysign(abs(math.cos(a)) ** (2 / power), math.cos(a))
        dz = math.copysign(abs(math.sin(a)) ** (2 / power), math.sin(a))
        chip = 1 - 0.09 * max(0, math.sin(a * 5 + phase)) ** 10 - 0.045 * math.sin(3 * a + phase)
        if LOD == 0:
            # Узкие отдельные выбоины вдоль ребра формируют сколотый внешний контур.
            chip -= .026 * max(0, math.cos(11 * a + phase)) ** 8
        outline.append((rx * dx * chip, rz * dz * chip))
    rings = []
    for k in range(layers):
        t = k / (layers - 1)
        # Наклон и отступ слоёв образуют нависание; щели остаются открытыми между соседними блоками.
        shelf = 1 - 0.1 * math.sin(t * math.pi) - 0.055 * math.cos(t * math.pi * 6 + phase)
        if LOD == 0:
            # Три вложенных пласта образуют ступенчатый физический профиль стенки.
            shelf -= sum(.028 * math.exp(-((t - seam) / .041) ** 2) for seam in (.235, .47, .705))
        if kind == 'rubble':
            shelf *= 0.64 + 0.36 * math.sin(math.pi * t) ** 0.45
        row = []
        for j, (dx, dz) in enumerate(outline):
            local = rng.uniform(-0.02, 0.02) * min(h, 2.5)
            x = dx * shelf + 0.12 * h * (t - 0.4)
            z = dz * shelf
            y = cy - h * (1 - t) + 0.032 * dx + 0.055 * dz + local
            if LOD == 0:
                # Обломанные ламели сужаются к трещине и не закрывают промежутки между блоками.
                y -= .026 * min(h, 2.5) * math.sin(math.pi * t) * max(0, math.cos(j * math.tau * 7 / n + phase)) ** 6
            row.append(builder.vertex((cx + x * math.cos(angle) - z * math.sin(angle), y, cz + z * math.cos(angle) + x * math.sin(angle))))
        if rings:
            for j in range(n):
                builder.face((rings[-1][j], rings[-1][(j + 1) % n], row[(j + 1) % n], row[j]))
        rings.append(row)
    builder.face(rings[0][::-1])
    outer = rings[-1]
    cap_rings = (8, 3, 1)[LOD] if kind == 'slab' else (3, 2, 1)[LOD]
    for k in range(cap_rings):
        t = 1 - (k + 1) / (cap_rings + 1)
        row = []
        for j, (dx, dz) in enumerate(outline):
            # Геометрическая щель до 9–25 см и крупные ступени выветривания.
            x, z = (dx * t, dz * t)
            fissure = math.exp(-((x + 0.16 * z - 0.11 * rx) / max(0.035, rx * 0.06)) ** 2)
            y = cy + 0.032 * x + 0.055 * z + 0.08 * math.sin(3 * j * math.tau / n + phase) * (1 - t) - min(0.25, h * 0.17) * fissure
            if LOD == 0:
                # Ответвления щели и сбитые кромки кровли читаются в скользящем свете.
                split = math.exp(-((z - .24 * x + .19 * rz) / max(.025, rz * .035)) ** 2)
                y -= min(.11, h * .07) * split * math.sin(math.pi * t)
            row.append(builder.vertex((cx + x * math.cos(angle) - z * math.sin(angle), y, cz + z * math.cos(angle) + x * math.sin(angle))))
        for j in range(n):
            builder.face((outer[j], outer[(j + 1) % n], row[(j + 1) % n], row[j]))
        outer = row
    center_index = builder.vertex((cx, cy - 0.05, cz))
    for j in range(n):
        builder.face((outer[j], outer[(j + 1) % n], center_index))
# Восемь независимых геологических форм образуют единое семейство пластов.
# Их масштаб и посадка задаются реальными пластами, а не сеткой случайных кубов.
slab_families = []
for family in range(8):
    builder = Rock('HF06 stratum prototype ' + str(family))
    fractured_block(builder, (0, 0, 0), (1, 1, 1), SEED + 10000 + family)
    ob = builder.object()
    parent = bpy.data.objects.new('HF06 stratum family ' + str(family), None)
    extras.objects.link(parent)
    ob.parent = parent
    slab_families.append((ob.data, parent))
    bpy.data.objects.remove(ob, do_unlink=True)

def slab_instance(center, radii, seed, label):
    mesh, parent = slab_families[seed % 8]
    ob = bpy.data.objects.new(label, mesh)
    extras.objects.link(ob)
    ob.parent = parent
    ob.location = xyz(center)
    ob.scale = (radii[0], radii[2], radii[1])
    return ob
placement = []
# Нижние опорные пласты глубже верхних, кровли совпадают с направлением исходной бровки.
# К воде выступает только левая часть массива: центральная шахта и медузы справа свободны.
for line, (base_x, top, height, extent) in enumerate([(39.3, -117.8, 5.5, 2.2), (41.3, -121.8, 6.2, 2.0), (42.0, -127.2, 7.0, 1.6), (41.4, -133.4, 8.5, 2.0)]):
    for j in range(14):
        z = 7.0 - j * 3.05
        x = base_x + 0.35 * math.sin(z * 0.27 + line)
        y = top + 0.3 * math.sin(z * 0.31) + 0.035 * z
        slab_instance((x, y, z), (extent, height, 1.65), SEED + line * 100 + j, 'HF06 connected stratum')
        placement.append({'kind': 'connected stratum', 'center': [x, y, z]})
# Разломанные верхние свесы отделены глубокими швами, а не нарисованными чёрными линиями.
for j in range(20):
    z = 6.5 - j * 2.1
    x = 41.5 + 0.4 * math.sin(z * 0.19)
    y = -117.35 + 0.045 * z + 0.2 * math.sin(z * 0.41)
    slab_instance((x, y, z), (2.3, 1.35, 1.07), SEED + 900 + j, 'HF06 overhanging lip')
    placement.append({'kind': 'overhang', 'center': [x, y, z]})
# Непрерывные контрфорсы связывают нависающие полки с глубокой породой.
for j in range(8):
    z = 3 - j * 4.8
    slab_instance((42.6, -118.2 + 0.035 * z, z), (1.4, 7.5, 2.65), SEED + 1400 + j, 'HF06 rooted escarpment support')
# Физические сколы расположены на измеренных видимых гранях портрета S11.
portrait_strata = [((44.4, -117.05, -0.2), (1.15, 4.6, 1.45)), ((44.5, -116.35, 0.15), (0.85, 0.7, 0.68)), ((45.1, -116.52, -0.08), (0.58, 0.48, 0.66)), ((45.3, -119.1, -0.5), (0.9, 1.15, 0.8)), ((46.1, -120.2, 0.15), (0.45, 0.65, 0.55)), ((44.9, -120.9, 1.8), (0.85, 1.3, 0.45))]
for j, (center, radii) in enumerate(portrait_strata):
    slab_instance(center, radii, SEED + 1500 + j, 'HF06 portrait visible fractured edge')
    placement.append({'kind': 'portrait anchored stratum', 'center': list(center)})
# Несколько эшелонов дальних стен. Между ними остаются настоящие водные промежутки.
for bank, (xbase, zstart, top) in enumerate([(35.0, -34, -108.0), (31.0, -49, -101.0), (60.6, -26, -112.0), (63.5, -47, -103.0)]):
    for j in range(16):
        z = zstart - j * 2.9
        x = xbase + 0.9 * math.sin(z * 0.11 + bank)
        for level in range(2):
            y = top - level * 12 + 0.3 * math.sin(z * 0.22)
            slab_instance((x, y, z), (1.8, 13.0, 1.65), SEED + 2000 + bank * 200 + j * 3 + level, 'HF06 distant wall stratum')
            placement.append({'kind': 'distant wall', 'center': [x, y, z]})
# Талус использует восемь независимых форм, общую геометрию и согласованное направление слоёв.
# Прочтение крупного скола остаётся уникальным, повторяются только естественные обломки у подошвы.
rng = random.Random(SEED + 4000)
families = []
for family in range(8):
    builder = Rock('HF06 talus prototype ' + str(family))
    fractured_block(builder, (0, 0.65, 0), (1, 1.3, 0.7), SEED + 5000 + family, 'rubble')
    ob = builder.object()
    parent = bpy.data.objects.new('HF06 talus family ' + str(family), None)
    extras.objects.link(parent)
    ob.parent = parent
    families.append((ob.data, parent))
    bpy.data.objects.remove(ob, do_unlink=True)
for j in range((280, 180, 120)[LOD]):
    z = rng.uniform(-46, 5)
    x = 42.6 + rng.uniform(-1.5, 1.3)
    y = -133.3 + 0.12 * z + 0.6 * math.sin(z * 0.24) + (x - 42.6) * 0.1
    size = rng.uniform(0.2, 1.05)
    mesh, parent = families[j % 8]
    ob = bpy.data.objects.new('HF06 talus fragment', mesh)
    extras.objects.link(ob)
    ob.parent = parent
    ob.location = xyz((x, y, z))
    ob.rotation_euler = (rng.uniform(-0.16, 0.16), rng.uniform(-0.12, 0.12), rng.uniform(-0.5, 0.5))
    ob.scale = (size, size * rng.uniform(0.6, 1.1), size * rng.uniform(0.7, 1.2))
    placement.append({'kind': 'talus', 'center': [x, y, z], 'scale': size})
# Небольшие обломки лежат на исходных верхних плитах, не занимая проход камеры.
for j in range((140, 100, 40)[LOD]):
    z = rng.uniform(-35, 6)
    x = rng.uniform(38.8, 42.0)
    y = -117.0 + 0.045 * z + 0.2 * math.sin(z * 0.41)
    size = rng.uniform(0.1, 0.38)
    mesh, parent = families[j % 8]
    ob = bpy.data.objects.new('HF06 lip fracture fragment', mesh)
    extras.objects.link(ob)
    ob.parent = parent
    ob.location = xyz((x, y, z))
    ob.rotation_euler = (rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), rng.uniform(-0.4, 0.4))
    ob.scale = (size, size * 0.75, size)
for j in range((24, 18, 8)[LOD]):
    x = 44.55 + rng.uniform(-0.6, 0.6)
    z = rng.uniform(-0.2, 0.6)
    size = rng.uniform(0.065, 0.18)
    mesh, parent = families[j % 8]
    ob = bpy.data.objects.new('HF06 portrait lip scree', mesh)
    extras.objects.link(ob)
    ob.parent = parent
    ob.location = xyz((x, -116.35 + size * 0.4, z))
    ob.rotation_euler = (rng.uniform(-0.12, 0.12), rng.uniform(-0.1, 0.1), rng.uniform(-0.5, 0.5))
    ob.scale = (size, size * 0.8, size)
# UV-варианты используют ту же сетку и материал, меняя только физическую частоту покрытия.
# Медиану стен ограничиваем по высоте ради ближнего скола 4,6 м; дальние 13 м не должны её задавить.
stratum_objects = [ob for ob in extras.objects if ob.type == 'MESH' and ob.parent in [parent for _, parent in slab_families]]
profile_objects = {'wall': [ob for ob in stratum_objects if ob.scale.z > 2], 'flat': [ob for ob in stratum_objects if ob.scale.z <= 2]}
uv_profiles = {}
for label, objects in profile_objects.items():
    scale = [statistics.median((ob.scale[axis] for ob in objects)) for axis in range(3)]
    uncapped = scale.copy()
    if label == 'wall':
        scale[2] = min(scale[2], 8.0)
    uv_profiles[label] = {'scaleBlenderXYZ': scale, 'uncappedMedianBlenderXYZ': uncapped, 'instances': len(objects)}
uv_aliases = []
for canonical_mesh, canonical_parent in slab_families:
    canonical_name = canonical_parent.name
    for label in ('wall', 'flat'):
        objects = [ob for ob in profile_objects[label] if ob.parent == canonical_parent]
        if not objects:
            continue
        alias_mesh = canonical_mesh.copy()
        alias_mesh.name = canonical_mesh.name + ' UV ' + label
        uv_layer = alias_mesh.uv_layers.active
        axis_u = alias_mesh.attributes['HF06 UV projection U']
        axis_v = alias_mesh.attributes['HF06 UV projection V']
        scale = uv_profiles[label]['scaleBlenderXYZ']
        for loop in alias_mesh.loops:
            point = alias_mesh.vertices[loop.vertex_index].co
            u = axis_u.data[loop.index].value
            v = axis_v.data[loop.index].value
            assert u in (0, 1, 2) and v in (0, 1, 2), (u, v)
            uv_layer.data[loop.index].uv = (point[u] * scale[u] * 0.29 + 0.5, point[v] * scale[v] * 0.29 + 0.5)
        parent = bpy.data.objects.new(canonical_name + ' UV ' + label, None)
        extras.objects.link(parent)
        for ob in objects:
            ob.data = alias_mesh
            ob.parent = parent
        uv_aliases.append({'node': parent.name, 'canonicalNode': canonical_name, 'canonicalPrototype': canonical_mesh.name, 'variant': label, 'instances': len(objects)})
    bpy.data.objects.remove(canonical_parent, do_unlink=True)
# Только дальний архив упрощает исходную фоновую стенку; рабочие LOD0/1 сохраняют её точно.
if LOD == 2:
    import bmesh
    for ob in foundation:
        if ob.type != 'MESH':
            continue
        data = bmesh.new()
        data.from_mesh(ob.data)
        bmesh.ops.remove_doubles(data, verts=list(data.verts), dist=1e-06)
        data.to_mesh(ob.data)
        data.free()
        modifier = ob.modifiers.new('HF06 archive foundation reduction', 'DECIMATE')
        modifier.ratio = 0.16
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in foundation:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / 'rift-foundation-lod2.glb'), use_selection=True, export_format='GLB', export_yup=True, export_materials='NONE', export_texcoords=True)
bpy.context.view_layer.update()
for ob in extras.objects:
    if ob.type == 'MESH':
        ob.data.calc_loop_triangles()
report = {'lod': args.lod, 'seed': SEED, 'blender': bpy.app.version_string, 'baselineSha256': hashlib.sha256(args.baseline.read_bytes()).hexdigest(), 'addedRenderedTriangles': sum((len(ob.data.loop_triangles) for ob in extras.objects if ob.type == 'MESH')), 'rubbleInstances': (280, 180, 120)[LOD] + (140, 100, 40)[LOD] + (24, 18, 8)[LOD], 'families': 24, 'uvProfiles': uv_profiles, 'uvAliases': uv_aliases, 'geologicalStrataInstances': 218, 'foundationTriangles': sum((sum((len(p.vertices) - 2 for p in ob.data.polygons)) for ob in foundation if ob.type == 'MESH')), 'placement': placement}
(OUT / (args.lod + '-source.json')).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
# Редактируемый источник содержит основание, карты и авторские семейства; исходный rift.blend не затрагивается.
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / ('rift-' + args.lod + '.blend')), compress=True)
bpy.ops.object.select_all(action='DESELECT')
for ob in extras.objects:
    ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT / ('rift-details-' + args.lod + '.glb')), use_selection=True, export_format='GLB', export_yup=True, export_gpu_instances=True, export_animations=False, export_materials='NONE', export_texcoords=True)
print('HF06_SOURCE', json.dumps({k: v for k, v in report.items() if k != 'placement'}, ensure_ascii=False))
