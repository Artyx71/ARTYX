"""Нейтральное сравнение предыдущего и нового LOD 0 при одинаковой фазе гребка."""

import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
ROOT = ART.parents[3]
sys.path.insert(0, str(ART))
from build_whale import STAGING, xyz
from render_whale import pose, scene, views


def argument(name, default):
    return Path(sys.argv[sys.argv.index(name) + 1]).resolve() if name in sys.argv else default


output = argument("--output", ROOT / "review/HF-04/double-detail/whale")
before = argument("--before", output / "before/humpback-lod0.glb")
after = argument("--after", STAGING / "humpback-lod0.glb")
frames = output / "studio"
frames.mkdir(parents=True, exist_ok=True)
close_views = {
    "throat": ((-8, -5, 7), (-4, -.5, 0), 5),
    "root": ((-2, -2, 12), (-2, -.8, 2.5), 4),
    "tubercles": ((-7, 2.3, 5), (-4.5, .8, .9), 3.6),
}
manifest = {
    "blender": bpy.app.version_string,
    "device": "CPU",
    "samples": 48,
    "resolution": [1200, 800],
    "postprocessing": False,
    "fog": False,
    "denoise": False,
    "phases": {"neutral": None, "stroke-up": math.pi / 2, "stroke-down": 3 * math.pi / 2},
    "frames": [],
}
for version, model in [("before", before), ("after", after)]:
    manifest[version] = {"file": str(model.relative_to(ROOT)), "sha256": hashlib.sha256(model.read_bytes()).hexdigest()}
    for phase_name, phase in manifest["phases"].items():
        objects, camera = scene(model)
        if phase is not None:
            pose(objects, phase)
        selected_views = {**views, **close_views} if phase is None else {name: views[name] for name in ["profile", "fins", "tail"]}
        for name, (position, target, scale) in selected_views.items():
            path = frames / f"{version}-{phase_name}-{name}.png"
            camera.location = xyz(position)
            camera.data.ortho_scale = scale
            camera.rotation_euler = (Vector(xyz(target)) - camera.location).to_track_quat("-Z", "Y").to_euler()
            bpy.context.scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            manifest["frames"].append({
                "version": version,
                "phase": phase_name,
                "view": name,
                "camera": position,
                "target": target,
                "orthoScale": scale,
                "file": str(path.relative_to(output)),
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            })
            (output / "studio-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
