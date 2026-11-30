"""Скульпт, запекание и экспорт неподвижного Стража The Weight of Silence."""
import argparse
import bpy
import bmesh
import hashlib
import json
import math
from mathutils import Matrix, Vector
from mathutils import noise
from pathlib import Path
import sys
import runpy

parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, default=Path("review/WS-02/assets/guardian-options/guardian-option-b.blend"))
parser.add_argument("--stone", type=Path, default=Path("review/WS-02/assets/source/rock_surface"))
parser.add_argument("--boulder", type=Path, default=Path("review/WS-02/assets/source/boulder_01/boulder_01_1k.gltf"))
parser.add_argument("--output", type=Path, default=Path("review/WS-03/guardian/build"))
parser.add_argument("--texture-size", type=int, default=2048)
parser.add_argument("--skip-bake", action="store_true")
parser.add_argument("--polish", action="store_true")
parser.add_argument("--sculpt-r2", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
args.output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 8
scene.render.threads_mode = "FIXED"
scene.render.threads = 3

def smooth(a, b, value):
    u = max(0, min(1, (value - a) / (b - a)))
    return u * u * (3 - 2 * u)

def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

def apply_modifier(obj, modifier):
    activate(obj)
    bpy.ops.object.modifier_apply(modifier=modifier.name)

def bounds(obj):
    points = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    return {
        "min": [min(p[axis] for p in points) for axis in range(3)],
        "max": [max(p[axis] for p in points) for axis in range(3)],
    }

def count(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    return {"vertices": len(mesh.vertices), "triangles": len(mesh.loop_triangles)}

def worn_plane(point):
    x,z=point.x,point.z
    central=-4.5+.09*x+.035*(z-31)
    left=smooth(.3,1.65,-x)
    result=central*(1-left)+(-4.42+.40*(-x-.3)+.045*(z-31))*left
    right=smooth(.5,1.8,x)
    result=result*(1-right)+(-4.55+.48*(x-.5)-.085*(z-30.5))*right
    forehead=smooth(31.8,34.2,z)
    result=result*(1-.65*forehead)+(-4.4+.14*(z-31.8)+.10*x)*.65*forehead
    chin=1-smooth(27.5,29.3,z)
    result=result*(1-chin)+(-4.3+.38*(29.3-z)+.12*x)*chin
    result+=.17*math.exp(-((x+.85)/.72)**2-((z-31.15)/1.2)**2)
    result-=.10*math.exp(-((x-.22)/.6)**2-((z-30.8)/1.35)**2)
    return result

def material(name, color):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    result.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
    result.diffuse_color = (*color, 1)
    return result

print("Загружаем исходник", flush=True)
with bpy.data.libraries.load(str(args.source), link=False) as (_, loaded):
    loaded.objects = ["guardian-option-b"]
body = loaded.objects[0]
scene.collection.objects.link(body)
body.name = "Guardian_high"
body.location = (0, 0, 0)
body.data = body.data.copy()
body.modifiers.clear()
bundle_path = Path("review/WS-02/assets/source/human-base-meshes-v1.4.1/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend")
with bpy.data.libraries.load(str(bundle_path), link=False) as (_, loaded):
    loaded.objects = ["GEO-body_male_realistic"]
neutral = loaded.objects[0]
scene.collection.objects.link(neutral)
for modifier in neutral.modifiers:
    if modifier.type == "MULTIRES":
        modifier.levels = modifier.render_levels = 1
neutral_mesh = bpy.data.meshes.new_from_object(neutral.evaluated_get(bpy.context.evaluated_depsgraph_get()))
rest_points = [vertex.co.copy() for vertex in neutral_mesh.vertices]
assert len(rest_points) == len(body.data.vertices)
bpy.data.objects.remove(neutral, do_unlink=True)
bpy.data.meshes.remove(neutral_mesh)
before = body.copy()
before.data = body.data.copy()
before.name = "Guardian_before"
scene.collection.objects.link(before)
before.hide_render = True
before.hide_viewport = True

# Верхняя часть осанки подведена к мировой точке взгляда без изменения основания.
for vertex, rest_point in zip(body.data.vertices, rest_points):
    point = vertex.co
    upper = smooth(25, 30, point.z)
    point.y += 5.7 * upper
    point.z -= .65 * upper
    shoulder = smooth(19, 23, point.z) * (1 - smooth(27, 30, point.z))
    point.z -= .48 * shoulder * smooth(2.2, 5.2, abs(point.x))
    # Кисти чуть уходят вниз и вперёд, сохраняя асимметрию выбранной посадки.
    hand = smooth(5, 6.7, abs(point.x)) * smooth(-8, -12, point.y) * (1 - smooth(17, 20, point.z))
    point.x -= (2.35 if point.x > 0 else -1.75) * hand
    point.y -= 1.15 * hand
    point.z -= .23 * hand
    # Открытая ладонь исходной заготовки поворачивается к колену.
    side = 1 if rest_point.x > 0 else -1
    rest_wrist = Vector((side * .39, -.06, .92))
    rest_forward = Vector((side * .04, -.04, -.14)).normalized()
    rest_normal = Vector((0, -1, 0))
    rest_normal = (rest_normal - rest_forward * rest_normal.dot(rest_forward)).normalized()
    rest_width = rest_forward.cross(rest_normal).normalized()
    target_wrist = Vector((side * (4.0 if side > 0 else 4.5), -9.8 if side > 0 else -9.4, 16.3 if side > 0 else 15.6))
    target_forward = Vector((-side * .18, -.95, -.25)).normalized()
    target_normal = Vector((0, .25, -.95))
    target_normal = (target_normal - target_forward * target_normal.dot(target_forward)).normalized()
    target_width = target_forward.cross(target_normal).normalized()
    source_basis = Matrix((rest_width, rest_forward, rest_normal)).transposed()
    target_basis = Matrix((target_width, target_forward, target_normal)).transposed()
    hand_coordinates = source_basis.transposed() @ (rest_point - rest_wrist) * 27.5
    hand_coordinates.x *= .65
    if args.sculpt_r2:
        hand_coordinates.y = min(hand_coordinates.y, 2.0) + max(0, hand_coordinates.y - 2.0) * .60
        hand_coordinates.z *= 1.16
    if args.polish:
        hand_coordinates.x *= 1.22
        hand_coordinates.y = min(hand_coordinates.y, .9) + max(0, hand_coordinates.y - .9) * .68
    posed_hand = target_wrist + target_basis @ hand_coordinates
    posed_hand.z -= .18 * max(0, hand_coordinates.y - 1.8) ** 2
    hand_weight = smooth(.305, .365, abs(rest_point.x)) * (1 - smooth(1.055, 1.14, rest_point.z))
    point[:] = point.lerp(posed_hand, hand_weight)
    face_zone = max(0, 1 - (point.x / 2.4) ** 2 - ((point.z - 31.2) / 3.4) ** 2)
    face_zone = smooth(0, .15, face_zone) * (1 - smooth(-3.2, -1.5, point.y))
    plane = -4.58 + .075 * point.x ** 2 + .038 * (point.z - 31.4) ** 2
    plane += .10 * math.exp(-((abs(point.x) - .8) / .48) ** 2 - ((point.z - 32.1) / .38) ** 2)
    if args.sculpt_r2:
        face_zone=max(0,1-(point.x/3.1)**2-((point.z-31)/4.25)**2)
        face_zone=smooth(0,.15,face_zone)*(1-smooth(-.8,.5,point.y))
        plane=worn_plane(point)
        point.z-=.25*smooth(.0,1.8,point.x)*smooth(32.4,34.6,point.z)
    point.y = point.y * (1 - .99 * face_zone) + plane * .99 * face_zone

# Границы глаз и рта замыкаются перед эрозионным ремешем.
bm = bmesh.new()
bm.from_mesh(body.data)
edges = [edge for edge in bm.edges if edge.is_boundary]
if edges:
    bmesh.ops.holes_fill(bm, edges=edges, sides=0)
bm.to_mesh(body.data)
bm.free()
face_group = body.vertex_groups.new(name="Eroded_face")
face_weights = {}
for vertex in body.data.vertices:
    point = vertex.co
    weight = smooth(28.3, 30.7, point.z) * (1 - smooth(33.9, 35, point.z))
    weight *= 1 - smooth(1.7, 2.8, abs(point.x))
    weight *= 1 - smooth(-3.3, -1.2, point.y)
    if weight > .01:
        face_weights.setdefault(round(weight * 24), []).append(vertex.index)
for level, indices in face_weights.items():
    face_group.add(indices, level / 24, "REPLACE")
print("Группа эрозии готова", flush=True)
relax = body.modifiers.new("Эрозия черт лица", "SMOOTH")
relax.factor = .85
relax.iterations = 18
relax.vertex_group = face_group.name
apply_modifier(body, relax)
subdiv = body.modifiers.new("Объём поверхности", "SUBSURF")
subdiv.levels = subdiv.render_levels = 1
apply_modifier(body, subdiv)
print("Подразделение завершено", count(body), flush=True)

# Рельеф камня меняет силуэт на сантиметры, а не превращает фигуру в шум.
body.data.update()
erosion_normals = [vertex.normal.copy() for vertex in body.data.vertices]
for vertex, normal in zip(body.data.vertices, erosion_normals):
    point = vertex.co.copy()
    broad = noise.noise_vector(point * .32, noise_basis="PERLIN_ORIGINAL").x
    medium = noise.noise_vector(point * 1.05 + Vector((13.2, -8.1, 4.7))).y
    fine = noise.noise_vector(point * 3.4 + Vector((-1.4, 7.1, 9.3))).z
    seam = math.sin(point.z * .83 + point.x * .21 + .38 * math.sin(point.y * .61))
    fracture = -max(0, .13 - abs(seam)) * .56
    face = smooth(28, 31, point.z)
    relief = .085 * broad + .027 * medium + .008 * fine + fracture
    relief *= 1 - .28 * face
    front = smooth(27.5, 30.0, point.z) * (1 - smooth(-3.2, -1.6, point.y))
    diagonal = point.x + .32 * (point.z - 31) + .09 * math.sin(point.z * 1.8)
    cross_bed = point.z - 30.1 + .21 * point.x + .07 * math.sin(point.x * 2.2)
    fractures = .06 * math.exp(-((diagonal - .65) / .38) ** 2)
    relief -= front * fractures
    if args.sculpt_r2:
        distal = smooth(-11.5, -13.1, point.y) * smooth(10.5, 12, point.z) * (1-smooth(17,18,point.z))
        relief += .035 * distal
    vertex.co += normal * relief
body.data.update()

# Проверенный скан даёт массу основания и обломанную геологию за спиной.
print("Эрозионная геометрия завершена", flush=True)
bpy.ops.import_scene.gltf(filepath=str(args.boulder))
rock_source = next(obj for obj in bpy.context.selected_objects if obj.type == "MESH")
rock_source.name = "Boulder_source"
rock_geometry = rock_source.data
parts = [body]
# Монолитный передний объём поглощает полости глаз и рта донора.
# Повторное сплющивание лицевых петель оставляло горизонтальную щель.
if args.polish:
    bm=bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>27 and abs(v.co.x)<3.7],context="VERTS")
    boundary=[edge for edge in bm.edges if edge.is_boundary]
    if boundary:
        bmesh.ops.holes_fill(bm,edges=boundary,sides=0)
    bm.to_mesh(body.data)
    bm.free()
