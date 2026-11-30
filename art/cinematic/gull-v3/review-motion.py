"""Проверяет веса, деформацию и циклы, снимает студийные кадры полёта."""
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

root = Path(sys.argv[sys.argv.index("--")+1])
scene = bpy.context.scene
bird = bpy.data.objects["Gull_Skin"]
rig = bpy.data.objects["Gull_Rig"]
tracks = rig.animation_data.nla_tracks

def activate(name):
    for track in tracks:
        track.mute = track.name != name

def vertices(frame):
    scene.frame_set(frame)
    result = bird.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    positions = np.empty(len(result.vertices)*3,dtype=np.float32)
    result.vertices.foreach_get("co",positions)
    return positions.reshape(-1,3)

stats={}
for track in tracks:
    activate(track.name)
    strip=track.strips[0]
    first=round(strip.frame_start)
    last=round(strip.frame_end)
    beginning=vertices(first)
    last_pose=vertices(last)
    peak=float(max(np.linalg.norm(vertices(i)-beginning,axis=1).max()
                   for i in range(first,last+1, max(1,(last-first)//8))))
    end_error=float(np.linalg.norm(last_pose-beginning,axis=1).max())
    assert end_error<.001, f"Стык {track.name}: {end_error:.3g} м"
    assert peak>.005, f"В клипе {track.name} не меняются вершины"
    stats[track.name]={"frames":[first,last],"cycleEndpointDeltaMetres":end_error,
                       "maxSkinMotionMetres":peak}
(root/"animation-validation.json").write_text(json.dumps(stats,indent=2)+"\n")

scene.render.resolution_x=640
scene.render.resolution_y=400
scene.cycles.samples=6
scene.cycles.use_denoising=True
camera=scene.camera
frames=root/"motion"
frames.mkdir(exist_ok=True)
cues=[("Gull_FlapSlow", list(range(1,25,2))),
      ("Gull_FlapFast", list(range(1,17,2))),
      ("Gull_Glide",list(range(1,49,4))),
      ("Gull_BankLeft",list(range(1,49,4))),
      ("Gull_BankRight",list(range(1,49,4))),
      ("Gull_Trim",list(range(1,49,4)))]
timeline=[]
for name, samples in cues:
    duration=(samples[1]-samples[0])/scene.render.fps
    for sample in samples:
        timeline.append({"file":f"motion/{len(timeline):04}.png","clip":name,
                         "blenderFrame":sample,"seconds":duration})
(root/"motion-manifest.json").write_text(json.dumps(timeline,indent=2)+"\n")
concat = ["ffconcat version 1.0"]
for frame in timeline:
    concat.extend([f"file '{frame['file']}'",f"duration {frame['seconds']:.9f}"])
concat.append(f"file '{timeline[-1]['file']}'")
(root/"motion.ffconcat").write_text("\n".join(concat)+"\n")
if "--manifest-only" not in sys.argv:
    for n, frame in enumerate(timeline):
        activate(frame["clip"])
        scene.frame_set(frame["blenderFrame"])
        yaw=-1.10-.94*(n/70)
        camera.location=(4.5*math.cos(yaw),4.5*math.sin(yaw),.89)
        camera.rotation_euler=(Vector((-.035,0,.048))-camera.location).to_track_quat("-Z","Y").to_euler()
        camera.data.ortho_scale=2.73
        scene.render.filepath=str((root/frame["file"]).resolve())
        bpy.ops.render.render(write_still=True)
