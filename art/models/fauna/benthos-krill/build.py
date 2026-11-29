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


def reduced_copy(obj, lod, target):
    # Одна анатомическая структура на всех LOD: ветви, чаши и корневая опора.
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = obj.name.rsplit("_lod", 1)[0] + f"_lod{lod}"
    copy.data.name = copy.name
    bpy.context.collection.objects.link(copy)
    bpy.context.view_layer.objects.active = copy
    copy.data.calc_loop_triangles()
    modifier = copy.modifiers.new("Упрощение общей анатомической формы", "DECIMATE")
    modifier.ratio = (target - 4) / len(copy.data.loop_triangles)
    modifier.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return copy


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
    collections = {0: [], 1: [], 2: []}
    for name, build, variants, low, high, distant in (
        ("krill", lambda detail, _, enhanced=False: detailed_krill(enhanced=enhanced) if detail else distant_krill(),
         (None,), 1600, 2000, 40),
        ("coral", reef_coral, (31, 632), 22400, 28000, 500),
        ("sponge", sponge, (True, False), 12000, 15000, 400),
        ("gorgonian", gorgonian, (None,), 22400, 28000, 500),
        ("anemone", anemone, (None,), 8000, 10000, 350),
        ("brittle-star", brittle_star, (None,), 5280, 6600, 430),
    ):
        if args.only and args.only != name:
            continue
        for variant in variants:
            if name in ("coral", "sponge"):
                # Средняя сетка остаётся потомком прежней формы, с тем же распределением и посадкой.
                archived = build(True, variant)
                middle_model = reduced_copy(archived, 1, 3000 if name == "coral" else 2000)
                collections[1].append(middle_model)
                records.append(export(middle_model, output))
                archived_mesh = archived.data
                bpy.data.objects.remove(archived, do_unlink=True)
                bpy.data.meshes.remove(archived_mesh)
                close_model = build(True, variant, enhanced=True)
                far_model = build(False, variant)
                far_model.data.calc_loop_triangles()
                if len(far_model.data.loop_triangles) > distant:
                    original_far = far_model
                    far_model = reduced_copy(original_far, 2, distant)
                    original_data = original_far.data
                    bpy.data.objects.remove(original_far, do_unlink=True)
                    bpy.data.meshes.remove(original_data)
                    far_model.name = close_model.name.rsplit("_lod", 1)[0] + "_lod2"
                    far_model.data.name = far_model.name
            else:
                close_model = build(True, variant, enhanced=True)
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
