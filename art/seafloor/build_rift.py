"""Создаёт исходную скальную бровку в Blender и экспортирует общий GLB для разлома."""
import hashlib
import json
import math
import random
import struct
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
rng = random.Random(115076)
materials = []
vertices, faces, uv_faces = [], [], []

def ramp(x, a, b):
    t = min(1., max(0., (x-a)/(b-a)))
    return t*t*(3-2*t)

def seabed(x, z):
    cross = x - 1.6*math.sin(z*.094) - 1.05*math.sin(z*.22+1.7)
    cut = 29*ramp(cross,13,27)+27*ramp(cross,26,38)+52*ramp(cross,38,47)+17*ramp(cross,46,52)
    cut *= 1-.84*ramp(cross,55,65)-.16*ramp(cross,65,75)
    cut += 18*ramp(x,2,16)*(1-ramp(x,24,34))*(1-ramp(abs(z+2),7,17))
    channel = x+.32*(z+6)+3*math.sin(z*.12)
    bank = math.exp(-(abs(channel)-22)**2/47)
    trough = 5.6*math.exp(-(((x-15.5-.21*(z-22))/7.1)**2+((z-23)/14.4)**2))
    bed = (-51.85-trough+bank*(1.2+1.95*abs(math.sin(x*.17+z*.1)*math.cos(z*.15)))
            +1.1*abs(math.sin(x*.075+z*.096)*math.cos(x*.129-z*.071))+.18*max(0,abs(x)-25)-cut)
    terrace=ramp(x,29,37)*(1-ramp(x,44,47))*ramp(z,-17,-3)*(1-ramp(z,18,28))
    top=-117.5-.32*(x-39)-.04*z+.49*math.sin(z*.58)+.21*math.sin(x+z)
    return bed+(top-bed)*terrace

def add_face(ids, scale, phase):
    # Локальная развёртка каждой плоскости сохраняет размер осыпи и трещин на крутых гранях.
    points = [Vector(vertices[i]) for i in ids]
    n = (points[1]-points[0]).cross(points[2]-points[0]).normalized()
    cap = abs(n.z)>.68
    along = Vector((1,0,0)) if cap else Vector((-n.y,n.x,0)).normalized()
    vertical = Vector((0,1,0)) if cap else Vector((0,0,1))
    faces.append(ids)
    uv_faces.append([(p.dot(along)*scale+phase,p.dot(vertical)*scale+phase*.37) for p in points])

def slab(x,y,z,rx,rz,h,tilt,rubble=False):
    sides = rng.choice((5,6,7,8))
    a = rng.uniform(-.49,.49)
    ring = []
    for j in range(sides):
        theta = 2*math.pi*(j+rng.uniform(-.16,.16))/sides
        u,v = math.cos(theta)*rng.uniform(.8,1.12), math.sin(theta)*rng.uniform(.84,1.13)
        ring.append((rx*(u*math.cos(a)-v*.32*math.sin(a)), rz*(v*math.cos(a*.22)+u*.26*math.sin(a)),rng.uniform(-.06,.06)))
    layers = [(0,.81),(.34,.97),(.375,.89),(.60,.94),(.645,1),(.93,1.02),(1,.83)] if not rubble else [(0,.75),(.58,1),(1,.68)]
    start = len(vertices)
    UVscale = rng.uniform(.22,.35)
    phase = rng.uniform(0,9)
    slope = rng.uniform(-.18,.16)
    for k,(q,spread) in enumerate(layers):
        for dx,dz,relief in ring:
            wx=x+(dx*spread+(1-q)*h*tilt)
            wz=z+dz*spread
            wy=y-(1-q)*h+dx*.13+dz*slope+relief*h+rng.uniform(-.015,.015)*min(h,5.)
            vertices.append((wx,-wz,wy))
        if k:
            for j in range(sides):
                m=(j+1)%sides
                add_face([start+(k-1)*sides+j,start+k*sides+j,start+k*sides+m,start+(k-1)*sides+m],UVscale,phase)
    add_face([start+(len(layers)-1)*sides+j for j in reversed(range(sides))],UVscale,phase)

