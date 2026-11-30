"""Сверяет фактические corner normals после разрыва сглаживания на складках."""
import bpy,json,math,bmesh
from pathlib import Path
p=Path('review/WS-03/guardian/sculpt-r2/aligned');bpy.ops.wm.open_mainfile(filepath=str(p/'guardian-editable.blend'),load_ui=False);rows=[]
for level in [0,1,2]:
 o=bpy.data.objects[f'Guardian_LOD{level}'];m=o.data;m.calc_loop_triangles();normals=[x.vector.copy()for x in m.corner_normals];dots=[t.normal.dot(normals[li])for t in m.loop_triangles for li in t.loops]
 bm=bmesh.new();bm.from_mesh(m);rows.append({'level':level,'triangles':len(m.loop_triangles),'boundary':sum(e.is_boundary for e in bm.edges),'nonManifold':sum(not e.is_manifold for e in bm.edges),'zeroArea':sum(f.calc_area()<1e-10 for f in bm.faces),'negativeCornerNormals':sum(d<0 for d in dots),'minimumNormalDot':min(dots),'sharpEdges':sum(not e.smooth for e in bm.edges)});bm.free()
(p/'corner-audit.json').write_text(json.dumps(rows,indent=2));print(rows)
