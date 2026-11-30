"""Сравнивает старый и новый GLB чайки с одной нейтральной камерой."""

import json
from pathlib import Path

import bpy
from mathutils import Vector

root = Path("review/CR-03").resolve()
output = root / "gull-v3"
bpy.ops.wm.open_mainfile(filepath=str(output / "gull-v3.blend"))
scene = bpy.context.scene
candidate = [obj for obj in scene.objects if obj.type == "MESH"]
arm = bpy.data.objects["Gull_Rig"]
for track in arm.animation_data.nla_tracks:
    track.mute = True
arm.animation_data.action = None
arm.data.pose_position = "REST"
scene.frame_set(1)
known = set(scene.objects)
bpy.ops.import_scene.gltf(filepath=str(root / "sourcing/fauna/artyx-gull-lod0.glb"))
original = [obj for obj in scene.objects if obj not in known and obj.type == "MESH"]
assert candidate and original
camera = scene.camera
eye = (-2.5, -4.1, 2.25)
target = (-.1, 0., .05)
camera.location = eye
camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 3.0
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = False
scene.render.use_compositing = False
scene.render.resolution_x = 800
scene.render.resolution_y = 600
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
for label, shown, hidden in [("before", original, candidate), ("after", candidate, original)]:
    for obj in shown:
        obj.hide_render = False
    for obj in hidden:
        obj.hide_render = True
    scene.render.filepath = str(output / f"neutral-{label}.png")
    bpy.ops.render.render(write_still=True)
(output / "neutral.json").write_text(json.dumps({
    "eye": eye, "target": target, "orthographicSize": camera.data.ortho_scale,
    "samples": scene.cycles.samples, "viewport": [800, 600],
    "before": str(root / "sourcing/fauna/artyx-gull-lod0.glb"),
    "after": str(output / "gull-v3.blend"),
}, indent=2) + "\n")
