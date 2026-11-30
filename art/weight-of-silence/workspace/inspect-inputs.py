"""Измеряет точные донорские меши до сборки рабочего места."""
import bpy,json
from pathlib import Path
from mathutils import Vector
root=Path('review/WS-02/assets')
paths=[root/'source'/name/(name+'_1k.gltf') for name in ['wooden_table_02','painted_wooden_chair_01','desk_lamp_arm_01']]+[root/'original/original-laptop.glb']
rows=[]
for path in paths:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(path))
 row={'path':str(path),'objects':[]}
 for obj in bpy.context.scene.objects:
  if obj.type!='MESH':continue
  pts=[obj.matrix_world@Vector(c) for c in obj.bound_box]
  item={'name':obj.name,'min':[min(p[a]for p in pts)for a in range(3)],'max':[max(p[a]for p in pts)for a in range(3)],'materials':[m.name for m in obj.data.materials if m]}
  if obj.name=='DisplaySurface':item['vertices']=[list(obj.matrix_world@v.co)for v in obj.data.vertices];item['uv']=[list(x.uv)for x in obj.data.uv_layers.active.data]
  row['objects'].append(item)
 rows.append(row)
Path('review/WS-05/workspace/input-inspection.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
