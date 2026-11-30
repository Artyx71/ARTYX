"""Воспроизводимая детализация интерьера судна в исходной системе координат."""
import argparse
import hashlib
import json
import math
import sys
from collections import Counter
from pathlib import Path

import bpy
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[3]
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=ROOT / 'review/HF-05/interior/revision2/staging')
parser.add_argument('--lod', choices=['lod0', 'lod1', 'lod2'], default='lod0')
args = parser.parse_args(argv)
OUT = args.output.resolve()
OUT.mkdir(parents=True, exist_ok=True)
LOD = int(args.lod[-1])
SOURCE = ROOT / 'art/models/research-vessel.blend'
bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
scene = bpy.context.scene
base = bpy.data.collections['wreck-interior']
for collection in list(scene.collection.children):
    if collection != base:
        scene.collection.children.unlink(collection)
scene.frame_set(1)
extras = bpy.data.collections.new('HF05 authored interior ' + args.lod)
scene.collection.children.link(extras)
instance_families={}


def xyz(p):
    return Vector((p[0], -p[2], p[1]))


class MeshBuilder:
    def __init__(self, name, material):
        self.name, self.material = name, material
        self.vertices, self.faces, self.smooth = [], [], []

    def face(self, points, smooth=False):
        start = len(self.vertices)
        self.vertices.extend(tuple(xyz(p)) for p in points)
        self.faces.append(tuple(range(start, len(self.vertices))))
        self.smooth.append(smooth)

    def rod(self, a, b, radius, sides=None, radius2=None):
        if LOD==2 and radius<.02:return
        sides = sides or (20, 12, 6)[LOD]
        if self.name == 'HF05 weld beads':
            place_rod(a,b,radius,sides,radius2,self.material)
            return
        a, b = Vector(a), Vector(b)
        axis = (b - a).normalized()
        ref = Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))
        u = axis.cross(ref).normalized()
        v = axis.cross(u).normalized()
        r2 = radius if radius2 is None else radius2
        first = [a + radius * (u * math.cos(i * math.tau / sides) + v * math.sin(i * math.tau / sides)) for i in range(sides)]
        last = [b + r2 * (u * math.cos(i * math.tau / sides) + v * math.sin(i * math.tau / sides)) for i in range(sides)]
        self.face(first[::-1])
        self.face(last)
        for i in range(sides):
            j = (i + 1) % sides
            self.face([first[i], first[j], last[j], last[i]], True)

    def torus(self, center, normal, radius, tube, segments=None, sides=None):
        if LOD==2 and radius<.20:return
        segments = segments or (24, 14, 8)[LOD]
        sides = sides or (8, 5, 3)[LOD]
        if not self.name.startswith('HF05 reusable'):
            place_torus(center,normal,radius,tube,segments,sides,self.material)
            return
        p, n = Vector(center), Vector(normal).normalized()
        u = n.cross(Vector((0, 1, 0)) if abs(n.y) < .9 else Vector((1, 0, 0))).normalized()
        v = n.cross(u)
        rings = []
        for i in range(segments):
            a = i * math.tau / segments
            radial = math.cos(a) * u + math.sin(a) * v
            rings.append([p + radial * (radius + tube * math.cos(j * math.tau / sides)) + n * tube * math.sin(j * math.tau / sides) for j in range(sides)])
        for i in range(segments):
            for j in range(sides):
                self.face([rings[i][j], rings[(i + 1) % segments][j], rings[(i + 1) % segments][(j + 1) % sides], rings[i][(j + 1) % sides]], True)

    def box(self, p, dimensions, bevel=.012):
        if LOD==2 and min(dimensions)<.06:return
        x, y, z = p
        w, h, d = dimensions
        # Три сечения скругляют кромку без равномерного увеличения плоской сетки.
        r = min(bevel, w * .2, h * .2)
        outline = [(-w/2+r, -h/2), (w/2-r, -h/2), (w/2, -h/2+r), (w/2,h/2-r), (w/2-r,h/2), (-w/2+r,h/2), (-w/2,h/2-r), (-w/2,-h/2+r)]
        depth_bevel = min(bevel, d*.2)
        rings = []
        for shrink, zz in ((depth_bevel,-d/2), (0,-d/2+depth_bevel), (0,d/2-depth_bevel), (depth_bevel,d/2)):
            rings.append([(x+xx*(1-2*shrink/w), y+yy*(1-2*shrink/h), z+zz) for xx,yy in outline])
        self.face(rings[0][::-1])
        self.face(rings[-1])
        for a,b in zip(rings,rings[1:]):
            for i in range(8):
                j=(i+1)%8
                self.face([a[i],a[j],b[j],b[i]],True)

    def path(self, points, radius, sides=None):
        if LOD==2 and radius<.015:return
        sides = sides or (14, 9, 5)[LOD]
        points = [Vector(p) for p in points]
        rings = []
        for i,p in enumerate(points):
            tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
            u=tangent.cross(Vector((0,1,0)) if abs(tangent.y)<.9 else Vector((1,0,0))).normalized()
            v=tangent.cross(u)
            rings.append([p+radius*(u*math.cos(j*math.tau/sides)+v*math.sin(j*math.tau/sides)) for j in range(sides)])
        for a,b in zip(rings,rings[1:]):
            for j in range(sides):
                k=(j+1)%sides
                self.face([a[j],a[k],b[k],b[j]],True)

    def object(self, collection=extras):
        mesh=bpy.data.meshes.new(self.name)
        # Общие вершины сохраняют гладкую нормаль оболочки и уменьшают объём атрибутов.
        unique={}
        positions=[]
        remap=[]
        for point in self.vertices:
            key=tuple(round(value,9) for value in point)
            if key not in unique:
                unique[key]=len(positions)
                positions.append(point)
            remap.append(unique[key])
        mesh.from_pydata(positions,[],[tuple(remap[i] for i in face) for face in self.faces])
        mesh.materials.append(bpy.data.materials[self.material])
        mesh.update()
        uv=mesh.uv_layers.new(name='HF05 metal metre projection')
        for poly,smooth in zip(mesh.polygons,self.smooth):
            poly.use_smooth=smooth
            n=poly.normal
            axes=(0,2) if abs(n.y)>=max(abs(n.x),abs(n.z)) else (1,2) if abs(n.x)>abs(n.z) else (0,1)
            for loop in poly.loop_indices:
                p=mesh.vertices[mesh.loops[loop].vertex_index].co
                uv.data[loop].uv=(p[axes[0]]*.65,p[axes[1]]*.65)
        ob=bpy.data.objects.new(self.name,mesh)
        collection.objects.link(ob)
        ob['hf05_detail']=True
        return ob