# Протяжённые линии отдельностей разбиты на выходы, с пропусками и разной толщиной пластов.
for track,xbase in enumerate((22.8,30.8,36.4,39.7,42.2,45.5,57.4,60.4,62.8)):
    z=-65+rng.uniform(-5,3)
    while z<36:
        length=rng.uniform(2.2,6.4)
        x=xbase+1.55*math.sin(z*.094)+1.04*math.sin(z*.22+1.7)+rng.uniform(-1,1)
        y=seabed(x,z)
        # Вдоль кормового прохода оставляем свободный водный коридор, ближние выступы читаются сбоку.
        if not (x<42 and z>6 and z<19) and not (36<x<47 and -7<z<15):
            w=rng.uniform(1.1,3.1)
            h=rng.uniform(3.5,8)+min(18,abs(seabed(x+w,z)-seabed(x-w,z))*.69)
            top=y+rng.uniform(.18,1.45)
            slab(x,top,z,w,length,h,rng.uniform(-.08,.10))
            for j in range(rng.randrange(4,14)):
                dx,dz = rng.uniform(-.62,.62)*w, rng.uniform(-.62,.62)*length
                r=rng.uniform(.06,.32)
                slab(x+dx,top+r*.45+dx*.13,z+dz,r,r*rng.uniform(.7,1.8),r*.9,0,True)
        z+=length*rng.uniform(1.12,2.02)

# Нижний левый мыс растёт из стенки. Верхние плиты выступают над глубокими слоями.
for x,z,top,rx,rz,h in [
    (38.5,3.9,-116.65,4.5,4.7,11),(39.5,-3.8,-115.8,3.6,5.3,11),
    (40.8,5.6,-117.1,2.9,4.8,12),(42.4,.8,-118.8,2.5,4.5,16),
    (43.4,4.7,-120.2,2.1,3.3,18),(43.1,-5.9,-121.8,2.3,4.5,16),
    (36.8,-11.,-112.5,3.1,5.2,11)]:
    slab(x,top,z,rx,rz,h,-.09)
    for k in range(21):
        r=rng.uniform(.05,.36)
        dx=rx*rng.uniform(-.7,.7);dz=rz*rng.uniform(-.7,.7)
        slab(x+dx,top+.14*dx+r*.65,z+dz,r,r*1.3,r*.82,0,True)

# У фотограмметрических верхушек открытый край. Соединяем его с массивом породы по реальным граничным рёбрам.
source=(ROOT/'public/models/coastal-shelf.glb').read_bytes()
length=struct.unpack_from('<I',source,12)[0]
doc=json.loads(source[20:20+length]);binary=source[28+length:]
part=doc['meshes'][0]['primitives'][0]
def unpack(accessor,fmt,width):
    acc=doc['accessors'][accessor];view=doc['bufferViews'][acc['bufferView']]
    offset=view.get('byteOffset',0)+acc.get('byteOffset',0)
    stride=view.get('byteStride',width*struct.calcsize(fmt))
    return [struct.unpack_from('<'+fmt*width,binary,offset+i*stride) for i in range(acc['count'])]
points=unpack(part['attributes']['POSITION'],'f',3)
key=[tuple(round(v,4) for v in p) for p in points]
component=doc['accessors'][part['indices']]['componentType']
ids=[i[0] for i in unpack(part['indices'],'H' if component==5123 else 'I',1)]
edges={}
for i in range(0,len(ids),3):
    for u,v in ((0,1),(1,2),(2,0)):
        a,b=ids[i+u],ids[i+v];pair=tuple(sorted((key[a],key[b])))
        if pair in edges:edges[pair]=None
        else:edges[pair]=(a,b)
crowns=[(40.4,-117.22,4.,-.36,1.16),(39.7,-116.23,-2.55,1.24,1.13),
        (42.55,-119.15,.7,-1.14,.93),(43.35,-120.52,5,.72,.98),
        (43.35,-122,-6.2,-.48,.79),(36.85,-112.82,-10.6,.45,1.14)]
# На границе скана встречаются отдельные камешки и внутренние отверстия.
# Выбираем внешний контур, сохраняя реальные сколы и координату высоты каждого сектора.
radial={}
for edge in edges.values():
    if not edge:continue
    for idx in edge:
        x,y,z=points[idx];theta=math.atan2((z-.21)/5.2,x/2.44)
        sector=int((theta+math.pi)*64/(2*math.pi))%64
        radius=(x/2.44)**2+((z-.21)/5.2)**2
        if sector not in radial or radius>radial[sector][0]:radial[sector]=(radius,idx)
