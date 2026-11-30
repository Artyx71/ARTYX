"""Воспроизводимая детализация наружного оборудования судна в исходной системе координат."""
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
parser.add_argument('--output', type=Path, default=ROOT / 'review/HF-05/exterior/staging')
parser.add_argument('--lod', choices=['lod0', 'lod1', 'lod2'], default='lod0')
args = parser.parse_args(argv)
OUT = args.output.resolve()
OUT.mkdir(parents=True, exist_ok=True)
LOD = int(args.lod[-1])
SOURCE = ROOT / 'art/models/research-vessel.blend'
bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
scene = bpy.context.scene
base = bpy.data.collections['wreck-exterior']
for collection in list(scene.collection.children):
    if collection != base:
        scene.collection.children.unlink(collection)
scene.frame_set(1)
extras = bpy.data.collections.new('HF05 authored exterior ' + args.lod)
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
        segments = segments or (24, 14, 8)[LOD]
        sides = sides or (8, 5, 3)[LOD]
        if self.name in ('HF05 machined collars','HF05 hydraulic hoses'):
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


builders={name:MeshBuilder('HF05 '+name,material) for name,material in [
    ('welded shell relief','Marine paint'),('weld beads','Edges'),('hydraulic castings','Gunmetal'),
    ('hydraulic piston surfaces','Nickel'),('hydraulic hoses','Rubber'),('rail footplates','Plate'),
    ('deck service covers','Marine paint'),('machined collars','Brass'),('deck tread','Gunmetal')
]}

# Крепёж имеет общую геометрию. Форма головки, фаска, шайба и резьбовой хвост отдельны.
bolt_builder=MeshBuilder('HF05 fastener shared','Nickel')
if LOD == 0:
    # Разрезная стопорная шайба. Кромку держат насечки, а торцы разнесены по высоте.
    washer = []
    for i in range(25):
        fraction = i / 24
        azimuth = .14 + fraction * (math.tau - .28)
        tooth = math.sin(6 * azimuth) ** 4
        height = .004 + .008 * (fraction - .5)
        profile = ((.028,-.003),(.030,-.006),(.039,-.006),(.041+.004*tooth,-.003),
                   (.041+.004*tooth,.003),(.038,.006),(.030,.006),(.028,.003))
        washer.append([(radius*math.cos(azimuth), radius*math.sin(azimuth), height+z) for radius,z in profile])
    for ring, next_ring in zip(washer, washer[1:]):
        for j in range(8):
            k = (j + 1) % 8
            bolt_builder.face((ring[j], ring[k], next_ring[k], next_ring[j]))
    bolt_builder.face(washer[0][::-1])
    bolt_builder.face(washer[-1])
else:
    bolt_builder.torus((0,0,.004),(0,0,1),.036,.007,(18,8,6)[LOD],(6,3,3)[LOD])
bolt_builder.rod((0,0,-.010),(0,0,.017),.025,(12,6,4)[LOD])
bolt_builder.rod((0,0,.015),(0,0,.019),.027,6,.031)
bolt_builder.rod((0,0,.019),(0,0,.040),.031,6)
bolt_builder.rod((0,0,.040),(0,0,.045),.031,6,.025)
bolt_mesh=bolt_builder.object()
bolt_mesh.hide_render=True
bolt_mesh.hide_viewport=True
bolt_mesh.name='HF05 fastener template'
bolt_instances=[]
bolt_serial=0
fastener_root=bpy.data.objects.new('HF05 fastener instances',None)
extras.objects.link(fastener_root)


def bolt(p, normal=(0,0,1), scale=1):
    global bolt_serial
    bolt_serial+=1
    if (LOD==1 and bolt_serial%2==0) or (LOD==2 and bolt_serial%6!=0):
        return
    ob=bpy.data.objects.new('HF05 fastener',bolt_mesh.data)
    extras.objects.link(ob)
    ob.parent=fastener_root
    ob.location=xyz(p)
    ob.rotation_euler=xyz(normal).to_track_quat('-Y','Z').to_euler()
    ob.scale=(scale,scale,scale)
    ob['hf05_detail']=True
    bolt_instances.append(ob)


stations=[(-14,.07,1.4),(-13,1.35,1.08),(-11,2.65,.72),(-8,3.62,.32),(-5,3.9,.10),(1,4,0),(7,3.9,0),(10.5,3.25,.15),(12,2.4,.36)]


def station(x):
    i=next(i for i in range(len(stations)-1) if stations[i][0]<=x<=stations[i+1][0])
    a,b=stations[i:i+2]
    t=(x-a[0])/(b[0]-a[0])
    return a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t


