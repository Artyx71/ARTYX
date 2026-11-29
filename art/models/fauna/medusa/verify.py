"""Проверяет имена, локальные базы, морфы, pulse, LINES, геометрию и пределы LOD медузы."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess
import time
import numpy as np

p=argparse.ArgumentParser();p.add_argument('--staging',required=True);p.add_argument('--evidence',required=True);p.add_argument('--repeat')
a=p.parse_args();staging=Path(a.staging).resolve();evidence=Path(a.evidence).resolve();commands=[];reports=[]
source=json.loads((Path(__file__).resolve().parent/'inputs/before.json').read_text())


def glb(path):
    data=path.read_bytes();n=struct.unpack_from('<I',data,12)[0];return json.loads(data[20:20+n]),data[28+n:]


def accessor(j,b,n):
    x=j['accessors'][n];v=j['bufferViews'][x['bufferView']];d={5126:np.dtype('<f4'),5125:np.dtype('<u4'),5123:np.dtype('<u2'),5121:np.dtype('u1')}[x['componentType']];size={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[x['type']]
    return np.ndarray((x['count'],size),dtype=d,buffer=b,offset=v.get('byteOffset',0)+x.get('byteOffset',0),strides=(v.get('byteStride',d.itemsize*size),d.itemsize))


def phases(j,b):
    nodes={n['name']:n for n in j['nodes']};frames=[]
    for phase in np.linspace(0,math.tau,65):
        stroke=.68*math.sin(phase)+.32*math.sin(2*phase-.68);w=1+.096*stroke
        lo=np.full(3,np.inf);hi=np.full(3,-np.inf)
        for name in ['gelatinous_umbrella','radial_canals','reproductive_organs','oral_arms','marginal_tentacles']:
            node=nodes[name];primitive=j['meshes'][node['mesh']]['primitives'][0]
            pos=accessor(j,b,primitive['attributes']['POSITION']).astype(np.float64)
            targets=primitive.get('targets',[])
            if targets:
                for target,weight in zip(targets,[math.cos(phase-.55),math.sin(phase-.55)]):pos+=weight*accessor(j,b,target['POSITION'])
            scale=np.array([w,1-(.024 if name in ['oral_arms','marginal_tentacles'] else .134)*stroke,w]);pos*=scale
            lo=np.minimum(lo,pos.min(axis=0));hi=np.maximum(hi,pos.max(axis=0))
        frames.append({'phase':float(phase),'min':lo.tolist(),'max':hi.tolist()})
    return frames


def command(argv,log):
    t=time.monotonic();r=subprocess.run(argv,capture_output=True,text=True);(evidence/log).write_text(r.stdout+r.stderr);commands.append({'argv':argv,'cwd':str(Path.cwd()),'exit':r.returncode,'seconds':time.monotonic()-t,'log':log});assert r.returncode==0,(argv,r.returncode)


expected={'before':24728,'lod0':33880,'lod1':9248,'lod2':1486}
for label in ['before','lod0','lod1','lod2']:
    path=staging/('jelly-'+label+'.glb');j,b=glb(path);nodes={n['name']:n for n in j['nodes']}
    assert set(nodes)=={'jellyfish','mesoglea','trailing_tissues','gelatinous_umbrella','radial_canals','reproductive_organs','oral_arms','marginal_tentacles'}
    for name,node in nodes.items():
        assert node.get('translation',[0,0,0])==[0,0,0],name
        assert node.get('rotation',[0,0,0,1])==[0,0,0,1],name
        assert node.get('scale',[1,1,1])==[1,1,1],name
    parent={child:i for i,node in enumerate(j['nodes']) for child in node.get('children',[])}
    for name in ['gelatinous_umbrella','radial_canals','reproductive_organs']:assert j['nodes'][parent[j['nodes'].index(nodes[name])]]['name']=='mesoglea'
    for name in ['oral_arms','marginal_tentacles']:assert j['nodes'][parent[j['nodes'].index(nodes[name])]]['name']=='trailing_tissues'
    assert len(j['materials'])==5
    for mat in j['materials']:assert mat['alphaMode']=='BLEND' and mat['doubleSided']
    triangles=lines=vertices=0;details=[]
    for name,node in nodes.items():
        if 'mesh' not in node:continue
        mesh=j['meshes'][node['mesh']];assert len(mesh['primitives'])==1;primitive=mesh['primitives'][0];pos=accessor(j,b,primitive['attributes']['POSITION']);vertices+=len(pos);assert np.isfinite(pos).all()
        count=j['accessors'][primitive['indices']]['count'];mode=primitive.get('mode',4)
        if mode==1:lines+=count//2
        else:assert mode==4;triangles+=count//3
        targets=primitive.get('targets',[])
        if name in ['oral_arms','marginal_tentacles']:
            assert len(targets)==2;assert mesh['extras']['targetNames']==['wave_cos','wave_sin']
            x,y,z=pos.astype(np.float64).T;d=np.maximum(0,-y-.1)
            for target,offset in zip(targets,[0,math.pi/2]):
                actual=accessor(j,b,target['POSITION']);phase=.61*np.arctan2(z,x)-1.75*d+offset
                wanted=np.array([d*(.135*np.cos(phase)+.037*np.sin(2.3*d+phase)),.043*d*np.sin(phase),.092*d*np.sin(phase+.85)]).T
                assert np.max(np.abs(actual-wanted))<5e-7,(name,np.max(np.abs(actual-wanted)))
                if label=='lod0':assert 'NORMAL' in target
            morph_names=['wave_cos','wave_sin']
        else:assert not targets;morph_names=[]
        if name=='gelatinous_umbrella':
            original=np.array(next(p for p in source['parts'] if p['name']==name)['positions']).reshape(-1,3)
            assert np.all(pos.min(axis=0)>=original.min(axis=0)-1e-6)
            assert np.all(pos.max(axis=0)<=original.max(axis=0)+1e-6)
            radius=float(np.linalg.norm(pos[:,[0,2]],axis=1).max());originalradius=float(np.linalg.norm(original[:,[0,2]],axis=1).max())
            assert radius<=originalradius+.0001,(radius,originalradius)
        details.append({'name':name,'mode':'LINES' if mode==1 else 'TRIANGLES','vertices':len(pos),'morphOrder':morph_names,'morphAttributes':[list(t) for t in targets]})
    assert triangles==expected[label],(label,triangles)
    clip=j['animations'];assert len(clip)==1 and clip[0]['name']=='pulse';assert len(clip[0]['channels'])==4
    for channel in clip[0]['channels']:
        sampler=clip[0]['samplers'][channel['sampler']];times=accessor(j,b,sampler['input']).reshape(-1);values=accessor(j,b,sampler['output']);name=j['nodes'][channel['target']['node']]['name'];kind=channel['target']['path'];assert len(times)==49
        angle=times*.9
        if kind=='weights':expectedvalues=np.stack([np.cos(angle-.55),np.sin(angle-.55)],axis=1).reshape(-1,1)
        else:
            stroke=.68*np.sin(angle)+.32*np.sin(2*angle-.68);width=1+.096*stroke;height=1-(.134 if name=='mesoglea' else .024)*stroke;expectedvalues=np.stack([width,height,width],axis=1)
        assert np.max(np.abs(values-expectedvalues))<2e-6,(name,kind)
    report={'label':label,'triangles':triangles,'lines':lines,'vertices':vertices,'meshes':5,'materials':5,'primitiveCalls':5,'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'meshesDetail':details,'activePhases':phases(j,b)}
    if a.repeat:
        other=Path(a.repeat)/path.name;report['repeatSha256']=hashlib.sha256(other.read_bytes()).hexdigest();assert report['sha256']==report['repeatSha256']
    for action in ['inspect','validate']:command(['npm','exec','--offline','--package=@gltf-transform/cli@4.5.0','--','gltf-transform',action,str(path)],path.stem+'-'+action+'.log')
    if label=='lod0':
        compressed=evidence/'jelly-lod0-meshopt.glb';command(['npm','exec','--offline','--package=@gltf-transform/cli@4.5.0','--','gltf-transform','meshopt',str(path),str(compressed)],'meshopt.log');report['meshoptBytes']=compressed.stat().st_size;command(['npm','exec','--offline','--package=@gltf-transform/cli@4.5.0','--','gltf-transform','validate',str(compressed)],'meshopt-validate.log')
    reports.append(report)
def original_phases(data):
    frames=[]
    for angle in np.linspace(0,math.tau,65):
        stroke=.68*math.sin(angle)+.32*math.sin(2*angle-.68);w=1+.096*stroke;lo=np.full(3,np.inf);hi=np.full(3,-np.inf)
        for part in data['parts']:
            pos=np.array(part['positions'],dtype=np.float64).reshape(-1,3)
            for target,weight in zip(part['morph'],[math.cos(angle-.55),math.sin(angle-.55)]):pos+=weight*np.array(target).reshape(-1,3)
            pos*=np.array([w,1-(.024 if part['parent']=='trailing_tissues' else .134)*stroke,w]);lo=np.minimum(lo,pos.min(axis=0));hi=np.maximum(hi,pos.max(axis=0))
        frames.append({'phase':float(angle),'min':lo.tolist(),'max':hi.tolist()})
    return frames
reference=reports[0]['activePhases']
for item in reports[1:]:
    maximum=0
    ref=original_phases(json.loads((Path(__file__).resolve().parent/'inputs/lod1.json').read_text())) if item['label']=='lod1' else reference
    for before,after in zip(ref,item['activePhases']):
        maximum=max(maximum,max(np.array(before['min'])-np.array(after['min'])),max(np.array(after['max'])-np.array(before['max'])))
    item['maximumActiveBoundsExpansionVsOriginal']=float(maximum)
    item['boundsReference']='original far' if item['label']=='lod1' else 'original near'
    assert maximum<1e-6,(item['label'],maximum)
(evidence/'semantic-report.json').write_text(json.dumps(reports,indent=2));(evidence/'commands.json').write_text(json.dumps(commands,indent=2))
print('PASS: имена, локальные базы, порядок и формула morph, четыре канала pulse, бюджеты, материалы, LINES и валидация')
