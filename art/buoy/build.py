"""Буй с френелевским фонарём. Запуск через blender -b -P art/buoy/build.py из корня."""
from pathlib import Path
from math import sin, cos, pi, radians, exp, tau
from tempfile import TemporaryDirectory
import sys
import argparse
import bpy
from mathutils import Vector
from collections import defaultdict
root=Path(__file__).resolve().parents[2]
parser=argparse.ArgumentParser(description='Воспроизводимый экспорт буя без изменения публичного файла при --output.')
parser.add_argument('--output',type=Path,default=root/'public/models/amber-buoy.glb')
parser.add_argument('--blend',type=Path,help='Редактируемый high-poly исходник.')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
args.output.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
def metal(name,rgb,metallic=.65,roughness=.44):
    m=bpy.data.materials.new(name); m.use_nodes=True
    p=m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Metallic'].default_value=metallic
    p.inputs['Roughness'].default_value=roughness
    return m
paint=metal('Salt-worn shell',(.18,.19,.14),.48,.66)
weld=metal('Oxidised welds',(.083,.052,.033),.73,.53)
rubber=metal('Tarred fender',(.018,.023,.022),.1,.68)
bronze=metal('Weathered bronze',(.28,.15,.065),.72,.4)
steel=metal('Bolted iron',(.105,.12,.109),.8,.42)
rope=metal('Saturated hemp',(.073,.058,.034),.06,.87)
light=metal('Amber Fresnel emitter',(1,.39,.057),.16,.20)
p=light.node_tree.nodes['Principled BSDF']
p.inputs['Emission Color'].default_value=(1,.31,.045,1);p.inputs['Emission Strength'].default_value=2.8
glass=metal('Honey glass ridges',(.30,.105,.023),.34,.21)
def emit(name,mesh,material):
    o=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(o)
    o.data.materials.append(material);return o
def ringBody(name,profile,material,sides=80):
    hull_detail = name == 'Pressure hull'
    if hull_detail:
        # Прессованные листы несут неглубокие вмятины и пояса коррозионных выемок.
        detailed=[]
        for (z0,r0),(z1,r1) in zip(profile,profile[1:]):
            for step in range(7):
                t=step/7;detailed.append((z0+(z1-z0)*t,r0+(r1-r0)*t))
        profile=detailed+[profile[-1]];sides=256
    verts=[];faces=[]
    for z,r in profile:
        for i in range(sides):
            angle=2*pi*i/sides
            relief=0.
            if hull_detail:
                wet_guard=1-exp(-(z/.13)**2)
                dent=.006*exp(-((z-.44)/.17)**2)*(max(0,cos(7*angle+.9))**4)
                pitting=.0025*(.5+.5*sin(29*angle+31*z))**5*(.5+.5*cos(17*angle-43*z))**4
                relief=wet_guard*(dent+pitting)
            verts.append(((r-relief)*cos(angle),(r-relief)*sin(angle),z))
    for j in range(len(profile)-1):
        for i in range(sides):faces.append((j*sides+i,j*sides+(i+1)%sides,(j+1)*sides+(i+1)%sides,(j+1)*sides+i))
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(verts,[],faces);mesh.update()
    uv=mesh.uv_layers.new()
    z0,z1=profile[0][0],profile[-1][0]
    for poly in mesh.polygons:
        poly.use_smooth=True
        j,i=divmod(poly.index,sides)
        low=(profile[j][0]-z0)/(z1-z0);high=(profile[j+1][0]-z0)/(z1-z0)
        for ix,co in zip(poly.loop_indices,[(i/sides,low),((i+1)/sides,low),((i+1)/sides,high),(i/sides,high)]):
            uv.data[ix].uv=co
    return emit(name,mesh,material)
def tube(name,points,r,mat,loop=False,res=0):
    curve=bpy.data.curves.new(name,'CURVE');curve.dimensions='3D';curve.bevel_depth=r;curve.bevel_resolution=res
    spline=curve.splines.new('POLY');spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points):p.co=(*co,1)
    spline.use_cyclic_u=loop
    o=bpy.data.objects.new(name,curve);bpy.context.collection.objects.link(o);o.data.materials.append(mat)
    return o
def rim(z,rad,thick,mat):
    sides=(512 if rad>.5 else 320) if mat==weld else (64 if rad>.5 else 40)
    # Колеблющаяся поверхность сварного валика образует отдельные чешуйки наплавки.
    return tube('Round joint',[(rad*cos(a*2*pi/sides),rad*sin(a*2*pi/sides),z+(.0016*sin(a*2*pi*rad/.014) if mat==weld else 0)) for a in range(sides)],thick,mat,True,res=1 if mat==weld else 0)