def skin(x,t,side):
    width,sheer=station(x)
    if t<=.25:
        u=t/.25
        return Vector((x,sheer*(1-.28*u)-.58*u,side*width*(1-.025*u)))
    u=(t-.25)/.75
    return Vector((x,(-.58+sheer*.72)*(1-u)+(-2.3+sheer*.75)*u,side*width*(.975*(1-u)+.8*u)))


# Продольная защитная планка переносится на наружную сторону новых листов.
# Выборка по исходному материалу и координатам исключает леер и иллюминаторы.
hull=bpy.data.objects['Deck equipment']
protected=set()
for face in hull.data.polygons:
    if hull.data.materials[face.material_index].name!='Edges':
        continue
    for index in face.vertices:
        p=hull.data.vertices[index].co
        x,y,z=p.x,p.z,-p.y
        if not -14<=x<=12:
            continue
        width,sheer=station(x)
        if abs(y-(-1.65+sheer*.75))<.045 and abs(abs(z)-width*.867)<.045:
            protected.add(index)
for index in protected:
    p=hull.data.vertices[index].co
    p.y+=.060 if p.y>0 else -.060
hull.data.update()
assert len(protected)>100,'Не найдена продольная планка борта'


# Широкие листы получили неглубокую выпуклость, смятый край и открытый зазор шва.
# Исходный несущий корпус остаётся под ними и закрывает зазоры.
for side in (-1,1):
    columns=(34,24,13)[LOD]
    rows=(3,3,2)[LOD]
    for i in range(columns):
        x0=-12.6+24.3*i/columns
        x1=-12.6+24.3*(i+1)/columns
        for j in range(rows):
            t0=.02+.94*j/rows
            t1=.02+.94*(j+1)/rows
            nx,ny=(12,8) if LOD==0 else (5,4) if LOD==1 else (2,2)
            grid=[]
            for v in range(ny+1):
                q=v/ny
                ring=[]
                for u in range(nx+1):
                    s=u/nx
                    x=x0+.012+(x1-x0-.024)*s
                    t=t0+.004+(t1-t0-.008)*q
                    p=skin(x,t,side)
                    displacement=.014+.018*math.sin(math.pi*s)*math.sin(math.pi*q)*(1+.36*math.sin(i*3.1+j))
                    displacement+=.004*math.sin(s*math.pi*2+i)*math.sin(q*math.pi)
                    if LOD==0:
                        displacement+=.005*math.sin(math.pi*s)*math.sin(math.pi*q)*math.sin(5*math.pi*s+3*q+i)
                    p.z+=side*displacement
                    ring.append(p)
                grid.append(ring)
            for v in range(ny):
                for u in range(nx):
                    pts=[grid[v][u],grid[v][u+1],grid[v+1][u+1],grid[v+1][u]]
                    builders['welded shell relief'].face(pts if side>0 else pts[::-1],True)
            if LOD<2:
                # Короткие наплывы сварки создают рельеф в косом свете вдоль шва.
                p0,p1=skin(x0,t0,side),skin(x0,t1,side)
                length=(p1-p0).length
                steps=max(3,int(length/(.10 if LOD==0 else .16)))
                for k in range(steps):
                    a=p0.lerp(p1,k/steps); b=p0.lerp(p1,(k+.86)/steps)
                    a.z+=side*.029; b.z+=side*.029
                    builders['weld beads'].rod(a,b,.012,(8,6,4)[LOD],.009)
            if LOD==0:
                # Продольный шов с локальными наплывами лежит в стыке поясов обшивки.
                steps = 10
                for k in range(steps):
                    a = skin(x0 + (x1-x0)*k/steps,t0,side)
                    b = skin(x0 + (x1-x0)*(k+.91)/steps,t0,side)
                    a.z += side * .020
                    b.z += side * .020
                    builders['weld beads'].rod(a,b,.011,10,.008)

# Леерные стойки получают башмаки, косынки и болты. Центральный проход остаётся свободным.
for side in (-1,1):
    for x in [-11.8,-10.7,-9.6,-8.5,-7.4,-6.3,-5.2,-4.1,-3,-1.9,-.8,.3,1.4,2.5,3.6,4.7,5.8,6.9,8,9.1,10.2,11.3]:
        if side==1 and abs(x)<1.0:
            continue
        w,sheer=station(x)
        y=sheer+.10
        z=side*(w-.04)
        builders['rail footplates'].box((x,y,z),(.23,.07,.24),.022)
        builders['machined collars'].torus((x,y+.065,z),(0,1,0),.055,.012)
        for dx in (-.078,.078):
            for dz in (-.08,.08):
                bolt((x+dx,y+.045,z+dz),(0,1,0),.72)
        for dx in (-.085,.085):
            builders['rail footplates'].face([(x+dx,y+.02,z),(x+dx,y+.23,z),(x+dx,y+.02,z-side*.13)])

