"""Сверяет Стража с рабочими камерами и снимает одинаковые студийные пары."""
import argparse
import bpy
import json
from pathlib import Path
import math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import sys

parser = argparse.ArgumentParser()
parser.add_argument("--blend", type=Path, default=Path("review/WS-03/guardian/build/guardian-editable.blend"))
parser.add_argument("--probes", type=Path, default=Path("review/WS-03/guardian/camera-probes.json"))
parser.add_argument("--output", type=Path, default=Path("review/WS-03/guardian/review"))
parser.add_argument("--preview", action="store_true")
parser.add_argument("--lod-only", action="store_true")
parser.add_argument("--layout", choices=("wide","portrait"))
parser.add_argument("--seconds", type=int, nargs="+")
parser.add_argument("--skip-lod", action="store_true")
args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
args.output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(args.blend),load_ui=False)
scene=bpy.context.scene
low=bpy.data.objects["Guardian_LOD0"]
before=bpy.data.objects["Guardian_before"]
root=Vector((48,-239,-106))
def local(point):
    delta=Vector(point)-root
    return Vector((delta.x,-delta.z,delta.y))
tree=BVHTree.FromPolygons([v.co for v in low.data.vertices],[p.vertices[:] for p in low.data.polygons],all_triangles=False)
data=json.loads(args.probes.read_text())
distances=[]
for row in data["probes"]:
    eye=local(row["eye"])
    hit=tree.find_nearest(eye)
    distances.append({"layout":row["layout"],"second":row["second"],"distance":hit[3]})
hits=[]
for shot in data["shots"]:
    origin=local(shot["eye"])
    direction=(local(shot["target"])-origin).normalized()
    hit=tree.ray_cast(origin,direction,100)
    hits.append({**shot,"hitLocalBlender":list(hit[0]) if hit[0] else None,"hitDistance":hit[3]})
anchors=[]
for name,point in [("hand",(3,-15,14)),("face",(0,-4,31))]:
    hit=tree.find_nearest(Vector(point))
    anchors.append({"id":name,"anchorBlender":point,"surfacePointBlender":list(hit[0]),"distance":hit[3],
    "surfacePointWorldThree":list(root+Vector((hit[0].x,hit[0].z,-hit[0].y)))})
report={"cameraSamples":len(distances),"minimum":min(distances,key=lambda row:row["distance"]),"withinRadius075":[row for row in distances if row["distance"]<.75],"anchors":anchors,"keyRays":hits}
def hull(points):
    points=sorted(set(points))
    def cross(a,b,c):
        return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    halves=[]
    for sequence in (points, list(reversed(points))):
        chain=[]
        for point in sequence:
            while len(chain)>1 and cross(chain[-2],chain[-1],point)<=0:
                chain.pop()
            chain.append(point)
        halves.append(chain[:-1])
    return halves[0]+halves[1]
foundation=[v.co.copy() for v in low.data.vertices if v.co.z<=1]
report["foundation"]={
    "selection":"Вершины ниже отметки стопы + 1 м; выпуклая проекция, не точная контактная поверхность",
    "boundsLocalBlender":{"min":[min(p[a] for p in foundation) for a in range(3)],"max":[max(p[a] for p in foundation) for a in range(3)]},
    "convexFootprintWorldXZ":[[48+x,-106-y] for x,y in hull([(round(p.x,3),round(p.y,3)) for p in foundation])],
}
report["regions"]={}
for name,predicate in [("head",lambda p:p.z>27),("nearHand",lambda p:p.x>1 and p.y<-9 and 11<p.z<18)]:
    points=[v.co for v in low.data.vertices if predicate(v.co)]
    report["regions"][name]={"vertices":len(points),"boundsLocalBlender":{"min":[min(p[a] for p in points) for a in range(3)],"max":[max(p[a] for p in points) for a in range(3)]}}
(args.output/"measurements.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
world=bpy.data.worlds.new("Нейтральное окружение")
world.use_nodes=True
world.node_tree.nodes["Background"].inputs["Color"].default_value=(.045,.055,.06,1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value=.32
scene.world=world
for name,location,power,size in [
    ("Ключевой свет",(30,-44,50),75000,24),
    ("Заполняющий свет",(-30,-20,29),48000,30),
    ("Контровой свет",(8,26,47),90000,24),
]:
    light=bpy.data.lights.new(name,"AREA")
    light.energy=power
    light.size=size
    obj=bpy.data.objects.new(name,light)
    scene.collection.objects.link(obj)
    obj.location=location
    obj.rotation_euler=(Vector((0,-3,19))-obj.location).to_track_quat("-Z","Y").to_euler()
camera_data=bpy.data.cameras.new("Рабочая камера")
camera_data.sensor_fit="VERTICAL"
camera_data.sensor_height=36
camera=bpy.data.objects.new("Рабочая камера",camera_data)
scene.collection.objects.link(camera)
scene.camera=camera
scene.render.engine="CYCLES"
scene.cycles.device="CPU"
scene.cycles.samples=8 if args.preview else 24
scene.render.threads_mode="FIXED"
scene.render.threads=3
scene.view_settings.view_transform="AgX"
scene.render.image_settings.file_format="PNG"
neutral=bpy.data.materials.new("Нейтральная глина донора")
neutral.use_nodes=True
neutral.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(.32,.35,.34,1)
before.data.materials.clear()
before.data.materials.append(neutral)
for shot in data["shots"]:
    if args.lod_only or shot["second"] not in (25,45,77) or (args.preview and shot["layout"] != "wide"):
        continue
    if args.layout and shot["layout"]!=args.layout:
        continue
    if args.seconds and shot["second"] not in args.seconds:
        continue
    camera.location=local(shot["eye"])
    camera.rotation_euler=(local(shot["target"])-camera.location).to_track_quat("-Z","Y").to_euler()
    camera_data.lens=18/math.tan(math.radians(shot["fov"])/2)
    scene.render.resolution_x=shot["width"]
    scene.render.resolution_y=shot["height"]
    scene.render.resolution_percentage=50 if args.preview else 100
    for stage,obj in [("before",before),("after",low)]:
        before.hide_render=stage!="before"
        low.hide_render=stage!="after"
        obj.hide_viewport=False
        scene.render.filepath=str(args.output/f'{shot["layout"]}-{shot["second"]}-{stage}.png')
        bpy.ops.render.render(write_still=True)
print(json.dumps(report,ensure_ascii=False))
# Архивные LOD сравниваются отдельно; переключения в рабочей сцене нет.
before.hide_render=True
low.hide_render=True
scene.cycles.samples=8
scene.render.resolution_percentage=50
for shot in data["shots"]:
    if args.skip_lod or shot["layout"]!="wide" or shot["second"] not in (25,77):
        continue
    camera.location=local(shot["eye"])
    camera.rotation_euler=(local(shot["target"])-camera.location).to_track_quat("-Z","Y").to_euler()
    camera_data.lens=18/math.tan(math.radians(shot["fov"])/2)
    scene.render.resolution_x=shot["width"]
    scene.render.resolution_y=shot["height"]
    for level in (0,1,2):
        obj=bpy.data.objects[f"Guardian_LOD{level}"]
        obj.hide_render=False
        scene.render.filepath=str(args.output/f'lod{level}-wide-{shot["second"]}.png')
        bpy.ops.render.render(write_still=True)
        obj.hide_render=True
