"""Воспроизводимая медуза с двойной стенкой, тканями и реальными morph targets, Blender 4.5.3."""
import argparse
import json
import math
from pathlib import Path
import struct
import sys
import bpy
import numpy as np
from mathutils import Vector

p=argparse.ArgumentParser();p.add_argument('--out',required=True);p.add_argument('--evidence',required=True)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
root=Path(__file__).resolve().parent;out=Path(a.out).resolve();evidence=Path(a.evidence).resolve()
sys.path.insert(0, str(root))
from pulse import pulse_scale, pulse_weights
out.mkdir(parents=True,exist_ok=True);evidence.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene;scene.unit_settings.system='METRIC'
TAU=math.tau
PROFILE=[(.002,.627),(.16,.623),(.34,.601),(.53,.549),(.71,.466),(.86,.339),(.956,.195),(.996,.059),(1,-.036),(.984,-.105),(.964,-.147),(.945,-.127),(.957,-.055),(.96,.047),(.923,.17),(.82,.286),(.681,.373),(.52,.418),(.34,.443),(.16,.451),(.002,.453)]
source=json.loads((root/'inputs/before.json').read_text());middle=json.loads((root/'inputs/lod1.json').read_text())


def rgb(code):
    values=[int(code[i:i+2],16)/255 for i in (1,3,5)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values)


def mix(a,b,t):return tuple(x*(1-t)+y*t for x,y in zip(a,b))


def smooth(a,b,v):
    t=max(0,min(1,(v-a)/(b-a)));return t*t*(3-2*t)


def bounds(positions):
    ar=np.asarray(positions);return {'min':ar.min(axis=0).tolist(),'max':ar.max(axis=0).tolist()}


def morph(p,offset):
    x,y,z=p;d=max(0,-y-.1);phase=.61*math.atan2(z,x)-1.75*d+offset
    return (d*(.135*math.cos(phase)+.037*math.sin(2.3*d+phase)),.043*d*math.sin(phase),.092*d*math.sin(phase+.85))


class Mesh:
    def __init__(self,name,group,material,order=0):
        self.name=name;self.group=group;self.material=material;self.order=order
        self.v=[];self.f=[];self.edges=[];self.c=[];self.uv=[];self.parts={}

    def vertex(self,p,color=(.7,.7,.7),uv=(0,0)):
        self.v.append(tuple(float(x) for x in p));self.c.append((*color[:3],float(color[3]) if len(color)>3 else 1));self.uv.append(uv);return len(self.v)-1

    def quad(self,a,b,c,d):self.f.extend([(a,b,c),(a,c,d)])

    def clean(self):
        self.f=[f for f in self.f if (Vector(self.v[f[1]])-Vector(self.v[f[0]])).cross(Vector(self.v[f[2]])-Vector(self.v[f[0]])).length_squared>1e-22]

    def clamp(self,box):
        lo,hi=np.array(box['min']),np.array(box['max']);self.v=[tuple(p) for p in np.clip(np.array(self.v),lo,hi)]

    def tube(self,points,radii,around,color,flatten=1,closed=False):
        start=len(self.v);n=len(points)
        for j,point in enumerate(points):
            tangent=(Vector(points[min(j+1,n-1)])-Vector(points[max(0,j-1)])).normalized()
            axis=Vector((0,1,0)) if abs(tangent.y)<.95 else Vector((1,0,0))
            u=tangent.cross(axis).normalized();v=tangent.cross(u).normalized()
            for k in range(around):
                angle=k/around*TAU;delta=(u*math.cos(angle)+v*math.sin(angle))*radii[j];delta.y*=flatten
                self.vertex(Vector(point)+delta,color,(j/max(1,n-1),k/around))
                if j:
                    i=start+j*around+k;l=start+j*around+(k+1)%around
                    self.quad(i-around,l-around,l,i)
        if closed:
            for j,flip in [(0,True),(n-1,False)]:
                for k in range(1,around-1):
                    tri=(start+j*around,start+j*around+k,start+j*around+k+1)
                    self.f.append(tuple(reversed(tri)) if flip else tri)

    def object(self,parent,materials,moving=False):
        mesh=bpy.data.meshes.new(self.name);mesh.from_pydata([(x,-z,y) for x,y,z in self.v],self.edges,self.f);mesh.update()
        col=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
        for i,c in enumerate(self.c):col.data[i].color=c
        uv=mesh.uv_layers.new(name='UVMap')
        for poly in mesh.polygons:
            poly.use_smooth=True
            for loop in poly.loop_indices:uv.data[loop].uv=self.uv[mesh.loops[loop].vertex_index]
        obj=bpy.data.objects.new(self.name,mesh);scene.collection.objects.link(obj);obj.parent=parent
        mesh.materials.append(materials[self.material]);obj['renderOrder']=self.order;obj['depthWrite']=False;obj['forceSinglePass']=True
        obj['canonicalBasis']='Three.js Y-up; Blender (x,-z,y); local identity'
        if moving:
            obj.shape_key_add(name='Basis')
            for name,offset in [('wave_cos',0),('wave_sin',math.pi/2)]:
                key=obj.shape_key_add(name=name);key.slider_min=-1;key.slider_max=1
                for i,point in enumerate(self.v):
                    dx,dy,dz=morph(point,offset);x,y,z=point;key.data[i].co=(x+dx,-z-dz,y+dy)
        return obj