def family_object(key,builder):
    if key not in instance_families:
        template=builder.object()
        parent=bpy.data.objects.new('HF05 family '+str(len(instance_families)),None)
        extras.objects.link(parent)
        instance_families[key]=(template.data,parent)
        bpy.data.objects.remove(template,do_unlink=True)
    return instance_families[key]


def place_torus(center,normal,radius,tube,segments,sides,material):
    ratio=round(tube/radius,9)
    key=('torus',material,ratio,segments,sides)
    if key not in instance_families:
        builder=MeshBuilder('HF05 reusable collar '+str(len(instance_families)),material)
        builder.torus((0,0,0),(0,0,1),1,ratio,segments,sides)
        family_object(key,builder)
    mesh,parent=instance_families[key]
    ob=bpy.data.objects.new('HF05 collar',mesh)
    extras.objects.link(ob)
    ob.parent=parent
    ob.location=xyz(center)
    ob.rotation_euler=xyz(normal).to_track_quat('-Y','Z').to_euler()
    ob.scale=(radius,radius,radius)
    ob['hf05_detail']=True


def place_rod(a,b,radius,sides,radius2,material):
    ratio=round((radius if radius2 is None else radius2)/radius,7)
    key=('weld',material,sides,ratio)
    if key not in instance_families:
        builder=MeshBuilder('HF05 reusable weld bead',material)
        builder.rod((0,0,0),(0,0,1),1,sides,ratio)
        family_object(key,builder)
    mesh,parent=instance_families[key]
    a,b=Vector(a),Vector(b)
    ob=bpy.data.objects.new('HF05 weld scallop',mesh)
    extras.objects.link(ob)
    ob.parent=parent
    ob.location=xyz(a)
    ob.rotation_euler=xyz(b-a).to_track_quat('-Y','Z').to_euler()
    ob.scale=(radius,(b-a).length,radius)
    ob['hf05_detail']=True

# Исходный обод изолируется геометрически; прочие грани Nickel не затрагиваются.
import bmesh
removed_rim_triangles=0
for ob in base.objects:
    if ob.type!='MESH':continue
    indices=[]
    for poly in ob.data.polygons:
        if ob.data.materials[poly.material_index].name!='Nickel':continue
        def on_rim(index):
            p=ob.matrix_world @ ob.data.vertices[index].co
            source=(p.x,p.z,-p.y)
            radial=math.hypot(source[0]-1.35,source[1]-1.20)
            return abs(math.hypot(radial-.335,source[2]+1.214)-.029)<.00025
        if all(on_rim(index) for index in poly.vertices):
            indices.append(poly.index);removed_rim_triangles+=len(poly.vertices)-2
    if indices:
        mesh=bmesh.new();mesh.from_mesh(ob.data);mesh.faces.ensure_lookup_table()
        bmesh.ops.delete(mesh,geom=[mesh.faces[index] for index in indices],context='FACES_ONLY')
        mesh.to_mesh(ob.data);mesh.free();ob.data.update()
