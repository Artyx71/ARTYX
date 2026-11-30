"""Адаптирует мезоглею Aurelia, сохраняет пространственный контракт и мягкие ткани ARTYX."""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, required=True)
parser.add_argument("--donor", type=Path, required=True)
parser.add_argument("--out", type=Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
out = args.out.resolve()
out.mkdir(parents=True, exist_ok=True)
pulse_dir = Path(__file__).resolve().parents[2] / "models/fauna/medusa"
sys.path.insert(0, str(pulse_dir))
from pulse import pulse_scale, pulse_weights


def smooth(lo, hi, x):
    t = min(1., max(0., (x-lo)/(hi-lo)))
    return t*t*(3-2*t)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.donor.resolve()))
filaments = []
for obj in bpy.context.scene.objects:
    if obj.type != "MESH" or not obj.name.startswith("Fine hanging marginal tentacle"):
        continue
    verts = [obj.matrix_world @ vert.co for vert in obj.data.vertices]
    polys = [tuple(face.vertices) for face in obj.data.polygons]
    uv = obj.data.uv_layers.active.data
    uvs = [tuple(uv[i].uv) for f in obj.data.polygons for i in f.loop_indices]
    filaments.append((verts,polys,uvs))
assert len(filaments) == 128
bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
scene = bpy.context.scene
before = next(obj for obj in scene.objects if obj.get("variant")=="lod0")
for obj in list(scene.objects):
    if obj not in [before,*before.children_recursive]:
        bpy.data.objects.remove(obj,do_unlink=True)

after = before.copy()
after.name = "jellyfish"
after["variant"] = "cinematic-v3"
bpy.context.collection.objects.link(after)
before.name = "baseline"
refs = {before:after}
for part in before.children_recursive:
    node = part.copy()
    if part.type == "MESH":
        node.data = part.data.copy()
        if node.data.shape_keys:
            node.data.shape_keys.animation_data_clear()
    node.animation_data_clear()
    node.parent = refs[part.parent]
    node.name = part["part"]
    refs[part] = node
    bpy.context.collection.objects.link(node)
    node.hide_render = False
parts = {obj["part"]:obj for obj in after.children_recursive}
assert set(parts)=={"mesoglea","trailing_tissues","gelatinous_umbrella","radial_canals",
                    "reproductive_organs","oral_arms","marginal_tentacles"}


def region(angle):
    # Восемь краевых участков неодинаковы по высоте и радиусу.
    warped = angle+.084*math.sin(3*angle+.61)+.031*math.sin(5*angle+1.7)
    cap = math.cos(8*warped+.22)
    return .018*cap+.013*math.sin(3*angle+.34)-.011*math.cos(5*angle+1.21)


def tissue_point(co, inner=0.):
    x,y,z = co
    r = math.hypot(x,y)
    angle = math.atan2(y,x)
    crown = smooth(.035,.615,z)*(1-smooth(.72,.985,r))
    fringe = region(angle)*smooth(.53,.985,r)*(1-smooth(.24,.47,z))
    radial = 1 + (.018*math.cos(3*angle+.72)+.024*math.sin(2*angle-.45))*smooth(.24,.88,r)
    # Не увеличиваем максимальный физический радиус у самых широких лопастей.
    radial = min(radial,1.020820/max(r,1e-4))
    x += .029*crown*math.sin(4.4*r+z)
    y -= .018*crown
    thickness = -inner*.028*smooth(.61,.95,r)*(1-smooth(.03,.27,z))
    return x*radial, y*radial, z-.085*crown+fringe+thickness


def vertex_data(mesh):
    layer = mesh.color_attributes.get("Color")
    if layer is None:
        layer=mesh.color_attributes.new(name="Color",type="FLOAT_COLOR",domain="POINT")
    assert layer.domain == "POINT"
    return layer.data


def optical_material(obj, name, factor, roughness, ior):
    material = obj.data.materials[0].copy()
    material.name = name
    obj.data.materials[0] = material
    tree=material.node_tree
    pbr=next(node for node in tree.nodes if node.type=="BSDF_PRINCIPLED")
    color=next((node for node in tree.nodes if node.type=="VERTEX_COLOR"),None)
    if color is None:
        color=tree.nodes.new("ShaderNodeVertexColor")
        color.layer_name="Color"
    tree.links.new(color.outputs["Color"],pbr.inputs["Base Color"])
    alpha=tree.nodes.new("ShaderNodeMath")
    alpha.operation="MULTIPLY"
    alpha.inputs[1].default_value=factor
    tree.links.new(color.outputs["Alpha"],alpha.inputs[0])
    tree.links.new(alpha.outputs[0],pbr.inputs["Alpha"])
    pbr.inputs["Roughness"].default_value=roughness
    pbr.inputs["IOR"].default_value=ior
    material.diffuse_color=(1.,1.,1.,factor)
    return {"name":name,"opacity":factor,"roughness":roughness,"ior":ior}