def part(name,which=source):return next(x for x in which['parts'] if x['name']==name)


material_specs={}

def mat(name,opacity,roughness):
    material=bpy.data.materials.new(name);material.use_nodes=True;material.use_backface_culling=False;material.surface_render_method='DITHERED'
    nodes=material.node_tree.nodes;bsdf=nodes.get('Principled BSDF');bsdf.inputs['Roughness'].default_value=roughness;bsdf.inputs['Metallic'].default_value=0;bsdf.inputs['IOR'].default_value=1.34;bsdf.inputs['Alpha'].default_value=opacity
    col=nodes.new('ShaderNodeVertexColor');col.layer_name='Color';material.node_tree.links.new(col.outputs['Color'],bsdf.inputs['Base Color'])
    alpha=nodes.new('ShaderNodeMath');alpha.operation='MULTIPLY';alpha.inputs[1].default_value=opacity
    material.node_tree.links.new(col.outputs['Alpha'],alpha.inputs[0]);material.node_tree.links.new(alpha.outputs[0],bsdf.inputs['Alpha'])
    material_specs[name]={'opacity':opacity,'roughness':roughness}
    material.diffuse_color=(.7,.75,.72,opacity)
    return material


materials={'shell':mat('Mesoglea_Pearl_Transparent',.26,.22),'organs':mat('Reproductive_Tissue_Transparent',.61,.37),'canals':mat('Gastrovascular_Canals_Transparent',.47,.32),'oral':mat('Folded_Oral_Tissues_Transparent',.63,.35),'tentacles':mat('Marginal_Filaments_Transparent',.55,.31)}


baseline_materials={}
for key,partname in [('shell','gelatinous_umbrella'),('organs','organ_0'),('canals','radial_canals'),('oral','oral_arms'),('tentacles','marginal_tentacles')]:
    original=part(partname)['material'];baseline_materials[key]=mat('Before_'+key,original['opacity'],original['roughness'])


def profile_sample(index):
    i=min(len(PROFILE)-2,int(index));t=index-i
    # Эрмитова интерполяция формирует непрерывный изгиб стенок и завёрнутой кромки.
    out=[]
    for k in [0,1]:
        v0,v1=PROFILE[i][k],PROFILE[i+1][k]
        m0=(PROFILE[i+1][k]-PROFILE[max(0,i-1)][k])*.5
        m1=(PROFILE[min(len(PROFILE)-1,i+2)][k]-PROFILE[i][k])*.5
        v=(2*t**3-3*t*t+1)*v0+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*v1+(t**3-t*t)*m1
        out.append(max(min(v0,v1),min(max(v0,v1),v)))
    return out