bpy.ops.mesh.primitive_uv_sphere_add(segments=80, ring_count=56, location=((0,-2.4,31.0) if args.sculpt_r2 else (0, -2.2 if args.polish else -2.8, 31.5 if args.polish else 31.25)))
face_mass = bpy.context.object
face_mass.name = "Eroded_monolithic_face"
face_mass.scale = (2.35,2.1,3.8) if args.sculpt_r2 else ((2.3, 2.4, 3.5) if args.polish else (2.2, 2.4, 3.45))
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
face_normals=[v.normal.copy() for v in face_mass.data.vertices]
for vertex, face_normal in zip(face_mass.data.vertices,face_normals):
    point = vertex.co.copy() + face_mass.location
    field = noise.noise_vector(point * .9 + Vector((1.2, 5.3, -8.1))).x
    if args.sculpt_r2:
        x,z=point.x,point.z
        front_weight=1-smooth(-.9,-.15,vertex.co.y)
        plane=-4.52+.09*x+.035*(z-31)
        left=smooth(.3,1.65,-x)
        plane=plane*(1-left)+(-4.42+.40*(-x-.3)+.045*(z-31))*left
        right=smooth(.5,1.8,x)
        plane=plane*(1-right)+(-4.55+.48*(x-.5)-.085*(z-30.5))*right
        forehead=smooth(31.8,34.2,z)
        plane=plane*(1-.65*forehead)+(-4.4+.14*(z-31.8)+.10*x)*.65*forehead
        chin=1-smooth(27.5,29.3,z)
        plane=plane*(1-chin)+(-4.3+.38*(29.3-z)+.12*x)*chin
        plane+=.17*math.exp(-((x+.85)/.72)**2-((z-31.15)/1.2)**2)
        plane-=.10*math.exp(-((x-.22)/.6)**2-((z-30.8)/1.35)**2)
        vertex.co.y=vertex.co.y*(1-front_weight)+(plane-face_mass.location.y)*front_weight
        vertex.co.z-=.32*smooth(.0,1.8,x)*smooth(32.4,34.6,z)
        irregular=noise.noise_vector(point*.72+Vector((7.1,2.1,9.3))).y
        vertex.co+=face_normal*(.12*irregular+.025*field)
    elif args.polish:
        x,z=vertex.co.x/2.3,vertex.co.z/3.5
        front=1-smooth(-1.6,-.6,vertex.co.y)
        plane=-2.15+.12*x+.14*z+.25*(x*x+z*z)
        vertex.co.y=vertex.co.y*(1-front)+plane*front
        vertex.co.x+=.10*z*z-.10*z
        irregular=noise.noise_vector(point*.68+Vector((7.1,2.1,9.3))).y
        vertex.co+=face_normal*(.18*irregular+.035*field)
    else:
        vertex.co += face_normal * (.045 * field)
