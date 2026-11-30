"""Снимает оборот и фактические суставы из сохранённого Blender-исходника."""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index("--")+1])
scene = bpy.context.scene
bird = bpy.data.objects["Gull_Skin"]
rig = bpy.data.objects["Gull_Rig"]
camera = scene.camera
for track in rig.animation_data.nla_tracks:
    track.mute=track.name!="Gull_Glide"
scene.frame_set(1)
scene.render.resolution_x=540
scene.render.resolution_y=360
scene.cycles.samples=6
directory=out/"turntable"
directory.mkdir(exist_ok=True)

def shot(location, zoom, path):
    camera.location=location
    camera.rotation_euler=(Vector((-.03,0,.046))-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.ortho_scale=zoom
    scene.render.filepath=str(path.resolve())
    bpy.ops.render.render(write_still=True)

for i in range(24):
    angle=-1.95+math.tau*i/24
    shot((4*math.cos(angle),4*math.sin(angle),1.6),2.72,directory/f"{i:04}.png")

scene.render.resolution_x=940
scene.render.resolution_y=680
scene.cycles.samples=10
bird.hide_render=True
materials={}
for label,color in (("торс",(.37,.68,1.,1)),("плечо",(.98,.44,.14,1)),("локоть",(.25,.78,.48,1)),
                    ("кисть",(.84,.76,.24,1)),("лапы",(.63,.48,.87,1))):
    mat=bpy.data.materials.new(label)
    mat.use_nodes=True
    node=mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value=color
    node.inputs["Emission Color"].default_value=color
    node.inputs["Emission Strength"].default_value=.35
    materials[label]=mat

for bone in rig.pose.bones:
    span=bone.tail-bone.head
    curve=bpy.data.curves.new(bone.name,"CURVE")
    curve.dimensions="3D"
    curve.bevel_depth=.006
    curve.bevel_resolution=3
    spline=curve.splines.new("POLY")
    spline.points.add(1)
    spline.points[0].co=(*bone.head,1)
    spline.points[1].co=(*bone.tail,1)
    obj=bpy.data.objects.new(bone.name,curve)
    bpy.context.collection.objects.link(obj)
    group=bone.name.split("_")[0]
    chosen={"SHOULDER":"плечо","ELBOW":"локоть","WRIST":"кисть","LEG":"лапы"}.get(group,"торс")
    curve.materials.append(materials[chosen])
    if span.length>.02:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.014,location=bone.head)
        mark=bpy.context.object
        mark.name=bone.name+" · шарнир"
        mark.data.materials.append(materials[chosen])
shot((-1.1,-.70,4.9),2.70,out/"rig.png")

# Диаграмма сетки использует именно веса и геометрию редактируемого ассета.
for obj in bpy.context.scene.objects:
    if obj.type=="CURVE" or " · шарнир" in obj.name:
        obj.hide_render=True
bird.hide_render=False
wire=bpy.data.materials.new("Проверка каркаса")
wire.use_nodes=True
node=wire.node_tree.nodes.get("Principled BSDF")
node.inputs["Base Color"].default_value=(.050,.107,.124,1.)
node.inputs["Roughness"].default_value=.62
for i in range(len(bird.data.materials)):
    bird.data.materials[i]=wire
modifier=bird.modifiers.new("Студийный каркас","WIREFRAME")
modifier.thickness=.00125
modifier.use_even_offset=False
shot((-1.1,-.70,4.9),2.70,out/"wire.png")
