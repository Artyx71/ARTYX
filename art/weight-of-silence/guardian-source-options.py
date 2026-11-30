"""Создаёт статические варианты позы из разрешённой анатомической основы."""
import bpy, json, math, sys
from pathlib import Path
from mathutils import Vector, Matrix
source, output = map(Path, sys.argv[sys.argv.index('--') + 1:])
output.mkdir(parents=True, exist_ok=True)
bundle = source / 'human-base-meshes-v1.4.1/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'

def ease(a, b, x):
    u = max(0, min(1, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)

def aim(point, a, b, c, d):
    a, b, c, d = map(Vector, (a, b, c, d))
    old = b - a
    new = d - c
    rotation = old.rotation_difference(new)
    return c + rotation @ (point - a)

def make(option, lean, bow, spread, asym):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(str(bundle), link=False) as (_, loaded):
        loaded.objects = ['GEO-body_male_realistic']
    obj = loaded.objects[0]
    bpy.context.collection.objects.link(obj)
    obj.location = (0, 0, 0)
    obj.rotation_euler = (0, 0, 0)
    for modifier in obj.modifiers:
        if modifier.type == 'MULTIRES':
            modifier.levels = modifier.render_levels = 1
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
    obj.modifiers.clear()
    obj.data = mesh
    obj.name = option
    for vertex in mesh.vertices:
        p = vertex.co.copy()
        x, y, z = p
        side = 1 if x >= 0 else -1
        hip = (side * 0.105, 0, 0.91)
        knee = (side * 0.105, 0, 0.48)
        ankle = (side * 0.105, -0.015, 0.08)
        targetHip = (side * 0.105, 0.05, 0.54)
        targetKnee = (side * (0.105 + spread), -0.36, 0.52)
        targetAnkle = (side * (0.105 + spread), -0.4, 0.05)
        trunk = p + Vector((0, -lean * ease(0.85, 1.5, z), -0.37))
        if z > 1.43:
            head = p - Vector((0, 0, 1.43))
            head = Matrix.Rotation(math.radians(bow), 3, 'X') @ head
            trunk = Vector((0, -lean * ease(0.85, 1.5, 1.43), 1.43 - 0.37)) + head
        upper = aim(p, hip, knee, targetHip, targetKnee)
        lower = aim(p, knee, ankle, targetKnee, targetAnkle)
        legs = lower.lerp(upper, ease(0.4, 0.56, z))
        result = legs.lerp(trunk, ease(0.84, 0.99, z))
        shoulder = (side * 0.17, 0, 1.38)
        elbow = (side * 0.31, -0.025, 1.12)
        wrist = (side * 0.4, -0.06, 0.92)
        targetShoulder = (side * 0.17, -lean * 0.8, 1.01)
        targetElbow = (side * 0.24, -0.14, 0.73 + asym * side)
        targetWrist = (side * (0.105 + spread), -0.35, 0.59 + asym * side)
        armUpper = aim(p, shoulder, elbow, targetShoulder, targetElbow)
        armLower = aim(p, elbow, wrist, targetElbow, targetWrist)
        targetFingers = (side * (0.115 + spread), -0.49, 0.57 + asym * side)
        armHand = aim(p, wrist, (side * 0.43, -0.1, 0.78), targetWrist, targetFingers)
        arm = armHand.lerp(armLower, ease(0.86, 0.99, z))
        arm = arm.lerp(armUpper, ease(1.07, 1.2, z))
        armBoundary = 0.24 - 0.065 * ease(1.0, 1.35, z)
        armWeight = ease(armBoundary - 0.03, armBoundary + 0.03, abs(x)) * ease(0.55, 0.65, z) * (1 - ease(1.39, 1.47, z))
        result = result.lerp(arm, armWeight)
        vertex.co = result
    mesh.update()
    low = min((vertex.co.z for vertex in mesh.vertices))
    high = max((vertex.co.z for vertex in mesh.vertices))
    scale = 35 / (high - low)
    for vertex in mesh.vertices:
        vertex.co.z -= low
        vertex.co *= scale
    obj.data.materials.clear()
    material = bpy.data.materials.new('Нейтральный камень')
    material.diffuse_color = (0.36, 0.4, 0.39, 1)
    obj.data.materials.append(material)
    for face in mesh.polygons:
        face.use_smooth = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(output / f'{option}.glb'), export_format='GLB', use_selection=True)
    bounds = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    center = Vector((0, 0, 17.5))
    world = bpy.data.worlds.new('Студия')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.06, 0.07, 0.08, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.5
    bpy.context.scene.world = world
    for name, position, power, size in [('Ключ', (35, -50, 60), 280000, 35), ('Заполнение', (-40, -20, 35), 160000, 40), ('Контур', (10, 40, 50), 220000, 30)]:
        light = bpy.data.lights.new(name, 'AREA')
        light.energy = power
        light.size = size
        item = bpy.data.objects.new(name, light)
        bpy.context.collection.objects.link(item)
        item.location = position
        item.rotation_euler = (center - item.location).to_track_quat('-Z', 'Y').to_euler()
    camera = bpy.data.cameras.new('Камера')
    camera.type = 'ORTHO'
    camera.ortho_scale = 42
    cam = bpy.data.objects.new('Камера', camera)
    bpy.context.collection.objects.link(cam)
    cam.location = (30, -80, 39)
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.device = 'CPU'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(output / f'{option}.png')
    scene.view_settings.view_transform = 'AgX'
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / f'{option}.blend'))
    mesh.calc_loop_triangles()
    return {'id': option, 'sourceObject': 'GEO-body_male_realistic', 'sourceAuthor': 'Dan Ulrich', 'sourceLicense': 'CC0-1.0', 'lean': lean, 'headBowDegrees': bow, 'kneeSpread': spread, 'armAsymmetry': asym, 'triangles': len(mesh.loop_triangles), 'vertices': len(mesh.vertices), 'heightMeters': 35, 'glb': f'{option}.glb', 'render': f'{option}.png', 'status': 'CANDIDATE'}
reports = [make(*row) for row in [('guardian-option-a', 0.09, 26, 0.055, 0), ('guardian-option-b', 0.14, 36, 0.075, 0.025), ('guardian-option-c', 0.19, 42, 0.11, -0.035)]]
(output / 'options.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n')
