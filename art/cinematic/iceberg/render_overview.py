"""Переснимает обзор окончательной формы при исходном нейтральном свете."""

import bpy
from pathlib import Path
from mathutils import Vector

out = Path.cwd() / "review/CR-01/asset-pivot/iceberg"
bpy.ops.wm.open_mainfile(filepath=str(out / "iceberg-sculpt-studio.blend"))
scene = bpy.context.scene
hero = bpy.data.objects["Ice mass"]
hero.hide_render = False
for obj in scene.objects:
    if obj.type == "MESH" and obj != hero:
        obj.hide_render = True
bpy.data.lights["Broad neutral key"].energy = 27000
bpy.data.lights["Neutral edge"].energy = 18000
bpy.data.lights["Soft studio fill"].energy = 9500
camera = scene.camera
camera.location = (66, -88, 24)
camera.rotation_euler = (
    (Vector((0, 0, -10)) - camera.location).to_track_quat("-Z", "Y").to_euler()
)
camera.data.ortho_scale = 67
scene.render.filepath = str(out / "studio/after-overview.png")
bpy.ops.render.render(write_still=True)
