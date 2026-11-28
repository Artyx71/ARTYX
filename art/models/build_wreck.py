"""Сборка обоих отсеков в общей системе судна, координаты заданы в метрах, Y вверх."""
from pathlib import Path
from math import sin, cos, tau, pi, sqrt
from collections import defaultdict
import subprocess
import tempfile
from random import Random
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent.parent / 'public/models'
bpy.ops.wm.read_factory_settings(use_empty=True)
data, scene = bpy.data, bpy.context.scene
surface_cache = tempfile.TemporaryDirectory(prefix='artyx-marine-steel-')
surface_dir = Path(surface_cache.name)
subprocess.run(['python3',str(ROOT/'prepare_surfaces.py'),str(surface_dir)],check=True)
materials = {}

def paint(name, color, metal=0, glow=0):
    material = data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color,1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = .68 if metal < .5 else .43
    if glow:
        shader.inputs['Emission Color'].default_value = (*color,1)
        shader.inputs['Emission Strength'].default_value = glow
    materials[name]=material

paint('Plate',(.12,.16,.17),.39)
paint('Chequer deck',(.11,.13,.13),.30)
paint('Hull',(.05,.105,.115),.48)
paint('Red lead',(.16,.065,.031),.42)
paint('Gunmetal',(.031,.055,.062),.48)
paint('Edges',(.22,.27,.26),.69)
paint('Brass',(.29,.19,.075),.64)
paint('Rubber',(.018,.023,.021))
paint('Porcelain',(.60,.55,.40),.18)
paint('Keys',(.14,.13,.096),.16)
paint('Key legends',(.18,.16,.12),.13)
keys_tree=materials['Key legends'].node_tree
keys_map=keys_tree.nodes.new('ShaderNodeTexImage')
keys_map.image=data.images.load(str(ROOT/'keycaps.jpg'))
keys_map.image.pack()
keys_tree.links.new(keys_map.outputs['Color'],keys_tree.nodes.get('Principled BSDF').inputs['Base Color'])
paint('Paper',(.48,.43,.29))
chart = data.images.load(str(ROOT/'chart.jpg'))
chart.pack()
paper = materials['Paper'].node_tree
map_node = paper.nodes.new('ShaderNodeTexImage')
map_node.image = chart
paper.links.new(map_node.outputs['Color'],paper.nodes.get('Principled BSDF').inputs['Base Color'])
paint('Amber',(1,.42,.074),.1,3.2)
paint('CRT',(.065,.036,.013),.08,.42)
paint('Console enamel',(.13,.17,.16),.26)
paint('Marine paint',(.13,.2,.18),.32)
paint('Nickel',(.34,.38,.35),.69)
paint('Dials',(.56,.50,.36),.08)
paint('Piping',(.11,.14,.13),.43)
paint('Amber bezel',(.38,.25,.072),.46)
paint('Signal red',(.56,.15,.067),.32)
paint('Sampler yellow',(.34,.25,.054),.28)
paint('Fender',(.04,.052,.054),.13)
paint('Chalk',(.43,.46,.39),.14)
paint('Pilot lamp',(.54,.24,.062),.1,.92)
for kind, filename, roughness in (
        ('Dials','dials.jpg',.81),('CRT','phosphor.jpg',.54)):
    tex=data.images.load(str(ROOT/filename))
    tex.pack()
    tree=materials[kind].node_tree
    shader=tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=roughness
    node=tree.nodes.new('ShaderNodeTexImage')
    node.image=tex
    tree.links.new(node.outputs['Color'],shader.inputs['Base Color'])
    if kind=='CRT':
        tree.links.new(node.outputs['Color'],shader.inputs['Emission Color'])
        shader.inputs['Coat Weight'].default_value=.48
        shader.inputs['Coat Roughness'].default_value=.25
        shader.inputs['IOR'].default_value=1.51
    if kind=='Dials':
        tree.links.new(node.outputs['Color'],shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value=.19
def scanned_material(kind,slug,bump_strength):
    tree=materials[kind].node_tree
    shader=tree.nodes.get('Principled BSDF')
    def image(suffix):
        path=str(surface_dir/(slug+'-'+suffix+'.jpg'))
        texture=data.images.load(path,check_existing=True)
        if suffix!='color':
            texture.colorspace_settings.name='Non-Color'
        if not texture.packed_file:
            texture.pack()
        node=tree.nodes.new('ShaderNodeTexImage')
        node.image=texture
        return node
    tree.links.new(image('color').outputs['Color'],shader.inputs['Base Color'])
    channels=tree.nodes.new('ShaderNodeSeparateColor')
    tree.links.new(image('orm').outputs['Color'],channels.inputs['Color'])
    tree.links.new(channels.outputs['Green'],shader.inputs['Roughness'])
    tree.links.new(channels.outputs['Blue'],shader.inputs['Metallic'])
    relief=tree.nodes.new('ShaderNodeNormalMap')
    relief.inputs['Strength'].default_value=bump_strength
    tree.links.new(image('normal').outputs['Color'],relief.inputs['Color'])
    tree.links.new(relief.outputs['Normal'],shader.inputs['Normal'])

scanned_material('Marine paint','green_metal_rust',.66)
scanned_material('Console enamel','green_metal_rust',.47)
scanned_material('Plate','metal_plate_02',.61)
scanned_material('Chequer deck','metal_plate',.70)
paint('Window',(.013,.045,.051),.44)
paint('Deadlight glass',(.61,.76,.75))
glass=materials['Deadlight glass'].node_tree
pane=glass.nodes.new('ShaderNodeTexImage')
pane.image=data.images.load(str(ROOT/'glazing.png'))
pane.image.pack()
glass_shader=glass.nodes.get('Principled BSDF')
glass_shader.inputs['Roughness'].default_value=.36
glass.links.new(pane.outputs['Color'],glass_shader.inputs['Base Color'])
glass.links.new(pane.outputs['Alpha'],glass_shader.inputs['Alpha'])
materials['Deadlight glass'].surface_render_method='BLENDED'
paint('Oilskin',(.39,.254,.069))
paint('Reflective tape',(.31,.33,.27))
cloth_tree=materials['Oilskin'].node_tree
cloth_texture=cloth_tree.nodes.new('ShaderNodeTexImage')
cloth_texture.image=data.images.load(str(ROOT/'oilskin.jpg'))
cloth_texture.image.pack()
cloth_tree.links.new(cloth_texture.outputs['Color'],cloth_tree.nodes.get('Principled BSDF').inputs['Base Color'])
paint('Station log',(.62,.58,.44))
log_texture=materials['Station log'].node_tree.nodes.new('ShaderNodeTexImage')
log_texture.image=data.images.load(str(ROOT/'station-log.jpg'))
log_texture.image.pack()
log_tree=materials['Station log'].node_tree
log_tree.links.new(log_texture.outputs['Color'],log_tree.nodes.get('Principled BSDF').inputs['Base Color'])
paint('Ink',(.063,.106,.104))
paint('Indicator',(.19,.43,.27),.1,.6)

def blender(v):
    return (v[0],-v[2],v[1])
batch = defaultdict(lambda: [[],[],[],[]])
section = 'Hull'
def face(vertices, mat, uv=None):
    verts, faces, mats, uvs = batch[section]
    uvs.append(uv)
    faces.append(tuple(range(len(verts),len(verts)+len(vertices))))
    verts.extend(blender(v) for v in vertices)
    mats.append(mat)

def box(x,y,z,w,h,d,mat='Plate'):
    vertices=[(x+i*w/2,y+j*h/2,z+k*d/2) for i,j,k in (
        (-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1))]
    for f in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(7,6,2,3),(7,3,0,4),(1,2,6,5)):
        face([vertices[i] for i in f],mat)

def rod(a,b,r,mat='Edges',sides=10,r2=None):
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    if not axis.length: return
    side=axis.cross(Vector((0,1,0)) if abs(axis.y)<.9 else Vector((1,0,0))).normalized()
    up=axis.cross(side)
    ring=[side*cos(i*tau/sides)+up*sin(i*tau/sides) for i in range(sides)]
    bot=[a+r*p for p in ring]
    top=[b+(r if r2 is None else r2)*p for p in ring]
    face(bot[::-1],mat)
    face(top,mat)
    for i in range(sides):
        j=(i+1)%sides
        face([bot[i],bot[j],top[j],top[i]],mat)