if args.sculpt_r2:
    # Форма высекается в родной голове B, новая овальная оболочка не добавляется.
    bpy.data.objects.remove(face_mass,do_unlink=True)
else:
    parts.append(face_mass)
if args.polish:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=28,location=(0,-.8,27.3))
    neck=bpy.context.object
    neck.name="Fused_eroded_neck"
    neck.scale=(1.65,1.9,2.2)
    parts.append(neck)
placements = [
    ((0, -7, -4), (14, 9.5, 10), (.1, .15, -.1)),
    ((0, 2.5, 5.8), (10.4, 8.3, 6.0), (.1, .2, -.22)),
    ((-6.3, 3.5, 12.5), (7.4, 7.1, 8.5), (.35, -.2, .26)),
    ((5.5, 4.2, 14.4), (7.1, 6.3, 8.0), (-.18, .24, -.25)),
    ((0, -4.5, 10.1), (6.2, 4.0, 5.6), (.28, -.1, .34)),
    ((-6.2, -7.5, 3.0), (5.0, 4.3, 3.4), (.2, .15, -.4)),
]
for index, (location, scale, rotation) in enumerate(placements):
    rock = bpy.data.objects.new(f"Fused_rock_{index}", rock_geometry.copy())
    scene.collection.objects.link(rock)
    rock.location = location
    rock.scale = scale
    rock.rotation_euler = rotation
    parts.append(rock)
