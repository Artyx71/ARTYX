import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from krill import detailed_krill, distant_krill
from colonies import anemone, brittle_star, gorgonian, reef_coral, sponge


def write_glb(objects, target):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", use_selection=True, export_yup=True)


def export(obj, output):
    target = output / f"{obj.name}.glb"
    write_glb([obj], target)
    mesh = obj.data
    mesh.calc_loop_triangles()
    return {
        "asset": obj.name,
        "file": target.name,
        "triangles": len(mesh.loop_triangles),
        "vertices": len(mesh.vertices),
        "materials": len(mesh.materials),
        "bytes": target.stat().st_size,
        "sha256": sha256(target.read_bytes()).hexdigest(),
    }


def main():
    parser = argparse.ArgumentParser(description="Воспроизводимый Blender-экспорт донной фауны и криля")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--only", choices=("krill", "coral", "sponge", "gorgonian", "anemone", "brittle-star"))
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    records = []
    collections = {0: [], 2: []}
    for name, build, variants, low, high, distant in (
        ("krill", lambda detail, _: detailed_krill() if detail else distant_krill(), (None,), 800, 1000, 40),
        ("coral", reef_coral, (31, 632), 12000, 15000, 500),
        ("sponge", sponge, (True, False), 6400, 8000, 400),
        ("gorgonian", gorgonian, (None,), 12000, 15000, 500),
        ("anemone", anemone, (None,), 4200, 6000, 350),
        ("brittle-star", brittle_star, (None,), 2700, 3400, 430),
    ):
        if args.only and args.only != name:
            continue
        for variant in variants:
            close_model = build(True, variant)
            far_model = build(False, variant)
            collections[0].append(close_model)
            collections[2].append(far_model)
            close = export(close_model, output)
            far = export(far_model, output)
            assert low <= close["triangles"] <= high, close
            assert far["triangles"] <= distant, far
            records.extend([close, far])
    if args.only is None:
        for lod, objects in collections.items():
            write_glb(objects, output / f"benthos-krill-lod{lod}.glb")
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "benthos-krill.blend"), compress=True)
    (output / "manifest.json").write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
