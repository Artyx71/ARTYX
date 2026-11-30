import argparse
import json
from math import atan, radians, sin, tan
from pathlib import Path
from random import Random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, geometry
from mathutils.bvhtree import BVHTree


# Якоря и наклоны из Greybox.tsx при WS-02. Контуры идут вокруг основания.
SLABS = (
    ((40, -202, -52), (8, 24, 5), (.1, -.35, -.19),
     ((-.48, -.35), (.27, -.45), (.59, -.22), (.47, .24), (.19, .57), (-.47, .43), (-.58, .12)),
     (.32, -.19, -.04, .13)),
    ((72, -218, -54), (7, 42, 8), (-.11, .26, .07),
     ((-.48, -.44), (.31, -.52), (.55, -.18), (.48, .54), (-.26, .5), (-.64, .21)),
     (-.25, .48, .08, -.04)),
    ((34, -215, -72), (10, 58, 8), (.32, .3, -.21),
     ((-.54, -.37), (.24, -.39), (.54, -.26), (.47, .38), (-.32, .47), (-.59, .24)),
     (.29, -.62, .05, -.13)),
    ((80, -219, -86), (14, 30, 9), (.15, -.5, .15),
     ((-.53, -.49), (.16, -.56), (.53, -.34), (.6, .11), (.33, .45), (-.14, .58), (-.55, .28)),
     (-.61, -.28, -.1, .05)),
    ((27, -229, -104), (13, 54, 7), (0, -.26, -.24),
     ((-.56, -.38), (-.09, -.54), (.36, -.46), (.56, -.17), (.49, .43), (-.39, .5), (-.61, .19)),
     (.72, .22, -.04, -.11)),
    ((86, -245, -111), (12, 38, 13), (-.3, .3, .13),
     ((-.61, -.27), (-.3, -.51), (.36, -.51), (.64, -.14), (.39, .39), (.0, .52), (-.53, .41)),
     (-.4, .45, .09, .09)),
)

CONTEXT = (
    ((24, -152, -9), (20, 32, 24), (.1, -.4, -.1)),
    ((80, -161, -21), (17, 35, 29), (.25, -.1, .2)),
    ((25, -188, -43), (18, 30, 30), (.3, .7, .1)),
    ((79, -196, -59), (15, 30, 24), (-.3, .25, .1)),
    ((40, -236, -46), (28, 17, 28), (.05, .2, -.1)),
    ((69, -252, -80), (30, 13, 30), (-.26, -.4, 0)),
    ((34, -222, -77), (12, 19, 18), (-.2, -.4, .3)),
)


# Blender Z-up сопоставляется с Y-up при стандартном экспорте glTF.
def blender(point):
    x, y, z = point
    return Vector((x, -z, y))


def gltf(point):
    x, y, z = point
    return [round(x, 6), round(z, 6), round(-y, 6)]


def rotation(angles):
    return (Matrix.Rotation(angles[0], 3, 'X') @ Matrix.Rotation(angles[1], 3, 'Y')
            @ Matrix.Rotation(angles[2], 3, 'Z'))


def material_from_maps(maps):
    material = bpy.data.materials.new('WS_Rock_Surface')
    material.use_nodes = True
    material.use_backface_culling = True
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    principled = nodes.get('Principled BSDF')
    principled.inputs['Roughness'].default_value = .85
    principled.inputs['Metallic'].default_value = 0

    def texture(name, offset, data=False):
        node = nodes.new('ShaderNodeTexImage')
        node.location = (-640, offset)
        node.image = bpy.data.images.load(str(maps / f'WS_Rock_{name}.jpg'), check_existing=True)
        if data:
            node.image.colorspace_settings.name = 'Non-Color'
        return node.outputs['Color']

    link(texture('BaseColor', 240), principled.inputs['Base Color'])
    separate = nodes.new('ShaderNodeSeparateColor')
    separate.location = (-320, -80)
    link(texture('Roughness', -80, True), separate.inputs['Color'])
    link(separate.outputs['Green'], principled.inputs['Roughness'])
    normal = nodes.new('ShaderNodeNormalMap')
    normal.location = (-320, -360)
    normal.inputs['Strength'].default_value = .56
    link(texture('Normal', -360, True), normal.inputs['Color'])
    link(normal.outputs['Normal'], principled.inputs['Normal'])
    return material


