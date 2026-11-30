"""Проверяет согласованность сглаженных вершин и геометрических нормалей."""
import bpy,json,math
from pathlib import Path
bpy.ops.wm.open_mainfile(filepath='review/WS-03/guardian/sculpt-r2/aligned/guardian-editable.blend',load_ui=False)
o=bpy.data.objects['Guardian_LOD0'];o.data.calc_loop_triangles();rows=[]
for t in o.data.loop_triangles:
 dot=min(t.normal.dot(o.data.vertices[i].normal)for i in t.vertices)
 if dot<.3:rows.append({'dot':dot,'center':list(t.center),'vertices':list(t.vertices)})
Path('review/WS-03/guardian/sculpt-r2/normal-geometry.json').write_text(json.dumps({'count':len(rows),'negative':sum(r['dot']<0 for r in rows),'examples':sorted(rows,key=lambda r:r['dot'])[:50]},indent=2))