# Окантовка иллюминаторов, удерживающие шайбы и штампованные крышки.
for side in (-1,1):
    for x in (-9,-7.8,-6.6,-5.4,-4.2,4.4,5.6,6.8):
        z=side*(3.91 if x>-6 else 3.53)
        builders['machined collars'].torus((x,-.66,z+side*.038),(0,0,1),.184,.018)
        for j in range((12,8,4)[LOD]):
            a=math.tau*j/(12,8,4)[LOD]
            bolt((x+.185*math.cos(a),-.66+.185*math.sin(a),z+side*.060),(0,0,side),.52)

# Гидравлика имеет полноценную наружную гильзу, ступенчатый хромированный шток и фланцы.
for side in (-1,1):
    z=.71*side
    start=Vector((4.68,2.32,z)); end=Vector((6.47,4.60,z))
    axis=(end-start).normalized()
    builders['hydraulic castings'].rod(start,start.lerp(end,.67),.153,radius2=.145)
    builders['hydraulic piston surfaces'].rod(start.lerp(end,.60),end,.085)
    for t,r in ((.02,.187),(.13,.16),(.60,.18),(.68,.14),(.96,.125)):
        p=start.lerp(end,t)
        builders['machined collars'].torus(p,axis,r,.022)
    u=axis.cross(Vector((0,0,1))).normalized()
    v=axis.cross(u)
    for t in (.05,.60):
        p=start.lerp(end,t)
        for j in range((10,8,4)[LOD]):
            a=math.tau*j/(10,8,4)[LOD]
            bolt(p+.165*(math.cos(a)*u+math.sin(a)*v),axis,.75)
    for x,y in ((4.83,2.42),(6.62,5.56),(10.13,6.72)):
        builders['hydraulic castings'].rod((x,y,-.72),(x,y,.72),.262)
        for s in (-1,1):
            builders['machined collars'].torus((x,y,s*.74),(0,0,1),.205,.022)
            for j in range((10,8,4)[LOD]):
                a=math.tau*j/(10,8,4)[LOD]
                bolt((x+.190*math.cos(a),y+.190*math.sin(a),s*.77),(0,0,s),.82)

# Гофра и изгиб шлангов создаются отдельными кольцами вдоль направляющей.
for h in range(3):
    z=.60+h*.055
    control=[Vector(p) for p in [(4.86,2.35,z),(4.67,2.12,z),(4.52,2.40,z),(4.73,2.93,z),(5.64,4.46,z),(6.46,5.7,z),(6.66,5.81,z),(7.22,5.82,z),(8.27,6.19,z-.05),(9.96,6.71,z-.17)]]
    points=[]
    for a,b in zip(control,control[1:]):
        n=max(2,int((b-a).length/(.05,.10,.24)[LOD]))
        points.extend(a.lerp(b,j/n) for j in range(n))
    points.append(control[-1])
    builders['hydraulic hoses'].path(points,.039)
    if LOD<2:
        for i in range(1,len(points)-1,(3,4,8)[LOD]):
            axis=(points[i+1]-points[i-1]).normalized()
            builders['hydraulic hoses'].torus(points[i],axis,.039,.008,(14,8,6)[LOD],(5,3,3)[LOD])
    for j in (1,3,4,6,8):
        p=control[j]
        builders['machined collars'].torus(p,(0,1,0),.049,.012)
        bolt((p.x,p.y,p.z+.066),(0,0,1),.60)

# Объёмные рёбра крышек, фланцы швартовных кнехтов и профиль ступеней.
for hx,hz,w,d in ((7.2,-2.03,2.45,1.71),(-9.2,1.02,2.05,1.34),(2.9,-1.7,.86,.89)):
    level=.47 if hx<0 else .13
    for side in (-1,1):
        for k in range((9,6,3)[LOD]):
            x=hx-w*.43+w*.86*k/((9,6,3)[LOD]-1)
            bolt((x,level+.220,hz+side*d*.43),(0,1,0),.72)
    for k in range((9,5,2)[LOD]):
        x=hx-w*.39+w*.78*k/max(1,(9,5,2)[LOD]-1)
        builders['deck service covers'].box((x,level+.245,hz),(.049,.055,d*.80),.018)