def rings_for(index, profile, size, cuts, style):
    width, height, depth = size
    cut_x, cut_z, head_x, head_z = cuts
    random = Random(2471 + 199 * index)
    # Две ступени раскола смещены по высоте и открыты с одной стороны.
    shear = [.29 + .036 * index, .68 + .025 * ((index * 3) % 4)]
    levels = [0, .045, .12, shear[0] - .07, shear[0] - .018, shear[0], shear[0] + .026,
              .54, shear[1] - .026, shear[1], shear[1] + .035, .87, .945, 1]
    splits = [random.uniform(.26, .7) for _ in profile]
    n = len(profile)
    bands = []
    for level in levels:
        ring = []
        for corner in range(n):
            x, z = profile[corner]
            nx, nz = profile[(corner + 1) % n]
            factor = 1.03 - .19 * level + .041 * sin(level * 7 + index)
            if corner == index % n:
                factor -= .28 * max(0, (level - .83) / .17)
            first = max(0, 1 - abs(level - shear[0]) / .082)
            second = max(0, 1 - abs(level - shear[1]) / .105)
            fracture = (first * max(0, sin(corner * 1.17 + index * .85))
                        + second * max(0, sin(corner * 1.46 - index * .62 + 1.8)))
            crack = fracture * (.14 if style == 'cleave' else .27)
            amplit = .015 if style == 'cleave' else .064
            rough = amplit * (sin(corner * 6.7 + level * 23 + index) + .4 * sin(corner * 4 + level * 41))
            z_cut = (cut_x * x + cut_z * z) * height * (.08 + .15 * level ** 8)
            skew = (.038 if style == 'cleave' else .07) * sin(corner * 1.6 + index) * (first + second) * height
            end = .074 * height * max(0, (level - .87) / .13) if corner == (index + 2) % n else 0
            point = Vector(((x * (factor - crack + rough) + head_x * level) * width,
                            height * level + z_cut + skew - end,
                            (z * (factor - crack + rough) + head_z * level) * depth))
            edge = Vector(((nx - x) * width * factor, 0, (nz - z) * depth * factor))
            cut = (.04 + .14 * fracture) if style == 'cleave' else (.075 + .20 * fracture)
            # У отдельных рёбер большие плоские сколы проходят через несколько уровней.
            if corner == (index + 1) % n:
                cut += .06 * sin(level * 3)
            normal = Vector((-edge.z, 0, edge.x)).normalized()
            middle = point + edge * splits[corner] + normal * (cut * min(width, depth))
            middle.y += height * (.013 if style == 'cleave' else .021) * sin(corner * 2.71 + level * 12 + index)
            if style == 'weathered':
                edge_jitter = .07 * sin(level * 15 + corner * 5 + index)
                ring.extend((point, point.lerp(middle, .43) + normal * (edge_jitter * width), middle))
            else:
                ring.extend((point, middle))
        bands.append(ring)
    return bands