def shell(lod):
    obj=Mesh('gelatinous_umbrella','mesoglea','shell',2)
    around=192 if lod==0 else 20
    profile=[profile_sample(i/4) for i in range(81)] if lod==0 else [PROFILE[i] for i in [0,2,4,6,8,9,10,11,12,14,16,18,20]]
    core,rim=rgb('#bda9a4'),rgb('#d5e9dc')
    for j,(r,y) in enumerate(profile):
        for k in range(around+1):
            a=k/around*TAU;hem=1-smooth(-.12,.29,y);arc=8*a+.12*math.sin(4*a)
            fringe=hem*(.029*math.cos(arc)+.018*math.cos(2*arc+.4))
            ridge=.012*math.cos(arc)*r+.009*math.sin(3*a+.2)*r
            height=y
            if lod==0:
                # Радиальная мускулатура и шестнадцать краевых лопастей формируют объём мезоглеи.
                skirt=smooth(.58,.92,r)*(1-smooth(.29,.47,y))
                muscle=.014*math.cos(16*a+.3*math.sin(4*a))*math.sin(math.pi*min(1,r))**2
                inner=(1-smooth(.24,.41,y))*smooth(.69,.99,r)
                folds=.0045*inner*math.cos(64*a+3*r+.3*math.sin(16*a))
                height+=muscle+.011*skirt*math.cos(32*a+.42)+folds
                ridge+=.006*skirt*math.cos(16*a+.16*math.sin(8*a))
            c=mix(core,rim,.47+.31*hem+.16*r*math.cos(arc)**8)
            c=mix(c,rgb('#c1d3d5'),.055*(.5+.5*math.cos(4*a)))
            obj.vertex((r*math.cos(a)*(1+ridge),height+fringe,r*math.sin(a)*(1+ridge)),c,(k/around,j/(len(profile)-1)))
            if j and k:
                n=j*(around+1)+k;obj.quad(n-around-2,n-around-1,n,n-1)
    for j,flip in [(0,True),(len(profile)-1,False)]:
        center=obj.vertex((0,profile[j][1],0),mix(core,rim,.5),(.5,0))
        for k in range(around):
            tri=(center,j*(around+1)+k,j*(around+1)+k+1);obj.f.append(tuple(reversed(tri)) if flip else tri)
    obj.clamp(part('gelatinous_umbrella')['bounds'])
    if lod==0:
        # Краевые лопасти укладываются в прежний радиальный габарит купола.
        reference=np.asarray(part('gelatinous_umbrella')['positions']).reshape(-1,3)
        max_radius=float(np.linalg.norm(reference[:,[0,2]],axis=1).max())-2e-6
        points=[]
        for x,y,z in obj.v:
            radius=max(1e-12,math.hypot(x,z))
            scale=min(1,max_radius/radius)
            points.append((x*scale,y,z*scale))
        obj.v=points
    obj.clean()
    return obj


def canalpoint(r,a):
    inner=list(reversed(PROFILE[12:]));i=next((j for j in range(1,len(inner)) if inner[j][0]>=r),len(inner)-1)
    ra,ya=inner[i-1];rb,yb=inner[i];t=max(0,min(1,(r-ra)/(rb-ra)));y=ya+(yb-ya)*t+.018
    return (r*math.cos(a),y,r*math.sin(a))


def canals(lod):
    obj=Mesh('radial_canals','mesoglea','canals',1);paths=[]
    for i in range(16):
        a=i/16*TAU;radial_steps=32 if lod==0 else 4
        paths.append([canalpoint(.18+j/radial_steps*.75,a) for j in range(radial_steps+1)])
        if i%2==0:
            for branch in [-1,1]:
                steps=12 if lod==0 else 2
                paths.append([canalpoint(.57+j/steps*.36,a+branch*j/steps*.11) for j in range(steps+1)])
                if lod==0:
                    # Вторичные ветви сходятся с краевым кольцом, сохраняя просветы между каналами.
                    paths.append([canalpoint(.77+j/10*.16,a+branch*(.061+.075*j/10)) for j in range(11)])
                    paths.append([canalpoint(.68+j/12*.24,a+branch*(.035-.067*j/12)) for j in range(13)])
    segments=128 if lod==0 else 20;ring=[canalpoint(.93,j/segments*TAU) for j in range(segments+1)];paths.append(ring)
    for i,path in enumerate(paths):
        if lod==0:
            radius=.0032 if i==len(paths)-1 else .0018 if len(path)<=13 else .0027
            obj.tube(path,[radius]*len(path),6,rgb('#d5d9bd'),closed=i<len(paths)-1)
        else:
            for a,b in zip(path[:-1],path[1:]):
                k=obj.vertex(a,rgb('#d5d9bd'));obj.vertex(b,rgb('#d5d9bd'));obj.edges.append((k,k+1))
    obj.clean();return obj


