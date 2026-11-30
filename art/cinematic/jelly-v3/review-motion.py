"""Записывает полный цикл из отредактированного Blender-исходника."""
import json
from pathlib import Path
import sys

import bpy

out=Path(sys.argv[sys.argv.index("--")+1])
scene=bpy.context.scene
scene.render.resolution_x=460
scene.render.resolution_y=520
scene.cycles.samples=8
frames=out/"motion"
frames.mkdir(exist_ok=True)
tree=next(obj for obj in scene.objects if obj.get("variant")=="cinematic-v3")
pieces={obj.get("part"):obj for obj in tree.children_recursive}
positions=[]
for index,frame in enumerate(range(1,scene.frame_end,4)):
    scene.frame_set(frame)
    parts=[]
    for name in ("oral_arms","marginal_tentacles"):
        mesh=pieces[name].evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        parts.append([tuple(mesh.vertices[i].co) for i in (1,len(mesh.vertices)//3,len(mesh.vertices)-1)])
    positions.append({"frame":frame,"bellScale":list(pieces["mesoglea"].scale),"samples":parts})
    scene.render.filepath=str((frames/f"{index:04}.png").resolve())
    bpy.ops.render.render(write_still=True)
assert len({tuple(row["bellScale"]) for row in positions})>10
assert len({repr(row["samples"]) for row in positions})>20
(out/"motion-manifest.json").write_text(json.dumps({
    "fpsCapture":6,"sourceFps":24,"positions":positions,
},indent=2)+"\n")
