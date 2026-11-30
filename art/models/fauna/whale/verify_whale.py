# Проверка именованных суставов, размеров и оболочки по реальным импортированным GLB.
import bpy, pathlib, json, math, hashlib
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import sys
ART=pathlib.Path(__file__).resolve().parent;ROOT=ART.parents[3]
sys.path.insert(0,str(ART));from build_whale import xyz,unxyz,P,STAGING,OUT

def load(path):
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(path));objects=list(bpy.context.scene.objects)
 for o in objects:
  if o.animation_data:o.animation_data_clear()
  if o.type=='MESH' and o.data.shape_keys:
   for k in o.data.shape_keys.key_blocks[1:]:k.value=0
   o.data.shape_keys.animation_data_clear()
  if o.name=='flukes':o.location=xyz((6.36,.24,0))
  if o.name=='dorsal_fin':o.location=xyz((2.16,0,0))
  if o.name in ['flukes','dorsal_fin','pectoral_0','pectoral_1']:o.rotation_mode='QUATERNION';o.rotation_quaternion=(1,0,0,0)
 bpy.context.view_layer.update();return objects
baseline=load(ROOT/P['reference_glb']);verts=[];faces=[]
for o in baseline:
 if o.type!='MESH':continue
 o.data.calc_loop_triangles();start=len(verts);verts.extend(o.matrix_world@v.co for v in o.data.vertices);faces.extend(tuple(start+i for i in t.vertices) for t in o.data.loop_triangles)
tree=BVHTree.FromPolygons(verts,faces,all_triangles=True);base_bounds=[[min(unxyz(v)[k] for v in verts) for k in range(3)],[max(unxyz(v)[k] for v in verts) for k in range(3)]]
report={'baseline':{'vertices':len(verts),'triangles':len(faces),'neutral_bounds':base_bounds},'lods':[]}
for lod,budget in [('lod0',P.get('target_triangles',300000)),('lod2',10000)]:
 objects=load(STAGING/('humpback-'+lod+'.glb'));names={o.name:o for o in objects};expected=['humpback_body','dorsal_fin','pectoral_0_mesh','pectoral_1_mesh','fluke_blade_0','fluke_blade_1','head_details'];assert all(n in names for n in expected)
 tris=0;points=[];mesh_reports=[];expansion={'maxNearestSigned':-1e9};negative=0
 for name in expected:
  o=names[name];o.data.calc_loop_triangles();tris+=len(o.data.loop_triangles);worst=-1e9
  for v in o.data.vertices:
   world=o.matrix_world@v.co;points.append(unxyz(world));near,normal,_,dist=tree.find_nearest(world);signed=(world-near).dot(normal)
   worst=max(worst,signed)
   if signed>expansion['maxNearestSigned']:expansion={'maxNearestSigned':signed,'point':list(unxyz(world)),'mesh':name,'nearestUnsigned':dist}
   assert all(math.isfinite(x) for x in world)
  mesh_reports.append({'name':name,'triangles':len(o.data.loop_triangles),'vertices':len(o.data.vertices),'maxNearestSigned':worst,'position':list(unxyz(o.location)),'parent':o.parent.name if o.parent else None,'uv':len(o.data.uv_layers),'shape_keys':list(o.data.shape_keys.key_blocks.keys())[1:] if o.data.shape_keys else []})
 assert tris<=budget,(lod,tris)
 if lod=='lod0':assert tris>=budget*.8,(lod,tris)
 for name,anchor in P['anchors'].items():assert max(abs(a-b) for a,b in zip(unxyz(names[name].location),anchor))<1e-5
 for name in ['humpback_body','pectoral_0_mesh','pectoral_1_mesh','fluke_blade_0','fluke_blade_1','head_details']:assert names[name].location.length<1e-6
 assert len(names['humpback_body'].data.shape_keys.key_blocks)==3
 assert all(len(names[n].data.shape_keys.key_blocks)==2 for n in ['fluke_blade_0','fluke_blade_1'])
 assert expansion['maxNearestSigned']<=P['clearance_max_expansion_m'],expansion
 bounds=[[min(p[k] for p in points) for k in range(3)],[max(p[k] for p in points) for k in range(3)]]
 report['lods'].append({'lod':lod,'triangles':tris,'bounds':bounds,'nearestSurfaceExpansion':expansion,'meshes':mesh_reports})
OUT.joinpath('geometry-validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({r['lod']:r['nearestSurfaceExpansion'] for r in report['lods']},indent=2))