outline=[radial[q][1] for q in sorted(radial)]
for i,(cx,cy,cz,angle,k) in enumerate(crowns):
    # Глобальная матрица совпадает с Euler XYZ в Three.js.
    from mathutils import Matrix
    rot=Matrix.Rotation(.08*math.sin(i),3,'X') @ Matrix.Rotation(angle,3,'Y') @ Matrix.Rotation(-.085,3,'Z')
    cache={}
    def rim(idx,level):
        tag=(key[idx],level)
        if tag in cache:return cache[tag]
        x,y,z=points[idx]
        # Три неровные ступени выветривания, затем цельная подошва в стене.
        growth=(.99,1.011,.937,.99, .86)[level]
        v=rot @ Vector((x*k*growth,y*k*.72,z*k*growth))
        dip=(.04,.34,.47,1.47,13.5)[level]*(.92+.16*math.sin(x*2.82+z*.47))
        cache[tag]=len(vertices);vertices.append((cx+v.x,-cz-v.z,cy+v.y-dip))
        return cache[tag]
    for j,a in enumerate(outline):
        b=outline[(j+1)%len(outline)]
        for level in range(4):
            face=[rim(a,level+1),rim(a,level),rim(b,level),rim(b,level+1)]
            add_face(face,.28,4.72)
bpy.ops.wm.read_factory_settings(use_empty=True)
mesh=bpy.data.meshes.new("Трещиноватый скальный уступ");mesh.from_pydata(vertices,[],faces);mesh.update()
uv=mesh.uv_layers.new(name='Размер породы')
for polygon, coords in zip(mesh.polygons,uv_faces):
    for loop,xy in zip(polygon.loop_indices,coords):
        uv.data[loop].uv=xy
rock=bpy.data.objects.new("Fractured basalt shelves",mesh);bpy.context.scene.collection.objects.link(rock)
bpy.context.view_layer.objects.active=rock;rock.select_set(True)
mat=bpy.data.materials.new('Fractured wet rock');mat.use_nodes=True
nodes=mat.node_tree.nodes;links=mat.node_tree.links
bsdf=nodes.get('Principled BSDF')
def texture(path,noncolor=False):
    node=nodes.new('ShaderNodeTexImage');node.image=bpy.data.images.load(str(path))
    if noncolor:node.image.colorspace_settings.name='Non-Color'
    node.image.pack()
    return node
with TemporaryDirectory() as folder:
    cache=Path(folder)
    endpoint='https://api.polyhaven.com/files/rock_face_03'
    def load(url):
        with urlopen(Request(url,headers={'User-Agent':'ARTYX local asset preparation'}),timeout=45) as response:return response.read()
    meta=json.loads(load(endpoint))
    for slot in ('Diffuse','nor_gl','arm'):
        item=meta[slot]['1k']['jpg'];data=load(item['url'])
        if hashlib.md5(data).hexdigest()!=item['md5']:raise ValueError('Отпечаток скана не совпал')
        path=cache/(slot+'.jpg')
        # Сохраняем полный 1K скан. Избыточная точность JPEG с исходного сканера не нужна для тёмного базальта.
        subprocess.run(['magick','jpeg:-','-sampling-factor','4:4:4','-quality','87',str(path)],input=data,check=True)
        tex=texture(path,slot!='Diffuse')
        if slot=='Diffuse':
            links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
        elif slot=='nor_gl':
            normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.85
            links.new(tex.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs['Normal'],bsdf.inputs['Normal'])
        else:
            parts=nodes.new('ShaderNodeSeparateColor');links.new(tex.outputs['Color'],parts.inputs['Color'])
            links.new(parts.outputs['Green'],bsdf.inputs['Roughness']);links.new(parts.outputs['Blue'],bsdf.inputs['Metallic'])
mesh.materials.append(mat)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/seafloor/rift.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/rift.glb'),export_format='GLB',use_selection=True,
                           export_texcoords=True,export_image_format='JPEG',export_jpeg_quality=85)