materials={}
bell=parts["gelatinous_umbrella"]
colors=vertex_data(bell.data)
u = [0.]*len(bell.data.vertices)
uv=bell.data.uv_layers.active.data
for loop in bell.data.loops:
    u[loop.vertex_index]=uv[loop.index].uv[1]
for vert in bell.data.vertices:
    x,y,z=vert.co
    r=math.hypot(x,y)
    angle=math.atan2(y,x)
    edge=smooth(.60,.98,r)
    lip=edge*(1-smooth(.02,.19,z))
    inner=smooth(.56,.65,u[vert.index])
    cloudy=.5+.5*math.cos(5*angle+.63+9*r)
    opacity=.31+.46*lip+.10*edge+.062*cloudy*(.29+.71*lip)-.075*inner
    ledge=.34+.25*edge+.038*cloudy
    colors[vert.index].color=(ledge*.83,ledge*.99,ledge*1.09,opacity)
    vert.co=tissue_point(vert.co,inner)
bell.data.update()
materials[bell.name]=optical_material(bell,"Aurelia · мезоглея",.40,.29,1.34)

for name,opacity,roughness,tint in (
    ("radial_canals",.47,.32,(.40,.46,.43)),
    ("reproductive_organs",.68,.37,(.36,.27,.34)),
):
    obj=parts[name]
    color=vertex_data(obj.data)
    for v in obj.data.vertices:
        x,y,z=v.co
        r=math.hypot(x,y)
        a=math.atan2(y,x)
        v.co=tissue_point(v.co,.35)
        shade=.87+.10*(.5+.5*math.cos(11*a+.7+16*r))
        color[v.index].color=(*(value*shade for value in tint),.73+.19*shade)
    obj.data.update()
    materials[name]=optical_material(obj,"Aurelia · "+name,opacity,roughness,1.36)

oral=parts["oral_arms"]
oral_colors=vertex_data(oral.data)
for vert in oral.data.vertices:
    x,y,z=vert.co
    d=max(0,-z)
    twist=.62+.18*math.cos(18*x-13*y+9.7*z)
    color=oral_colors[vert.index].color
    hue=[max(.05,.50*color[i]+.50*v) for i,v in enumerate((.28,.36,.42))]
    oral_colors[vert.index].color=(*hue,twist-.14*smooth(.7,1.84,d))
materials[oral.name]=optical_material(oral,"Aurelia · складки ротовых лопастей",.72,.39,1.34)

# Контуры щупалец перенесены из реальной геометрии отдельно выпущенного CC0 ассета.
# Сращивание в одну сетку сохраняет один draw group для всей бахромы.
vertices, faces, uvs, pigment=[],[],[],[]
max_edge=0.
for i,(original,polys,original_uv) in enumerate(filaments):
    high=max(v.z for v in original)
    low=min(v.z for v in original)
    root=sum((v for v in original if v.z>=high-.001),Vector((0,0,0)))
    count=sum(v.z>=high-.001 for v in original)
    root/=count
    angle=math.atan2(root.y,root.x)
    r=math.hypot(root.x,root.y)
    length=(high-low)*8.13*(.66+.16*math.sin(4.0*i)+.23*math.cos(3*angle+.7))
    bend=.048+.035*math.sin(5*angle+2.)
    base=tissue_point((root.x*7.97,root.y*7.97,-.119),1.)
    offset=len(vertices)
    for p in original:
        t=(high-p.z)/(high-low)
        raise_x=(p.x-root.x)*7.56
        raise_y=(p.y-root.y)*7.56
        x=base[0]+raise_x+.051*t*t+.061*t*t*math.sin(3.4*t+i*.34)
        y=base[1]+raise_y+bend*t*t*math.sin(3.4*t+angle+i*.17)
        z=base[2]-length*t
        vertices.append((x,y,z))
        max_edge=max(max_edge,math.hypot(x,y))
        pigment.append((.322+.04*math.sin(t*5),.384+.05*math.sin(t*5),.432+.07*math.sin(t*5),
                        .81-.36*t*t))
    faces.extend([tuple(v+offset for v in face) for face in polys])
    uvs.extend(original_uv)
old=parts["marginal_tentacles"]
old_material=old.data.materials[0]
old_mesh=old.data
mesh=bpy.data.meshes.new("Aurelia · бахрома CC0")
mesh.from_pydata(vertices,[],faces)
mesh.update()
old.data=mesh
mesh.materials.append(old_material)
uv_layer=mesh.uv_layers.new(name="UV")
for loop, coord in zip(uv_layer.data,uvs):
    loop.uv=coord
color=vertex_data(mesh)
for entry,shade in zip(color,pigment):
    entry.color=shade
for f in mesh.polygons:
    f.use_smooth=True
bpy.data.meshes.remove(old_mesh)
old.shape_key_add(name="Basis",from_mix=False)
for name, phase in (("wave_cos",0),("wave_sin",math.pi/2)):
    key=old.shape_key_add(name=name,from_mix=False)
    key.slider_min=-1.
    for vert,target in zip(mesh.vertices,key.data):
        x,y,z=vert.co
        d=max(0,-z-.1)
        theta = .61*math.atan2(-y,x)-1.75*d+phase
        target.co=(x+d*(.135*math.cos(theta)+.037*math.sin(2.3*d+theta)),
                   y-.092*d*math.sin(theta+.85),z+.043*d*math.sin(theta))
