"""Адаптация музейных колоний к размерам и основаниям действующих инстансов."""

import json
from pathlib import Path

import bpy
from mathutils import Vector

source = Path("review/CR-03/sourcing/fauna").resolve()
output = Path("review/CR-03/benthos-v3").resolve()
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
forms = [
    ("coral_31", "lophelia", .77, .0),
    ("coral_632", "lophelia", .91, .24),
    ("gorgonian", "primnoa", .92, -.14),
]
results = []


def specimen(name):
    previous = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source / f"smithsonian-{name}.glb"))
    made = set(scene.objects) - previous
    mesh = next(item for item in made if item.type == "MESH")
    transform = mesh.matrix_world.copy()
    mesh.parent = None
    mesh.matrix_world.identity()
    mesh.data.transform(transform)
    for item in made - {mesh}:
        bpy.data.objects.remove(item, do_unlink=True)
    return mesh


for name, source_id, height, offset in forms:
    hero = specimen(source_id)
    mesh = hero.data
    coords = [v.co.copy() for v in mesh.vertices]
    a = Vector([min(v[d] for v in coords) for d in range(3)])
    b = Vector([max(v[d] for v in coords) for d in range(3)])
    centre = (a+b)*.5
    scale = height / (b.z-a.z)
    for vertex in mesh.vertices:
        z = (vertex.co.z-a.z)*scale
        slope = z/height
        vertex.co.x = (vertex.co.x-centre.x)*scale*(1.+offset*.65*slope) + offset*slope*slope
        vertex.co.y = (vertex.co.y-centre.y)*scale*(1.-offset*.4*slope)
        vertex.co.z = z
    mesh.validate(clean_customdata=False)
    material = mesh.materials[0]
    material.name = f"{source_id}-{name}"
    for tier, ratio in [("lod0", .18 if source_id == "lophelia" else .22), ("field", .024)]:
        branch = hero.copy()
        branch.data = mesh.copy()
        branch.name = f"{name}_{tier}"
        scene.collection.objects.link(branch)
        bpy.context.view_layer.objects.active = branch
        reducer = branch.modifiers.new("Сохраняемые ветви колонии", "DECIMATE")
        reducer.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=reducer.name)
        branch.data.calc_loop_triangles()
        results.append({"object": branch.name, "source": source_id,
                        "triangles": len(branch.data.loop_triangles), "vertices": len(branch.data.vertices)})
    bpy.data.objects.remove(hero, do_unlink=True)

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(output / "colonies.blend"))
bpy.ops.export_scene.gltf(filepath=str(output / "colonies.glb"), export_format="GLB",
                          export_animations=False, export_tangents=True)
(output / "geometry.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
