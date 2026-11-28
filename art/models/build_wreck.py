"""Сборка обоих отсеков в общей системе судна, координаты заданы в метрах, Y вверх."""
from pathlib import Path
from math import sin, cos, tau, pi
from collections import defaultdict
import json
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent.parent / 'public/models'
bpy.ops.wm.read_factory_settings(use_empty=True)
data, scene = bpy.data, bpy.context.scene
plate = data.images.load(str(ROOT/'steel.jpg'))
plate.pack()
normal = data.images.load(str(ROOT/'normal.jpg'))
normal.colorspace_settings.name='Non-Color'
normal.pack()
materials = {}

def paint(name, color, metal=0, glow=0, texture=False):
    material = data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color,1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = .68 if metal < .5 else .43
    if texture:
        image = material.node_tree.nodes.new('ShaderNodeTexImage')
        image.image = plate
        material.node_tree.links.new(image.outputs['Color'],shader.inputs['Base Color'])
        relief = material.node_tree.nodes.new('ShaderNodeTexImage')
        relief.image = normal
        bump = material.node_tree.nodes.new('ShaderNodeNormalMap')
        material.node_tree.links.new(relief.outputs['Color'],bump.inputs['Color'])
        material.node_tree.links.new(bump.outputs['Normal'],shader.inputs['Normal'])
    if glow:
        shader.inputs['Emission Color'].default_value = (*color,1)
        shader.inputs['Emission Strength'].default_value = glow
    materials[name]=material

paint('Plate',(.12,.16,.17),.52,texture=True)
paint('Hull',(.05,.105,.115),.48)
paint('Red lead',(.16,.065,.031),.42)
paint('Gunmetal',(.031,.055,.062),.48)
paint('Edges',(.22,.27,.26),.69)
paint('Brass',(.29,.19,.075),.64)
paint('Rubber',(.018,.023,.021))
paint('Porcelain',(.60,.55,.40),.18)
paint('Keys',(.14,.13,.096),.16)
paint('Paper',(.48,.43,.29))
chart = data.images.load(str(ROOT/'chart.jpg'))
chart.pack()
paper = materials['Paper'].node_tree
map_node = paper.nodes.new('ShaderNodeTexImage')
map_node.image = chart
paper.links.new(map_node.outputs['Color'],paper.nodes.get('Principled BSDF').inputs['Base Color'])
paint('Amber',(1,.42,.074),.1,3.2)
paint('CRT',(.13,.060,.014),.12,.65)
paint('Window',(.022,.065,.073),.54)
paint('Ink',(.063,.106,.104))
paint('Indicator',(.19,.43,.27),.1,.6)

def blender(v):
    return (v[0],-v[2],v[1])
batch = defaultdict(lambda: [[],[],[]])
section = 'Hull'
def face(vertices, mat):
    verts, faces, mats = batch[section]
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

def panel(x,y,z,w,h,d,r,mat):
    pts=[(-w/2+r,-h/2),(w/2-r,-h/2),(w/2,-h/2+r),(w/2,h/2-r),
         (w/2-r,h/2),(-w/2+r,h/2),(-w/2,h/2-r),(-w/2,-h/2+r)]
    front=[(x+i,y+j,z+d/2) for i,j in pts]
    back=[(x+i,y+j,z-d/2) for i,j in pts]
    face(front,mat)
    face(back[::-1],mat)
    for i in range(8): face([back[i],back[(i+1)%8],front[(i+1)%8],front[i]],mat)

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
    for group,(verts,faces,mats) in batch.items():
        mesh=data.meshes.new(group)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        ob=data.objects.new(group,mesh)
        coll.objects.link(ob)
        types=list(dict.fromkeys(mats))
        for kind in types: mesh.materials.append(materials[kind])
        uv=mesh.uv_layers.new(name='Steel tiling')
        for poly,kind in zip(mesh.polygons,mats):
            poly.material_index=types.index(kind)
            n=poly.normal
            u,v=(0,2) if abs(n.y)>=max(abs(n.x),abs(n.z)) else (1,2) if abs(n.x)>abs(n.z) else (0,1)
            for idx in poly.loop_indices:
                p=mesh.vertices[mesh.loops[idx].vertex_index].co
                uv.data[idx].uv=((p.x+3.11)/.94, (p.z-1.04)/1.12) if kind=='Paper' else (p[u]*.65,p[v]*.65)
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
        face([a[j],b[j],b[i],a[i]], 'Plate' if i in (0,6,7) else 'Hull' if i in (1,5) else 'Red lead')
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
for x,w in [(-2.34,3.1),(2.02,2.46)]:
    box(x,1.32,2.78,w,2.64,.19)
box(-.32,2.68,2.78,7.15,.25,.23)
box(-.32,2.94,-.12,7.4,.23,6.18)
for x in (-3.91,3.24):
    box(x,.68,-.1,.17,1.36,5.78)
    box(x,2.68,-.1,.17,.4,5.78)
    for z in (-2.9,-.95,.99,2.79):box(x,2,z,.18,1.36,.16)