assert removed_rim_triangles==704,removed_rim_triangles

# Повторяемые кольца сохраняют общий меш; плоскости не получают лишних разбиений.
builders={name:MeshBuilder('HF05 interior '+name,material) for name,material in [
 ('frames','Edges'),('castings','Gunmetal'),('enamel','Console enamel'),
 ('pipe supports','Brass'),('bright metal','Nickel'),('cable saddles','Rubber')]}
frames,castings,enamel,brass,nickel,rubber=builders.values()

def bolt(p,normal=(0,0,1),size=.012):
    if LOD==2:return
    p,n=Vector(p),Vector(normal).normalized()
    # Сквозной хвост, шайба и фасонная шестигранная головка имеют общую геометрию.
    key=('interior bolt',LOD)
    if key not in instance_families:
        b=MeshBuilder('HF05 reusable interior fastener','Nickel')
        if LOD==0:
            # Зубчатая стопорная шайба повторяет окружность крепления прибора.
            rings=[]
            for i in range(28):
                a=i*math.tau/28
                r=1.03+.10*math.cos(7*a)
                profile=((.72,-.13),(.81,-.18),(r-.08,-.18),(r,-.10),
                         (r,.09),(r-.08,.16),(.81,.16),(.72,.09))
                rings.append([(radius*math.cos(a),radius*math.sin(a),height) for radius,height in profile])
            for i, ring in enumerate(rings):
                successor=rings[(i+1)%len(rings)]
                for j in range(8):
                    k=(j+1)%8
                    b.face((ring[j],ring[k],successor[k],successor[j]), True)
        else:
            b.torus((0,0,0),(0,0,1),1,.19,(20,8,6)[LOD],(6,4,3)[LOD])
        b.rod((0,0,-.55),(0,0,.10),.62,(12,8,4)[LOD])
        b.rod((0,0,.10),(0,0,.25),.68,6,.80)
        b.rod((0,0,.25),(0,0,.75),.80,6)
        b.rod((0,0,.75),(0,0,.85),.80,6,.66)
        family_object(key,b)
    mesh,parent=instance_families[key]
    ob=bpy.data.objects.new('HF05 interior captive bolt',mesh);extras.objects.link(ob)
    ob.parent=parent;ob.location=xyz(p);ob.rotation_euler=xyz(n).to_track_quat('-Y','Z').to_euler();ob.scale=(size,size,size)
    ob['hf05_detail']=True

def flange(p,normal,radius):
    nickel.torus(p,normal,radius,.009,(48,14,8)[LOD],(10,4,3)[LOD])

def at_coordinate(points,value,axis):
    for a,b in zip(points,points[1:]):
        if min(a[axis],b[axis])<=value<=max(a[axis],b[axis]):
            t=(value-a[axis])/(b[axis]-a[axis])
            return Vector(a).lerp(Vector(b),t),(Vector(b)-Vector(a)).normalized()
    raise ValueError('Скоба расположена вне исходной трассы')

# Стены узкого перехода. Все детали расположены за существующей внутренней кромкой.
for sign in (-1,1):
    x=sign*1.10
    for z in (.94,2.61):
        castings.box((sign*1.125,1.31,z),(.09,2.53,.12),.014)
        frames.box((sign*1.073,1.31,z),(.020,2.48,.035),.007)
        for y in (.20,.62,1.06,1.50,1.94,2.38):
            bolt((sign*1.058,y,z),( -sign,0,0),.014)
    for z in (1.08,1.68,2.35):
        for y in (.69,1.82):
            # Разъёмный хомут охватывает существующую трубу и опирается на стену.
            brass.torus((sign*1.12,y,z),(0,0,1),.049,.012,(48,14,8)[LOD],(10,4,3)[LOD])
            frames.box((sign*1.145,y,z),(.060,.125,.075),.010)
            bolt((sign*1.095,y+.068,z),(-sign,0,0),.010)
            bolt((sign*1.095,y-.068,z),(-sign,0,0),.010)
    for z in (1.0,1.40,1.83,2.28,2.62):
        for j in range(4):
            y=2.14+j*.12
            source_x=sign*1.15
            center,axis=at_coordinate([(source_x*.86,y,2.82),(source_x*.85,y-.08,2.28),(source_x*.86,y-.10,1.62),(source_x*.86,y,.8)],z,2)
            brass.torus(center,axis,.033,.009,(48,14,8)[LOD],(10,4,3)[LOD])
            frames.rod((sign*1.093,center.y,center.z),(center.x+sign*.03,center.y,center.z),.012)
        frames.box((sign*1.093,2.28,z),(.075,.58,.055),.010)
        for y in (1.98,2.58):bolt((sign*1.044,y,z),(-sign,0,0),.012)
