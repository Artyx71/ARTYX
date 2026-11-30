"""Встраивает металлические детали Modular Pipes вдоль переборок судна."""

import json
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

source = Path("review/CR-03/sourcing/environment/modular_pipes/modular_pipes_1k.blend").resolve()
output = Path("review/CR-03/wreck-v3").resolve()
bpy.ops.wm.open_mainfile(filepath=str(source))
scene = bpy.context.scene

# Каждая сборка относится к координатам ARTYX внутри корабля.
# Центральный просвет коридора и проекция CRT сохраняют исходные габариты.
placements = [
    ("pipe_40cm_metal", (.98, 1.772, 1.25), .82),
    ("pipe_valve_small_1_metal", (.98, 2.10, 1.25), .82),
    ("pipe_40cm_metal", (.98, 2.428, 1.25), .82),
    ("pipe_40cm_metal", (-1.14, 2.09, -.72), .74),
    ("pipe_thin_valve_2_metal", (-1.14, 2.324, -.72), .74),
    ("pipe_40cm_metal", (-1.14, 2.558, -.72), .74),
]
created = []
for source_name, location, scale in placements:
    part = bpy.data.objects[source_name]
    obj = part.copy()
    obj.data = part.data.copy()
    obj.parent = None
    scene.collection.objects.link(obj)
    obj.matrix_world = Matrix.Identity(4)
    obj.data.transform(part.matrix_world)
    min_point = Vector([min(v.co[d] for v in obj.data.vertices) for d in range(3)])
    max_point = Vector([max(v.co[d] for v in obj.data.vertices) for d in range(3)])
    mid = (min_point + max_point) * .5
    world = Vector((location[0], -location[2], location[1]))
    for vertex in obj.data.vertices:
        vertex.co = (vertex.co - mid)*scale + world
    obj.name = "ARTYX " + source_name
    created.append(obj)

for obj in set(scene.objects)-set(created):
    bpy.data.objects.remove(obj, do_unlink=True)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(output / "ship-pipes.blend"))
bpy.ops.export_scene.gltf(filepath=str(output / "ship-pipes.glb"), export_format="GLB",
                          export_animations=False, export_tangents=True)
(output / "placements.json").write_text(json.dumps(placements, indent=2) + "\n", encoding="utf-8")
