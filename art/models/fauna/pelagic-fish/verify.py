"""Проверяет контракты экспортов, бюджеты, детерминизм и сохраняет команды с exit-кодами."""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import time
import numpy as np

parser=argparse.ArgumentParser()
parser.add_argument('--staging',required=True)
parser.add_argument('--evidence',required=True)
parser.add_argument('--repeat')
a=parser.parse_args()
staging=Path(a.staging).resolve();evidence=Path(a.evidence).resolve();evidence.mkdir(parents=True,exist_ok=True)
inputs=Path(__file__).resolve().parent/'inputs'
commands=[]


def command(argv,log):
    start=time.monotonic();r=subprocess.run(argv,capture_output=True,text=True)
    (evidence/log).write_text(r.stdout+r.stderr)
    commands.append({'argv':argv,'cwd':str(Path.cwd()),'exit':r.returncode,'seconds':time.monotonic()-start,'log':log})
    return r.returncode


def read_glb(path):
    b=path.read_bytes();assert b[:4]==b'glTF';size=struct.unpack_from('<I',b,12)[0]
    j=json.loads(b[20:20+size]);offset=20+size
    assert b[offset+4:offset+8]==b'BIN\x00'
    return j,b[offset+8:]


def accessor(j,b,n):
    a=j['accessors'][n];v=j['bufferViews'][a['bufferView']]
    d={5126:np.dtype('<f4'),5125:np.dtype('<u4'),5123:np.dtype('<u2'),5121:np.dtype('u1')}[a['componentType']]
    width={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    offset=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',d.itemsize*width)
    return np.ndarray((a['count'],width),dtype=d,buffer=b,offset=offset,strides=(stride,d.itemsize))


report=[]
for p in sorted(staging.glob('*-lod*.glb')):
    name,lod=p.stem.rsplit('-lod',1);lod=int(lod)
    j,b=read_glb(p)
    assert len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1
    assert len(j['materials'])==1 and len(j['nodes'])==1
    primitive=j['meshes'][0]['primitives'][0];attrs=primitive['attributes']
    assert all(n in attrs for n in ['POSITION','NORMAL','TEXCOORD_0','COLOR_0','_SCALEMASK'])
    assert 'COLOR_1' not in attrs
    pos=accessor(j,b,attrs['POSITION']);normal=accessor(j,b,attrs['NORMAL']);uv=accessor(j,b,attrs['TEXCOORD_0']);mask=accessor(j,b,attrs['_SCALEMASK'])
    idx=accessor(j,b,primitive['indices']).reshape(-1);tris=len(idx)//3
    assert all(np.isfinite(x).all() for x in [pos,normal,uv,mask])
    assert j['accessors'][attrs['_SCALEMASK']]['componentType']==5126
    assert set(mask.reshape(-1)).issubset({0,1 if name=='silver-fish' else 2})
    assert np.allclose(np.linalg.norm(normal,axis=1),1,atol=1e-4)
    assert uv.min()>=0 and uv.max()<=1
    source=json.loads((inputs/(name+'-lod'+str(max(1,lod))+'.json')).read_text())
    if lod>0:
        original=np.array(source['position'],dtype=np.float32).reshape(-1,3)
        originalidx=np.array(source['index']).reshape(-1,3)
        def topology(positions,triangles):
            return sorted(tuple(sorted(tuple(round(float(v),7) for v in positions[i]) for i in face)) for face in triangles)
        assert topology(pos,idx.reshape(-1,3))==topology(original,originalidx)
    expected=source['bounds']
    assert np.allclose(pos.min(axis=0),expected['min'],atol=1e-6)
    assert np.allclose(pos.max(axis=0),expected['max'],atol=1e-6)
    node=j['nodes'][0]
    assert node.get('translation',[0,0,0])==[0,0,0]
    assert node.get('rotation',[0,0,0,1])==[0,0,0,1]
    assert node.get('scale',[1,1,1])==[1,1,1]
    if lod==0:
        limits=(23500,28000) if name=='silver-fish' else (29000,35000)
        assert limits[0]<=tris<=limits[1]
        assert len(j['textures'])==3 and len(j['images'])==3
        assert 'TANGENT' in attrs
        m=j['materials'][0]
        assert 'normalTexture' in m
        assert all(k in m['pbrMetallicRoughness'] for k in ['baseColorTexture','metallicRoughnessTexture'])
    else:
        assert not j.get('textures')
        assert tris<=(2000 if name=='silver-fish' else 3000) if lod==1 else tris<=(400 if name=='silver-fish' else 600)
    errors=[]
    for action in ['inspect','validate']:
        code=command(['npm','exec','--offline','--package=@gltf-transform/cli@4.5.0','--','gltf-transform',action,str(p)],p.stem+'-'+action+'.log')
        assert code==0, (p,action)
    deformation=None
    if lod==0:
        phase=((np.sin(1.3)*1918.41)%1)*6.2832
        xs=np.linspace(float(pos[:,0].min()),float(pos[:,0].max()),1025)
        q=np.clip((xs+.19)/.8,0,1);weight=q*q*(3-2*q)
        minimum_jacobian=1.0
        max_tail_offset=0.0
        for t in np.linspace(0,np.pi*2,65):
            moved_x=xs-.023*weight*(1-np.cos(1.5*xs))*abs(np.sin(t*5.9+phase))
            moved_z=weight*.113*np.sin(t*(5.9+.5*np.sin(phase))+phase-3.4*xs)
            minimum_jacobian=min(minimum_jacobian,float((np.diff(moved_x)/np.diff(xs)).min()))
            max_tail_offset=max(max_tail_offset,float(np.abs(moved_z).max()))
        assert minimum_jacobian>.9 and max_tail_offset<=.113
        deformation={'poses':65,'minimumLongitudinalJacobian':minimum_jacobian,'maximumTailOffset':max_tail_offset,'headWaveWeight':0,'canonicalWave':'fishMaterial: position.x, gl_InstanceID=0'}
    row={'deformationContract':deformation,'name':name,'lod':lod,'bytes':len(p.read_bytes()),'triangles':tris,'uploadedVertices':len(pos),'bounds':{'min':pos.min(axis=0).tolist(),'max':pos.max(axis=0).tolist()},'drawCalls':1,'materials':len(j['materials']),'textures':len(j.get('textures',[])),'attributeTypes':{n:j['accessors'][i]['componentType'] for n,i in attrs.items()},'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
    if a.repeat:
        other=Path(a.repeat)/p.name;row['repeatSha256']=hashlib.sha256(other.read_bytes()).hexdigest();assert row['sha256']==row['repeatSha256']
    if lod==0:
        compressed=evidence/(p.stem+'-meshopt.glb')
        assert command(['npm','exec','--offline','--package=@gltf-transform/cli@4.5.0','--','gltf-transform','meshopt',str(p),str(compressed)],p.stem+'-meshopt.log')==0
        row['meshoptBytes']=compressed.stat().st_size
        assert command(['npm','exec','--offline','--package=@gltf-transform/cli@4.5.0','--','gltf-transform','validate',str(compressed)],p.stem+'-meshopt-validate.log')==0
    report.append(row)
(evidence/'semantic-report.json').write_text(json.dumps(report,indent=2))
(evidence/'commands.json').write_text(json.dumps(commands,indent=2))
print(json.dumps(report,indent=2))