for side in (-1,1):
    for x in (-11,-10.1,7.1,8.25):
        z=side*(2.8 if x<0 else 3.25)
        builders['rail footplates'].box((x,.39,z),(.42,.09,.40),.025)
        for dx in (-.15,.15):
            for dz in (-.14,.14):
                bolt((x+dx,.445,z+dz),(0,1,0),.78)
        builders['machined collars'].torus((x,.52,z),(0,1,0),.135,.016)

# Люк получает реальные петли, бобышки задраивания и рифлёные ступени.
for x in (-.82,.82):
    for y in (.22,.57,1.1,1.65,2.24):
        builders['rail footplates'].box((x,y,3.015),(.16,.11,.028),.016)
        bolt((x,y,3.045),(0,0,1),1.0)
for x in (-2.13,-1.03):
    for y in (.42,1.21,2.05):
        builders['machined collars'].torus((x,y,3.23),(0,0,1),.063,.016)
        for j in range(6):
            a=j*math.tau/6
            bolt((x+.078*math.cos(a),y+.078*math.sin(a),3.231),(0,0,1),.42)
for j in range(3):
    z=3.27+j*.285
    y=.150-j*.029
    for k in range((12,8,4)[LOD]):
        x=-.65+1.3*k/((12,8,4)[LOD]-1)
        builders['deck tread'].rod((x-.014,y-.005,z-.035),(x+.014,y-.005,z+.035),.0045,(10,6,4)[LOD])

# Соединения фермы получают косынки, двойные шайбы и штифты.
for side in (-1,1):
    for a,b in (((4.8,2.2),(6.6,5.56)),((6.6,5.56),(10.12,6.71))):
        for j in range(6):
            t=j/5
            x=a[0]+(b[0]-a[0])*t; y=a[1]+(b[1]-a[1])*t
            z=side*(.52 if b[0]<8 else .44-.11*t)
            builders['rail footplates'].box((x,y,z),(.23,.21,.045),.025)
            for dx,dy in ((-.065,-.055),(.065,-.055),(0,.065)):
                bolt((x+dx,y+dy,z+side*.036),(0,0,side),.72)

# Верхние штоки опираются на сталь стрелы через серьгу, палец и две щеки вилки.
# Основание вилки пересекает исходный несущий трубчатый пояс стрелы.
upper_mounts=[]


def bearing_eye(builder, center, outer, inner, thickness):
    count=(48,28,14)[LOD]
    x,y,z=center
    rings=[]
    for radius,plane in ((outer,z-thickness/2),(outer,z+thickness/2),
                         (inner,z-thickness/2),(inner,z+thickness/2)):
        rings.append([(x+radius*math.cos(i*math.tau/count),
                       y+radius*math.sin(i*math.tau/count),plane) for i in range(count)])
    for i in range(count):
        j=(i+1)%count
        builder.face([rings[0][i],rings[0][j],rings[1][j],rings[1][i]],True)
        builder.face([rings[2][j],rings[2][i],rings[3][i],rings[3][j]],True)
        builder.face([rings[0][j],rings[0][i],rings[2][i],rings[2][j]])
        builder.face([rings[1][i],rings[1][j],rings[3][j],rings[3][i]])


for side in (-1,1):
    endpoint=Vector((6.47,4.60,side*.71))
    direction=(endpoint-Vector((4.68,2.32,side*.71))).normalized()
    eye=endpoint+direction*.17
    # Координата основания вычислена на оси существующей трубы A–B.
    rail_a=Vector((4.8,2.2,side*.50))
    rail_b=Vector((6.6,5.56,side*.50))
    rail_t=(eye.y-rail_a.y)/(rail_b.y-rail_a.y)
    anchor=rail_a.lerp(rail_b,rail_t)
    castings=builders['hydraulic castings']
    piston=builders['hydraulic piston surfaces']
    piston.rod(endpoint-direction*.035,eye-direction*.135,.085,radius2=.105)
    bearing_eye(castings,eye,.170,.073,.180)
    bearing_eye(piston,eye,.076,.063,.182)
    # Ось пальца проходит через три соосных отверстия и обе распорные шайбы.
    piston.rod((eye.x,eye.y,side*.455),(eye.x,eye.y,side*.965),.062)
    for plane in (.565,.855):
        center=(eye.x,eye.y,side*plane)
        bearing_eye(castings,center,.180,.064,.100)
        end_x=eye.x-.085
        start_x=anchor.x-.165
        castings.box(((start_x+end_x)/2,eye.y,side*plane),
                     (end_x-start_x,.250,.100),.026)
    castings.rod((anchor.x,anchor.y,side*.415),(anchor.x,anchor.y,side*.955),.136)
    for plane in (.6175,.8025):
        bearing_eye(piston,(eye.x,eye.y,side*plane),.102,.063,.005)
    # Головка и гайка удерживают палец с обеих сторон вилки.
    for plane,sign in ((.455,-side),(.965,side)):
        start=Vector((eye.x,eye.y,side*plane))
        piston.rod(start,start+Vector((0,0,sign*.020)),.104,6)
        piston.rod(start+Vector((0,0,sign*.020)),start+Vector((0,0,sign*.033)),.104,6,.086)
    upper_mounts.append({
        'side':side,'shaftEndpoint':list(endpoint),'eyeCenter':list(eye),
        'steelAnchor':list(anchor),'steelRailA':list(rail_a),'steelRailB':list(rail_b),
        'eyeOuterRadius':.170,'eyeBoreRadius':.073,'bushingOuterRadius':.076,
        'bushingBoreRadius':.063,'pinRadius':.062,'pinDepth': [.455,.965],
        'cheekCenters':[.565,.855],'cheekThickness':.100,
        'anchorRadius':.136,'steelRailRadius':.190,
    })