# Верхняя перемычка и разъёмные фальцы стен у стыка рубки.
for z in (.90,2.68):
    castings.box((0,2.57,z),(2.12,.07,.13),.014)
    frames.box((0,2.525,z),(2.08,.025,.065),.008)
    for x in (-.91,-.60,-.3,0,.3,.6,.91):bolt((x,2.505,z),(0,-1,0),.010)
# Основания внутренних ламп и клетки над матовым светящимся сердечником.
for z in (.89,2.1):
    for x in (-.93,-.53):
        bolt((x,2.42,z),(0,-1,0),.012)
    for x in (-.94,-.52):
        castings.rod((x,2.41,z-.105),(x,2.36,z+.105),.012)
    for j in range(5):
        zz=z-.11+j*.055
        nickel.path([(-.94,2.42,zz),(-.92,2.34,zz),(-.54,2.34,zz),(-.52,2.42,zz)],.008,(20,10,5)[LOD])
# Сервисные панели пульта: кромки, петли, невыпадающий крепёж и вентиляция в основании.
for x in (-2.93,-2.01,-1.10,-.18,.73,1.65,2.56):
    for xx in (x-.38,x+.38):
        for y in (.16,.73):bolt((xx,y,-2.006),(0,0,1),.013)
    for yy in (.24,.59):
        brass.rod((x-.425,yy-.042,-2.012),(x-.425,yy+.042,-2.012),.018,(40,20,8)[LOD])
        brass.torus((x-.425,yy,-2.012),(0,1,0),.020,.005,(48,24,12)[LOD],(12,8,4)[LOD])
    for j in range(5):
        xx=x-.15+j*.071
        castings.box((xx,.28,-1.990),(.043,.17,.027),.009)
# Швы CRT проходят только по внешнему корпусу, стекло и внутренний проём не меняются.
for x in (-1.79,.05):
    enamel.box((x,1.43,-2.88),(.028,1.14,.33),.010)
    for y in (.91,1.96):bolt((x,y,-2.695),(0,0,1),.014)
    for j in range(9):
        castings.box((x,1.12+j*.068,-2.84),(.032,.018,.12),.006)
for y in (.847,2.014):
    frames.box((-.87,y,-2.895),(1.84,.019,.28),.007)
for x in (-1.61,-.135):
    for j in range((40,20,8)[LOD]):
        a=j*math.tau/(40,20,8)[LOD]
        nickel.rod((x+.043*math.cos(a),.996+.043*math.sin(a),-2.615),(x+.043*math.cos(a),.996+.043*math.sin(a),-2.582),.0018,(8,6,4)[LOD])
# Ободки шкал и установочные корпуса: отверстия остаются открытыми к лицу прибора.
for x in (.42,.95,1.48):
    for r,z in ((.211,-2.690),(.198,-2.653),(.181,-2.639)):
        nickel.torus((x,1.4,z),(0,0,1),r,.008,(112,40,20)[LOD],(16,6,4)[LOD])
    for j in range(8):
        a=j*math.tau/8
        bolt((x+.217*math.cos(a),1.4+.217*math.sin(a),-2.690),(0,0,1),.008)
    for j in range((64,32,12)[LOD]):
        a=j*math.tau/(64,32,12)[LOD]
        brass.rod((x+.197*math.cos(a),1.4+.197*math.sin(a),-2.722),(x+.197*math.cos(a),1.4+.197*math.sin(a),-2.700),.0025,(8,6,4)[LOD])
# Переключатели: гайка панели, втулка и разъёмный внешний воротник.
for i in range(8):
    x=.24+i*.208
    flange((x,1.02,-2.655),(0,0,1),.045)
    brass.torus((x,1.02,-2.664),(0,0,1),.033,.007,(48,14,8)[LOD],(10,4,3)[LOD])
for i in range(5):
    x=.37+i*.29
    flange((x,.991,-2.205),(0,1,-.4),.039)