bpy.data.objects.remove(rock_source, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
activate(body)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
body.data.remesh_voxel_size = .105
body.data.use_remesh_preserve_volume = True
print("Ремеш", bounds(body), count(body), flush=True)
bpy.ops.object.voxel_remesh()
print("Ремеш завершён", count(body), flush=True)
bpy.ops.object.shade_smooth()
body.name = "Guardian_high"

# Высота привязана к заданным 35 м после объединения с геологией.
box = bounds(body)
min_z, max_z = 0, box["max"][2]
vertical_scale = 35 / (max_z - min_z)
for vertex in body.data.vertices:
    vertex.co.z = (vertex.co.z - min_z) * vertical_scale
body.data.validate(verbose=True, clean_customdata=False)
body.data.update()
high_report = count(body)

stone = material("Guardian wet mineral stone", (.15, .18, .17))
nodes = stone.node_tree.nodes
links = stone.node_tree.links
shader = nodes["Principled BSDF"]
coords = nodes.new("ShaderNodeTexCoord")
mapping = nodes.new("ShaderNodeVectorMath")
mapping.operation = "SCALE"
mapping.inputs["Scale"].default_value = .18
links.new(coords.outputs["Object"], mapping.inputs[0])
diffuse = nodes.new("ShaderNodeTexImage")
diffuse.image = bpy.data.images.load(str(args.stone / "rock_surface_Diffuse_2k.jpg"))
diffuse.projection = "BOX"
diffuse.projection_blend = .28
links.new(mapping.outputs[0], diffuse.inputs["Vector"])
saturation = nodes.new("ShaderNodeHueSaturation")
saturation.inputs["Saturation"].default_value = .22
saturation.inputs["Value"].default_value = .64
links.new(diffuse.outputs["Color"], saturation.inputs["Color"])
mineral_noise = nodes.new("ShaderNodeTexNoise")
mineral_noise.inputs["Scale"].default_value = .62
mineral_noise.inputs["Detail"].default_value = 3
links.new(coords.outputs["Object"], mineral_noise.inputs["Vector"])
mineral_color = nodes.new("ShaderNodeValToRGB")
mineral_color.color_ramp.elements[0].position = .22
mineral_color.color_ramp.elements[0].color = (.48, .55, .52, 1)
mineral_color.color_ramp.elements[1].position = .79
mineral_color.color_ramp.elements[1].color = (1.05, 1.07, 1.02, 1)
links.new(mineral_noise.outputs["Fac"], mineral_color.inputs["Fac"])
mineral_mix = nodes.new("ShaderNodeMixRGB")
mineral_mix.blend_type = "MULTIPLY"
mineral_mix.inputs[0].default_value = 1
links.new(saturation.outputs["Color"], mineral_mix.inputs[1])
links.new(mineral_color.outputs["Color"], mineral_mix.inputs[2])
links.new(mineral_mix.outputs["Color"], shader.inputs["Base Color"])
rough = nodes.new("ShaderNodeTexImage")
rough.image = bpy.data.images.load(str(args.stone / "rock_surface_Rough_2k.jpg"))
rough.image.colorspace_settings.name = "Non-Color"
rough.projection = "BOX"
rough.projection_blend = .28
links.new(mapping.outputs[0], rough.inputs["Vector"])
ramp = nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = .12
ramp.color_ramp.elements[0].color = (.38, .38, .38, 1)
ramp.color_ramp.elements[1].position = .88
ramp.color_ramp.elements[1].color = (.83, .83, .83, 1)
links.new(rough.outputs["Color"], ramp.inputs["Fac"])
links.new(ramp.outputs["Color"], shader.inputs["Roughness"])
bump = nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = .26
bump.inputs["Distance"].default_value = .085
links.new(rough.outputs["Color"], bump.inputs["Height"])
links.new(bump.outputs["Normal"], shader.inputs["Normal"])
shader.inputs["Specular IOR Level"].default_value = .35
body.data.materials.clear()
body.data.materials.append(stone)

low = body.copy()
low.data = body.data.copy()
scene.collection.objects.link(low)
low.name = "Guardian_LOD0"
target = 185000
ratio = min(1, target / max(high_report["triangles"], 1))
decimate = low.modifiers.new("Контролируемая редукция", "DECIMATE")
decimate.ratio = ratio
decimate.use_collapse_triangulate = True
apply_modifier(low, decimate)
low.data.validate(verbose=True, clean_customdata=False)
low.data.update()
if args.sculpt_r2:
    runpy.run_path(str(Path(__file__).with_name('geometry-normal.py')))['align_geometry_normals'](low.data)
print("Редукция завершена", count(low), flush=True)
activate(low)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(65), island_margin=.008)
bpy.ops.object.mode_set(mode="OBJECT")
low_material = stone.copy() if args.sculpt_r2 else material("Guardian baked wet stone", (.15, .18, .17))
low_material.name="Guardian baked wet stone"
low.data.materials.clear()
low.data.materials.append(low_material)
baked = {}
normal_field_report=None
for slot in ("basecolor", "normal", "roughness"):
    image = bpy.data.images.new(f"guardian-{slot}", width=args.texture_size, height=args.texture_size, alpha=False)
    fill = {"basecolor": ((.085,.10,.09,1) if args.polish else (.19, .22, .21, 1)), "normal": (.5, .5, 1, 1), "roughness": (.65, .65, .65, 1)}
    image.generated_color = fill[slot]
    if slot != "basecolor":
        image.colorspace_settings.name = "Non-Color"
    texture = low_material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    low_material.node_tree.nodes.active = texture
    texture.select = True
    baked[slot] = (image, texture)
    if not args.skip_bake:
        bpy.ops.object.select_all(action="DESELECT")
        body.select_set(not args.sculpt_r2)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        scene.render.bake.use_selected_to_active = not args.sculpt_r2
        scene.render.bake.use_clear = False
        scene.render.bake.cage_extrusion = .35
        scene.render.bake.max_ray_distance = .7
        scene.render.bake.margin = 16
        scene.render.bake.use_pass_direct = False
        scene.render.bake.use_pass_indirect = False
        scene.render.bake.use_pass_color = True
        print("Запекаем", slot, flush=True)
        if slot == "basecolor":
            bpy.ops.object.bake(type="DIFFUSE")
        elif slot == "normal":
            bpy.ops.object.bake(type="NORMAL")
        else:
            bpy.ops.object.bake(type="ROUGHNESS")
    if args.sculpt_r2 and slot=="normal" and not args.skip_bake:
        normal_field_report=runpy.run_path(str(Path(__file__).with_name('normal-field.py')))['align_normal_field'](image)
    image.filepath_raw = str(args.output / f"guardian-{slot}.png")
    image.file_format = "PNG"
    image.save()
    image.pack()