def organs(lod):
    obj=Mesh('reproductive_organs','mesoglea','organs',1)
    along,around=(72,14) if lod==0 else (7,3)
    for i in range(4):
        a=i*math.pi/2;points=[];radii=[]
        for j in range(along+1):
            t=j/along;p=.55+t*(TAU-1.1)
            points.append((.29*math.cos(a)+.16*math.cos(p+a),.485+.018*math.sin(p),.29*math.sin(a)+.16*math.sin(p+a)))
            fold=.13*math.sin(16*math.pi*t)+(.11*math.sin(40*math.pi*t) if lod==0 else 0)
            radii.append(.04*(.08+.92*math.sin(math.pi*t)**.52)*(1+fold))
        obj.tube(points,radii,around,mix(rgb('#c7a993'),rgb('#d5e9dc'),.18),flatten=.69,closed=True)
        steps=8 if lod==0 else 1
        # Четыре тяжи соединяют подковообразные органы с центральной тканью желудка.
        points=[(.13*math.cos(a)+.08*j/steps*math.cos(a),.452+.03*j/steps,.13*math.sin(a)+.08*j/steps*math.sin(a)) for j in range(steps+1)]
        obj.tube(points,[.019*(1-.3*j/steps) for j in range(steps+1)],6 if lod==0 else 3,rgb('#c7b8ac'),flatten=.45,closed=True)
    merged=[p['positions'] for p in source['parts'] if p['name'].startswith('organ_')]
    ar=np.concatenate([np.asarray(x).reshape(-1,3) for x in merged]);box={'min':ar.min(axis=0),'max':ar.max(axis=0)}
    obj.clamp(box);obj.clean();return obj


def oral(lod):
    obj=Mesh('oral_arms','trailing_tissues','oral',1);along,across=(80,14) if lod==0 else (7,2)
    for i in range(4):
        a=i*TAU/4;start=len(obj.v)
        for side in [-1,1]:
            offset=len(obj.v)
            for j in range(along+1):
                t=j/along;width=(.135+.235*math.sin(t*math.pi))*(1-.88*t)
                angle=a+t*1.15+.12*math.sin(t*15+i);curl=t*(.13*math.sin(t*6+i)+.23*t)
                for u in range(across+1):
                    k=u/across*2-1;ruffle=.057*math.sin(38*t+i+abs(k)*2.6)*k*k
                    r=.144+.16*math.sin(math.pi*t)+width*k
                    thickness=.0016*(.35+.65*(1-k*k))*(1-.6*t)
                    if lod==0:
                        # Складки имеют толщину и сдвоенный фестончатый край, видимый в профиль.
                        ruffle+=.012*math.sin(73*t+5*k+i)*abs(k)**4*math.sin(math.pi*t)
                        r+=.06*width*math.sin(3*math.pi*k+11*t+i)*(1-k*k)
                        thickness*=1.5*(1+.25*math.cos(3*math.pi*k+11*t+i))
                        ruffle+=.006*math.sin(93*t-13*k+i)*math.sin(math.pi*t)*(1-k*k)
                    point=(r*math.cos(angle)+curl+side*thickness*math.sin(angle),-.04-(1.65+.27*math.sin(3*i))*t+ruffle+.055*(1-k*k)*math.sin(math.pi*t),r*math.sin(angle)+.06*math.sin(t*8+i)-side*thickness*math.cos(angle))
                    c=mix(rgb('#c2a897'),rgb('#d5e9dc'),.31+.49*abs(k)**2)
                    obj.vertex(point,c,(u/across,t))
                    if j and u:
                        n=offset+j*(across+1)+u
                        if side==1:obj.quad(n-across-2,n-1,n,n-across-1)
                        else:obj.quad(n-across-2,n-across-1,n,n-1)
        stride=(along+1)*(across+1)
        for j in range(along):
            for u in [0,across]:
                n=start+j*(across+1)+u;obj.quad(n,n+across+1,n+across+1+stride,n+stride)
        for j in [0,along]:
            for u in range(across):
                n=start+j*(across+1)+u;obj.quad(n,n+stride,n+stride+1,n+1)
    obj.clamp(part('oral_arms')['bounds']);obj.v=[(x*.997,y*.999,z*.997) for x,y,z in obj.v];obj.clean();return obj