def cable(points,r=.022,mat='Rubber'):
    for a,b in zip(points,points[1:]): rod(a,b,r,mat,8)

def ring(x,y,z,r,t=.035,mat='Edges',n=32):
    cord=[(x+r*cos(tau*i/n),y+r*sin(tau*i/n),z) for i in range(n+1)]
    cable(cord,t,mat)

def tube_path(points,radius,mat,sides=7):
    """Непрерывная оболочка шнура без внутренних торцов в местах изгиба."""
    points=[Vector(point) for point in points]
    rings=[]
    for n,p in enumerate(points):
        tangent=(points[min(n+1,len(points)-1)]-points[max(0,n-1)]).normalized()
        side=(rings[-1][0]-points[n-1]) if rings else tangent.cross(Vector((0,1,0)) if abs(tangent.y)<.8 else Vector((1,0,0)))
        side=(side-tangent*tangent.dot(side)).normalized()
        up=tangent.cross(side)
        rings.append([p+radius*(side*cos(k*tau/sides)+up*sin(k*tau/sides)) for k in range(sides)])
    for a,b in zip(rings,rings[1:]):
        for k in range(sides):
            j=(k+1)%sides
            face([a[k],a[j],b[j],b[k]],mat)

def toroid(x,y,z,r,t,mat,segments=40,sides=8,alternate=None):
    """Кольцо с непрерывным сечением, раскраска полос привязана к дуге."""
    def point(angle,section_angle):
        radial=r+t*cos(section_angle)
        return (x+radial*cos(angle),y+radial*sin(angle),z+t*sin(section_angle))
    for n in range(segments):
        a,b=tau*n/segments,tau*(n+1)/segments
        band=alternate[0] if alternate and n%(segments//4)<alternate[1] else mat
        for k in range(sides):
            c,d=tau*k/sides,tau*(k+1)/sides
            face([point(a,c),point(b,c),point(b,d),point(a,d)],band)

def float_body(x,y,z,r,h,mat):
    """Грушевидный промысловый поплавок с отдельной горловиной."""
    levels=[(-.49,.25),(-.36,.71),(-.14,.98),(.10,1),(.30,.76),(.44,.33),(.50,.24)]
    for (a,ra),(b,rb) in zip(levels,levels[1:]):
        rod((x,y+a*h,z),(x,y+b*h,z),r*ra,mat,12,r*rb)
    rod((x,y+.46*h,z),(x,y+.55*h,z),r*.26,'Rubber',12)

def panel(x,y,z,w,h,d,r,mat):
    pts=[(-w/2+r,-h/2),(w/2-r,-h/2),(w/2,-h/2+r),(w/2,h/2-r),
         (w/2-r,h/2),(-w/2+r,h/2),(-w/2,h/2-r),(-w/2,-h/2+r)]
    bevel=min(d*.18,h*.035,w*.035,.025)
    rings=[]
    for shrink,plane in ((bevel,-d/2),(0,-d/2+bevel),(0,d/2-bevel),(bevel,d/2)):
        rings.append([(x+i*(1-2*shrink/w),y+j*(1-2*shrink/h),z+plane) for i,j in pts])
    face(rings[0][::-1],mat)
    face(rings[-1],mat)
    for back,front in zip(rings,rings[1:]):
        for i in range(8):
            j=(i+1)%8
            face([back[i],back[j],front[j],front[i]],mat)

def bolt(x,y,z,r=.028):
    rod((x,y,z),(x,y,z+.022),r,'Edges',6)

def markers(coll):
    for name,loc in {'entry':(0,1.4,2.75),'corridor':(0,1.55,1.8),'bridge':(0,1.6,-.1),'crt-screen':(-.87,1.35,-2.65)}.items():
        ob=data.objects.new(name,None)
        coll.objects.link(ob)
        ob.location=blender(loc)
        ob.empty_display_size=.15

def finish(name):
    coll=data.collections.new(name)
    scene.collection.children.link(coll)
    for group,(verts,faces,mats,uvs) in batch.items():
        mesh=data.meshes.new(group)
        # У ткани общие вершины на сгибах, чтобы непромокаемый рукав держал мягкий блик.
        cloth={}
        for n,(corners,kind) in enumerate(zip(faces,mats)):
            if kind in ('Oilskin','Reflective tape'):
                faces[n]=tuple(cloth.setdefault(verts[index],index) for index in corners)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        ob=data.objects.new(group,mesh)
        coll.objects.link(ob)
        types=list(dict.fromkeys(mats))
        for kind in types: mesh.materials.append(materials[kind])
        uv=mesh.uv_layers.new(name='Steel tiling')
        for poly,kind,coords in zip(mesh.polygons,mats,uvs):
            poly.material_index=types.index(kind)
            poly.use_smooth=kind in ('Oilskin','Reflective tape')
            n=poly.normal
            u,v=(0,2) if abs(n.y)>=max(abs(n.x),abs(n.z)) else (1,2) if abs(n.x)>abs(n.z) else (0,1)
            for ncorner,idx in enumerate(poly.loop_indices):
                if coords is not None:
                    uv.data[idx].uv=coords[ncorner]
                    continue
                p=mesh.vertices[mesh.loops[idx].vertex_index].co
                if kind=='Paper':
                    uv.data[idx].uv=((p.x+3.11)/.94, (p.z-1.04)/1.12)
                else:
                    scale={'Chequer deck':2.0,'Marine paint':.83,'Console enamel':1.1,'Plate':.50}.get(kind,.65)
                    uv.data[idx].uv=(p[u]*scale,p[v]*scale)
    batch.clear()
    return coll

# Форма носа и кормы задаётся сечениями, высота фальшборта растёт у форштевня.
stations=[(-14,.07,1.4),(-13,1.35,1.08),(-11,2.65,.72),(-8,3.62,.32),(-5,3.9,.10),(1,4,0),(7,3.9,0),(10.5,3.25,.15),(12,2.4,.36)]
rings=[]
for x,w,sheer in stations:
    rings.append([(x,sheer,w),(x,-.58+sheer*.72,w*.975),(x,-2.3+sheer*.75,w*.80),
                  (x,-3.22+sheer*.8,w*.37),(x,-3.22+sheer*.8,-w*.37),(x,-2.3+sheer*.75,-w*.80),
                  (x,-.58+sheer*.72,-w*.975),(x,sheer,-w)])
for a,b in zip(rings,rings[1:]):
    for i in range(8):
        j=(i+1)%8
        face([a[j],b[j],b[i],a[i]], 'Chequer deck' if i==7 else 'Marine paint' if i in (0,1,5,6) else 'Red lead')
face(rings[0],'Hull')
face(rings[-1][::-1],'Hull')
for sign in (-1,1):
    line=[(x,sheer+.035,sign*w) for x,w,sheer in stations]
    cable(line,.085,'Edges')
    for a,b in zip(line,line[1:]):
        for height in (.52,.97):
            start=Vector(a)+Vector((0,height,0))
            end=Vector(b)+Vector((0,height,0))
            if sign==1 and a[0]<.9 and b[0]>-.9:
                if a[0]<-.9:rod(start,start.lerp(end,(-.9-a[0])/(b[0]-a[0])),.041,'Plate')
                if b[0]>.9:rod(start.lerp(end,(.9-a[0])/(b[0]-a[0])),end,.041,'Plate')
            else:rod(start,end,.041,'Plate')
        n=max(1,round((b[0]-a[0])/1.12))
        for i in range(n):
            base=Vector(a).lerp(Vector(b),i/n)
            if not (sign==1 and abs(base.x)<.89):rod(base,base+Vector((0,1,0)),.047,'Edges',8)
    for x in (-9,-7.8,-6.6,-5.4,-4.2,4.4,5.6,6.8):
        z=sign*(3.91 if x>-6 else 3.53)
        rod((x,-.66,z-sign*.1),(x,-.66,z+sign*.035),.20,'Brass',20)
        rod((x,-.66,z),(x,-.66,z+sign*.052),.153,'Window',20)

section='Wheelhouse and open hatch'
# Левый и правый простенки оставляют сквозной дверной проём по оси Z.
# Пояс иллюминаторов разбит реальными сквозными проёмами, за стеклом видны рёбра рубки.
deadlights=((-3.31,.80),(-2.28,.86),(1.43,.73),(2.57,.75))
for left_wall,right_wall,openings in ((-3.89,-.79,deadlights[:2]),(.79,3.25,deadlights[2:])):
    mid=(left_wall+right_wall)/2
    box(mid,.643,2.78,right_wall-left_wall,1.286,.19,'Marine paint')
    box(mid,2.485,2.78,right_wall-left_wall,.310,.19,'Marine paint')
    last=left_wall
    for x,w in openings:
        left,right=x-w/2,x+w/2
        box((left+last)/2,1.808,2.78,left-last,1.044,.19,'Marine paint')
        last=right
    box((right_wall+last)/2,1.808,2.78,right_wall-last,1.044,.19,'Marine paint')
box(-.32,2.68,2.78,7.15,.25,.23)
box(-.32,2.94,-.12,7.4,.23,6.18)
for x in (-3.91,3.24):
    box(x,.68,-.1,.17,1.36,5.78)
    box(x,2.68,-.1,.17,.4,5.78)
    for z in (-2.9,-.95,.99,2.79):box(x,2,z,.18,1.36,.16)
# Океан остаётся виден через оконные переплёты.
box(-.32,.49,-3.08,7.15,.98,.18,'Marine paint')
box(-.32,2.70,-3.08,7.15,.50,.2)
for x in (-3.85,-2.3,-.24,1.55,3.24):box(x,1.72,-3.08,.135,1.62,.18)
for x,w in deadlights:
    # Крепёж не закрывает проём, наружная рама выступает из листового борта.
    points=[(x-w/2,1.38,2.88),(x-w/2+.07,1.29,2.88),(x+w/2-.07,1.29,2.88),
            (x+w/2,1.38,2.88),(x+w/2,2.23,2.88),(x+w/2-.08,2.33,2.88),
            (x-w/2+.08,2.33,2.88),(x-w/2,2.23,2.88)]
    cable(points+[points[0]],.064,'Plate')
    rubber=[(x+(px-x)*.938,1.808+(py-1.808)*.947,2.859) for px,py,_ in points]
    cable(rubber+[rubber[0]],.019,'Rubber')
    face(rubber,'Deadlight glass',[((px-x)/w+.5,(py-1.285)/1.045) for px,py,_ in rubber])
    for xx in (-1,1):
        for yy in (1.41,2.18):
            bolt(x+xx*w*.507,yy,2.904,.025)
for x in (-.81,.81):
    box(x,1.27,2.88,.15,2.54,.23,'Edges')
    for y in (.15,.52,1.1,1.7,2.24):bolt(x,y,3.005,.044)
box(0,2.55,2.88,1.78,.18,.24,'Edges')
box(0,.09,2.89,1.7,.15,.24,'Edges')
for x in (-.67,.67):box(x,1.28,2.78,.055,2.42,.10,'Red lead')
for x in (-1.9,2.98):
    for y in (.38,.71): bolt(x,y,2.89)
# Профиль отбортовки и два рельефных контура вокруг водонепроницаемого проёма.
lip=[(-.725,.20),(-.69,.158),(.69,.158),(.725,.20),(.725,2.37),
     (.66,2.445),(-.66,2.445),(-.725,2.37)]
for z,r,mat in ((3.013,.022,'Nickel'),(2.98,.035,'Rubber')):
    cable([(x,y,z) for x,y in lip+[lip[0]]],r,mat)
for x in (-.71,.71):
    for y in (.51,1.23,1.99):
        panel(x,y,3.04,.099,.15,.028,.016,'Gunmetal')
        bolt(x,y+.042,3.063,.016)
        bolt(x,y-.042,3.063,.016)
for j in range(3):
    for i in range(8):
        x=-.58+i*.16
        rod((x,.178,2.86+j*.067),(x+.072,.178,2.90+j*.067),.008,'Nickel',6)
# Откинутая дверь и штурвал рядом с проходом.
panel(-1.58,1.23,3.04,1.42,2.36,.17,.18,'Gunmetal')
panel(-1.58,1.23,3.13,1.28,2.19,.045,.20,'Marine paint')
ring(-1.55,1.21,3.19,.34,.043,'Brass')
for i in range(6):
    theta=i*tau/6
    rod((-1.55,1.21,3.19),(-1.55+.34*cos(theta),1.21+.34*sin(theta),3.19),.024)
box(.91,2.23,2.91,.29,.42,.14,'Gunmetal')
panel(.91,2.23,3,.17,.30,.06,.045,'Amber')

# На откидной двери видны тяги кремальеры, собачки и петли с пальцами.
for x in (-2.13,-1.03):
    for y in (.42,1.21,2.05):
        rod((x-.086,y,3.164),(x+.091,y,3.164),.052,'Brass',10)
        rod((x,y,3.164),(x,y,3.219),.061,'Gunmetal',12)
        bolt(x,y,3.22,.030)
    rod((x,.46,3.17),(x,2.03,3.17),.022,'Piping',8)
    rod((-1.55,1.21,3.19),(x,1.51 if x<-2 else .91,3.17),.023,'Piping',8)
rod((-1.55,1.21,3.12),(-1.55,1.21,3.26),.084,'Brass',16)
for y in (.38,1.81):
    rod((-.905,y,3.07),(-.905,y+.30,3.07),.065,'Nickel',12)
    box(-1.045,y+.17,3.103,.26,.118,.068,'Gunmetal')
for x in (-.695,.695):
    box(x,1.30,2.94,.045,2.41,.07,'Rubber')
for x in (-.63,-.38,-.13,.12,.37,.62):
    bolt(x,2.54,3.004,.033)
for x in (.782,1.038):
    rod((x,2.02,3.086),(x,2.44,3.086),.015,'Brass',8)
for y in (2.04,2.23,2.42):
    rod((.77,y,3.09),(1.05,y,3.09),.015,'Brass',8)
# Открытый переход: ступени, накладки порога и цепкая кромка.
for n in range(3):
    z=3.27+n*.285
    box(0,.108-n*.029,z,1.52,.062,.263,'Chequer deck')
    for x in (-.70,.70):
        rod((x,.105-n*.029,z),(x,.151-n*.029,z),.032,'Nickel',6)
    for k in range(3):
        box(0,.143-n*.029,z+(k-1)*.073,1.39,.019,.015,'Edges')
for x in (-2.79,1.45,2.76):
    for y in (.34,1.08,2.34):
        bolt(x,y,2.884,.032)
# Шпангоуты остекления имеют наклон, резиновую окантовку и внутренний прижим.
section='Window frames'
for left,right in zip((-3.84,-2.3,-.24,1.55),(-2.3,-.24,1.55,3.24)):
    lower,upper=1.02,2.46
    mid=(left+right)*.5
    rim=[(left+.09,lower,-2.963),(right-.08,lower,-2.963),
         (right-.155,upper,-3.033),(left+.175,upper,-3.033)]
    cable(rim+[rim[0]],.069,'Marine paint')
    inset=[(x+(mid-x)*.038,y+(1.76-y)*.072,z+.031) for x,y,z in rim]
    cable(inset+[inset[0]],.025,'Rubber')
    for x,y,z in rim: bolt(x,y,z+.053,.030)
    face(inset,'Deadlight glass',[(0,0),(1,0),(1,1),(0,1)])
    for x,y,z in (rim[0],rim[2]):
        for dx in (-.047,.047):
            box(x+dx,y,z+.064,.031,.088,.022,'Nickel')
    for j in range(1,7):
        u=j/7
        px=rim[0][0]*(1-u)+rim[1][0]*u
        rod((px,lower,-2.92),(px,lower,-2.884),.016,'Brass',8)
box(-.32,.983,-2.96,7.06,.086,.22,'Marine paint')
for x in (-2.30,-.24,1.55):
    cable([(x,2.52,-2.92),(x+.23,2.09,-2.884),(x+.50,1.86,-2.90)],.014,'Gunmetal')
    rod((x+.21,1.81,-2.89),(x+.82,1.92,-2.89),.017,'Rubber',8)

section='Mast, boom and winch'
rod((-4.7,.12,-.7),(-4.7,8.9,-.7),.17,'Plate',18,.072)
for h,width in ((5.45,3.1),(7.25,2.2),(8.45,1.4)):
    rod((-4.7,h,-.7-width/2),(-4.7,h,-.7+width/2),.062,'Edges')
rod((-4.7,8.65,-.7),(-4.7,9.65,-.7),.026)
for x in (-9,-5.4):
    for z in (-3.72,3.72):rod((-4.7,7.75,-.7),(x,.3,z),.027,'Rubber',6)
box(-2.48,3.5,-.7,1.42,1.16,1.22,'Plate')
box(-2.48,4.42,-.7,1.23,.71,1.04,'Gunmetal')
rod((5.1,.08,0),(5.1,2.04,0),.79,'Plate',22)
box(5.1,2.44,0,1.25,1.1,1.24,'Gunmetal')
for z in (-.50,.50):
    rod((4.8,2.2,z),(6.6,5.56,z),.19,'Plate')
    rod((6.6,5.56,z),(10.12,6.71,z*.62),.145,'Plate')
    rod((5.5,2.3,z),(6.95,5.16,z),.09,'Edges')
    rod((6.95,5.16,z),(10.12,6.71,z*.62),.085,'Edges')
    rod((4.65,2.3,z),(6.43,4.52,z),.109,'Brass')
section='Suspended hook'
rod((10.15,6.75,0),(10.15,3.05,0),.035,'Rubber')
cable([(10.15,3.05,0),(10.29,2.76,0),(10.49,2.74,0),(10.59,2.95,0)],.075,'Edges')
section='Mast, boom and winch'
for z in (2.8,-2.5):
    for x in (3.8,5.13):
        box(x,.54,z,.15,1.02,1.26)
        rod((x-.1,.8,z),(x+.1,.8,z),.62,'Plate',28)
    rod((3.74,.81,z),(5.17,.81,z),.37,'Gunmetal',22)
    for i in range(19):
        x=3.91+i*.06
        rod((x,.81,z),(x+.037,.81,z),.43,'Rubber',20)
for x in (-7.8,-8.32):
    rod((x,.5,-2.2),(x,1.16,-2.2),.12)
    rod((x,1.16,-2.2),(x,1.22,-2.2),.17)
section='Deck equipment'
# Леер кормы, сходни к верхней палубе и трубопровод у люка.
for height in (.45,.97):
    rod((12,.36+height,-2.40),(12,.36+height,2.40),.043,'Plate')
for z in (-2.4,-1.2,0,1.2,2.4):
    rod((12,.36,z),(12,1.33,z),.05)
for x in (-3.61,-3.04):
    rod((x,.13,3.09),(x,3.35,3.09),.042)
for i in range(11):
    y=.17+i*.295
    rod((-3.61,y,3.09),(-3.04,y,3.09),.033)
for y in (.31,.45):
    cable([(.97,y,2.92),(2.72,y,2.92),(2.84,y+.08,2.92),(3.1,y+.08,2.92),(3.31,y+.08,2.71)],.039,'Edges')
for x in (1.12,1.8,2.58):
    box(x,.38,2.98,.07,.28,.041,'Red lead')
for x in (-9.38,-7.91,8.42):
    y=.28 if x<0 else .12
    box(x,y+.50,-.60,1.35,.91,1.29)
    for dx in (-.56,.56):
        box(x+dx,y+.50,-.60,.074,.96,1.34,'Gunmetal')
for x in (-1.62,-.98):
    rod((x,3.10,1.60),(x,3.89,1.60),.043)
rod((-1.72,3.88,1.60),(-.87,3.88,1.60),.039)
for i in range(6):
    x=-1.62+i*.125
    rod((x,3.89,1.60),(x,4.24,1.60),.013)
for x in (-.1,.65,1.4,2.15):
    box(x,3.10,-1.7,.53,.085,.96,'Gunmetal')
for side in (-1,1):
    for x in (-11.0,-10.1,7.1,8.25):
        z=side*(2.8 if x<0 else 3.25)
        rod((x,.41,z),(x,.54,z),.17,'Brass',14)
        rod((x,.49,z),(x,.86,z),.11,'Plate',14)
        rod((x,.83,z),(x,.92,z),.159,'Edges',14)
# Диагональные связи фермы, талевый блок и скобы мачты читаются с дальнего ракурса.
for a,b in (((4.8,2.2),(6.6,5.56)),((6.6,5.56),(10.12,6.71))):
    steps=5
    for j in range(steps):
        t=j/steps
        t2=(j+1)/steps
        start=(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
        end=(a[0]+(b[0]-a[0])*t2,a[1]+(b[1]-a[1])*t2)
        depth=.48 if b[0]<8 else .43-.11*t
        rod((*start,depth),(*end,-depth),.040,'Red lead',7)
        rod((*start,-depth),(*end,depth),.040,'Marine paint',7)
rod((10.13,6.72,-.39),(10.13,6.72,.39),.19,'Brass',16)
for x,y,z in ((-8.7,.37,1.2),(-11.3,.74,.69),(-6.7,.15,-2.34)):
    box(x,y+.1,z,.91,.14,.46,'Gunmetal')
    for dx in (-.25,.25):
        rod((x+dx,y+.15,z),(x+dx,y+.52,z),.113,'Plate',12)
        rod((x+dx,y+.48,z),(x+dx,y+.57,z),.143,'Edges',14)
for h in range(1,23):
    y=.75+h*.32
    cable([(-4.66,y,-.58),(-4.43,y,-.52),(-4.43,y,-.89),(-4.66,y,-.83)],.022,'Edges')
for sign in (-1,1):
    for n in range(1,len(stations)-1):
        x,w,sh=stations[n]
        cable([(x,sh-.08,sign*(w+.015)),(x,sh*.72-.58,sign*(w*.975+.015)),(x,-2.28+sh*.75,sign*(w*.80+.015))],.022,'Gunmetal')
    cable([(x,-1.65+sh*.75,sign*(w*.867)) for x,w,sh in stations],.025,'Edges')
section='Research deck and towing gear'
# Розетта пробоотборников закреплена на корме. Баллоны удерживают верхнее кольцо и раскосы.
cx,cz=8.32,1.18
box(cx,.18,cz,2.16,.22,2.03,'Gunmetal')
for y,r in ((.34,.91),(1.64,.85),(1.94,.71)):
    points=[(cx+r*cos(tau*j/24), y, cz+r*sin(tau*j/24)) for j in range(25)]
    cable(points,.048,'Edges')
for j in range(10):
    a=tau*j/10
    x,z=cx+.64*cos(a),cz+.64*sin(a)
    rod((x,.38,z),(x,1.50,z),.148,'Sampler yellow',14)
    rod((x,.36,z),(x,.48,z),.158,'Rubber',14)
    rod((x,1.44,z),(x,1.57,z),.158,'Rubber',14)
    rod((x,1.57,z),(x,1.69,z),.066,'Nickel',10)
    if j%2==0:
        rod((cx+.99*cos(a),.27,cz+.99*sin(a)),(cx+.67*cos(a),1.95,cz+.67*sin(a)),.043,'Edges',10)
        rod((cx+.67*cos(a),1.95,cz+.67*sin(a)),(cx,2.19,cz),.034,'Edges',8)
rod((cx,1.86,cz),(cx,2.29,cz),.081,'Gunmetal')
# Палубные лючины, швартовные кнехты, обухи, фальшбортные шпигаты и протектор.
for hx,hz,w,d in ((7.2,-2.03,2.45,1.71),(-9.2,1.02,2.05,1.34),(2.9,-1.7,.86,.89)):
    level=.47 if hx<0 else .13
    box(hx,level,hz,w,.22,d,'Gunmetal')
    box(hx,level+.153,hz,w*.97,.1,d*.96,'Marine paint')
    for k in (-.31,0,.31):
        box(hx+w*k,level+.224,hz,.047,.049,d*.94,'Edges')
    for side in (-1,1):
        for t in (-.36,.36):
            rod((hx+w*t,level+.14,hz+side*d*.52),(hx+w*t,level+.26,hz+side*d*.52),.045,'Brass',8)
for side in (-1,1):
    for x in (-5.30,-2,1.8,5.4):
        z=side*3.94
        # Подвешенный кранец проходит по скуле борта, трос уходит к стойке леера.
        cable([(x-.22,.92,z-.18*side),(x-.07,.11,z+.07*side),(x-.15,-.24,z+.11*side)],.026,'Rubber')
        rod((x-.15,-.22,z+.11*side),(x+.04,-1.10,z+.08*side),.136,'Fender',14,.179)
        for k in (.16,.70):
            rod((x-.15+k*.20,-.22-k,z+.12*side),(x-.14+k*.20,-.30-k,z+.12*side),.178,'Rubber',14)
    for x in (-5.1,-4.1,-3.1,-1.6,0,1.6,3.1,4.6,5.8):
        z=side*(3.975 if -5.1<x<2.0 else 3.92)
        box(x,-.26,z,.41,.075,.04,'Rubber')
    for k in range(7):
        y=-.07-k*.19
        z=side*(3.68+k*(-.07))
        box(-7.52,y,z,.20 if k%2==0 else .12,.041,.032,'Chalk')
# Укладка шлангов вдоль стрелы рядом с гидроцилиндрами.
for h in range(3):
    z=.60+h*.055
    cable([(4.86,2.35,z),(4.67,2.12,z),(4.52,2.40,z),(4.73,2.93,z),(5.64,4.46,z),(6.46,5.7,z),(6.66,5.81,z),(7.22,5.82,z),(8.27,6.19,z-.05),(9.96,6.71,z-.17)],.034,'Rubber')
for x,y in ((4.83,2.42),(6.62,5.56)):
    rod((x,y,-.65),(x,y,.65),.244,'Gunmetal',20)
    rod((x,y,.61),(x,y,.69),.17,'Brass',16)
    bolt(x,y,.69,.067)
# Витки бухты слегка расходятся по палубе у основания крана.
for k in range(3):
    r=.48+.085*k
    points=[(6.04+r*cos(j*tau/28),.11+.018*k,2.19+r*.64*sin(j*tau/28)) for j in range(29)]
    cable(points,.033,'Brass')
cable([(6.67,.13,2.19),(6.91,.11,2.42),(7.27,.10,2.47),(7.76,.12,2.32)],.035,'Brass')
# На крыше рубки — вытяжной грибок, радар и антенный постамент.
rod((.52,3.05,1.45),(.52,3.75,1.45),.125,'Marine paint',18)
rod((.52,3.73,1.45),(.52,3.84,1.45),.29,'Edges',20)
rod((.86,3.06,-.81),(.86,3.58,-.81),.18,'Marine paint',20,.11)
box(.86,3.72,-.81,2.3,.21,.23,'Porcelain')
for x in (-.09,.48,1.06,1.63):
    box(x,3.72,-.675,.049,.19,.038,'Gunmetal')
# Жёсткий стеклопластиковый контейнер плота лежит в ложе, зафиксирован двумя найтовами.
rx,ry,rz=1.77,3.54,1.72
for off in (-.44,.44):
    for side in (-1,1):
        box(rx+off,3.16,rz+side*.22,.103,.18,.15,'Plate')
        rod((rx+off,3.20,rz+side*.19),(rx+off,3.46,rz+side*.35),.04,'Edges',8)
for offset,radius,next_offset,next_radius in ((-.79,.10,-.72,.24),(-.72,.24,-.59,.33),(-.59,.33,.59,.33),(.59,.33,.72,.24),(.72,.24,.79,.10)):
    rod((rx+offset,ry,rz),(rx+next_offset,ry,rz),radius,'Porcelain',24,next_radius)
for off in (-.47,.47):
    rod((rx+off-.022,ry,rz),(rx+off+.022,ry,rz),.341,'Fender',24)
    box(rx+off,ry-.077,rz+.337,.083,.09,.026,'Nickel')
for off in (-.21,.21):
    box(rx+off,ry+.012,rz+.332,.106,.092,.011,'Signal red')
box(rx,ry-.015,rz+.334,.19,.095,.012,'Chalk')
for n in range(3):box(rx-.007,ry+.012-n*.02,rz+.343,.14 if n==0 else .097,.006,.005,'Ink')
# Спасательный круг с плавающим линём на правом простенке рубки.
lx,ly,lz=1.94,1.28,3.035
for dx in (-.265,.265):
    box(lx+dx,ly+.11,2.956,.056,.43,.075,'Gunmetal')
    tube_path([(lx+dx,ly-.105,2.97),(lx+dx,ly-.125,3.096),(lx+dx,ly-.065,3.13)],.018,'Nickel')
toroid(lx,ly,lz,.295,.084,'Signal red',48,10,('Porcelain',3))
lanyard=[]
for j in range(65):
    a=tau*j/64
    r=.373+.048*sin(2*a+.15)**2
    lanyard.append((lx+r*cos(a),ly+r*sin(a)-.018*sin(a)**2,lz+.016))
tube_path(lanyard,.014,'Porcelain')
for j in range(4):
    a=j*tau/4+.14
    rod((lx+.328*cos(a),ly+.328*sin(a),lz+.045),(lx+.388*cos(a),ly+.388*sin(a),lz+.01),.017,'Porcelain',7)
# Носовая корзина со сложенной сетью. Ненатянутая ячея ложится на поплавки.
bx,bz,by=-7.01,1.70,.36
box(bx,by,bz,2.30,.15,1.40,'Plate')
for y in (by+.10,by+.53,by+.95):
    outline=[(bx+dx,y,bz+dz) for dx,dz in ((-1.08,-.63),(1.08,-.63),(1.12,-.57),(1.12,.57),(1.05,.65),(-1.05,.65),(-1.12,.57),(-1.12,-.57),(-1.08,-.63))]
    tube_path(outline,.032,'Edges')
for n in range(12):
    x=bx-1.07+2.14*n/11
    for z in (bz-.64,bz+.64):
        rod((x,by+.1,z),(x,by+.97,z),.020,'Piping',6)
for x in (bx-1.12,bx+1.12):
    for n in range(5):
        z=bz-.53+.265*n
        rod((x,by+.10,z),(x,by+.97,z),.02,'Piping',6)
for dx,dz,r,h,level,kind in ((-.73,-.26,.30,.78,.65,'Signal red'),(-.25,-.27,.28,.76,.72,'Porcelain'),
                            (.30,-.28,.29,.77,.71,'Sampler yellow'),(.78,-.24,.28,.73,.66,'Signal red'),
                            (-.69,.25,.29,.73,.70,'Sampler yellow'),(-.14,.25,.27,.75,.74,'Signal red'),
                            (.44,.21,.28,.74,.67,'Porcelain'),(.72,.21,.18,.50,.90,'Sampler yellow')):
    float_body(bx+dx,by+level,bz+dz,r,h,kind)
def net_point(u,v):
    angle=u*pi
    return (bx+(u-.5)*2.27, by+.79+.42*sin(angle)+.075*sin(v*pi*2+.4)*sin(angle)-.43*abs(v-.5)**1.5,
            bz+(v-.5)*1.31+.062*sin(angle*3+v))
for shift in range(-8,16):
    for slope in (-1,1):
        points=[]
        for m in range(29):
            u=m/28
            v=shift/8+slope*u
            if 0<=v<=1:points.append(net_point(u,v))
        if len(points)>1:tube_path(points,.012,'Fender',5)
# Грузовой рыболовный буй висит на отдельном фале снаружи леера у корзины.
section='Pendant float'
fx,fy,fz=-6.34,1.25,3.67
tube_path([(fx,fy,fz),(fx+.013,.91,fz+.072),(fx+.092,.57,fz+.123),(fx+.11,.31,fz+.154)],.026,'Brass',8)
float_body(fx+.11,-.01,fz+.154,.21,.66,'Signal red')
section='Research deck and towing gear'
# Локальные поселения усоногих прикреплены к листам по линии сварки и вдоль скулы.
reef_random=Random(41)
for center,depth,spread,count in ((-10.6,.95,1.10,37),(-6.5,.62,.95,46),(-3.05,.83,1.22,59),(.47,1.1,.52,24),(4.30,.70,.84,49),(8.8,.91,1.14,47)):
    for specimen in range(count):
        x=center+reef_random.uniform(-spread,spread)
        h=max(.08,min(2.12,depth+reef_random.gauss(0,.14)+.13*sin(2*x)))
        start=next(k for k in range(len(stations)-1) if stations[k][0]<=x<stations[k+1][0])
        t=(x-stations[start][0])/(stations[start+1][0]-stations[start][0])
        top=Vector(rings[start][0]).lerp(Vector(rings[start+1][0]),t)
        chine=Vector(rings[start][1]).lerp(Vector(rings[start+1][1]),t)
        lower=Vector(rings[start][2]).lerp(Vector(rings[start+1][2]),t)
        y=top.y-h
        a,b=(top,chine) if y>chine.y else (chine,lower)
        z=a.z+(b.z-a.z)*(y-a.y)/(b.y-a.y)
        r=reef_random.uniform(.026,.074)
        direction=reef_random.random()*tau
        colors=('Chalk','Piping','Edges')
        layers=[]
        for radius,offset in ((r*1.13,-.016),(r*.72,.036),(r*.37,.062)):
            shape=[]
            for j in range(6):
                theta=direction+j*tau/6
                yy=y+.79*radius*sin(theta)
                shape.append((x+radius*cos(theta),yy,z+(b.z-a.z)*(yy-y)/(b.y-a.y)+offset))
            layers.append(shape)
        for layer,(inner,outer) in enumerate(zip(layers,layers[1:])):
            for j in range(6):
                k=(j+1)%6
                face([inner[j],inner[k],outer[k],outer[j]],colors[(specimen+(j%2 if layer else 0))%3])
        face(layers[-1],'Fender')
exterior=finish('wreck-exterior')
markers(exterior)
section='Passage'
for x in (-1.15,1.15):
    box(x,1.28,1.81,.12,2.56,1.80,'Marine paint')
    box(x,1.32,.90,.185,2.64,.14,'Edges')
    for z in (1.06,1.67,2.35):
        box(x*.93,1.29,z,.052,2.59,.05,'Edges')
        for y in (.26,1.11,2.31): rod((x,y,z),(x*.89,y,z),.035,'Brass',6)
    for j in range(4):
        y=2.14+j*.12
        cable([(x*.86,y,2.82),(x*.85,y-.08,2.28),(x*.86,y-.10,1.62),(x*.86,y,.8)],.028,'Rubber')
box(0,2.60,1.82,2.37,.16,1.96,'Console enamel')
box(0,.09,1.85,2.2,.08,1.96,'Chequer deck')
box(-.30,.06,-1.33,6.93,.09,3.98,'Chequer deck')
for i in range(22):
    box(0,.14,.9+i*.088,2.12,.034,.025,'Edges')
for z in (2.1,.89):
    box(-.73,2.47,z,.48,.14,.26,'Gunmetal')
    box(-.73,2.385,z,.32,.04,.17,'Amber')

section='Console'
box(-.18,.385,-2.59,5.93,.77,1.02,'Gunmetal')
box(-.18,.818,-2.52,6.06,.16,1.17,'Gunmetal')
box(-.18,.92,-2.50,6.09,.095,1.19,'Console enamel')
for x in (-2.93,-2.01,-1.10,-.18,.73,1.65,2.56):
    panel(x,.45,-2.048,.82,.67,.06,.04,'Console enamel')
    box(x,.61,-2.002,.22,.035,.038,'Edges')
    for i in range(5):
        box(x-.15+i*.071,.28,-2.007,.037,.16,.022,'Gunmetal')
panel(-.87,1.43,-2.91,1.90,1.20,.38,.094,'Console enamel')
panel(-.87,1.38,-2.716,1.65,1.02,.09,.1,'Gunmetal')
panel(-.87,1.35,-2.675,1.525,.882,.032,.063,'Rubber')
# Выпуклая лицевая поверхность экрана с мягким отражением света по краям.
for i in range(30):
    for j in range(18):
        vertices=[]
        tex=[]
        for xi,yi in ((i,j),(i+1,j),(i+1,j+1),(i,j+1)):
            u,v=xi/30,yi/18
            px,py=2*u-1,2*v-1
            vertices.append((-.87+.735*px*(1-.050*py**8),1.35+.414*py*(1-.040*px**8),-2.65+.041*(1-px*px)*(1-py*py)))
            tex.append((u,v))
        face(vertices,'CRT',tex)
# Тонкий козырёк отсекает прямой свет лампы; маховички имеют насечку и указатель положения.
panel(-.87,1.855,-2.685,1.72,.052,.20,.023,'Gunmetal')
for x in (-1.61,-.135):
    y=.996
    rod((x,y,-2.675),(x,y,-2.615),.049,'Nickel',32)
    rod((x,y,-2.619),(x,y,-2.582),.042,'Rubber',32)
    for j in range(16):
        a=j*tau/16
        xx,yy=x+.043*cos(a),y+.043*sin(a)
        rod((xx,yy,-2.617),(xx,yy,-2.589),.0035,'Gunmetal',6)
    rod((x,y,-2.578),(x+.023,y+.017,-2.578),.0038,'Porcelain',6)
for x in (-1.699,-.035):
    for y in (1.03,1.12,1.21,1.30,1.39,1.48):
        box(x,y,-2.656,.071,.021,.022,'Rubber')
for x in (-1.53,-1.46,-1.39):
    rod((x,1.90,-2.72),(x,1.90,-2.69),.019,'Gunmetal',12)
rod((-.155,1.911,-2.712),(-.155,1.911,-2.678),.036,'Indicator',14)
for x in (-1.74,.003):
    for y in (.895,1.964):bolt(x,y,-2.705)
for i in range(6):
    box(-1.7+i*.12,1.99,-2.91,.064,.047,.21,'Gunmetal')
box(-.87,1.002,-2.18,1.33,.1,.43,'Rubber')
for j in range(4):
    for i in range(14 if j<3 else 8):
        x,z=-1.466+i*.089+j*.012,-2.32+j*.085
        # Ступень у основания и фаска оставляют тень между отдельными колпачками.
        foot=[(x+sx*.039,1.039,z+sz*.035) for sx,sz in ((-1,-1),(-1,1),(1,1),(1,-1))]
        crown=[(x+(xx-x)*.80,1.097-.004*j,z+(zz-z)*.78) for xx,_,zz in foot]
        for k in range(4):
            n=(k+1)%4
            face([foot[n],foot[k],crown[k],crown[n]],'Keys')
        face(crown,'Key legends',[((i+u)/14,1-(j+v)/4) for u,v in ((0,0),(0,1),(1,1),(1,0))])
box(-.63,1.065,-2.065,.47,.045,.065,'Keys')

section='Instrument bank'
panel(.99,1.28,-2.86,1.82,.76,.27,.05,'Console enamel')
for dial,x in enumerate((.42,.95,1.48)):
    y=1.40
    rod((x,y,-2.74),(x,y,-2.657),.207,'Gunmetal',36)
    rod((x,y,-2.656),(x,y,-2.644),.186,'Nickel',36)
    vertices=[]
    tex=[]
    for j in range(40):
        u,v=cos(tau*j/40),sin(tau*j/40)
        vertices.append((x+.173*u,y+.173*v,-2.640))
        tex.append(((dial+.5+.5*u)/3,.5+.5*v))
    face(vertices,'Dials',tex)
    a=(1.19,1.72,1.94)[dial]*pi
    section=f'Gauge needle {dial+1}'
    face([(x-.010*sin(a),y+.010*cos(a),-2.635),(x+.147*cos(a),y+.147*sin(a),-2.635),(x+.010*sin(a),y-.010*cos(a),-2.635)],'Signal red')
    section='Instrument bank'
    for dx,dy in ((-.194,-.15),(.194,.15)):
        bolt(x+dx,y+dy,-2.723,.018)
    bolt(x,y,-2.627,.020)
for i in range(8):
    x=.24+i*.208
    rod((x,1.02,-2.73),(x,1.02,-2.64),.044,'Gunmetal')
    rod((x,1.02,-2.64),(x,1.02,-2.623),.028,'Amber' if i in (1,4) else 'Indicator')
for i in range(5):
    x=.37+i*.29
    rod((x,.985,-2.20),(x,1.08,-2.24),.035,'Edges')
    rod((x,1.08,-2.24),(x,1.14,-2.26),.047,'Rubber')

section='Lamp, chart and handset'
cable([(-2.22,2.88,-2.68),(-2.22,2.52,-2.68)],.046,'Rubber')
rod((-2.22,2.42,-2.68),(-2.22,2.58,-2.68),.15,'Brass',18)
rod((-2.22,2.18,-2.68),(-2.22,2.42,-2.68),.104,'Pilot lamp',24)
rod((-2.22,2.15,-2.68),(-2.22,2.18,-2.68),.136,'Brass',18)
for i in range(7):
    a=i*tau/7
    x,z=-2.22+.13*cos(a),-2.68+.13*sin(a)
    rod((x,2.17,z),(x,2.42,z),.011,'Gunmetal')
panel(-2.64,1.60,-2.99,.94,1.12,.016,.017,'Paper')
for x in (-3.04,-2.24):
    for y in (1.1,2.09):bolt(x,y,-2.967,.025)
box(2.18,1.26,-2.81,.42,.68,.18,'Plate')
cable([(2.28,1.54,-2.64),(2.22,1.51,-2.55),(2.11,1.35,-2.52),(2.06,1.08,-2.55),(2.13,1.04,-2.64)],.070,'Rubber')
for x,y in ((2.27,1.53),(2.12,1.04)):panel(x,y,-2.59,.2,.18,.19,.05,'Rubber')
cable([(2.13+.16*i/62+.039*cos(i*.72),1.02-.24*sin(pi*i/62)+.035*sin(i*.72),-2.55+.13*sin(pi*i/62)) for i in range(63)],.013)
for i in range(4):
    y=2.56+i*.075
    cable([(-3.75,y,-2.85),(-2.91,y-.06,-2.88),(-1.93,y-.07,-2.89),(-1.35,y,-2.9),(.56,y-.04,-2.89),(2.83,y+.03,-2.87)],.020)
# Подлокотник, латунная рейка пульта и сервисная панель с предохранителями.
rod((-3.17,.897,-1.896),(2.83,.897,-1.896),.031,'Nickel',12)
panel(1.79,.46,-2.011,.65,.38,.015,.025,'Gunmetal')
for j in range(5):
    x=1.56+.11*j
    rod((x,.46,-1.988),(x,.46,-1.941),.037,'Brass',16)
    box(x,.46,-1.929,.012,.049,.015,'Ink')
# Теневая кромка окон и кабельный жгут подволока.
for z in (-2.68,-1.39,.03):
    box(-.27,2.736,z,6.97,.19,.093,'Marine paint')
    box(-.27,2.63,z,6.97,.044,.158,'Gunmetal')
for x in (-2.83,-2.43,1.48,2.31):
    box(x,2.58,-2.859,.068,.23,.112,'Piping')
# Папка навигационных карт на левом краю стола, карандаш и цилиндрическая кружка.
for k in range(4):
    x,z=-2.39+.012*k,-2.42+.016*k
    face([(x-.38,.972+k*.006,z+.22),(x+.39,.972+k*.006,z+.18),(x+.36,.972+k*.006,z-.22),(x-.40,.972+k*.006,z-.18)],'Paper',[(0,0),(1,0),(1,1),(0,1)])
rod((-2.48,1.012,-2.46),(-2.12,1.012,-2.29),.014,'Brass',6)
rod((-2.12,1.012,-2.29),(-2.08,1.012,-2.27),.014,'Ink',6,0)
rod((-2.91,.972,-2.36),(-2.91,1.183,-2.36),.091,'Porcelain',22,.11)
rod((-2.91,1.181,-2.36),(-2.91,1.19,-2.36),.112,'Nickel',24)
rod((-2.91,1.19,-2.36),(-2.91,1.194,-2.36),.098,'Rubber',22)
cable([(-2.99,1.15,-2.36),(-3.06,1.15,-2.36),(-3.08,1.09,-2.36),(-3.035,1.045,-2.36),(-2.997,1.045,-2.36)],.014,'Porcelain')
for x in (-1.12,1.12):
    for y in (.69,1.82):
        rod((x,y,.985),(x,y,2.54),.035,'Piping')
        for z in (1.04,1.75,2.51):
            rod((x,y,z-.03),(x,y,z+.03),.057,'Brass',10)
for z in (1.18,1.82,2.43):
    for x in (-.89,.89):
        rod((x,.137,z),(x,.16,z),.037,'Nickel',6)
# Ходовой пост вынесен к правому борту, оставляя центр рубки открытым.
section='Instrument bank'
hx,hz=1.35,-1.52
for y,r,h,kind,r2 in ((.101,.28,.119,'Gunmetal',.30),(.22,.20,.38,'Marine paint',.16),
                    (.60,.16,.26,'Marine paint',.20),(.86,.21,.08,'Nickel',.22),(.94,.22,.27,'Marine paint',.19)):
    rod((hx,y,hz),(hx,y+h,hz),r,kind,20,r2)
panel(hx,1.19,hz,.45,.28,.30,.055,'Gunmetal')
for off in (-.16,.16):
    bolt(hx+off,1.23,hz+.16,.025)
hy,wz=1.20,hz+.26
rod((hx,hy,hz+.09),(hx,hy,wz+.05),.073,'Brass',20)
toroid(hx,hy,wz+.046,.335,.029,'Nickel',44,8)
for k in range(5):
    a=tau*k/5+.28
    def spoke(rad,depth):
        return (hx+rad*cos(a),hy+rad*sin(a),wz+depth)
    rod(spoke(.048,-.035),spoke(.309,.042),.017,'Nickel',9,.013)
rod((hx,hy,wz),(hx,hy,wz+.075),.071,'Gunmetal',20,.058)
rod((hx,hy,wz+.076),(hx,hy,wz+.087),.041,'Brass',18)
rod((hx+.316,hy+.107,wz+.045),(hx+.316,hy+.107,wz+.127),.018,'Nickel',10)
rod((hx+.316,hy+.107,wz+.121),(hx+.316,hy+.107,wz+.177),.039,'Rubber',12)
# Тангента судового радио вставлена в скобу между кинескопом и приборами.
mx,my,mz=.094,1.59,-2.605
panel(mx,my,mz-.065,.143,.259,.081,.024,'Gunmetal')
panel(mx,my,mz,.13,.198,.064,.025,'Rubber')
panel(mx,my+.022,mz+.033,.101,.104,.012,.010,'Piping')
for j in range(5):
    box(mx,my-.009+j*.016,mz+.041,.079,.006,.006,'Gunmetal')
box(mx-.073,my+.004,mz,.012,.071,.041,'Signal red')
rod((mx,my-.10,mz),(mx,my-.152,mz),.016,'Rubber',8)
cord=[]
for j in range(71):
    t=j/70
    cord.append((mx+.108*t+.018*cos(t*tau*10),my-.16-.32*sin(t*pi*.85)+.018*sin(t*tau*10),mz+.093*sin(t*pi)))
tube_path(cord,.007,'Rubber',5)
rod(cord[-1],(mx+.111,1.293,-2.715),.011,'Rubber',7)
# Два рычага телеграфа различаются длиной и положением рукоятей.
for n in range(2):
    x=hx-.21-n*.08
    box(x,1.17,hz,.071,.12,.27,'Piping')
    tip=(x,1.44-.071*n,hz-.07+.12*n)
    rod((x,1.21,hz),tip,.017,'Nickel',9)
    rod((x-.037,tip[1],tip[2]),(x+.037,tip[1],tip[2]),.032,'Signal red' if n else 'Rubber',12)
# Карманный бинокль лежит перед приборами. У каждого канала есть окуляр, скос, бленда и линза.
ox,oz=.78,-2.16
for side in (-1,1):
    eyex=ox+.058*side
    frontx=ox+.081*side
    eyey=1.039
    rod((eyex,eyey,oz+.057),(eyex,eyey,oz+.103),.034,'Rubber',14)
    rod((eyex,eyey,oz+.104),(eyex,eyey,oz+.107),.024,'Window',14)
    rod((eyex,eyey,oz+.057),(frontx,eyey+.009,oz+.007),.043,'Gunmetal',14,.052)
    rod((frontx,eyey+.009,oz+.007),(frontx,eyey+.021,oz-.099),.05,'Rubber',14,.066)
    rod((frontx,eyey+.021,oz-.11),(frontx,eyey+.021,oz-.096),.067,'Nickel',14)
    rod((frontx,eyey+.021,oz-.114),(frontx,eyey+.021,oz-.11),.056,'Window',16)
rod((ox-.052,1.045,oz+.029),(ox+.052,1.045,oz+.029),.020,'Gunmetal',10)
rod((ox,1.045,oz+.006),(ox,1.045,oz+.052),.026,'Rubber',12)
tube_path([(ox+.12,1.038,oz),(ox+.18,.977,oz+.028),(ox+.23,.974,oz+.101),(ox+.18,.974,oz+.127),(ox+.055,.974,oz+.11)],.006,'Rubber',5)
# Раскрытый журнал чуть выгнут вдоль переплёта и лежит поверх узкой откидной полки.
nx,nz=.16,-2.015
box(nx,.942,nz,.55,.041,.47,'Marine paint')
box(nx,.978,nz,.46,.019,.35,'Fender')
for j in range(8):
    def page_point(u,d):
        return (nx+(u-.5)*.434+d*.048,1.000+.018*abs(sin(u*tau))-.005*abs(u-.5),nz+(d-.5)*.325-(u-.5)*.050)
    u,v=j/8,(j+1)/8
    face([page_point(u,1),page_point(v,1),page_point(v,0),page_point(u,0)],'Station log',[(u,0),(v,0),(v,1),(u,1)])
# Складки штормовки свисают с крючка с левой стороны перехода.
section='Passage'
jx,jz=-1.054,1.16
tube_path([(-1.11,2.18,jz),(jx,2.18,jz),(jx+.024,2.24,jz)],.015,'Nickel')
rod((jx+.01,2.19,jz),(jx+.015,2.10,jz),.018,'Fender',8)
def oilskin(sections):
    rings=[]
    for n,(x,y,z,depth,width,kind) in enumerate(sections):
        ring=[]
        for j in range(14):
            a=tau*j/14
            gather=1+.13*cos(5*a+.28*n)+.06*cos(3*a-.2*n)
            ring.append((x+depth*cos(a)*gather,y+.010*sin(3*a+n*.4),z+width*sin(a)*gather))
        if rings:
            for j in range(14):
                k=(j+1)%14
                face([rings[-1][j],rings[-1][k],ring[k],ring[j]],kind)
        rings.append(ring)
    face(rings[-1],'Rubber')
oilskin([(jx,2.14,jz,.035,.056,'Oilskin'),(jx,2.02,jz,.087,.205,'Oilskin'),
         (jx,1.91,jz,.105,.221,'Oilskin'),(jx,1.866,jz,.102,.218,'Reflective tape'),
         (jx,1.68,jz+.008,.103,.19,'Oilskin'),(jx+.012,1.46,jz-.006,.11,.174,'Oilskin'),
         (jx+.016,1.37,jz-.021,.104,.195,'Oilskin')])
for side in (-1,1):
    oilskin([(jx,2.015,jz+.14*side,.069,.066,'Oilskin'),(jx+.012,1.91,jz+.221*side,.084,.084,'Oilskin'),
             (jx+.019,1.69,jz+.234*side,.061,.071,'Oilskin'),(jx+.036,1.58+.035*side,jz+.219*side,.055,.067,'Oilskin'),
             (jx+.036,1.545+.035*side,jz+.219*side,.056,.066,'Reflective tape'),(jx+.035,1.43+.035*side,jz+.206*side,.046,.066,'Oilskin')])
tube_path([(jx+.093,2.04,jz),(jx+.113,1.89,jz+.008),(jx+.105,1.68,jz+.013),(jx+.132,1.39,jz-.014)],.009,'Fender',5)
# Капюшон сложен на затылке. Планки и карманы повторяют отвесную складку ткани.
oilskin([(jx+.01,2.17,jz-.012,.062,.066,'Oilskin'),(jx+.022,2.116,jz-.006,.087,.112,'Oilskin'),
         (jx+.027,2.048,jz+.008,.10,.132,'Oilskin'),(jx+.024,2.017,jz+.01,.082,.103,'Oilskin')])
for sign in (-1,1):
    edge=[(jx+.093,1.59,jz+sign*.073),(jx+.097,1.586,jz+sign*.142),(jx+.091,1.48,jz+sign*.151),
          (jx+.123,1.473,jz+sign*.061)]
    face(edge if sign==1 else edge[::-1],'Oilskin')
    tube_path(edge[:2],.009,'Fender',5)
tube_path([(jx+.073,2.063,jz-.095),(jx+.116,2.046,jz-.028),(jx+.124,2.036,jz+.038),(jx+.076,2.055,jz+.105)],.009,'Fender',6)
interior=finish('wreck-interior')

scene.render.fps=24
scene.frame_end=241

def oscillate(name, pivot, clip, amplitude, axis, phase):
    ob=data.objects[name]
    origin=Vector(blender(pivot))
    ob.data.transform(Matrix.Translation(-origin))
    ob.location=origin
    for n in range(9):
        theta=n*tau/8
        ob.rotation_euler[axis]=amplitude*sin(theta+phase)
        ob.keyframe_insert(data_path='rotation_euler',frame=1+n*30)
    ob.animation_data.action.name=clip

oscillate('Pendant float',(fx,fy,fz),'Current on marker buoy',.139,1,1.4)
oscillate('Suspended hook',(10.15,6.75,0),'Current on hoist',.085,0,.4)
for i,x in enumerate((.42,.95,1.48)):
    oscillate(f'Gauge needle {i+1}',(x,1.40,-2.635),f'Gauge {i+1} drift',.052+i*.012,1,1.7*i)
scene.frame_set(1)

def export(coll):
    # Статические узлы исходника сгруппированы по оборудованию для редактирования.
    # В браузер идёт один меш на неподвижную сборку с одним примитивом на материал.
    bpy.ops.object.select_all(action='DESELECT')
    copies=[]
    meshes=[]
    retained=[]
    for ob in coll.objects:
        if ob.type!='MESH' or ob.animation_data:
            retained.append(ob)
            continue
        duplicate=ob.copy()
        duplicate.data=ob.data.copy()
        meshes.append(duplicate.data.name)
        scene.collection.objects.link(duplicate)
        copies.append(duplicate)
        duplicate.select_set(True)
    combined=copies[0]
    bpy.context.view_layer.objects.active=combined
    bpy.ops.object.join()
    combined.name=coll.name+' fittings'
    for ob in retained:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(coll.name+'.glb')),use_selection=True,
                              export_format='GLB',export_yup=True,export_animations=True,export_frame_range=True)
    data.objects.remove(combined,do_unlink=True)
    for mesh_name in meshes:
        mesh=data.meshes.get(mesh_name)
        if mesh and mesh.users==0:
            data.meshes.remove(mesh)