def cylinder(name,pos,r,depth,mat,sides=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=r,depth=depth,location=pos)
    o=bpy.context.object;o.name=name;o.data.materials.append(mat)
    return o
with TemporaryDirectory() as tmp:
    source=root/'art/buoy/paint.py'
    sys.path.insert(0,str(source.parent))
    from paint import paint as bake_shell
    bake_shell(Path(tmp))
    for imgName, socket in [('paint.jpg','Base Color'),('paint-normal.jpg','Normal')]:
        tree=paint.node_tree;n=tree.nodes.new('ShaderNodeTexImage')
        n.image=bpy.data.images.load(str(Path(tmp)/imgName));n.image.name='Buoy '+imgName
        if socket=='Normal':
            n.image.colorspace_settings.name='Non-Color'
            normal=tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.7
            tree.links.new(n.outputs['Color'],normal.inputs['Color'])
            tree.links.new(normal.outputs['Normal'],tree.nodes['Principled BSDF'].inputs['Normal'])
        else:tree.links.new(n.outputs['Color'],tree.nodes['Principled BSDF'].inputs[socket])
        n.image.pack()
    # Отдельная UV шероховатости привязывает мокрый пояс к осадке, включая пьедестал.
    tree=paint.node_tree
    rough=tree.nodes.new('ShaderNodeTexImage')
    rough.image=bpy.data.images.load(str(Path(tmp)/'paint-roughness.jpg'))
    rough.image.colorspace_settings.name='Non-Color';rough.image.pack()
    uv_node=tree.nodes.new('ShaderNodeUVMap');uv_node.uv_map='Wetness UV'
    tree.links.new(uv_node.outputs['UV'],rough.inputs['Vector'])
    tree.links.new(rough.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Roughness'])
    hull=ringBody('Pressure hull',[(-.9,.12),(-.82,.49),(-.62,.78),(-.31,1.04),(-.20,1.10),(.16,1.12),(.24,1.10),(.55,.96),(.74,.78),(.78,.7),(.825,.51),(.85,.41)],paint)
    for z,r in [(-.12,1.115),(.17,1.115),(.72,.805),(.796,.62)]:rim(z,r,.012,weld)
    for angle in range(0,360,40):
        a=radians(angle)
        path=[]
        seam_profile=[(.17,1.12),(.25,1.098),(.55,.961),(.74,.782)]
        for j,((z0,r0),(z1,r1)) in enumerate(zip(seam_profile,seam_profile[1:])):
            for k in range(24):
                t=k/24;z=z0+(z1-z0)*t;r=r0+(r1-r0)*t
                angle=a+.0012*sin(2*pi*(k+j*24)/3)
                path.append((r*cos(angle),r*sin(angle),z))
        tube('Weld seam',path,.0045,weld,res=1)
    ringBody('Service hatch',[(.835,.5),(.86,.53),(.88,.53),(.895,.48),(.896,.007)],weld)
    ringBody('Lantern pedestal',[(.88,.36),(.93,.39),(.99,.33),(1.03,.27),(1.28,.245),(1.30,.31),(1.34,.31),(1.355,.23)],paint,48)
    for z,r in [(1.035,.27),(1.282,.25),(1.342,.275)]:rim(z,r,.012,bronze)
    for i in range(12):
        a=i*pi/6
        cylinder('Wet hex nut',(.455*cos(a),.455*sin(a),.897),.027,.028,steel,6)
    for i in range(4):
        a=i*pi/2+.28
        def point(rad,z):return (rad*cos(a),rad*sin(a),z)
        tube('Lantern guard',[point(.268,1.34),point(.275,1.41),point(.268,1.81),point(.24,1.91),point(.143,2.055),point(.035,2.12)],.0165,steel,res=1)
        cylinder('Guard shoe',point(.268,1.35),.028,.028,bronze)
    ringBody('Fresnel glass',[(1.35,.138),(1.37,.168),(1.42,.159),(1.48,.186),(1.53,.166),(1.58,.173),(1.62,.173),(1.654,.152),(1.671,.13)],light,64)
    for i in range(12):
        z=1.382+i*.0234
        rim(z,.162+.011*sin(i*.37),.0065,glass)
    ringBody('Lamp ventilator',[(1.672,.13),(1.682,.205),(1.70,.217),(1.728,.183),(1.771,.12),(1.785,.086),(1.803,.054),(1.806,.001)],bronze,64)
    for z,r in [(1.364,.249),(1.756,.269),(1.86,.257)]:rim(z,r,.012,steel)
    rim(2.109,.05,.014,bronze)
    # На корпусе отдельные буксировочные проушины; канат со временем опускается ниже воды.
    for a in [.28,pi+.28]:
        tube('Padeye',[(cos(a)*( .82+.10*cos(t*pi/12)),sin(a)*(.82+.10*cos(t*pi/12)),.62+.16*sin(t*pi/12)) for t in range(13)],.038,weld,res=1)
    for strand in range(3):
        pts=[]
        for i in range(89):
            t=i/88;phase=2*pi*strand/3+42*t
            pts.append((.87+1.5*t,.19+.55*t+.024*cos(phase),.70-2.12*t+.83*t*t+.025*sin(phase)))
        tube('Spliced pennant',pts,.022,rope)
    # Волокна швартова повторяют вращение каждой из трёх прядей и остаются в её прежнем габарите.
    for strand in range(3):
        for fiber in range(8):
            points=[]
            for sample in range(161):
                t=sample/160;phase=2*pi*strand/3+42*t;twist=phase+fiber*2*pi/8+94*t
                points.append((.87+1.5*t+.014*cos(twist),.19+.55*t+.024*cos(phase)+.014*sin(twist),.70-2.12*t+.83*t*t+.025*sin(phase)))
            tube('Hemp filament',points,.0034,rope,res=1)
    # Грани гаек, сквозные шайбы и выступающая резьба имеют собственную толщину.
    for i in range(12):
        a=i*pi/6;x,y=.455*cos(a),.455*sin(a)
        ringBody('Nut bevel',[(.905,.021),(.909,.027),(.912,.027),(.914,.022)],steel,6).location=(x,y,0)
        cylinder('Exposed bolt stem',(x,y,.920),.013,.014,steel,16)
        points=[]
        for k in range(97):
            t=k/96;angle=6*pi*t
            points.append((x+.014*cos(angle),y+.014*sin(angle),.913+.013*t))
        tube('Metric thread',points,.0014,steel,res=1)
    # Под головками крепежа видны тонкие опорные шайбы, не меняющие силуэт корпуса.
    for i in range(12):
        a=i*pi/6
        ringBody('Hatch bearing washer',[(.888,.014),(.889,.039),(.894,.039),(.895,.014)],steel,16).location=(.455*cos(a),.455*sin(a),0)
    for i in range(4):
        a=i*pi/2+.28
        ringBody('Guard bearing washer',[(1.337,.018),(1.339,.039),(1.345,.039),(1.347,.018)],bronze,16).location=(.268*cos(a),.268*sin(a),0)
    # Обвязка сплесня остаётся внутри прежней толщины каната и отделяет три пряди у проушины.
    direction=Vector((1.5,.55,-2.12)).normalized()
    across=direction.cross(Vector((0,0,1))).normalized();up=direction.cross(across)
    for i in range(5):
        t=.038+i*.006
        center=Vector((.87+1.5*t,.19+.55*t,.70-2.12*t+.83*t*t))
        tube('Splice whipping',[tuple(center+.041*(cos(j*2*pi/12)*across+sin(j*2*pi/12)*up)) for j in range(12)],.003,rope,True)
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH' and obj.data.materials[0]==paint:
            uv=obj.data.uv_layers.new(name='Wetness UV')
            base=obj.data.uv_layers[0]
            for polygon in obj.data.polygons:
                for loop_id in polygon.loop_indices:
                    vertex=obj.data.vertices[obj.data.loops[loop_id].vertex_index].co
                    uv.data[loop_id].uv=(base.data[loop_id].uv.x,min(1,max(0,(vertex.z+.9)/1.75)))
    # Группировка по материалам сокращает вызовы отрисовки без изменения силуэта.
    objects=list(bpy.context.scene.objects)
    for obj in objects:
        if obj.type=='CURVE':
            bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
            bpy.ops.object.convert(target='MESH')
    groups=defaultdict(list)
    for obj in bpy.context.scene.objects: groups[obj.data.materials[0].name].append(obj)
    for key,objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:obj.select_set(True)
        bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.view_layer.objects.active.name=key
    # У шести однотонных групп UV не используются; удаляем только эти атрибуты, сохраняя узлы.
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH' and obj.data.materials[0]!=paint:
            for uv in list(obj.data.uv_layers):obj.data.uv_layers.remove(uv)
    if args.blend:
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.file.pack_all();bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()),export_format='GLB',export_animations=False,export_yup=True)
