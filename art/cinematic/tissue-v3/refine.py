import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.noise import noise

NAMES = ('vase_sponge_lod0', 'finger_sponge_lod0', 'anemone_lod0', 'brittle_star_lod0', 'krill_lod0')
BASE = 'Оригиналы'
EDIT = 'Варианты тканей'


def bounds(mesh):
    return [[min(v.co[axis] for v in mesh.vertices), max(v.co[axis] for v in mesh.vertices)] for axis in range(3)]


def connected_parts(mesh):
    adjacent = [[] for _ in mesh.vertices]
    for edge in mesh.edges:
        a, b = edge.vertices
        adjacent[a].append(b)
        adjacent[b].append(a)
    seen = set()
    for start in range(len(adjacent)):
        if start in seen:
            continue
        stack, part = [start], []
        seen.add(start)
        while stack:
            i = stack.pop()
            part.append(i)
            for j in adjacent[i]:
                if j not in seen:
                    seen.add(j)
                    stack.append(j)
        yield sorted(part)


def color_multiply(color, channel_factors, fluctuation=1.0):
    color.color = tuple(min(1, value * factor * fluctuation)
                        for value, factor in zip(color.color[:3], channel_factors)) + (color.color[3],)


def sponge(mesh, vase):
    height = bounds(mesh)[2][1]
    channels = mesh.color_attributes['Albedo'].data
    for vertex, color in zip(mesh.vertices, channels):
        x, y, z = vertex.co
        t = max(0.0, min(1.0, (z - .07) / height))
        # Неформообразующая вытяжка у основания нулевая, боковые устья движутся вместе со стенкой.
        skew = math.sin(4.8 * z + 1.7 * x - 2.2 * y)
        bend = t * t * (.083 if vase else .071)
        vertex.co.x = x + bend * skew - .043 * x * t
        vertex.co.y = y - .72 * bend * math.sin(4.1 * x + 4.2 * z) + .013*t*math.sin(8.2*z + 16.4*x)
        vertex.co.z = z + t**2 * (.041 if vase else .025) * math.sin(10 * x + 11 * y + 2.5 * z)
        region = noise(vertex.co * 7.3 + Vector((2.1, 4.0, 1.7)))
        fleck = noise(vertex.co * 29.0 + Vector((1.0, 2.7, -1.1)))
        color_multiply(color, (1.12, 1.00, .83), .73 + .18*t + .51*region + .22*fleck)
    sides, outer, inner = (72, 44, 27) if vase else (36, 25, 17)
    for i, part in enumerate(p for p in connected_parts(mesh) if len(p) == sides * (outer + inner)):
        # Локальная толщина устья меняется с фазой стенки. Боковые устья сохраняются.
        for row in range(min(11, inner)):
            ring = [mesh.vertices[n] for n in part[(row + outer)*sides:(row + outer + 1)*sides]]
            center = sum((v.co for v in ring), Vector()) / sides
            fade = 1 - row / min(11, inner)
            for side, v in enumerate(ring):
                angle = math.tau * side / sides
                inset = 1 - fade * (.065 + .128 * math.sin(angle + 2.2*i)**2 + .043 * math.cos(3*angle+.6*i))
                v.co.x = center.x + (v.co.x - center.x)*inset
                v.co.y = center.y + (v.co.y - center.y)*inset
                color_multiply(channels[v.index], (1.01, .95, .92), .83 + .12 * math.cos(angle + 1.4*i)**2)


def anemone(mesh):
    colors = mesh.color_attributes['Albedo'].data
    for i, part in enumerate(p for p in connected_parts(mesh) if len(p) == 96):
        root = sum((mesh.vertices[n].co for n in part[:8]), Vector()) / 8
        turn = Vector((-root.y + .011, root.x - .015, 0)).normalized()
        for row in range(12):
            t = row / 11
            for n in part[row*8:(row+1)*8]:
                v = mesh.vertices[n]
                # Свободный конец каждого щупальца сгибается в собственной фазе.
                v.co += turn * (.026 * t**2.7 * math.sin(1.74*i + 2.7*t))
                v.co.z += (.026*math.sin(2.62*i+.3) - .016) * t**2
                color_multiply(colors[n], (1.05, 1.10, 1.13), 1.0 + .12*t + .126*math.sin(i*3.86)*t*t)


def brittle_star(mesh):
    colors = mesh.color_attributes['Albedo'].data
    for part in (p for p in connected_parts(mesh) if len(p) == 279):
        for row in range(31):
            ids = part[row*9:(row+1)*9]
            center = sum((mesh.vertices[n].co for n in ids), Vector()) / 9
            for n in ids:
                v = mesh.vertices[n]
                dorsal = v.co.z > center.z
                factor = 1 + (.13 if dorsal else .009) * (1 if row % 2 == 0 else -.61) * (1 - .42*row/30)
                color_multiply(colors[n], (1.06, 1.0, .93), factor)


