"""Проверяет исходники и снимает нейтральные студийные кадры для WS-02."""
import bpy
import json
from pathlib import Path
import sys
from mathutils import Vector
source, output = map(Path, sys.argv[sys.argv.index('--') + 1:])
output.mkdir(parents=True, exist_ok=True)
bundle = source / 'human-base-meshes-v1.4.1/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
reports = []

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def studio(objects, name):
    bounds = [obj.matrix_world @ Vector(corner) for obj in objects for corner in obj.bound_box]
    low = Vector(tuple((min((point[axis] for point in bounds)) for axis in range(3))))
    high = Vector(tuple((max((point[axis] for point in bounds)) for axis in range(3))))
    center = (low + high) / 2
    radius = max(high - low)
    world = bpy.data.worlds.new('Нейтральное окружение')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.11, 0.13, 0.15, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.35
    bpy.context.scene.world = world
    for label, direction, energy, size in [('Ключевой свет', (3, -4, 5), 550, 4), ('Заполняющий свет', (-4, -2, 2), 300, 5), ('Контровой свет', (1, 3, 4), 450, 3)]:
        light = bpy.data.lights.new(label, 'AREA')
        light.energy = energy
        light.shape = 'DISK'
        light.size = size * radius
        obj = bpy.data.objects.new(label, light)
        bpy.context.collection.objects.link(obj)
        obj.location = center + Vector(direction) * radius
        obj.rotation_euler = (center - obj.location).to_track_quat('-Z', 'Y').to_euler()
    camera = bpy.data.cameras.new('Студийная камера')
    camera.type = 'ORTHO'
    camera.ortho_scale = radius * 1.34
    cam = bpy.data.objects.new('Студийная камера', camera)
    bpy.context.collection.objects.link(cam)
    cam.location = center + Vector((1.7, -4, 1.4)) * radius
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 12
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    scene.render.filepath = str(output / f'{name}.png')
    bpy.ops.render.render(write_still=True)

def inspect(objects, name, metadata):
    bpy.context.view_layer.update()
    report = {'id': name, 'source': metadata, 'objects': []}
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if obj.type != 'MESH':
            continue
        ev = obj.evaluated_get(depsgraph)
        mesh = ev.to_mesh()
        mesh.calc_loop_triangles()
        report['objects'].append({'name': obj.name, 'vertices': len(mesh.vertices), 'triangles': len(mesh.loop_triangles), 'dimensionsBlenderXYZ': list(obj.dimensions), 'location': list(obj.location), 'rotation': list(obj.rotation_euler), 'scale': list(obj.scale), 'materials': [material.name if material else None for material in mesh.materials], 'uvLayers': list(mesh.uv_layers.keys())})
        ev.to_mesh_clear()
    report['triangles'] = sum((row['triangles'] for row in report['objects']))
    report['vertices'] = sum((row['vertices'] for row in report['objects']))
    report['textures'] = [{'name': image.name, 'size': list(image.size), 'filepath': image.filepath} for image in bpy.data.images if image.source == 'FILE' and image.size[0]]
    reports.append(report)
    studio(objects, name)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / f'{name}.blend'))
for name in ['wooden_table_02', 'painted_wooden_chair_01', 'desk_lamp_arm_01', 'boulder_01']:
    reset()
    bpy.ops.import_scene.gltf(filepath=str(source / name / f'{name}_1k.gltf'))
    objects = list(bpy.context.scene.objects)
    inspect(objects, name, str(source / name / f'{name}_1k.gltf'))
for name, collection in [('guardian-source-realistic', 'Body Male - Realistic'), ('guardian-source-primitive', 'Body Male - Primitve (Realistic)'), ('guardian-source-stylized', 'Body Male - Stylized')]:
    reset()
    with bpy.data.libraries.load(str(bundle), link=False) as (available, loaded):
        loaded.collections = [collection]
    group = loaded.collections[0]
    bpy.context.scene.collection.children.link(group)
    objects = list(group.all_objects)
    for obj in objects:
        if obj.type == 'MESH':
            obj.hide_render = False
            obj.hide_set(False)
            for mod in obj.modifiers:
                if mod.type == 'MULTIRES':
                    mod.levels = mod.render_levels = 1
                elif mod.type == 'SUBSURF':
                    mod.levels = mod.render_levels = min(mod.levels, 2)
            obj.data.materials.clear()
            material = bpy.data.materials.get('Нейтральная глина') or bpy.data.materials.new('Нейтральная глина')
            material.diffuse_color = (0.42, 0.45, 0.44, 1)
            obj.data.materials.append(material)
    inspect(objects, name, collection)
(output / 'source-inspection.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n')
print('Проверено наборов', len(reports))
