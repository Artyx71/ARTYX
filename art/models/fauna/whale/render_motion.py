# Нейтральные сравнения и позы после skin-деформации из настоящего runtime.
import bpy, json, math, os, pathlib, sys
from mathutils import Matrix, Vector
ART=pathlib.Path(__file__).resolve().parent
ROOT=ART.parents[3]
sys.path.insert(0,str(ART))
from render_whale import scene, views
from build_whale import xyz, unxyz
OUT=pathlib.Path(os.environ.get('ARTYX_WHALE_RENDER_DIR',ROOT/'review/FAUNA-V2/whale')).resolve()
FRAMES=OUT/'studio';FRAMES.mkdir(exist_ok=True)
poses=json.loads((OUT/'motion-validation.json').read_text())['frames']
C=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def matrix(values):return Matrix([values[i:i+4] for i in range(0,16,4)]).transposed()
def deform(objects,pose):
 names={o.name:o for o in objects}
 hull=names['humpback_body']
 for modifier in list(hull.modifiers):hull.modifiers.remove(modifier)
 bones=[matrix(values) for values in pose['bones']]
 stations=[-1.95,-.3,1.35,3,4.65,6.36,7.28]
 basis=hull.data.shape_keys.key_blocks[0] if hull.data.shape_keys else None
 for vertex in hull.data.vertices:
  p=Vector(unxyz(vertex.co));x=p.x;index=0
  while index<len(stations)-2 and x>stations[index+1]:index+=1
  blend=max(0,min(1,(x-stations[index])/(stations[index+1]-stations[index])))
  moved=(bones[index]@p)*(1-blend)+(bones[index+1]@p)*blend
  vertex.co=xyz(moved)
  if basis:basis.data[vertex.index].co=vertex.co
 for record in pose['objects']:
  obj=names.get(record['name'])
  if obj:obj.matrix_world=C@matrix(record['matrix'])@C.inverted()
 for name in ['fluke_blade_0','fluke_blade_1']:
  names[name].data.shape_keys.key_blocks[1].value=pose['flex']
 bpy.context.view_layer.update()
manifest={'samples':24,'resolution':[960,640],'fog':False,'postprocessing':False,'denoise':False,'frames':[]}
if '--after-only' in sys.argv:
 manifest=json.loads((OUT/'studio-manifest.json').read_text());manifest['frames']=[f for f in manifest['frames'] if '/before/' in f['model']]
if '--poses-only' in sys.argv:
 manifest=json.loads((OUT/'studio-manifest.json').read_text());manifest['frames']=[f for f in manifest['frames'] if f['pose']=='neutral']
for tag,path in [('before',OUT/'before/humpback-lod0-plain.glb'),('after',OUT/'staging/humpback-lod0.glb')]:
 if ('--poses-only' in sys.argv or '--after-only' in sys.argv) and tag=='before':continue
 selected_poses=[p for p in poses if p['name'] in ['up','down']] if tag=='after' else []
 if '--poses-only' not in sys.argv:selected_poses=[None,*selected_poses]
 for pose in selected_poses:
  objects,camera=scene(path)
  if pose:deform(objects,pose)
  bpy.context.scene.cycles.samples=24;bpy.context.scene.render.resolution_x=960;bpy.context.scene.render.resolution_y=640
  selected={'profile':views['profile'],'shoulder':((-3,-1,9),(-2.2,-.4,0),4.3),'throat':((-7,-8,6),(-3,-.4,0),7)} if pose is None else {'profile':views['profile']}
  for name,(position,target,scale) in selected.items():
   camera.location=xyz(position);camera.data.ortho_scale=scale
   camera.rotation_euler=(Vector(xyz(target))-camera.location).to_track_quat('-Z','Y').to_euler()
   frame=FRAMES/f'{tag}-{pose["name"] if pose else "neutral"}-{name}.png'
   bpy.context.scene.render.filepath=str(frame);bpy.ops.render.render(write_still=True)
   manifest['frames'].append({'file':str(frame.relative_to(OUT)),'model':str(path.relative_to(ROOT)),'pose':pose['name'] if pose else 'neutral','view':name})
   (OUT/'studio-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