def tentacles(lod):
    obj=Mesh('marginal_tentacles','trailing_tissues','tentacles',1)
    count=96 if lod==0 else 84
    indices=list(range(count)) if lod==0 else sorted(set(list(range(0,count,7))+[1,20,41]))
    along,around=(30,6) if lod==0 else (4,3)
    for i in indices:
        a=i*TAU/count+.01*math.sin(i*3.7);q=math.sin(i*37.7);long=i%(8 if lod==0 else 7)==0;length=1.7+.54*q if long else .36+.32*(1+q)
        points=[];radii=[]
        for j in range(along+1):
            t=j/along;r=.954+t*(.082*math.sin(i+4*t)-.13*t)
            points.append((r*math.cos(a)+t*(.13*math.sin(i+7*t)+.25*t),-.105-length*t+.029*math.cos(16*a),r*math.sin(a)+t*(.12*math.cos(i*.61+5*t)-.073*t)))
            collar=(.23*max(0,math.cos(28*math.pi*t+i))**4 if lod==0 else 0)
            radii.append((.009 if long else .0057)*(1-.84*t)*(1+.08*math.sin(18*math.pi*t+i)+collar))
        obj.tube(points,radii,around,rgb('#bcafa0'),closed=True)
    obj.clamp(part('marginal_tentacles')['bounds']);obj.v=[(x*.997,y*.999,z*.997) for x,y,z in obj.v];obj.clean();return obj


def from_source(data):
    meshes=[];org=None
    for part in data['parts']:
        name=part['name'];key='shell' if name=='gelatinous_umbrella' else 'organs' if name.startswith('organ_') else 'canals' if name=='radial_canals' else 'oral' if name=='oral_arms' else 'tentacles'
        name='reproductive_organs' if name.startswith('organ_') else name
        obj=org if name=='reproductive_organs' and org else Mesh(name,part['parent'],key,2 if key=='shell' else 1)
        offset=len(obj.v);positions=np.array(part['positions']).reshape(-1,3)
        c=np.array(part['colors']).reshape(-1,part['colorSize']) if part['colors'] else [part['material']['color']]*len(positions)
        for point,color in zip(positions,c):obj.vertex(point,color)
        if part['type']=='LINES':obj.edges.extend([(offset+i,offset+i+1) for i in range(0,len(positions),2)])
        else:obj.f.extend([tuple(offset+int(k) for k in f) for f in np.array(part['index']).reshape(-1,3)])
        if name=='reproductive_organs':
            if org is None:org=obj;meshes.append(obj)
        else:meshes.append(obj)
    return meshes


def empty(name,parent=None):
    o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);o.parent=parent;return o


def clip(path):
    data=path.read_bytes();n=struct.unpack_from('<I',data,12)[0];j=json.loads(data[20:20+n]);offset=20+n;binary=bytearray(data[offset+8:])
    nodes={node['name']:i for i,node in enumerate(j['nodes'])}
    def array(values,kind):
        while len(binary)%4:binary.append(0)
        raw=np.asarray(values,dtype='<f4');index=len(j['bufferViews']);j['bufferViews'].append({'buffer':0,'byteOffset':len(binary),'byteLength':raw.nbytes});binary.extend(raw.tobytes())
        accessor={'bufferView':index,'componentType':5126,'count':len(raw),'type':kind}
        if kind=='SCALAR':accessor['min']=[float(raw.min())];accessor['max']=[float(raw.max())]
        j['accessors'].append(accessor);return len(j['accessors'])-1
    times=np.linspace(0,TAU/.9,49);inputs=array(times,'SCALAR')
    parts=[('mesoglea','scale'),('trailing_tissues','scale'),('oral_arms','weights'),('marginal_tentacles','weights')]
    outputs=[]
    for part,kind in parts:
        if kind=='scale':
            outputs.append(array([pulse_scale(part,t*.9) for t in times],'VEC3'))
        else:
            outputs.append(array([weight for t in times for weight in pulse_weights(part,t*.9)],'SCALAR'))
    j['animations']=[{'name':'pulse','samplers':[{'input':inputs,'output':o,'interpolation':'LINEAR'} for o in outputs],'channels':[{'sampler':i,'target':{'node':nodes[name],'path':kind}} for i,(name,kind) in enumerate([('mesoglea','scale'),('trailing_tissues','scale'),('oral_arms','weights'),('marginal_tentacles','weights')])]}]
    j['buffers'][0]['byteLength']=len(binary)
    while len(binary)%4:binary.append(0)
    text=json.dumps(j,separators=(',',':')).encode()
    while len(text)%4:text+=b' '
    payload=struct.pack('<II',len(text),0x4E4F534A)+text+struct.pack('<II',len(binary),0x004E4942)+binary
    path.write_bytes(struct.pack('<III',0x46546C67,2,len(payload)+12)+payload)


