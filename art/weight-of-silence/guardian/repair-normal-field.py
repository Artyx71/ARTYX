"""Повторяет нормализацию normal bake без изменения принятой геометрии R2."""
import bpy,bmesh,json,runpy,hashlib,math
from pathlib import Path
source=Path('review/WS-03/guardian/sculpt-r2/final');out=Path('review/WS-03/guardian/sculpt-r2/aligned');out.mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(source/'guardian-editable.blend'),load_ui=False)
source_report=json.loads((source/'report.json').read_text())
image=bpy.data.images['guardian-normal'];stats=source_report.get('normalField') or runpy.run_path(str(Path(__file__).with_name('normal-field.py')))['align_normal_field'](image)
for name in ['normal','basecolor','roughness']:
 image=bpy.data.images['guardian-'+name];image.filepath_raw=str(out/f'guardian-{name}.png');image.file_format='PNG';image.save();image.pack()
for level in [0,1,2]:
 bpy.ops.object.select_all(action='DESELECT');obj=bpy.data.objects[f'Guardian_LOD{level}'];obj.hide_viewport=False;obj.hide_render=False;obj.hide_set(False);obj.select_set(True)
 if level:
  obj.data=bpy.data.objects['Guardian_LOD0'].data.copy();bpy.context.view_layer.objects.active=obj
  reducer=obj.modifiers.new('Редукция проверенной треугольной LOD0','DECIMATE');reducer.ratio=.48 if level==1 else .18;reducer.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier=reducer.name)
 normal_geometry=runpy.run_path(str(Path(__file__).with_name('geometry-normal.py')))['align_geometry_normals'](obj.data)
 print('Геометрические нормали',level,normal_geometry,flush=True)
 for o in bpy.data.objects:
  if o.name.startswith('ANCHOR_'):o.select_set(True)
 bpy.context.view_layer.objects.active=obj;bpy.ops.export_scene.gltf(filepath=str(out/f'guardian-lod{level}-plain.glb'),export_format='GLB',use_selection=True,export_yup=True,export_tangents=True)
 if level:obj.hide_viewport=True;obj.hide_render=True
bpy.ops.wm.save_as_mainfile(filepath=str(out/'guardian-editable.blend'))
report=json.loads((source/'report.json').read_text());report['normalField']=stats;report['geometrySource']=str(source/'guardian-editable.blend');report['geometrySourceSha256']=hashlib.sha256((source/'guardian-editable.blend').read_bytes()).hexdigest();(out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');(out/'normal-field-report.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2)+'\n')
