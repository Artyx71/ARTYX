"""Сажает фрагменты Mountainside на поверхность замороженного разлома."""
import argparse
import heapq
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=Path("review/CR-03/rift-v3"))
parser.add_argument("--source", type=Path, default=Path("review/CR-03/sourcing/environment/mountainside/mountainside_1k.blend"))
parser.add_argument("--samples", type=int, default=24)
opts = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
out = opts.output.resolve()
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out/"baseline-plain.glb"))
old = [o for o in bpy.context.scene.objects if o.type=="MESH"]
world_points, world_faces = [], []
for obj in old:
    obj.data.calc_loop_triangles()
    offset = len(world_points)
    world_faces.extend(tuple(offset+i for i in tri.vertices) for tri in obj.data.loop_triangles)
    world_points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
terrain = BVHTree.FromPolygons(world_points, world_faces, all_triangles=True)
del world_points, world_faces

source = opts.source.resolve()
with bpy.data.libraries.load(str(source), link=False) as (available, loaded):
    assert "mountainside_LOD0" in available.objects
    loaded.objects = ["mountainside_LOD0"]
original = loaded.objects[0]
assert original and original.data.uv_layers

material = bpy.data.materials.new("Приглушённый морской базальт")
material.use_nodes = True
nodes = material.node_tree.nodes
links = material.node_tree.links
principled = nodes.get("Principled BSDF")

for path, space, socket in [
    (out/"marine-basalt.png", "sRGB", "Base Color"),
    (source.parent/"textures/mountainside_rough_1k.exr", "Non-Color", "Roughness"),
    (source.parent/"textures/mountainside_nor_gl_1k.exr", "Non-Color", "Normal"),
]:
    img = bpy.data.images.load(str(path))
    img.colorspace_settings.name = space
    img.pack()
    node = nodes.new("ShaderNodeTexImage")
    node.image = img
    signal = node.outputs["Color"]
    if socket=="Normal":
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value=.88
        links.new(signal, normal.inputs["Color"])
        signal=normal.outputs["Normal"]
    links.new(signal, principled.inputs[socket])

# Прямоугольники xz взяты из трёх областей исходного скана.
# Проекции в метрах ARTYX относятся к нижней, средней и правой стенкам.
placements = [
    ("RiftScan West Ledge", -1, (-4.6, -.35, 2.7, 7.8), (-9.9, -1.4, -125.2, -117.2), (40.5, 44.0)),
    ("RiftScan West Scarp", -1, (.12, 4.7, 4.5, 9.1), (-17.8, -10.2, -115.6, -105.1), (34.7, 40.1)),
    ("RiftScan East Fracture", 1, (-1.65, 3.5, .8, 4.8), (-17.6, -12.4, -123.0, -106.0), (54.4, 57.6)),
]


def ramp(t):
    t = min(1,max(0,t))
    return t*t*(3-2*t)


def patch(spec):
    label, side, (a,b,c,d), (near,far,low,high), (min_x,max_x) = spec
    sliced = bmesh.new()
    sliced.from_mesh(original.data)
    outside = [v for v in sliced.verts if not (a<v.co.x<b and c<v.co.z<d)]
    bmesh.ops.delete(sliced, geom=outside, context="VERTS")
    projected_x = sliced.verts.layers.float.new("Прикрепление к массиву")
    source_xyz = np.array([tuple(v.co) for v in sliced.verts])
    assert len(source_xyz)>2500, label
    x,y,z = source_xyz.T
    linear = np.linalg.lstsq(np.column_stack([x,z,np.ones(len(x))]),y,rcond=None)[0]
    delta = y-(x*linear[0]+z*linear[1]+linear[2])
    scale = max(.1,float(np.percentile(np.abs(delta),85)))
    failed = []
    offsets = []
    for vertex in sliced.verts:
        x,y,z = vertex.co
        u,v = (x-a)/(b-a), (z-c)/(d-c)
        world_z = near+(far-near)*u
        world_y = low+(high-low)*v
        point, normal, _, _ = terrain.ray_cast(Vector((46.5,-world_z,world_y)), Vector((side,0,0)),28)
        if point is None or not (min_x<point.x<max_x) or abs(normal.x)<.36:
            failed.append(vertex)
            continue
        projected = (x*linear[0]+z*linear[1]+linear[2])-y
        edge = ramp(min(u, 1-u, v, 1-v)/.14)
        # Порода в центре выступает на дециметры. На границе шов утоплен.
        depth = edge*(.19+.31*math.tanh(projected/scale)) - (1-edge)*.14
        vertex[projected_x] = point.x
        vertex.co = (point.x - side*depth, -world_z, world_y)
        offsets.append(depth)
    bmesh.ops.delete(sliced, geom=failed, context="VERTS")
    stretched = [f for f in sliced.faces if max(v.co.x for v in f.verts)-min(v.co.x for v in f.verts) > 1.15]
    bmesh.ops.delete(sliced, geom=stretched, context="FACES")
    loose = [v for v in sliced.verts if not v.link_faces]
    bmesh.ops.delete(sliced, geom=loose, context="VERTS")
    sliced.verts.index_update()
    sliced.verts.ensure_lookup_table()
    # Притапливаем все края, включая края внутренних отсечений по стене.
    perimeter = {v.index for edge in sliced.edges if edge.is_boundary for v in edge.verts}
    border = [math.inf]*len(sliced.verts)
    wave = [(0, i) for i in perimeter]
    heapq.heapify(wave)
    for i in perimeter:
        border[i] = 0
    while wave:
        dist, i = heapq.heappop(wave)
        if dist != border[i] or dist >= .85:
            continue
        current = sliced.verts[i]
        for e in current.link_edges:
            peer = e.other_vert(current)
            length = math.hypot(peer.co.y-current.co.y, peer.co.z-current.co.z)
            if length+dist < border[peer.index]:
                border[peer.index] = dist+length
                heapq.heappush(wave,(dist+length,peer.index))
    for vertex in sliced.verts:
        distance = border[vertex.index]
        taper = ramp(distance/.85)
        foundation = vertex[projected_x]
        vertex.co.x = taper*vertex.co.x+(1-taper)*(foundation+side*.095)
    sliced.normal_update()
    facing = sum(face.normal.x * face.calc_area() for face in sliced.faces)
    if facing * side > 0:
        bmesh.ops.reverse_faces(sliced, faces=sliced.faces[:])
    mesh = bpy.data.meshes.new(label)
    sliced.to_mesh(mesh)
    sliced.free()
    obj = bpy.data.objects.new(label,mesh)
    bpy.context.collection.objects.link(obj)
    obj["source"]="Mountainside by Dario Barresi and Rico Cilliers, https://polyhaven.com/a/mountainside, CC0."
    mesh.materials.append(material)
    for poly in mesh.polygons:
        poly.use_smooth=True
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    modifier=obj.modifiers.new("Сокращение геометрии скана", "DECIMATE")
    modifier.ratio=.63
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    mesh=obj.data
    mesh.calc_loop_triangles()
    assert len(mesh.loop_triangles)>500, label
    assert len(mesh.uv_layers)>0,label
    return obj, {"name":label,"triangles":len(mesh.loop_triangles),"vertices":len(mesh.vertices),"maxProtrusionM":max(offsets),"rejectedVertices":len(failed),"boundsBlender":[list(v) for v in obj.bound_box]}


