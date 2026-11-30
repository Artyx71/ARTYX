"""Проверяет видимость реального quad и опоры, а не только проекцию центра."""
import bpy,json,sys
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
folder=Path('review/WS-05/workspace');bpy.ops.wm.open_mainfile(filepath=str(folder/'build/workspace-editable.blend'),load_ui=False)
parameters=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
probes=Path(parameters[0]) if parameters else folder/'camera-probes.json'
output=Path(parameters[1]) if len(parameters)>1 else folder/'geometry-check.json'
assembly=json.loads((folder/'build/assembly-report.json').read_text());data=json.loads(probes.read_text());root=Vector(assembly['originWorldThree']);screen=bpy.data.objects['DisplaySurface'];quad=[v.co.copy()for v in screen.data.vertices];center=sum(quad,Vector())/len(quad)
objects=[o for o in bpy.context.scene.objects if o.type=='MESH'];trees=[(o.name,BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get()))for o in objects]
rows=[]
for shot in data['shots']:
 delta=Vector(shot['eye'])-root;eye=Vector((delta.x,-delta.z,delta.y));hits=[]
 for point in [center]+[center+(p-center)*.98 for p in quad]:
  direction=(point-eye).normalized();intersections=[]
  for name,tree in trees:
   hit=tree.ray_cast(eye,direction,100)
   if hit[0]:intersections.append((hit[3],name))
  hits.append(min(intersections)if intersections else None)
 rows.append({'layout':shot['layout'],'second':shot['second'],'hits':hits,'screenUnoccluded':all(h and h[1]=='DisplaySurface'for h in hits)})
for name,contact in assembly['contacts'].items():
 points=contact['pointsWorld'];contact['boundsWorldThree']={'min':[min(p[i]for p in points)for i in range(3)],'max':[max(p[i]for p in points)for i in range(3)]}
minimum={'distance':1e9}
for probe in data['probes']:
 delta=Vector(probe['eye'])-root;eye=Vector((delta.x,-delta.z,delta.y))
 for name,tree in trees:
  hit=tree.find_nearest(eye)
  if hit[0] and hit[3]<minimum['distance']:minimum={'distance':hit[3],'mesh':name,'second':probe['second'],'layout':probe['layout']}
report={'screenRays':rows,'contacts':assembly['contacts'],'cameraProbes':len(data['probes']),'nearestCameraSurface':minimum};output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print([(r['layout'],r['second'],r['screenUnoccluded'])for r in rows])
assert all(r['screenUnoccluded']for r in rows),'Экран перекрыт геометрией рабочего места'
assert minimum['distance']>.045,'Камера пересекает ближнюю границу рабочего места'
