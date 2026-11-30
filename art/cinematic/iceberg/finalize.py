"""Сохраняет варианты детализации и обновляет метаданные редактируемого исходника."""

import bpy, json, hashlib, sys
from pathlib import Path
from mathutils import Vector

ROOT = Path.cwd()
OUT = ROOT / "review/CR-01/asset-pivot/iceberg"
bpy.ops.wm.open_mainfile(filepath=str(OUT / "iceberg-sculpt-studio.blend"))
hero = bpy.data.objects["Ice mass"]
hero["attribution"] = (
    "Upper surface adapted from Carlson et al. (2020), doi:10.5281/zenodo.4309942, CC BY 4.0; underwater sculpt and maps ARTYX. Uniform scale .52, sampled and blended heightfield."
)
bpy.ops.object.select_all(action="DESELECT")
hero.select_set(True)
bpy.context.view_layer.objects.active = hero
exports = []
for name, ratio in [("lod0", 1.0), ("lod1", 0.32), ("lod2", 0.075)]:
    ob = hero if ratio == 1 else hero.copy()
    if ratio != 1:
        ob.data = hero.data.copy()
        bpy.context.collection.objects.link(ob)
        hero.select_set(False)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        mod = ob.modifiers.new("Форма архивного варианта", "DECIMATE")
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
        ob.data.validate(clean_customdata=True)
        ob.data.update()
    path = OUT / ("iceberg-" + name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_animations=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_extras=True,
    )
    ob.data.calc_loop_triangles()
    exports.append(
        {
            "name": name,
            "triangles": len(ob.data.loop_triangles),
            "vertices": len(ob.data.vertices),
            "bytes": path.stat().st_size,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
    )
    if ratio != 1:
        bpy.data.objects.remove(ob, do_unlink=True)
        hero.select_set(True)
        bpy.context.view_layer.objects.active = hero
bpy.data.lights["Broad neutral key"].energy = 27000
bpy.data.lights["Neutral edge"].energy = 18000
bpy.data.lights["Soft studio fill"].energy = 9500
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "iceberg-sculpt-studio.blend"))
(OUT / "lod-report.json").write_text(json.dumps(exports, indent=2) + "\n")
if "--skip-render" in sys.argv:
    print(json.dumps(exports))
    raise SystemExit(0)

# Кадр исходника переснимается при окончательных настройках и материале.
scene = bpy.context.scene
cam = scene.camera
hero.hide_render = True
old = [ob for ob in scene.objects if ob.type == "MESH" and ob != hero]
for ob in old:
    ob.hide_render = False
cam.location = (41, -58, -6)
cam.rotation_euler = (
    (Vector((0, 0, -12)) - cam.location).to_track_quat("-Z", "Y").to_euler()
)
cam.data.ortho_scale = 40
scene.render.filepath = str(OUT / "studio/before-underwater.png")
bpy.ops.render.render(write_still=True)
print(json.dumps(exports))
