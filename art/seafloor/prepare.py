"""Собирает береговой уступ из закреплённого CC0-скана без сетевых запросов."""
import argparse
import hashlib
import json
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE = ROOT / "review/HF-03/shelf"


def read_glb(path):
    data = Path(path).read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    document = json.loads(data[20:20 + size])
    return document, data[28 + size:]


def write_glb(path, document, blob):
    document["buffers"] = [{"byteLength": len(blob)}]
    header = json.dumps(document, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    blob += b"\0" * (-len(blob) % 4)
    data = struct.pack("<III", 0x46546C67, 2, 28 + len(header) + len(blob))
    data += struct.pack("<II", len(header), 0x4E4F534A) + header
    data += struct.pack("<II", len(blob), 0x004E4942) + blob
    Path(path).write_bytes(data)


def preserve_materials(candidate, baseline):
    doc, blob = read_glb(candidate)
    old, old_blob = read_glb(baseline)
    # Сохраняем исходные JPEG и PBR без повторного кодирования.
    blob = blob[:min(v["byteOffset"] for v in doc["bufferViews"] if "target" not in v)]
    doc["bufferViews"] = [v for v in doc["bufferViews"] if "target" in v]
    doc["meshes"][0]["name"] = old["meshes"][0]["name"]
    for key in ("materials", "textures", "samplers", "images"):
        doc[key] = old[key]
    for image in doc["images"]:
        view = old["bufferViews"][image["bufferView"]]
        payload = old_blob[view.get("byteOffset", 0):view.get("byteOffset", 0) + view["byteLength"]]
        blob += b"\0" * (-len(blob) % 4)
        image["bufferView"] = len(doc["bufferViews"])
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(payload)})
        blob += payload
    write_glb(candidate, doc, blob)


