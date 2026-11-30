"""Восстанавливает мезорельеф закреплённого CC0-скана для ближнего берегового уступа."""
import argparse
import importlib.util
import hashlib
import json
from pathlib import Path
import sys
import bpy

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source', type=Path, default=ROOT/'review/HF-03/shelf/source/rock.gltf')
parser.add_argument('--baseline', type=Path, default=ROOT/'review/HF-03/shelf/staging/coastal-shelf.glb')
parser.add_argument('--output', type=Path, default=ROOT/'review/FAUNA-V2/environment/staging/coastal-shelf.glb')
parser.add_argument('--triangles', type=int, default=80000)
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
# Восстановление использует закреплённые байты исходного CC0-скана.
manifest = ROOT/'review/HF-03/shelf/source-manifest.json'
for item in json.loads(manifest.read_text()):
    payload = (args.source.parent/item['path']).read_bytes()
    if len(payload) != item['bytes'] or hashlib.md5(payload).hexdigest() != item['md5']:
        raise ValueError('Изменился закреплённый вход скана: '+item['path'])
args.output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.baseline))
baseline = next(obj for obj in bpy.context.scene.objects if obj.type == 'MESH')
low = [min(v.co[i] for v in baseline.data.vertices) for i in range(3)]
high = [max(v.co[i] for v in baseline.data.vertices) for i in range(3)]
original_objects = set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(args.source))
candidate = next(obj for obj in bpy.context.scene.objects if obj not in original_objects and obj.type == 'MESH')
candidate.name = 'Glacial shelf'
bpy.context.view_layer.objects.active = candidate
source_triangles = sum(len(poly.vertices)-2 for poly in candidate.data.polygons)
# Исходные сколы и слои скана сохраняются в отдельных вершинах при умеренной редукции.
modifier = candidate.modifiers.new('Сохранение рельефа скана', 'DECIMATE')
modifier.ratio = min(1, args.triangles/source_triangles)
bpy.ops.object.modifier_apply(modifier=modifier.name)
source_low = [min(v.co[i] for v in candidate.data.vertices) for i in range(3)]
source_high = [max(v.co[i] for v in candidate.data.vertices) for i in range(3)]
for vertex in candidate.data.vertices:
    for axis in range(3):
        vertex.co[axis] = low[axis] + (vertex.co[axis]-source_low[axis])/(source_high[axis]-source_low[axis])*(high[axis]-low[axis])
for polygon in candidate.data.polygons:
    polygon.use_smooth = True
candidate.data.update()
bpy.ops.object.select_all(action='DESELECT')
candidate.select_set(True)
bpy.context.view_layer.objects.active = candidate
bpy.ops.export_scene.gltf(filepath=str(args.output), export_format='GLB', use_selection=True, export_texcoords=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=83)
# Сохраняем прежние карты и PBR-параметры без повторного сжатия.
spec = importlib.util.spec_from_file_location('shelf_prepare', ROOT/'art/seafloor/prepare.py')
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)
prepare.preserve_materials(args.output, args.baseline)
baseline.hide_render = True
baseline.hide_set(True)
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(args.output.with_suffix('.blend')), compress=True)
report = {'source': str(args.source), 'sourceTriangles': source_triangles, 'triangles': sum(len(p.vertices)-2 for p in candidate.data.polygons),
          'blender': bpy.app.version_string, 'seed': None, 'boundsBlender': [low, high], 'sourceBoundsBlender':[source_low, source_high],
          'materials': len(candidate.data.materials), 'sourceLicense': 'CC0, Poly Haven coast_land_rocks_02; art/ASSET_REGISTER.md'}
args.output.with_suffix('.json').write_text(json.dumps(report, indent=2)+'\n')
print(json.dumps(report, indent=2))
