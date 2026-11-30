"""Измеряет длину первого просвета сквозь сколотую кромку в кадре Blender."""
import argparse
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=Path("review/CR-03/ice-v3"))
opts = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
output = opts.output.resolve()

bpy.ops.wm.open_mainfile(filepath=str(output / "iceberg-v3-studio.blend"))
mesh = bpy.data.objects["Ice mass"].data
mesh.calc_loop_triangles()
tree = BVHTree.FromPolygons(
    [v.co for v in mesh.vertices],
    [t.vertices for t in mesh.loop_triangles],
    all_triangles=True,
)
eye = Vector((42, -47, -13))
target = Vector((7.3, -8.0, -7.2))
toward = (target - eye).normalized()
view = toward.to_track_quat("-Z", "Y")
right, up = view @ Vector((1, 0, 0)), view @ Vector((0, 1, 0))
width, height = 480, 370
span = 21.0
distance = np.zeros((height, width), dtype=np.float32)
epsilon = .00012
for row in range(height):
    for col in range(width):
        lateral = (col+.5-width/2) * span/width
        vertical = (height/2-.5-row) * span/width
        hit, _, _, _ = tree.ray_cast(eye + right*lateral + up*vertical, toward, 100)
        if hit is not None:
            end, _, _, reach = tree.ray_cast(hit+epsilon*toward, toward, 100)
            if end is not None:
                distance[row, col] = reach + epsilon

observed = distance[distance > 0]
report = {
    "camera": {"eye": list(eye), "target": list(target), "orthoScale": span},
    "measurement": "Первый вход и следующий выход луча на замкнутой сетке, в метрах",
    "resolution": [width, height],
    "hitRays": len(observed),
    "belowOneMetre": int(np.count_nonzero(observed < 1)),
    "belowTwoMetres": int(np.count_nonzero(observed < 2)),
    "percentilesMetres": {str(q): float(np.percentile(observed, q)) for q in [1,5,10,50,90]},
}
(output / "studio" / "thickness-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n")
np.save(output / "studio" / "projected-thickness.npy", distance)
print(json.dumps(report, ensure_ascii=False))