def krill(mesh):
    colors = mesh.color_attributes['Albedo'].data
    for v, color in zip(mesh.vertices, colors):
        if max(color.color[:3]) < .115:
            continue
        x, y, z = v.co
        # Розоватый пигмент концентрируется у края вентральной части панциря.
        pigment = .38 + .31*math.sin(19*x + 2.4*y) * (1 - max(0, min(1, z*4)))
        color_multiply(color, (1.08 + .34*pigment, .98 - .08*pigment, .92 - .19*pigment))
    # В рантайме рендерер криля использует свою оптику, прозрачность здесь доступна в Blender.
    shell = mesh.materials[0].copy()
    shell.name = 'Панцирь криля — студийное просвечивание'
    bsdf = shell.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Transmission Weight'].default_value = .26
    bsdf.inputs['Roughness'].default_value = .32
    bsdf.inputs['Coat Weight'].default_value = .19
    return shell


def material(obj, roughness):
    mesh = obj.data
    mesh.materials[0] = mesh.materials[0].copy()
    mesh.materials[0].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = roughness


def build(source, output):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    originals = {name: bpy.data.objects[name] for name in NAMES}
    scene = bpy.context.scene
    before, after = (bpy.data.collections.new(name) for name in (BASE, EDIT))
    scene.collection.children.link(before)
    scene.collection.children.link(after)
    candidates = {}
    studio_shell = None
    for i, (name, original) in enumerate(originals.items()):
        copy = original.copy()
        copy.data = original.data.copy()
        original.name = name + '_original'
        copy.name = name
        for collection in tuple(original.users_collection):
            collection.objects.unlink(original)
        before.objects.link(original)
        after.objects.link(copy)
        candidates[name] = copy
        mesh = copy.data
        material(copy, (.79, .76, .52, .69, .44)[i])
        if i < 2:
            sponge(mesh, i == 0)
        elif i == 2:
            anemone(mesh)
        elif i == 3:
            brittle_star(mesh)
        else:
            studio_shell = krill(mesh)
        mesh.update()
        mesh.calc_loop_triangles()
        print('TISSUE', name, len(mesh.vertices), len(mesh.loop_triangles), bounds(mesh))

    for obj in tuple(scene.objects):
        if obj not in originals.values() and obj not in candidates.values():
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in candidates.values():
        obj.select_set(True)
    bpy.context.view_layer.objects.active = candidates[NAMES[0]]
    bpy.ops.export_scene.gltf(filepath=str(output / 'candidate-plain.glb'), export_format='GLB',
                              use_selection=True, export_yup=True, export_attributes=True)

    mesh = candidates[NAMES[-1]].data
    mesh.materials.append(studio_shell)
    for face in mesh.polygons:
        center = face.center
        if .021 < center.z and -.51 < center.x < .43 and not all(max(mesh.color_attributes['Albedo'].data[n].color[:3]) < .115 for n in face.vertices):
            face.material_index = 1
    studio(scene, before, after, originals, candidates, output)


def studio(scene, before, after, originals, candidates, output):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 440
    scene.render.resolution_y = 400
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.world = bpy.data.worlds.new('Студийный фон')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.17, .18, .20, 1)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .48
    scene.view_settings.view_transform = 'AgX'
    session = bpy.data.collections.new('Свет и камера')
    scene.collection.children.link(session)
    camera = bpy.data.objects.new('Макро', bpy.data.cameras.new('Макро'))
    session.objects.link(camera)
    scene.camera = camera
    camera.data.type = 'ORTHO'
    lights = []
    for i, (coordinates, scale, power) in enumerate((((-.8,-1.1,1.7), .9, 82), ((1.1,.6,1.1), .58, 54), ((.9,-.9,.3), .75, 19))):
        data = bpy.data.lights.new('Мягкий свет ' + str(i + 1), 'AREA')
        light = bpy.data.objects.new(data.name, data)
        session.objects.link(light)
        lights.append((light, Vector(coordinates), scale, power))
    for i, name in enumerate(NAMES):
        original, candidate = originals[name], candidates[name]
        coordinates = bounds(original.data)
        target = Vector([(lo+hi)*.5 for lo, hi in coordinates])
        frame = max(hi-lo for lo, hi in coordinates)
        angle = Vector(((2.2,-4,3.2), (2,-4,2.65), (1.1,-3.6,2.3), (1.4,-2,5.7), (.2,-5,1.95))[i]).normalized()
        camera.location = target + angle * (frame*4.6)
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera.data.ortho_scale = frame * (1.24 if i == 4 else 1.30)
        for light, coords, scale, power in lights:
            light.location = target + coords * frame
            light.rotation_euler = (target - light.location).to_track_quat('-Z', 'Y').to_euler()
            light.data.size = scale * frame
            light.data.energy = power * frame**2
        for pair, phase in ((original, 'before'), (candidate, 'after')):
            for obj in (*originals.values(), *candidates.values()):
                obj.hide_render = obj != pair
                obj.hide_set(obj != pair)
            scene.render.filepath = str(output / f'{i:02}-{phase}.png')
            if i == 0 and phase == 'after':
                bpy.ops.wm.save_as_mainfile(filepath=str(output / 'tissues.blend'), compress=True)
            bpy.ops.render.render(write_still=True)


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--source', type=Path, required=True)
    args.add_argument('--output', type=Path, required=True)
    params = args.parse_args(sys.argv[sys.argv.index('--')+1:])
    params.output.mkdir(parents=True, exist_ok=True)
    build(params.source.resolve(), params.output.resolve())


if __name__ == '__main__':
    main()
