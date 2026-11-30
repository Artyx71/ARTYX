"""Студийная проверка материалов и контакта корпуса с действующим профилем дна."""
import argparse
import json
import sys
from pathlib import Path
import bpy
from mathutils import Euler, Matrix, Vector

parser = argparse.ArgumentParser()
parser.add_argument("--model", type=Path, required=True)
parser.add_argument("--terrain", type=Path, required=True)
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--samples", type=int, default=24)
parser.add_argument("--width", type=int, default=1000)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
args.output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.model.resolve()))
scene = bpy.context.scene


def xyz(point):
    # Игровая система Y вверх переходит в Z вверх.
    return Vector((point[0], -point[2], point[1]))


axis = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
pose = Matrix.Translation(Vector((0, -49, -6))) @ Euler((.16, 0, -.1), "ZYX").to_matrix().to_4x4()
ship_roots = [o for o in scene.objects if o.parent is None]
ship_meshes = [o for o in scene.objects if o.type == "MESH"]
ship_frame = bpy.data.objects.new("Положение судна", None)
scene.collection.objects.link(ship_frame)
ship_frame.matrix_world = axis @ pose @ axis.inverted()
for item in ship_roots:
    local = item.matrix_world.copy()
    item.parent = ship_frame
    item.matrix_world = ship_frame.matrix_world @ local
bpy.context.view_layer.update()

terrain = json.loads(args.terrain.read_text())
width, depth, step = (terrain[k] for k in ("width", "depth", "step"))
x0, z0 = terrain["x0"], terrain["z0"]
vertices = [xyz((x0 + x * step, terrain["heights"][z][x], z0 + z * step))
            for z in range(depth) for x in range(width)]
faces = [(i, i+width, i+width+1, i+1) for z in range(depth-1) for x in range(width-1)
         for i in [z*width+x]]
mesh = bpy.data.meshes.new("Действующий профиль дна")
mesh.from_pydata(vertices, [], faces)
mesh.update()
ground = bpy.data.objects.new(mesh.name, mesh)
scene.collection.objects.link(ground)
for polygon in mesh.polygons:
    polygon.use_smooth = True


def wire(tree, source, destination):
    if isinstance(source, bpy.types.NodeSocket):
        tree.links.new(source, destination)
    else:
        destination.default_value = source


def math_node(tree, operation, a, b=0):
    node = tree.nodes.new("ShaderNodeMath")
    node.operation = operation
    wire(tree, a, node.inputs[0])
    wire(tree, b, node.inputs[1])
    return node.outputs[0]


def mask_range(tree, source, low, high):
    item = tree.nodes.new("ShaderNodeMapRange")
    item.interpolation_type = "SMOOTHERSTEP"
    wire(tree, source, item.inputs["Value"])
    item.inputs["From Min"].default_value = low
    item.inputs["From Max"].default_value = high
    return item.outputs["Result"]


def noise(tree, vector, scale, detail, anisotropy=None):
    if anisotropy:
        stretch = tree.nodes.new("ShaderNodeVectorMath")
        stretch.operation = "MULTIPLY"
        wire(tree, vector, stretch.inputs[0])
        stretch.inputs[1].default_value = anisotropy
        vector = stretch.outputs["Vector"]
    item = tree.nodes.new("ShaderNodeTexNoise")
    wire(tree, vector, item.inputs["Vector"])
    item.inputs["Scale"].default_value = scale
    item.inputs["Detail"].default_value = detail
    return item.outputs["Fac"]


def previous(socket):
    return socket.links[0].from_socket if socket.is_linked else socket.default_value


def mix(tree, mask, a, b):
    item = tree.nodes.new("ShaderNodeMixRGB")
    for source, destination in zip((mask, a, b), item.inputs):
        wire(tree, source, destination)
    return item.outputs["Color"]


def lerp(tree, mask, a, b):
    return math_node(tree, "ADD",
        math_node(tree, "MULTIPLY", a, math_node(tree, "SUBTRACT", 1, mask)),
        math_node(tree, "MULTIPLY", b, mask))