for builder in builders.values():
    if builder.faces:
        builder.object()
bpy.data.objects.remove(bolt_mesh,do_unlink=True)

# Для архивной дальней модели сохраняем крупный корпус и все анимированные узлы.
if LOD==2:
    for ob in base.objects:
        if ob.type=='MESH' and not ob.animation_data and ob.name!='Mast, boom and winch':
            decimate=ob.modifiers.new('HF05 дальний контур','DECIMATE')
            decimate.ratio=.14
            bpy.context.view_layer.objects.active=ob
            bpy.ops.object.modifier_apply(modifier=decimate.name)

bpy.context.view_layer.update()
base_objects=list(base.objects)
all_objects=base_objects+list(extras.objects)
for ob in all_objects:
    if ob.type=='MESH':
        ob.data.calc_loop_triangles()
triangles=sum(len(ob.data.loop_triangles) for ob in all_objects if ob.type=='MESH')
family_counts=Counter(ob.data.name for ob in bolt_instances)
report={
    'lod':args.lod,'blender':bpy.app.version_string,'seed':5029,
    'source':str(SOURCE.relative_to(ROOT)),'sourceSha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
    'trianglesExpanded':triangles,'baseTriangles':sum(len(ob.data.loop_triangles) for ob in base_objects if ob.type=='MESH'),
    'transferredGuardVertices':len(protected),'fastenerInstances':len(bolt_instances),'fastenerUniqueTriangles':len(bolt_instances[0].data.loop_triangles) if bolt_instances else 0,
    'detailGroups':dict(Counter({name:sum(len(ob.data.loop_triangles) for ob in extras.objects if ob.type=='MESH' and ob.data.name==name) for name in {ob.data.name for ob in extras.objects if ob.type=='MESH'}})),
    'instanceFamilies':len(instance_families)+1,
    'upperRodMounts':upper_mounts,
    'markers':{ob.name:list(ob.location) for ob in base_objects if ob.type=='EMPTY'},
}
(OUT/(args.lod+'-source.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')

# Подвижные узлы экспортируются отдельно. Статическая база объединяется по материалам.
bpy.ops.object.select_all(action='DESELECT')
copies=[]
for ob in base_objects:
    if ob.type=='MESH' and not ob.animation_data:
        copy=ob.copy();copy.data=ob.data.copy();scene.collection.objects.link(copy);copy.select_set(True);copies.append(copy)
combined=copies[0]
bpy.context.view_layer.objects.active=combined
bpy.ops.object.join()
combined.name='HF05 exterior static base'
for ob in base_objects:
    if ob.type!='MESH' or ob.animation_data:
        ob.select_set(True)
for ob in extras.objects:
    ob.select_set(True)
filename=OUT/('wreck-exterior-'+args.lod+'.glb')
bpy.ops.export_scene.gltf(filepath=str(filename),use_selection=True,export_format='GLB',export_yup=True,
    export_animations=True,export_frame_range=True,export_gpu_instances=True,export_extras=True)
bpy.data.objects.remove(combined,do_unlink=True)
# Исходник содержит те же редактируемые семейства и общие данные крепежа.
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/('exterior-'+args.lod+'.blend')))
report['glbBytes']=filename.stat().st_size
(OUT/(args.lod+'-source.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('HF05_REPORT',json.dumps(report,ensure_ascii=False))