patches, stats = zip(*(patch(spec) for spec in placements))
bpy.data.objects.remove(original, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
for obj in patches:
    obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(out/"rift-detail-plain.glb"), export_format="GLB",
    use_selection=True, export_yup=True, export_animations=False, export_extras=True,
)
pcoords,pfaces=[],[]
for obj in patches:
    offset=len(pcoords)
    pfaces.extend(tuple(offset+i for i in t.vertices) for t in obj.data.loop_triangles)
    pcoords.extend(v.co.copy() for v in obj.data.vertices)
overlay=BVHTree.FromPolygons(pcoords,pfaces,all_triangles=True)
data=json.loads((out/"route-probes.json").read_text())
dists=[]
for probe in data["cameras"]:
    if probe["bridge"]:
        continue
    x,y,z=probe["point"]
    _,_,_,distance=overlay.find_nearest(Vector((x,-z,y)),100)
    dists.append((100 if distance is None else distance,probe["chapter"]))
clearance=min(dists)
assert clearance[0] > .75,clearance
report={"source":str(source),"parts":stats,"triangles":len(pfaces),"cameras":len(dists),"minimumCameraDistanceMetres":clearance[0],"nearestChapter":clearance[1]}
(out/"placement.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
print(json.dumps(report,ensure_ascii=False))
scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.device="CPU"
scene.cycles.samples=opts.samples
scene.cycles.use_denoising=False
scene.render.resolution_x=832
scene.render.resolution_y=480
scene.view_settings.view_transform="Standard"
scene.render.image_settings.file_format="PNG"
scene.world=bpy.data.worlds.new("Нейтральный фон")
scene.world.color=(.12,.12,.12)
camera=bpy.data.objects.new("Камера 115 м",bpy.data.cameras.new("Камера 115 м"))
bpy.context.collection.objects.link(camera)
camera.location=(46.5,-11,-114.8)
camera.rotation_euler=(Vector((46.1,16.2,-117.9))-camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.lens=36/(2*math.tan(math.radians(49/2)))*480/832
camera.data.clip_end=120
scene.camera=camera
for name, loc,power,size in [
    ("Свет воды", (45,-3,-103), 14500,11),
    ("Слабый задний свет", (46,26,-112), 7200,8),
]:
    node=bpy.data.lights.new(name,"AREA")
    node.energy=power
    node.size=size
    light=bpy.data.objects.new(name,node)
    bpy.context.collection.objects.link(light)
    light.location=loc
    light.rotation_euler=(Vector((46,11,-120))-light.location).to_track_quat("-Z","Y").to_euler()

# Для оценки стыков в студии обе породы получают один подводный цветовой отклик.
for candidate in {material, *(m for obj in old for m in obj.data.materials if m)}:
    tree = candidate.node_tree
    if not tree:
        continue
    for bsdf in [n for n in tree.nodes if n.type=="BSDF_PRINCIPLED"]:
        socket=bsdf.inputs["Base Color"]
        if not socket.is_linked:
            continue
        original=socket.links[0].from_socket
        grayscale=tree.nodes.new("ShaderNodeRGBToBW")
        tree.links.new(original,grayscale.inputs[0])
        tint=tree.nodes.new("ShaderNodeMixRGB")
        tint.blend_type="MULTIPLY"
        tint.inputs[0].default_value=1
        tint.inputs[2].default_value=(.33,.56,.59,1)
        tree.links.new(grayscale.outputs[0],tint.inputs[1])
        tree.links.new(tint.outputs[0],socket)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"rift-detail-v3-studio.blend"))
for name,visible in [("before",False),("after",True)]:
    for obj in patches:
        obj.hide_render=not visible
    scene.render.filepath=str(out/f"{name}.png")
    bpy.ops.render.render(write_still=True)