materials[old.name]=optical_material(old,"Aurelia · краевая бахрома",.57,.37,1.34)

for obj in bpy.context.scene.objects:
    obj.select_set(False)
for obj in [after,*after.children_recursive]:
    obj.select_set(True)
bpy.context.view_layer.objects.active=after
bpy.ops.export_scene.gltf(filepath=str(out/"jelly-v3-source.glb"),export_format="GLB",
    use_selection=True,export_yup=True,export_attributes=True,export_vertex_color="NAME",
    export_vertex_color_name="Color",export_all_vertex_colors=False,export_normals=True,
    export_texcoords=True,export_morph=True,export_morph_normal=True,export_animations=False,export_extras=True)


def light(name,location,energy,size):
    data=bpy.data.lights.new(name,"AREA")
    data.energy,data.size=energy,size
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=location
    obj.rotation_euler=(Vector((0,0,-.35))-obj.location).to_track_quat("-Z","Y").to_euler()


world=bpy.data.worlds.new("Нейтральный серый фон")
world.use_nodes=True
world.node_tree.nodes["Background"].inputs["Color"].default_value=(.064,.064,.064,1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value=.70
scene.world=world
light("Мягкий верхний свет",(-3,-4,5),385,4)
light("Нижнее заполнение",(4,-2,1),165,3)
light("Свет кромки",(1,3,3),360,3)
camera=bpy.data.objects.new("Камера студии",bpy.data.cameras.new("Камера студии"))
bpy.context.collection.objects.link(camera)
scene.camera=camera
camera.data.type="ORTHO"
scene.render.engine="CYCLES"
scene.cycles.samples=14
scene.cycles.transparent_max_bounces=24
scene.cycles.use_denoising=False
scene.render.use_compositing=False
scene.view_settings.view_transform="Standard"
scene.render.resolution_x=560
scene.render.resolution_y=620
scene.render.resolution_percentage=100
scene.render.fps=24
views={
    "whole": ((3.2,-5,1.5),(0,0,-.58),3.35),
    "bell": ((2.6,-4,2.9),(0,0,.16),2.45),
}


def pose(root, phase):
    for obj in root.children_recursive:
        part=obj.get("part")
        if part in ["mesoglea","trailing_tissues"]:
            x,y,z=pulse_scale(part,phase)
            obj.scale=(x,z,y)
        elif part in ["oral_arms","marginal_tentacles"]:
            for name,value in zip(("wave_cos","wave_sin"),pulse_weights(part,phase)):
                obj.data.shape_keys.key_blocks[name].value=value


def hide(root, state):
    for obj in root.children_recursive:
        if obj.type=="MESH":
            obj.hide_render=state


records=[]
for label,root in [("before",before),("after",after)]:
    hide(before,root!=before)
    hide(after,root!=after)
    for phase, view in [(.90,"whole"),(.90,"bell"),(5.30,"whole")]:
        pose(root,phase)
        eye, target,zoom=views[view]
        camera.location=eye
        camera.rotation_euler=(Vector(target)-camera.location).to_track_quat("-Z","Y").to_euler()
        camera.data.ortho_scale=zoom
        filename=f"{label}-{view}-{phase:.2f}.png"
        scene.render.filepath=str(out/filename)
        bpy.ops.render.render(write_still=True)
        records.append({"variant":label,"phase":phase,"view":view,"file":filename})

hide(before,True)
hide(after,False)
seconds=math.tau/.9
for i in range(49):
    phase=i/48*math.tau
    frame=1+i/48*seconds*24
    pose(after,phase)
    for name in ("mesoglea","trailing_tissues"):
        parts[name].keyframe_insert(data_path="scale",frame=frame,group="pulse")
    for name in ("oral_arms","marginal_tentacles"):
        for key in parts[name].data.shape_keys.key_blocks[1:]:
            key.keyframe_insert(data_path="value",frame=frame,group="pulse")
scene.frame_start=1
scene.frame_end=round(seconds*24)+1
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"jelly-v3.blend"),compress=True)
report={
    "blender":bpy.app.version_string,
    "source":str(args.source),"sourceSha256":sha256(args.source.read_bytes()).hexdigest(),
    "donor":str(args.donor),"donorSha256":sha256(args.donor.read_bytes()).hexdigest(),
    "sourceFilaments":len(filaments),"maxFilamentRadialMetres":max_edge,
    "materials":materials,"frames":records,
    "parts":{o.name:{"triangles":sum(len(f.vertices)-2 for f in o.data.polygons),
                      "shapes":[k.name for k in o.data.shape_keys.key_blocks[1:]]
                           if o.data.shape_keys else []} for o in parts.values() if o.type=="MESH"},
}
(out/"adaptation.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
