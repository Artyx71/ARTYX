# Проверка повторной сборки по буферам, отдельно от вариации вычисленного Mikk tangent space.
import pathlib,json,struct,hashlib,sys
ROOT=pathlib.Path(__file__).resolve().parents[4]
OUT=pathlib.Path(sys.argv[sys.argv.index('--output')+1]).resolve() if '--output' in sys.argv else ROOT/'review/HF-04/quality-whale'
A=OUT/'staging'
B=pathlib.Path(sys.argv[sys.argv.index('--repeat')+1]).resolve() if '--repeat' in sys.argv else pathlib.Path('/home/artyx/.cache/artyx-hf-work/whale/repeat')
def parse(p):
 raw=p.read_bytes();n=struct.unpack_from('<I',raw,12)[0];return raw,json.loads(raw[20:20+n]),raw[28+n:]
report={}
for name in ['humpback-lod0.glb','humpback-lod2.glb','humpback-lod2-pbr-comparison.glb']:
 a,ad,ab=parse(A/name);b,bd,bb=parse(B/name);diff=[]
 for i,v in enumerate(ad['bufferViews']):
  w=bd['bufferViews'][i];av=ab[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']];bv=bb[w.get('byteOffset',0):w.get('byteOffset',0)+w['byteLength']]
  if av==bv:continue
  accessors=[k for k,x in enumerate(ad['accessors']) if x.get('bufferView')==i]
  semantics=[semantic for m in ad['meshes'] for p in m['primitives'] for semantic,k in p['attributes'].items() if k in accessors]
  assert semantics==['TANGENT'],(i,semantics)
  values_a=struct.unpack('<'+'f'*(len(av)//4),av);values_b=struct.unpack('<'+'f'*(len(bv)//4),bv);delta=max(abs(x-y) for x,y in zip(values_a,values_b));assert delta<.00011
  diff.append({'bufferView':i,'semantics':semantics,'maxComponentDelta':delta,'differentComponents':sum(x!=y for x,y in zip(values_a,values_b))})
 assert ad==bd
 report[name]={'first':hashlib.sha256(a).hexdigest(),'repeat':hashlib.sha256(b).hexdigest(),'byteIdentical':a==b,'jsonIdentical':ad==bd,'allGeometryAndImageBuffersExactExcept':diff}
OUT.joinpath('reproducibility.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
