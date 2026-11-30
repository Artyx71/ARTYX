"""Сверяет выбор UV bake с экспортным контрактом, не изменяя сетку."""
import bpy,json
from pathlib import Path
bpy.ops.wm.open_mainfile(filepath='review/WS-03/guardian/sculpt-r2/aligned/guardian-editable.blend',load_ui=False)
o=bpy.data.objects['Guardian_LOD0'];rows=[{'name':u.name,'activeRender':u.active_render,'sample':[list(u.data[i].uv)for i in range(6)]}for u in o.data.uv_layers];Path('review/WS-03/guardian/sculpt-r3/uv-layer-audit.json').write_text(json.dumps({'active':o.data.uv_layers.active.name,'layers':rows},indent=2));print(rows)