manifest={'inputSHA':source['inputSHA'],'blender':bpy.app.version_string,'seed':2049,'randomSelections':False,'morphOrder':['wave_cos','wave_sin'],'phaseSamples':[.9,5.3],'softTissueInwardMargin':{'xz':.997,'y':.999},'materials':material_specs,'hierarchy':{'jellyfish':['mesoglea','trailing_tissues'],'mesoglea':['gelatinous_umbrella','radial_canals','reproductive_organs'],'trailing_tissues':['oral_arms','marginal_tentacles']},'assets':[]}
allroots=[]
for label,lod in [('before',-1),('lod0',0),('lod1',1),('lod2',2)]:
    rootobj=empty('jellyfish');bell=empty('mesoglea',rootobj);strips=empty('trailing_tissues',rootobj)
    meshes=from_source(source if lod==-1 else middle) if lod in [-1,1] else [shell(lod),canals(lod),organs(lod),oral(lod),tentacles(lod)]
    collection=[];tris=0;lines=0;parts=[]
    for mesh in meshes:
        parent=bell if mesh.group=='mesoglea' else strips
        obj=mesh.object(parent,baseline_materials if lod==-1 else materials,mesh.name in ['oral_arms','marginal_tentacles']);collection.append(obj);tris+=len(mesh.f);lines+=len(mesh.edges)
        parts.append({'name':mesh.name,'group':mesh.group,'triangles':len(mesh.f),'lines':len(mesh.edges),'vertices':len(mesh.v),'material':mesh.material,'renderOrder':mesh.order,'morphOrder':['wave_cos','wave_sin'] if mesh.name in ['oral_arms','marginal_tentacles'] else [],'bounds':bounds(mesh.v),'localPosition':[0,0,0],'localRotation':[0,0,0,1],'localScale':[1,1,1]})
    if lod==0:assert 100000<=tris<=116000,tris
    if lod==1:assert tris==9248,tris
    if lod==2:assert tris<=1500,tris
    # Имена glTF должны быть одинаковы во всех LOD, исходный Blender имеет четыре коллекции.
    bpy.ops.object.select_all(action='DESELECT');rootobj.select_set(True);bell.select_set(True);strips.select_set(True)
    for obj in collection:obj.select_set(True)
    path=out/('jelly-'+label+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,export_attributes=True,export_vertex_color='NAME',export_vertex_color_name='Color',export_all_vertex_colors=False,export_normals=True,export_texcoords=True,export_morph=True,export_morph_normal=lod==0,export_animations=False,export_extras=True,use_mesh_edges=True)
    # Blender добавляет суффиксы объектов в единой сцене; убираем их только в автономном GLB.
    data=path.read_bytes();n=struct.unpack_from('<I',data,12)[0];j=json.loads(data[20:20+n]);suffixes={rootobj.name:'jellyfish',bell.name:'mesoglea',strips.name:'trailing_tissues'};suffixes.update({o.name:m.name for o,m in zip(collection,meshes)})
    for node in j['nodes']:node['name']=suffixes.get(node.get('name'),node.get('name'))
    for material in j['materials']:
        material['alphaMode']='BLEND';material['doubleSided']=True
        pbr=material.setdefault('pbrMetallicRoughness',{})
        rgba=pbr.setdefault('baseColorFactor',[1,1,1,1]);rgba[3]=material_specs[material['name']]['opacity']
    binary=data[28+n:];text=json.dumps(j,separators=(',',':')).encode();text+=b' '*((-len(text))%4)
    payload=struct.pack('<II',len(text),0x4E4F534A)+text+struct.pack('<II',len(binary),0x004E4942)+binary;path.write_bytes(struct.pack('<III',0x46546C67,2,len(payload)+12)+payload)
    clip(path)
    manifest['assets'].append({'label':label,'lod':lod,'triangles':tris,'lines':lines,'drawCalls':len(meshes),'parts':parts,'glb':path.name})
    # Локальные имена сохраняются в custom properties для восстановления поз при рендере.
    rootobj['variant']=label;bell['part']='mesoglea';strips['part']='trailing_tissues'
    for o,m in zip(collection,meshes):o['part']=m.name;o.hide_render=True
    rootobj.name='jellyfish_'+label;bell.name='mesoglea_'+label;strips.name='trailing_tissues_'+label
    for o,m in zip(collection,meshes):o.name=m.name+'_'+label
    allroots.append(rootobj)
(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(evidence/'medusa.blend'),compress=True)
print('ARTYX_MEDUSA_COMPLETE',[(a['label'],a['triangles'],a['lines']) for a in manifest['assets']])