for group in (exterior,interior):export(group)
# Камера и освещение остаются только в исходнике для быстрого предпросмотра.
preview=data.collections.new('Studio')
scene.collection.children.link(preview)
def spotlight(name,loc,at,energy,size,color):
    lamp=data.lights.new(name,'AREA')
    lamp.energy, lamp.shape,lamp.size,lamp.color=energy,'DISK',size,color
    ob=data.objects.new(name,lamp)
    preview.objects.link(ob)
    ob.location=blender(loc)
    ob.rotation_euler=(Vector(blender(at))-ob.location).to_track_quat('-Z','Y').to_euler()
spotlight('Skylight',(-4,16,10),(0,0,0),24000,14,(.67,.86,1))
spotlight('Rim',(-10,10,-7),(0,0,0),28400,11,(.31,.78,.91))
spotlight('Console bounce',(0,2.6,-.24),(0,1,-3),90,2.8,(.94,.65,.42))
eye=data.cameras.new('Eye')
camera=data.objects.new('Inspection',eye)
preview.objects.link(camera)
camera.location=blender((15,8,25))
camera.rotation_euler=(Vector(blender((0,2,0)))-camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera=camera
eye.lens=34
scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.render.resolution_x=880
scene.render.resolution_y=494
scene.render.resolution_percentage=100
scene.world=data.worlds.new('Ocean fill')
scene.world.color=(.09,.12,.14)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'research-vessel.blend'),compress=True)
