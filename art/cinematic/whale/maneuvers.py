"""Готовит локальные анимации манёвров для действующего рига горбача."""

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, default=Path("review/CR-01/asset-pivot/whale/humpback-studio.blend"))
parser.add_argument("--output", type=Path, default=Path("review/CR-03/whale-v3"))
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
target = args.output.resolve()
target.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
arm = bpy.data.objects["Humpback_Rig"]
mesh = bpy.data.objects["Humpback_Skin"]
scene = bpy.context.scene
animation = arm.animation_data
sources = list(animation.nla_tracks)
for track in sources:
    track.mute = True

axes = {"bank": Vector((0, 0, 1)), "pitch": Vector((0, 1, 0))}
spine = ["HEAD", "THORAX", "LUMBAR_1", "LUMBAR_2", "PEDUNCLE_1", "PEDUNCLE_2"]


def direction_in_bone(bone, axis):
    return bone.bone.matrix_local.to_quaternion().inverted() @ axes[axis]


def bank(sign):
    # Поворот распределён от головы к стеблю. Плавники создают небольшой противодействующий момент.
    degrees = [2.0, .8, 2.2, 2.7, 2.4, 1.5]
    result = {name: ("bank", sign*amount) for name, amount in zip(spine, degrees)}
    result.update({"PECTORAL_L": ("pitch", 5.2*sign), "PECTORAL_R": ("pitch", 4.3*sign)})
    return result


def pitch(sign):
    result = {name: ("pitch", sign*amount) for name, amount in zip(spine, [2.0, .6, -.4, -.9, -1.1, -.5])}
    result.update({"PECTORAL_L": ("pitch", 4.2*sign), "PECTORAL_R": ("pitch", 4.2*sign)})
    return result


def add_pose(name, changes, trims=False):
    action = bpy.data.actions.new("Humpback_" + name)
    animation.action = action
    points = [(1, 0.), (10, .55), (19, 1.)] if not trims else [
        (1, 0.), (9, .64), (17, 1.), (25, .42), (33, -.38), (41, -.61), (49, 0.),
    ]
    for index, (frame, weight) in enumerate(points):
        for label, (axis, degrees) in changes.items():
            bone = arm.pose.bones[label]
            # Поворот записывается относительно оси покоя соответствующей кости Blender.
            bone.rotation_mode = "XYZ"
            gain = weight if not trims or not label.endswith("R") else (weight * .6 if index else 0.)
            bone.rotation_euler = Quaternion(direction_in_bone(bone, axis), math.radians(degrees*gain)).to_euler("XYZ")
            bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=label)
    track = animation.nla_tracks.new()
    track.name = action.name
    strip = track.strips.new(action.name, 1, action)
    strip.extrapolation = "NOTHING"
    animation.action = None
    for label in changes:
        bone = arm.pose.bones[label]
        bone.rotation_euler = (0., 0., 0.)


add_pose("TurnLeft", bank(1))
add_pose("TurnRight", bank(-1))
add_pose("Ascend", pitch(1))
add_pose("Descend", pitch(-1))
add_pose("FinAdjustment", {
    "PECTORAL_L": ("pitch", 3.8), "PECTORAL_R": ("pitch", -3.8),
    "FOREARM_L": ("pitch", 2.1), "FOREARM_R": ("pitch", -2.1),
}, trims=True)

# Манёвры используют тот же режим вращения, что и базовые дорожки Blender.
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
mesh.select_set(True)
bpy.context.view_layer.objects.active = arm
for track in animation.nla_tracks:
    track.mute = False
bpy.ops.export_scene.gltf(
    filepath=str(target / "humpback-lod0-animated.glb"),
    use_selection=True, export_format="GLB", export_yup=True,
    export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
    export_frame_range=True, export_skins=True, export_apply=True,
)
for track in animation.nla_tracks:
    track.mute = track.name != "Humpback_Cruise"
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(target / "humpback-studio.blend"))
(target / "maneuvers.json").write_text(json.dumps({
    "blender": bpy.app.version_string,
    "source": str(args.source),
    "nla": [track.name for track in animation.nla_tracks],
    "armatureBones": len(arm.data.bones),
}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