# Океан остаётся виден через оконные переплёты.
box(-.32,.49,-3.08,7.15,.98,.18)
box(-.32,2.70,-3.08,7.15,.50,.2)
for x in (-3.85,-2.3,-.24,1.55,3.24):box(x,1.72,-3.08,.135,1.62,.18)
for x in (-3.34,-2.04,1.72,2.68):
    panel(x,1.78,2.89,.86,.78,.07,.12,'Gunmetal')
    panel(x,1.78,2.94,.68,.59,.035,.09,'Window')
for x in (-.81,.81):
    box(x,1.27,2.88,.15,2.54,.23,'Edges')
    for y in (.15,.52,1.1,1.7,2.24):bolt(x,y,3.005,.044)
box(0,2.55,2.88,1.78,.18,.24,'Edges')
box(0,.09,2.89,1.7,.15,.24,'Edges')
for x in (-.67,.67):box(x,1.28,2.78,.055,2.42,.10,'Red lead')
for x in (-1.9,2.98):
    for y in (.38,.71): bolt(x,y,2.89)
# Откинутая дверь и штурвал рядом с проходом.
panel(-1.58,1.23,3.04,1.42,2.36,.17,.18,'Plate')
ring(-1.55,1.21,3.19,.34,.043,'Brass')
for i in range(6):
    theta=i*tau/6
    rod((-1.55,1.21,3.19),(-1.55+.34*cos(theta),1.21+.34*sin(theta),3.19),.024)
box(.91,2.23,2.91,.29,.42,.14,'Gunmetal')
panel(.91,2.23,3,.17,.30,.06,.045,'Amber')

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
rod((10.15,6.75,0),(10.15,3.05,0),.035,'Rubber')
cable([(10.15,3.05,0),(10.29,2.76,0),(10.49,2.74,0),(10.59,2.95,0)],.075,'Edges')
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
exterior=finish('wreck-exterior')
markers(exterior)
section='Passage'
for x in (-1.15,1.15):
    box(x,1.28,1.81,.12,2.56,1.80)
    box(x,1.32,.90,.185,2.64,.14,'Edges')
    for z in (1.06,1.67,2.35):
        box(x*.93,1.29,z,.052,2.59,.05,'Edges')
        for y in (.26,1.11,2.31): rod((x,y,z),(x*.89,y,z),.035,'Brass',6)
    for j in range(4):
        y=2.14+j*.12
        cable([(x*.86,y,2.82),(x*.85,y-.08,2.28),(x*.86,y-.10,1.62),(x*.86,y,.8)],.028,'Rubber')
box(0,2.60,1.82,2.37,.16,1.96)
box(0,.09,1.85,2.2,.08,1.96,'Gunmetal')
for i in range(22):
    box(0,.14,.9+i*.088,2.12,.034,.025,'Edges')
for z in (2.1,.89):
    box(-.73,2.47,z,.48,.14,.26,'Gunmetal')
    box(-.73,2.385,z,.32,.04,.17,'Amber')

section='Console'
box(-.18,.385,-2.59,5.93,.77,1.02)
box(-.18,.818,-2.52,6.06,.16,1.17,'Gunmetal')
box(-.18,.92,-2.50,6.09,.095,1.19)
for x in (-2.93,-2.01,-1.10,-.18,.73,1.65,2.56):
    panel(x,.45,-2.048,.82,.67,.06,.04,'Plate')
    box(x,.61,-2.002,.22,.035,.038,'Edges')
    for i in range(5):
        box(x-.15+i*.071,.28,-2.007,.037,.16,.022,'Gunmetal')
panel(-.87,1.43,-2.91,1.90,1.20,.38,.094,'Plate')
panel(-.87,1.38,-2.716,1.65,1.02,.09,.1,'Gunmetal')
panel(-.87,1.35,-2.67,1.49,.84,.04,.074,'CRT')
for x in (-1.74,.003):
    for y in (.895,1.964):bolt(x,y,-2.705)
for i in range(6):
    box(-1.7+i*.12,1.99,-2.91,.064,.047,.21,'Gunmetal')
box(-.87,1.002,-2.18,1.33,.1,.43,'Rubber')
for j in range(4):
    for i in range(14 if j<3 else 8):
        box(-1.466+i*.089+j*.012,1.065,-2.32+j*.085,.074,.047,.064,'Keys')
box(-.63,1.065,-2.065,.47,.045,.065,'Keys')

section='Instrument bank'
panel(.99,1.28,-2.86,1.82,.76,.27,.05,'Plate')
for x in (.42,.95,1.48):
    y=1.40
    rod((x,y,-2.74),(x,y,-2.657),.207,'Gunmetal',36)
    rod((x,y,-2.659),(x,y,-2.645),.174,'Porcelain',36)
    for i in range(13):
        a=tau*(i/16-.125)
        rod((x+.145*cos(a),y+.145*sin(a),-2.635),(x+.165*cos(a),y+.165*sin(a),-2.635),.007,'Ink',5)
    rod((x,y,-2.624),(x-.107,y+.04*x,-2.624),.010,'Ink')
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
rod((-2.22,2.18,-2.68),(-2.22,2.42,-2.68),.104,'Amber',24)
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
interior=finish('wreck-interior')

def export(coll):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in coll.objects: ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(coll.name+'.glb')),use_selection=True,
                              export_format='GLB',export_yup=True,export_animations=False)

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
