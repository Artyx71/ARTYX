"""Проверка сохранения свободного центрального сечения люка в исходной Blender-сборке."""
from pathlib import Path
import bpy,json
from mathutils import Vector
import argparse,sys
root=Path(__file__).resolve().parents[3]
parser=argparse.ArgumentParser()
parser.add_argument('--directory',type=Path,default=root/'review/HF-05/exterior/revision2')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
args.directory=args.directory.resolve()
bpy.ops.wm.open_mainfile(filepath=str(args.directory/'staging/exterior-lod0.blend'))
violations=[]
# Контрольный объём выше порога, внутри исходного свободного проёма.
minimum=(-.59,.34,2.70)
maximum=(.59,2.30,3.70)
for ob in bpy.data.objects:
 if ob.type!='MESH' or not ob.get('hf05_detail'):continue
 pts=[ob.matrix_world@Vector(c) for c in ob.bound_box]
 lows=[min((p.x,p.z,-p.y)[a] for p in pts) for a in range(3)]
 highs=[max((p.x,p.z,-p.y)[a] for p in pts) for a in range(3)]
 if all(highs[a]>minimum[a] and lows[a]<maximum[a] for a in range(3)):
  for face in ob.data.polygons:
   coords=[ob.matrix_world@ob.data.vertices[i].co for i in face.vertices]
   low=[min((p.x,p.z,-p.y)[a] for p in coords) for a in range(3)]
   high=[max((p.x,p.z,-p.y)[a] for p in coords) for a in range(3)]
   if all(high[a]>minimum[a] and low[a]<maximum[a] for a in range(3)):
    violations.append({'name':ob.name,'face':face.index,'min':low,'max':high})
report={'volume':{'min':minimum,'max':maximum},'intersections':violations}
(args.directory/'passage-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
assert not violations,violations
print('PASS',report)