def weathering(material):
    result = material.copy()
    result.name = material.name + " · морские отложения"
    tree = result.node_tree
    pbr = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    frame = tree.nodes.new("NodeFrame")
    frame.label = "Сток, узлы сварки и слои отложений"
    original_nodes = set(tree.nodes)
    coord = tree.nodes.new("ShaderNodeTexCoord")
    coord.object = ship_frame
    local = coord.outputs["Object"]
    axes = tree.nodes.new("ShaderNodeSeparateXYZ")
    wire(tree, local, axes.inputs["Vector"])
    longitudinal = axes.outputs["X"]
    elevation = axes.outputs["Z"]
    broad = noise(tree, local, 1, 4, (.63, 1.5, 1.9))
    runoff = noise(tree, local, 1, 3, (5.3, 5.3, .38))
    grain = noise(tree, local, 21, 2)
    oxide = mask_range(tree, lerp(tree, .28, broad, runoff), .43, .72)
    drain = math_node(tree, "SUBTRACT", 1, mask_range(tree, elevation, -.95, .3))

    # Период и начало продольных швов взяты из генератора листов наружного борта.
    plate = math_node(tree, "MULTIPLY", math_node(tree, "ADD", longitudinal, 12.6), 34/24.3)
    nearest = math_node(tree, "ABSOLUTE",
        math_node(tree, "SUBTRACT", math_node(tree, "FRACT", math_node(tree, "ADD", plate, .5)), .5))
    seam = math_node(tree, "SUBTRACT", 1, mask_range(tree, nearest, .012, .09))
    seam = math_node(tree, "MULTIPLY", seam, drain)
    oxide = math_node(tree, "MINIMUM", .94, math_node(tree, "ADD",
        math_node(tree, "MULTIPLY", oxide, lerp(tree, drain, .63, .96)),
        math_node(tree, "MULTIPLY", seam, lerp(tree, runoff, .12, .62))))
    substrate = mix(tree, grain, (.029, .017, .011, 1), (.19, .109, .062, 1))
    sediment = math_node(tree, "MULTIPLY", drain, mask_range(tree, broad, .58, .79))
    substrate = mix(tree, sediment, substrate, (.085, .093, .076, 1))
    wire(tree, mix(tree, oxide, previous(pbr.inputs["Base Color"]), substrate), pbr.inputs["Base Color"])
    wire(tree, lerp(tree, oxide, previous(pbr.inputs["Roughness"]), lerp(tree, grain, .69, .96)),
         pbr.inputs["Roughness"])
    wire(tree, lerp(tree, oxide, previous(pbr.inputs["Metallic"]), .06), pbr.inputs["Metallic"])
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .27
    bump.inputs["Distance"].default_value = .018
    wire(tree, math_node(tree, "MULTIPLY", grain, oxide), bump.inputs["Height"])
    if pbr.inputs["Normal"].is_linked:
        wire(tree, previous(pbr.inputs["Normal"]), bump.inputs["Normal"])
    wire(tree, bump.outputs["Normal"], pbr.inputs["Normal"])
    for index, node in enumerate(n for n in tree.nodes if n not in original_nodes):
        node.parent = frame
        node.location = (200*(index//8), -132*(index%8))
    return result


bottom = bpy.data.materials.new("Полярный грунт")
bottom.use_nodes = True
tree = bottom.node_tree
pbr = tree.nodes.get("Principled BSDF")
position = tree.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
stones = noise(tree, position, .85, 5)
wire(tree, mix(tree, stones, (.045, .05, .052, 1), (.13, .125, .108, 1)), pbr.inputs["Base Color"])
pbr.inputs["Roughness"].default_value = .95
bump = tree.nodes.new("ShaderNodeBump")
bump.inputs["Distance"].default_value = .27
bump.inputs["Strength"].default_value = .65
wire(tree, stones, bump.inputs["Height"])
wire(tree, bump.outputs["Normal"], pbr.inputs["Normal"])
ground.data.materials.append(bottom)

changed = {}
slots = []
names = {"Hull", "Marine paint", "Plate", "Red lead", "Edges", "Chequer deck"}
for item in ship_meshes:
    for slot in item.material_slots:
        material = slot.material
        if material and material.use_nodes and material.name in names:
            if material not in changed:
                changed[material] = weathering(material)
            slots.append((slot, material, changed[material]))
assert slots, "Материалы корпуса отсутствуют в исходном GLB"


def light(name, location, aim, power, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    item = bpy.data.objects.new(name, data)
    scene.collection.objects.link(item)
    item.location = xyz(location)
    item.rotation_euler = (xyz(aim)-item.location).to_track_quat("-Z", "Y").to_euler()
    return data


scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = args.samples
scene.cycles.use_denoising = False
scene.render.use_compositing = False
scene.render.use_sequencer = False
scene.render.threads_mode = "FIXED"
scene.render.threads = 3
scene.render.resolution_x = args.width
scene.render.resolution_y = round(args.width*9/16)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "None"
scene.world = bpy.data.worlds.new("Нейтральная студия")
scene.world.use_nodes = True
background = scene.world.node_tree.nodes.get("Background")
background.inputs["Color"].default_value = (.24, .24, .24, 1)
background.inputs["Strength"].default_value = .51
key = light("Студийный ключ", (-9, -32, 7), (-3, -48, -6), 29000, 16)
fill = light("Рассеянный контур", (11, -36, -17), (0, -47, -6), 13000, 13)
camera = bpy.data.objects.new("Камера студии", bpy.data.cameras.new("Камера студии"))
scene.collection.objects.link(camera)
camera.data.clip_start = .045
camera.data.clip_end = 200
scene.camera = camera


def shoot(name, eye, target, lens):
    camera.location = xyz(eye)
    camera.rotation_euler = (xyz(target)-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = lens
    scene.render.filepath = str((args.output / f"{name}.png").resolve())
    bpy.ops.render.render(write_still=True)
    return {"eye": eye, "target": target, "lensMm": lens}


scene.frame_set(1)
shots = {}
same_eye, same_target = (-14, -44.8, 17), (-4.2, -48.2, -6)
shots["material-before"] = shoot("material-before", same_eye, same_target, 44)
for slot, before, after in slots:
    slot.material = after
shots["material-after"] = shoot("material-after", same_eye, same_target, 44)
key.color = (.72, .82, 1)
key.energy = 24600
fill.color = (.48, .65, .85)
fill.energy = 16500
background.inputs["Strength"].default_value = .23
lamp = bpy.data.lights.new("Практический свет у рубки", "POINT")
lamp.energy = 310
lamp.shadow_soft_size = .28
lamp.color = (1, .49, .16)
practical = bpy.data.objects.new(lamp.name, lamp)
practical.location = ship_frame.matrix_world @ xyz((.88, 2.1, 3.45))
scene.collection.objects.link(practical)
shots["near-keel-reveal"] = shoot("near-keel-reveal", (-18.1,-49.0,10.7), (-3.6,-48.1,-6.7), 35)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str((args.output/"wreck-studio.blend").resolve()))
manifest = {"blender": bpy.app.version_string, "meshObjects": len(ship_meshes), "materialSlots": len(slots),
            "weatheredMaterials": sorted(mat.name for mat in changed), "terrainVertices": len(vertices),
            "samples": args.samples, "viewport": [scene.render.resolution_x, scene.render.resolution_y], "shots": shots}
(args.output/"manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n")
