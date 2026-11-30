"""Подготавливает каменный островок из Boulder 01 и проверяет опоры мебели."""

import argparse
import hashlib
import json
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


ORIGIN = (213.0, -174.0, -326.0)
PLATEAU = 0.852


def build(source, contacts, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    meshes = [item for item in bpy.context.scene.objects if item.type == 'MESH']
    if len(meshes) != 1:
        raise ValueError(f'В меше островка ожидалась одна скальная масса, получено {len(meshes)}')
    stone = meshes[0]
    stone.name = 'Quiet Beyond rock shelf'
    bpy.context.view_layer.objects.active = stone
    stone.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    welded = bmesh.new()
    welded.from_mesh(stone.data)
    bmesh.ops.remove_doubles(welded, verts=list(welded.verts), dist=0.00001)
    bmesh.ops.recalc_face_normals(welded, faces=list(welded.faces))
    welded.to_mesh(stone.data)
    welded.free()
    limits = [(min(v.co[index] for v in stone.data.vertices), max(v.co[index] for v in stone.data.vertices))
              for index in range(3)]

    for vertex in stone.data.vertices:
        x, y, z = ((value - low) / (high - low) for value, (low, high) in zip(vertex.co, limits))
        # Выступающий над водой пласт принимает опоры мебели, боковые сколы остаются от скана.
        height = PLATEAU + (z - .52) * 3.65
        vertex.co = ((x - .5) * 4.0 + .09, (y - .5) * 3.65 + .18, min(PLATEAU, height))
    stone.data.update()
    stone.data.calc_loop_triangles()
    target_triangles = 14_000
    if len(stone.data.loop_triangles) > target_triangles:
        reduction = stone.modifiers.new('Островок', 'DECIMATE')
        reduction.ratio = target_triangles / len(stone.data.loop_triangles)
        bpy.ops.object.modifier_apply(modifier=reduction.name)
    for vertex in stone.data.vertices:
        vertex.co.z = min(PLATEAU, vertex.co.z)
    stone.data.update()
    stone.data.calc_loop_triangles()

    tree = BVHTree.FromPolygons(
        [vertex.co.copy() for vertex in stone.data.vertices],
        [triangle.vertices[:] for triangle in stone.data.loop_triangles],
        all_triangles=True,
    )
    report = {}
    for name, anchor in contacts.items():
        gaps = []
        for world_x, world_y, world_z in anchor['pointsWorld']:
            local = Vector((world_x - ORIGIN[0], ORIGIN[2] - world_z, PLATEAU + .25))
            point, _, _, _ = tree.ray_cast(local, Vector((0, 0, -1)))
            if point is None:
                raise ValueError(f'Под опорой {name} не найдена поверхность в {local[:2]}')
            gaps.append(world_y - (point.z + ORIGIN[1]))
        if min(gaps) < -.003 or max(gaps) > .012:
            raise ValueError(f'Опоры {name} расходятся с поверхностью на {min(gaps):.4f}…{max(gaps):.4f} м')
        report[name] = {'surfaceSamples': len(gaps), 'gapMeters': [min(gaps), max(gaps)]}

    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(output / 'island-editable.blend'))
    asset = output / 'island.glb'
    bpy.ops.export_scene.gltf(filepath=str(asset), export_format='GLB', export_yup=True, export_tangents=True)
    payload = asset.read_bytes()
    measurements = {
        'origin': ORIGIN, 'plateauAboveWaterMeters': PLATEAU, 'contacts': report,
        'triangles': len(stone.data.loop_triangles), 'bytes': len(payload),
        'sha256': hashlib.sha256(payload).hexdigest(),
    }
    (output / 'island-manifest.json').write_text(json.dumps(measurements, indent=2) + '\n')
    print(json.dumps(measurements))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('geometry', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    build(args.source.resolve(), json.loads(args.geometry.read_text())['contacts'], args.output.resolve())