def slab_mesh(index, spec, material, style):
    anchor, dimension, angles, profile, cuts = spec
    transform = rotation(angles)
    height = dimension[1]
    pivot = blender(Vector(anchor) + transform @ Vector((0, -height / 2, 0)))
    rings = rings_for(index, profile, dimension, cuts, style)
    vertices = [blender(transform @ point) for ring in rings for point in ring]
    count = len(rings[0])
    faces = []
    coords = []
    uv_scale = 3.8
    center_ring = rings[len(rings) // 2]
    perimeter = [0]
    for index_in_ring, point in enumerate(center_ring):
        difference = center_ring[(index_in_ring + 1) % count] - point
        perimeter.append(perimeter[-1] + difference.xz.length / uv_scale)
    for ring_index, (low, high) in enumerate(zip(rings, rings[1:])):
        for i in range(count):
            j = (i + 1) % count
            lower = ring_index * count
            upper = lower + count
            corners = [lower + i, upper + i, upper + j, lower + j]
            u0, u1 = perimeter[i:i + 2]
            quad = [(u0, low[i].y / uv_scale), (u0, high[i].y / uv_scale),
                    (u1, high[j].y / uv_scale), (u1, low[j].y / uv_scale)]
            diagonal = ((0, 1, 2), (0, 2, 3)) if (i + ring_index + index) % 3 else ((0, 1, 3), (1, 2, 3))
            for triangle in diagonal:
                faces.append(tuple(corners[vertex] for vertex in triangle))
                coords.append(tuple(quad[vertex] for vertex in triangle))
    for ring_index in (0, len(rings) - 1):
        ring = rings[ring_index]
        flattened = [Vector((p.x, p.z, 0)) for p in ring]
        for triangle in geometry.tessellate_polygon([flattened]):
            corners = [ring_index * count + index for index in triangle]
            if ring_index == 0:
                corners.reverse()
            faces.append(tuple(corners))
            coords.append(tuple((ring[i % count].x / uv_scale, ring[i % count].z / uv_scale) for i in corners))

    name = f'WS_Monolith_{index + 1:02}'
    mesh = bpy.data.meshes.new(f'{name}_Mesh')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    assert not mesh.validate(), name
    uv = mesh.uv_layers.new(name='Rock_UV')
    for polygon, face_uv in zip(mesh.polygons, coords):
        for loop_index, value in zip(polygon.loop_indices, face_uv):
            uv.data[loop_index].uv = value
    bm = bmesh.new()
    bm.from_mesh(mesh)
    assert all(edge.is_manifold for edge in bm.edges), name
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    assert bm.calc_volume(signed=True) > 0, name
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = pivot
    # Соседние почти копланарные треугольники образуют одну грань. Грани скола остаются резкими.
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new(name='Rock_Crease_Smoothing', type='EDGE_SPLIT')
    modifier.split_angle = radians(16)
    modifier.use_edge_sharp = False
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def scene_geometry(style, maps):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for mesh in tuple(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    material = bpy.data.materials.get('WS_Rock_Surface') or material_from_maps(maps)
    return [slab_mesh(index, spec, material, style) for index, spec in enumerate(SLABS)]


def geometry_measurement(objects):
    bpy.context.view_layer.update()
    vertices, triangles, owners = [], [], []
    nodes = []
    for obj in objects:
        mesh = obj.data
        mesh.calc_loop_triangles()
        offset = len(vertices)
        world = [obj.matrix_world @ vertex.co for vertex in mesh.vertices]
        vertices.extend(world)
        triangles.extend(tuple(offset + v for v in triangle.vertices) for triangle in mesh.loop_triangles)
        owners.extend([obj.name] * len(mesh.loop_triangles))
        points = [gltf(item) for item in world]
        bounds = [[f(row[i] for row in points) for i in range(3)] for f in (min, max)]
        nodes.append({'name': obj.name, 'anchor': list(SLABS[len(nodes)][0]), 'pivot': gltf(obj.location),
                      'triangles': len(mesh.loop_triangles), 'bounds': bounds})
    return vertices, triangles, owners, nodes


def clearance(objects, samples):
    vertices, triangles, owners, nodes = geometry_measurement(objects)
    bvh = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    results = []
    near = .045
    for view in samples['views']:
        width, height = view['width'], view['height']
        closest = None
        nearest_plane = float('inf')
        intersections = 0
        previous = None
        for row in view['poses']:
            eye = blender(row['eye'])
            direction = (blender(row['target']) - eye).normalized()
            offset = near * tan(radians(row['fov']) / 2)
            right = direction.cross(Vector((0, 0, 1))).normalized()
            up = right.cross(direction).normalized()
            _, _, index, distance = bvh.find_nearest(eye)
            if closest is None or distance < closest['meters']:
                closest = {'meters': distance, 'second': row['second'], 'node': owners[index]}
            for e in (-1, 1):
                for f in (-1, 1):
                    corner = eye + direction * near + (right * e * width / height + up * f) * offset
                    nearest_plane = min(nearest_plane, bvh.find_nearest(corner)[3])
            if previous is not None:
                delta = eye - previous
                if delta.length > 1e-6 and bvh.ray_cast(previous, delta.normalized(), delta.length)[0] is not None:
                    intersections += 1
            previous = eye
        assert closest['meters'] > .75 and nearest_plane > .6 and intersections == 0
        results.append({'viewport': [width, height], 'samples': len(view['poses']),
                        'closestEye': closest, 'closestNearPlaneCornerMeters': nearest_plane,
                        'segmentIntersections': intersections})
    return {'nodes': nodes, 'triangles': len(triangles), 'nearPlaneMeters': near,
            'samplingHz': samples['hz'], 'clearance': results}


def find_mark_patch(objects, samples):
    vertices, triangles, owners, _ = geometry_measurement(objects)
    bvh = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    slab = 'WS_Monolith_03'
    world_up = Vector((0, 0, 1))
    options = []
    obstacles = context_bvh()
    for index, (ia, ib, ic) in enumerate(triangles):
        if owners[index] != slab:
            continue
        a, b, c = vertices[ia], vertices[ib], vertices[ic]
        normal = (b - a).cross(c - a)
        sides = [(b - c).length, (a - c).length, (a - b).length]
        perimeter = sum(sides)
        radius = normal.length / perimeter
        if radius < .45:
            continue
        normal.normalize()
        center = (a * sides[0] + b * sides[1] + c * sides[2]) / perimeter
        up = (world_up - normal * normal.dot(world_up)).normalized()
        if up.length_squared < .9:
            continue
        visible = []
        for view in samples['views']:
            width, height = view['width'], view['height']
            for row in view['poses'][25 * samples['hz']:49 * samples['hz']:30]:
                eye = blender(row['eye'])
                offset = center - eye
                sight = offset.normalized()
                facing = -sight.dot(normal)
                if facing < .35:
                    continue
                direction = (blender(row['target']) - eye).normalized()
                distance = offset.dot(direction)
                right = direction.cross(world_up).normalized()
                camera_up = right.cross(direction).normalized()
                frustum_height = distance * tan(radians(row['fov']) / 2)
                frustum_width = frustum_height * width / height
                if distance <= 0:
                    continue
                margins = [abs(offset.dot(right)) / frustum_width,
                           abs(offset.dot(camera_up)) / frustum_height]
                if max(margins) > .89:
                    continue
                hit, _, hit_face, _ = bvh.ray_cast(eye, sight, offset.length + .01)
                if hit is None or hit_face != index:
                    continue
                unblocked = obstacles.ray_cast(eye, sight, offset.length)[0] is None
                visible.append({'viewport': [width, height], 'second': row['second'],
                                'facing': round(facing, 4), 'frameMargin': round(1 - max(margins), 4),
                                'visibleWithGreyboxRocks': unblocked})
        if visible:
            score = sum(row['facing'] * row['frameMargin'] * (1 if row['visibleWithGreyboxRocks'] else .05)
                        * (2 if row['viewport'][0] < row['viewport'][1] else 1) for row in visible) * min(radius, 1.2)
            options.append((score, center, normal, up, radius, visible))
    if not options:
        return None
    _, center, normal, up, radius, visible = max(options, key=lambda option: option[0])
    return {'node': slab, 'position': gltf(center), 'normal': gltf(normal), 'up': gltf(up),
            'rendererOffsetMeters': .014, 'recommendedWidthMeters': round(min(.82, 1.25 * radius), 4),
            'guaranteedSquareMeters': round(radius * 1.414, 4), 'visibleSamples': visible}


def context_meshes():
    context = bpy.data.materials.get('Review_Greybox_Context') or bpy.data.materials.new('Review_Greybox_Context')
    context.diffuse_color = (.027, .048, .052, 1)
    objects = []
    for anchor, size, angles in CONTEXT:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, location=blender(anchor))
        obj = bpy.context.object
        transform = rotation(angles)
        for vertex in obj.data.vertices:
            point = Vector((vertex.co.x * size[0], vertex.co.z * size[1], -vertex.co.y * size[2]))
            vertex.co = blender(transform @ point)
        obj.data.materials.append(context)
        objects.append(obj)
    return objects


def context_bvh():
    vertices, polygons = [], []
    for obj in context_meshes():
        offset = len(vertices)
        vertices.extend(vertex.co + obj.location for vertex in obj.data.vertices)
        polygons.extend(tuple(offset + index for index in polygon.vertices) for polygon in obj.data.polygons)
        bpy.data.objects.remove(obj, do_unlink=True)
    return BVHTree.FromPolygons(vertices, polygons)


def setup_stage(include_context=True):
    scene = bpy.context.scene
    scene.world.use_nodes = True
    nodes = scene.world.node_tree.nodes
    nodes.clear()
    link = scene.world.node_tree.links.new
    output = nodes.new('ShaderNodeOutputWorld')
    world = nodes.new('ShaderNodeBackground')
    world.inputs['Color'].default_value = (.29, .45, .55, 1)
    world.inputs['Strength'].default_value = .26
    background = nodes.new('ShaderNodeBackground')
    background.inputs['Color'].default_value = (.045, .075, .096, 1)
    background.inputs['Strength'].default_value = .36
    light_path = nodes.new('ShaderNodeLightPath')
    switch = nodes.new('ShaderNodeMixShader')
    link(light_path.outputs['Is Camera Ray'], switch.inputs[0])
    link(world.outputs[0], switch.inputs[1])
    link(background.outputs[0], switch.inputs[2])
    link(switch.outputs[0], output.inputs['Surface'])
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.view_settings.view_transform = 'AgX'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.resolution_percentage = 100

    if include_context:
        context_meshes()

    camera = bpy.data.objects.new('Review_WS01_Camera', bpy.data.cameras.new('Review_WS01_Lens'))
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    camera.data.sensor_fit = 'HORIZONTAL'
    camera.data.clip_start = .045
    camera.data.clip_end = 510
    light_data = bpy.data.lights.new('Review_Dive_Light', 'SPOT')
    light_data.color = (.64, .83, 1)
    light_data.energy = 19000
    light_data.spot_size = 1.38
    light_data.spot_blend = 1
    light_data.shadow_soft_size = .8
    light = bpy.data.objects.new('Review_Dive_Light', light_data)
    bpy.context.collection.objects.link(light)
    return camera, light


def render_views(out, samples, style, stage, tall):
    camera, light = stage
    scene = bpy.context.scene
    for view in samples['views'][:2 if tall else 1]:
        width, height = view['width'], view['height']
        long_edge = 580
        scene.render.resolution_x = round(width * long_edge / max(width, height))
        scene.render.resolution_y = round(height * long_edge / max(width, height))
        suffix = 'wide' if width > height else 'portrait'
        for second in (25, 35, 45):
            row = view['poses'][second * samples['hz']]
            camera.location = blender(row['eye'])
            aim = blender(row['target']) - camera.location
            track = aim.to_track_quat('-Z', 'Y')
            camera.rotation_euler = track.to_euler()
            camera.data.angle = 2 * atan(tan(radians(row['fov']) / 2) * width / height)
            light.location = camera.location + Vector((0, 0, .5))
            light.rotation_euler = track.to_euler()
            scene.render.filepath = str(out / f'{style}-{suffix}-{second:03}.png')
            bpy.ops.render.render(write_still=True)


def render_silhouettes(out, objects):
    for index, obj in enumerate(objects):
        corners = list(zip(*obj.bound_box))
        obj.location = ((index - 2.5) * 18 - (min(corners[0]) + max(corners[0])) / 2,
                        0, -min(corners[2]))
    for obj in tuple(bpy.context.scene.objects):
        if obj not in objects:
            bpy.data.objects.remove(obj, do_unlink=True)
    camera, light = setup_stage(include_context=False)
    camera.location = (11, -112, 52)
    camera.rotation_euler = (Vector((1, 0, 27)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 121
    light.location = (-22, -53, 89)
    light.rotation_euler = (Vector((0, 0, 14)) - light.location).to_track_quat('-Z', 'Y').to_euler()
    light.data.energy = 160000
    light.data.spot_size = radians(135)
    scene = bpy.context.scene
    scene.render.resolution_x = 920
    scene.render.resolution_y = 500
    scene.cycles.samples = 20
    scene.render.filepath = str(out / 'cleave-silhouettes.png')
    bpy.ops.render.render(write_still=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--maps', type=Path, required=True)
    parser.add_argument('--camera', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--selected', choices=['cleave', 'weathered'], default='cleave')
    parser.add_argument('--render', choices=['compare', 'portrait', 'none'], default='none')
    options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    options.output.mkdir(parents=True, exist_ok=True)
    samples = json.loads(options.camera.read_text())
    report = {}
    for style in ('cleave', 'weathered') if options.render == 'compare' else (options.selected,):
        slabs = scene_geometry(style, options.maps)
        report[style] = clearance(slabs, samples)
        report[style]['markPatch'] = find_mark_patch(slabs, samples)
        if style == options.selected:
            bpy.ops.object.select_all(action='DESELECT')
            for slab in slabs:
                slab.select_set(True)
            bpy.ops.export_scene.gltf(filepath=str(options.output / 'monoliths.glb'), export_format='GLB',
                                      export_yup=True, use_selection=True, export_animations=False,
                                      export_lights=False, export_cameras=False, export_tangents=True,
                                      export_image_format='JPEG', export_jpeg_quality=85)
        if options.render != 'none':
            render_views(options.output, samples, style, setup_stage(), options.render == 'portrait')
        if options.render == 'portrait' and style == 'cleave':
            render_silhouettes(options.output, slabs)
    mode = 'geometry-report.json' if options.render == 'compare' else f'geometry-report-{options.selected}.json'
    (options.output / mode).write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