low_shader = low_material.node_tree.nodes["Principled BSDF"]
low_links = low_material.node_tree.links
low_links.new(baked["basecolor"][1].outputs["Color"], low_shader.inputs["Base Color"])
low_links.new(baked["roughness"][1].outputs["Color"], low_shader.inputs["Roughness"])
normal_map = low_material.node_tree.nodes.new("ShaderNodeNormalMap")
low_links.new(baked["normal"][1].outputs["Color"], normal_map.inputs["Color"])
low_links.new(normal_map.outputs["Normal"], low_shader.inputs["Normal"])

markers = {}
for name, location in [
    ("ANCHOR_base", (0, 0, 0)),
    ("ANCHOR_hand", (3, -15, 14)),
    ("ANCHOR_face", (0, -4, 31)),
]:
    marker = bpy.data.objects.new(name, None)
    scene.collection.objects.link(marker)
    marker.location = location
    markers[name] = marker

body.hide_render = True
body.hide_viewport = True
before.hide_render = True
lods = []
for level, ratio in [(0, 1), (1, .48), (2, .18)]:
    obj = low if level == 0 else low.copy()
    if level:
        obj.data = low.data.copy()
        scene.collection.objects.link(obj)
        obj.name = f"Guardian_LOD{level}"
        reducer = obj.modifiers.new("Дальний силуэт", "DECIMATE")
        reducer.ratio = ratio
        reducer.use_collapse_triangulate = True
        apply_modifier(obj, reducer)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    for marker in markers.values():
        marker.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.validate(verbose=True, clean_customdata=False)
    obj.data.update()
    if args.sculpt_r2 and level:
        runpy.run_path(str(Path(__file__).with_name('geometry-normal.py')))['align_geometry_normals'](obj.data)
    path = args.output / f"guardian-lod{level}-plain.glb"
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_yup=True, export_tangents=True)
    lods.append({"level": level, **count(obj), "bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "bounds": bounds(obj)})
    if level:
        obj.hide_render = True
        obj.hide_viewport = True

# Перед сохранением остаётся редактируемый высокий скульпт и UV низкой сетки.
low.hide_render = False
low.hide_viewport = False
bpy.ops.wm.save_as_mainfile(filepath=str(args.output / "guardian-editable.blend"))
report = {
    "polish":args.polish,
    "sculptR2":args.sculpt_r2,
    "bakeMethod":"Микрорельеф и материал на самой LOD0 без пересечения проекционных лучей" if args.sculpt_r2 else "Selected-to-active high-to-low",
    "normalField":normal_field_report,
    "source": str(args.source), "sourceSha256": hashlib.sha256(args.source.read_bytes()).hexdigest(),
    "high": high_report, "lods": lods, "heightMeters": 35, "baseMeaning": "Отметка стопы, геологическая подошва ниже origin", "blender": bpy.app.version_string,
    "blenderAxes": "Z вверх, лицо к -Y", "gltfAxes": "Y вверх, лицо к +Z",
    "runtimePosition": [48, -239, -106], "anchorsBlender": {name: list(marker.location) for name, marker in markers.items()},
    "textures": {"size": args.texture_size, "maps": ["basecolor", "normal", "roughness"]},
    "notes": ["Статическая фигура и сросшаяся геология объединены ремешем.", "Фактические расстояния от anchors до поверхности проверяются отдельно."]
}
(args.output / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(report, ensure_ascii=False))