def build(args):
    import bpy
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    from mathutils.geometry import barycentric_transform
    if bpy.app.version != (4, 5, 3):
        raise RuntimeError("Требуется закреплённый Blender 4.5.3 LTS")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.source / "rock.gltf"))
    obj = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    obj.name = "Glacial shelf"
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    # Выборка фиксирована индексами: случайность и внешний seed не используются.
    samples = [(v.co.copy(), abs(v.normal.z)) for v in obj.data.vertices if v.index % 31 == 0]
    original_triangles = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    validation = [(v.co.copy(), abs(v.normal.z)) for v in obj.data.vertices if v.index % 37 == 11 and v.index % 31 != 0]
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=str(args.baseline))
    obj = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    bpy.context.view_layer.objects.active = obj
    initial_positions = [v.co.copy() for v in obj.data.vertices]
    # Подгоняем прежнюю топологию по независимой выборке поверхности фотоскана.
    polygons = [tuple(p.vertices) for p in obj.data.polygons]
    groups = {}
    for v in obj.data.vertices:
        groups.setdefault(tuple(v.co), []).append(v.index)
    ids = [None] * len(obj.data.vertices)
    for group_index, indices in enumerate(groups.values()):
        for index in indices:
            ids[index] = group_index
    positions = [Vector(point) for point in groups]
    original = [p.copy() for p in positions]
    extrema = {min(range(len(positions)), key=lambda i: positions[i][axis]) for axis in range(3)}
    extrema |= {max(range(len(positions)), key=lambda i: positions[i][axis]) for axis in range(3)}
    grouped_polys = [tuple(ids[i] for i in p) for p in polygons]
    for iteration in range(8):
        tree = BVHTree.FromPolygons(positions, grouped_polys)
        delta = [Vector((0,0,0)) for _ in positions]
        weights = [0.] * len(positions)
        for point, slope in samples:
            closest, normal, face, distance = tree.find_nearest(point)
            indices = grouped_polys[face]
            a,b,c = [positions[i] for i in indices]
            bary = barycentric_transform(closest,a,b,c,Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)))
            residual = point - closest
            for index, factor in zip(indices, bary):
                factor = max(0., min(1., factor))
                delta[index] += residual * factor
                weights[index] += factor
        for index in range(len(positions)):
            if index not in extrema and weights[index] > 0:
                positions[index] += delta[index] * (args.weight / weights[index])
                displacement = positions[index] - original[index]
                if displacement.length > .015:
                    positions[index] = original[index] + displacement.normalized() * .015
    for vertex in obj.data.vertices:
        vertex.co = positions[ids[vertex.index]]
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    # Контракт потребителя использует локальные координаты напрямую, без node transform.
    baseline, _ = read_glb(args.baseline)
    position = baseline["accessors"][baseline["meshes"][0]["primitives"][0]["attributes"]["POSITION"]]
    # Blender Z-up -> glTF Y-up: x, z, -y.
    target_min = [position["min"][0], -position["max"][2], position["min"][1]]
    target_max = [position["max"][0], -position["min"][2], position["max"][1]]
    low = [min(v.co[i] for v in obj.data.vertices) for i in range(3)]
    high = [max(v.co[i] for v in obj.data.vertices) for i in range(3)]
    for vertex in obj.data.vertices:
        for axis in range(3):
            vertex.co[axis] = min(target_max[axis], max(target_min[axis], vertex.co[axis]))
    for axis in range(3):
        min(obj.data.vertices, key=lambda v: v.co[axis]).co[axis] = target_min[axis]
        max(obj.data.vertices, key=lambda v: v.co[axis]).co[axis] = target_max[axis]
    repaired = set()
    for _ in range(32):
        invalid = set()
        for polygon in obj.data.polygons:
            a,b,c = polygon.vertices
            before = (initial_positions[b]-initial_positions[a]).cross(initial_positions[c]-initial_positions[a])
            after = (obj.data.vertices[b].co-obj.data.vertices[a].co).cross(obj.data.vertices[c].co-obj.data.vertices[a].co)
            if before.dot(after) <= 0 or after.length < 1e-10:
                invalid.update(ids[i] for i in (a,b,c))
        if not invalid:
            break
        repaired.update(invalid)
        for v in obj.data.vertices:
            if ids[v.index] in invalid:
                v.co = initial_positions[v.index]
    else:
        raise ValueError("Не удалось сохранить ориентацию граней")
    obj.data.update()
    candidate_tree = BVHTree.FromPolygons([v.co for v in obj.data.vertices], [p.vertices for p in obj.data.polygons])
    candidate_errors = [(candidate_tree.find_nearest(p)[3], slope) for p, slope in validation]
    candidate = obj
    bpy.ops.import_scene.gltf(filepath=str(args.baseline))
    old = next(o for o in bpy.context.scene.objects if o.type == "MESH" and o != candidate)
    baseline_tree = BVHTree.FromPolygons([v.co for v in old.data.vertices], [p.vertices for p in old.data.polygons])
    baseline_errors = [(baseline_tree.find_nearest(p)[3], slope) for p, slope in validation]
    def metrics(errors):
        result = {}
        for label, values in (("all", [d for d, s in errors]), ("steep", [d for d, s in errors if s < .55]), ("flat", [d for d, s in errors if s >= .55])):
            values.sort()
            result[label] = {"samples": len(values), "mean_m": sum(values)/len(values), "p95_m": values[int(.95 * (len(values)-1))], "max_m": values[-1]}
        return result
    report = {"blender": bpy.app.version_string, "fit_step": args.weight, "fit_iterations": 8, "fit_samples": len(samples), "reverted_vertex_groups_for_winding": len(repaired), "max_vertex_displacement_m": max((v.co - before).length for v, before in zip(obj.data.vertices, initial_positions)), "source_triangles": original_triangles, "candidate_triangles": sum(len(p.vertices)-2 for p in candidate.data.polygons), "baseline": metrics(baseline_errors), "candidate": metrics(candidate_errors), "bounds_before_fit_blender": [low, high], "bounds_after_fit_blender": [target_min, target_max]}
    bpy.data.objects.remove(old, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    candidate.select_set(True)
    bpy.context.view_layer.objects.active = candidate
    bpy.ops.export_scene.gltf(filepath=str(args.output), export_format="GLB", use_selection=True, export_texcoords=True, export_image_format="JPEG", export_jpeg_quality=83)
    preserve_materials(args.output, args.baseline)
    report["sha256"] = hashlib.sha256(args.output.read_bytes()).hexdigest()
    report["bytes"] = args.output.stat().st_size
    args.output.with_suffix(".json").write_text(json.dumps(report, indent=2) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=EVIDENCE / "source")
    parser.add_argument("--manifest", type=Path, default=EVIDENCE / "source-manifest.json")
    parser.add_argument("--baseline", type=Path, default=EVIDENCE / "baseline.glb")
    parser.add_argument("--output", type=Path, default=EVIDENCE / "staging/coastal-shelf.glb")
    parser.add_argument("--fit-step", dest="weight", type=float, default=.5)
    parser.add_argument("--blender", default=str(Path.home() / ".local/share/artyx-tools/blender-4.5.3-linux-x64/blender"))
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else None)
    for entry in json.loads(args.manifest.read_text()):
        data = (args.source / entry["path"]).read_bytes()
        if len(data) != entry["bytes"] or hashlib.md5(data).hexdigest() != entry["md5"]:
            raise ValueError(f"Не совпадает закреплённый вход: {entry['path']}")
    if hashlib.sha256(args.baseline.read_bytes()).hexdigest() != "2cd9a939178f41a413ed9257ea6e08eafb484378004170718e2c86d7b76a75a6":
        raise ValueError("Не совпадает закреплённый baseline GLB")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    if "--" in sys.argv:
        build(args)
    else:
        forwarded = ["--source", str(args.source.resolve()), "--manifest", str(args.manifest.resolve()), "--baseline", str(args.baseline.resolve()), "--output", str(args.output.resolve()), "--fit-step", str(args.weight)]
        subprocess.run([args.blender, "-b", "--factory-startup", "-t", "2", "--python-exit-code", "1", "-P", __file__, "--", *forwarded], check=True)


if __name__ == "__main__":
    main()