# Сальники, обжимные кольца и скобы кабельной трассы под подволоком.
for x in (-3.4,-2.83,-2.43,-1.8,-1.1,-.4,.25,.9,1.48,2.31,2.75):
    for j in range(4):
        y=2.56+j*.075
        center,axis=at_coordinate([(-3.75,y,-2.85),(-2.91,y-.06,-2.88),(-1.93,y-.07,-2.89),(-1.35,y,-2.9),(.56,y-.04,-2.89),(2.83,y+.03,-2.87)],x,0)
        brass.torus(center,axis,.027,.008,(48,14,8)[LOD],(10,4,3)[LOD])
        if LOD==0:
            # Конический разгрузочный хвост разъёма охватывает кабель настоящей спиралью.
            u=axis.cross(Vector((0,1,0))).normalized()
            v=axis.cross(u)
            turns, samples=5, 90
            points=[]
            for rib in range(samples+1):
                t=rib/samples
                a=turns*math.tau*t
                radius=.026-.008*t
                points.append(center+axis*(.014+.072*t)+radius*(u*math.cos(a)+v*math.sin(a)))
            nickel.path(points,.0021,7)
        frames.rod((x,center.y,-2.925),(x,center.y,center.z-.024),.009)
    frames.box((x,2.665,-2.925),(.065,.36,.055),.008)
    for y in (2.50,2.83):bolt((x,y,-2.888),(0,0,1),.011)
# Подвесная лампа: патрон, резьбовое посадочное кольцо и защитные наружные кольца.
for y,r in ((2.175,.134),(2.405,.134),(2.505,.145)):
    brass.torus((-2.22,y,-2.68),(0,1,0),r,.012,(96,36,16)[LOD],(12,6,4)[LOD])
for j in range(8):
    y=2.44+j*.013
    nickel.torus((-2.22,y,-2.68),(0,1,0),.124,.005,(64,24,12)[LOD],(10,5,3)[LOD])
# Телефонная розетка и разъёмное основание штурвала.
for x,y in ((2.27,1.53),(2.12,1.04)):
    flange((x,y,-2.575),(0,0,1),.061)
    for dx in (-.078,.078):bolt((x+dx,y,-2.58),(0,0,1),.009)
for y,r in ((.23,.202),(.85,.216),(1.18,.213)):
    nickel.torus((1.35,y,-1.52),(0,1,0),r,.009,(96,36,16)[LOD],(12,6,4)[LOD])
    if LOD == 0:
        for collar in (-.014,.014):
            brass.torus((1.35,y+collar,-1.52),(0,1,0),r-.006,.005,96,10)
for j in range(8):
    a=j*math.tau/8
    bolt((1.35+.245*math.cos(a),.166,-1.52+.245*math.sin(a)),(0,1,0),.012)
# Замкнутый круглый профиль обода сохраняет посадку исходных спиц и рукоятки.
rim=MeshBuilder('HF05 reusable authored wheel rim','Nickel')
rim.torus((1.35,1.20,-1.214),(0,0,1),.335,.029,(96,48,24)[LOD],(12,8,6)[LOD])
rim.object()
for builder in builders.values():
    if builder.faces:builder.object()
# Архив сохраняет исходные проход, стекло и приборы; сокращаются только новые детали.
# Точная основа во всех runtime LOD добавляется из frozen GLB при pack.
bpy.context.view_layer.update()
for ob in extras.objects:
    if ob.type=='MESH':ob.data.calc_loop_triangles()
report={'lod':args.lod,'blender':bpy.app.version_string,'seed':5002,'sourceSha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
 'removedOriginalRimTriangles':removed_rim_triangles,'authoredRimSegments':[(96,12),(48,8),(24,6)][LOD],
 'detailTriangles':sum(len(o.data.loop_triangles) for o in extras.objects if o.type=='MESH'),'instanceFamilies':len(instance_families),
 'groups':dict(Counter({name:sum(len(o.data.loop_triangles) for o in extras.objects if o.type=='MESH' and o.data.name==name) for name in {o.data.name for o in extras.objects if o.type=='MESH'}}))}
bpy.ops.object.select_all(action='DESELECT')
# Для runtime исходная база берётся из неизменённого frozen GLB. Здесь экспортируются только новые детали.
for ob in extras.objects:ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT/('interior-details-'+args.lod+'.glb')),use_selection=True,export_format='GLB',export_yup=True,export_animations=False,export_gpu_instances=True,export_extras=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/('interior-'+args.lod+'.blend')))
(OUT/(args.lod+'-source.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('HF05_INTERIOR',json.dumps(report,ensure_ascii=False))
