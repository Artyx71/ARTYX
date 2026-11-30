"""Собирает лётную адаптацию серебристой чайки из CC0-донора Innerscene."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Quaternion, Vector

parser = argparse.ArgumentParser()
parser.add_argument("source", type=Path)
parser.add_argument("out", type=Path)
parser.add_argument("--still-only", action="store_true")
parser.add_argument("--coastal-donor", type=Path)
parser.add_argument("--export-only", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
args.out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.source.resolve()))
donor = dict((o.name, o) for o in bpy.context.scene.objects if o.type == "MESH")
coastal = []
if args.coastal_donor:
    previous = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(args.coastal_donor.resolve()))
    imported = set(bpy.context.scene.objects) - previous
    coastal = sorted((o for o in imported if o.name.startswith("Curved overlapping primary feather")),
                     key=lambda o: o.name)
    assert len(coastal) == 10


def smooth(lo, hi, n):
    t = max(0., min(1., (n-lo)/(hi-lo)))
    return t*t*(3-2*t)


def palette_material(name, rgba, roughness):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = rgba
    principled = material.node_tree.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = rgba
    principled.inputs["Roughness"].default_value = roughness
    return material


coat = bpy.data.materials["Authored seagull coat"]
coat.name = "Larus · тонкая фактура покровных перьев"
bill = palette_material("Larus · жёлтый роговой клюв и метка", (1., 1., 1., 1.), .32)
eyes = palette_material("Larus · глаз, ноздря и роговой край", (1., 1., 1., 1.), .235)
feet = palette_material("Larus · приглушённая розовая кожа лап", (.43, .165, .151, 1.), .59)
plumage = palette_material("Larus · маховые, рулевые и кроющие", (1., 1., 1., 1.), .70)
for material in (bill, eyes, plumage):
    node = material.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "Pigment"
    material.node_tree.links.new(node.outputs["Color"], material.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
texture = bpy.data.images.get("bird_vane_shared_normal_v3")
if texture:
    texture.colorspace_settings.name = "Non-Color"
    tree = plumage.node_tree
    sample = tree.nodes.new("ShaderNodeTexImage")
    sample.image = texture
    unpack_normal = tree.nodes.new("ShaderNodeNormalMap")
    unpack_normal.inputs["Strength"].default_value = .48
    tree.links.new(sample.outputs["Color"], unpack_normal.inputs["Color"])
    tree.links.new(unpack_normal.outputs["Normal"], tree.nodes.get("Principled BSDF").inputs["Normal"])


class Skin:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.uvs = []
        self.colors = []
        self.parts = []
        self.materials = []
        self.weights = []

    def part(self, positions, polygons, uvs, colors, weights, material):
        start = len(self.vertices)
        self.vertices.extend(positions)
        self.faces.extend([start + i for i in face] for face in polygons)
        self.uvs.extend(uvs)
        self.colors.extend(colors)
        self.weights.extend(weights)
        if material not in self.materials:
            self.materials.append(material)
        self.parts.extend([self.materials.index(material)]*len(polygons))


skin = Skin()


def source_geometry(obj):
    positions = [obj.matrix_world @ v.co for v in obj.data.vertices]
    polygons = [tuple(p.vertices) for p in obj.data.polygons]
    uv_data = obj.data.uv_layers.active.data
    uvs = [tuple(uv_data[i].uv) for poly in obj.data.polygons for i in poly.loop_indices]
    return positions, polygons, uvs


def airborne(point):
    x, y, z = point
    lower_head = smooth(.021, .130, x)*smooth(.195, .330, z)
    if coastal:
        # Лоб, горло и грудь сверены с боковыми фотографиями взрослой серебристой чайки.
        neck = smooth(.035, .130, x)
        belly = (1-smooth(.145,.214,z))*(1-smooth(.006,.075,x))
        crown = smooth(.069,.130,x)*smooth(.284,.35,z)
        return Vector((-2.73*x-.060*lower_head, -2.54*y,
                       1.63*(z-.202)-.119*lower_head+.046*belly-.019*neck-.023*crown))
    return Vector((-3.0*x-.037*lower_head, -2.85*y,
                   1.99*(z-.202)-.153*lower_head-.025*smooth(.21,.31,z)))


def neck_weights(vertex):
    factor = smooth(.025, .103, vertex.x)*smooth(.211, .325, vertex.z)
    return {"HEAD":factor, "CHEST":1-factor}


for name, obj in donor.items():
    pos, faces, uvs = source_geometry(obj)
    stem = name.split(".")[0]
    if stem == "Continuous anatomical skin | seagull":
        skin.part([airborne(v) for v in pos], faces, uvs, [(1,1,1,1)]*len(pos),
                  [neck_weights(p) for p in pos], coat)
    elif stem.startswith(("Closed lower mandible","Closed upper hooked bill")):
        color = []
        for x,y,z in pos:
            lower = stem.startswith("Closed lower")
            # Пятно гонейса лежит на боковой стороне нижней челюсти.
            spot = lower and ((x-.189)/.009)**2 + ((z-.326)/.006)**2 < 1. and abs(y) > .004
            pigment = smooth(.150,.197,x)
            color.append((.46+.23*pigment,.285+.09*pigment,.041+.013*pigment,1) if not spot else (.49,.038,.022,1))
        points = [airborne(v) for v in pos]
        if coastal:
            # Короткая крючковатая вершина вместо длинного конического носа.
            for point, src in zip(points, pos):
                tip = smooth(.147,.198,src.x)
                point.x += .028*tip
                point.z -= .012*tip
        skin.part(points, faces, uvs, color,[{"HEAD":1}]*len(pos),bill)
    elif stem.startswith(("Colored iris","Deep pupil","Glossy eyeball","Fitted closed bill edge","Small seated oval avian nostril")):
        if stem.startswith("Colored"):
            color = (.59,.395,.14,1)
        elif stem.startswith("Glossy"):
            color = (.030,.026,.022,1)
        else:
            color = (.021,.017,.013,1)
        skin.part([airborne(v) for v in pos],faces,uvs,[color]*len(pos),[{"HEAD":1}]*len(pos),eyes)
    elif stem.startswith(("Articulated bird toe","Closed flexible interdigital","Closed tarsal","Gull bare leg","Curved tapered bird claw")):
        groomed = [Vector((.095+2.25*(.171-z)+.60*(x-.009), -2.42*y,
                           -.091-.20*(.171-z)-.64*(x-.009))) for x,y,z in pos]
        if coastal:
            for point in groomed:
                point.x = .117 + .63*(point.x-.095)
                point.y *= .52
                point.z = -.064 + .48*(point.z+.091)
        leg = "LEG_L" if sum(v.y for v in groomed)>0 else "LEG_R"
        skin.part(groomed,faces,uvs,[(1,1,1,1)]*len(pos),[{leg:1}]*len(pos),feet)
    elif stem.startswith("Overlapping tail rectrix"):
        # Сохраняется геометрия самостоятельных рулевых из исходной модели.
        tail = [Vector((-x*3.1,-y*3.4,(z-.169)*1.36-.018)) for x,y,z in pos]
        if coastal:
            for point in tail:
                point.x = .266 + .78*(point.x-.266)
                point.y *= .84
        skin.part(tail,faces,uvs,[(.73,.76,.75,1)]*len(pos),[{"TAIL":1}]*len(pos),plumage)


def wing_weights(span, label):
    inner = smooth(.105,.252,span)
    elbow = smooth(.315,.539,span)
    wrist = smooth(.652,.818,span)
    return {"CHEST":1-inner, "SHOULDER_"+label:inner*(1-elbow),
            "ELBOW_"+label:inner*elbow*(1-wrist), "WRIST_"+label:inner*elbow*wrist}


SKETCH = [
    (.097,-.167,.258,.041,.075),(.18,-.211,.278,.070,.067),(.30,-.214,.282,.084,.056),
    (.43,-.174,.284,.101,.045),(.54,-.190,.277,.109,.036),(.67,-.240,.257,.101,.027),
    (.76,-.238,.235,.096,.020),(.85,-.174,.237,.087,.013),(.94,-.082,.218,.063,.008),
    (1.015,.025,.198,.052,.005),(1.060,.111,.169,.050,.002),
]
if coastal:
    # Силуэт планирования: вынесенное запястье, широкий локоть, сужение внешней кисти.
    SKETCH = [
        (.087,-.152,.244,.037,.071),(.18,-.145,.275,.055,.053),(.30,-.146,.285,.069,.042),
        (.43,-.164,.275,.082,.033),(.54,-.199,.235,.091,.025),(.67,-.238,.181,.096,.021),
        (.76,-.237,.139,.090,.016),(.85,-.179,.125,.078,.012),(.94,-.101,.130,.059,.008),
        (1.015,-.026,.135,.043,.005),(1.060,.043,.127,.028,.002),
    ]


def airfoil(side, label):
    positions, colors, weights, faces, uvs = [], [], [], [], []
    ring_count = 36
    for span, leading, trailing, center_z, thickness in SKETCH:
        for chord in range(ring_count):
            theta = chord/ring_count*math.tau
            u = .5-.5*math.cos(theta)
            belly = math.sin(theta)<0
            flow = u**.73
            z = center_z + thickness*(math.sin(theta)*(.68 if belly else 1)-.49*flow)
            positions.append(Vector((leading+(trailing-leading)*u,side*span,z)))
            if belly:
                gray = .68-.18*smooth(.62,1.,span)-.073*u
            else:
                gray = .30-.13*smooth(.61,.98,span)+.052*(1-u)
            if coastal:
                gray = .65 if belly else .245 + .070*(1-u)
                gray += .021*math.sin(37*span + 8*u) * (.25+.75*u)
            dark = smooth(.792-.031*u,.935-.077*u,span)
            gray = gray*(1-dark)+.025*dark
            colors.append((gray*.95,gray*.993,gray*1.035,1))
            weights.append(wing_weights(span,label))
    for n in range(len(SKETCH)-1):
        for j in range(ring_count):
            k = (j+1)%ring_count
            face = (n*ring_count+j,n*ring_count+k,(n+1)*ring_count+k,(n+1)*ring_count+j)
            faces.append(face)
    faces += [tuple(reversed(range(ring_count))),tuple(range((len(SKETCH)-1)*ring_count,len(SKETCH)*ring_count))]
    signed = faces if side==1 else [tuple(reversed(f)) for f in faces]
    for face in signed:
        for i in face:
            uvs.append((i//ring_count/(len(SKETCH)-1),i%ring_count/(ring_count-1)))
    skin.part(positions,signed,uvs,colors,weights,plumage)


def donor_feather(obj):
    positions, faces, uvs = source_geometry(obj)
    p = np.array(positions)
    center = p.mean(0)
    _, directions = np.linalg.eigh(np.cov((p-center).T))
    length, n = directions[:,-1], directions[:,0]
    if length[0] > 0:
        length = -length
    if n[1] > 0:
        n = -n
    width = np.cross(n,length)
    coords = (p-center)@np.array([length,width,n]).T
    p_min, p_max = coords.min(0), coords.max(0)
    coords[:,0]=(coords[:,0]-p_min[0])/(p_max[0]-p_min[0])
    coords[:,1:]/=(p_max-p_min)[1:]
    return coords, faces, uvs


remiges = [donor_feather(donor[f"Overlapping closed flight feather {i:02}"]) for i in range(15)]
coverts = [donor_feather(donor[f"Layered wing covert 0 {i}"]) for i in range(7)]
primary_remiges = [donor_feather(part) for part in coastal] if coastal else remiges[3:13]
if coastal:
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)


def feather(template, a, b, width, thickness, color, effort, stamp):
    xyz, polys, uv = template
    a, b = Vector(a), Vector(b)
    direction = (b-a).normalized()
    across = Vector((0,0,1)).cross(direction).normalized()
    up = direction.cross(across)
    points = [a.lerp(b,float(t))+across*float(s)*width*(1-.24*smooth(.76,1.,t) if coastal and effort else 1)
              +up*float(height)*thickness
              for t,s,height in xyz]
    colors = []
    for t,s,height in xyz:
        tone = color
        if effort:
            dark = smooth(.42,.66,t)
            tone = tone*(1-dark)+.036*dark
            fade = smooth(.86,.998,t)
            if coastal:
                mirror = smooth(.28,.85,1-((t-.77)/(.062+.07*stamp))**2-((s+.04)/.29)**2)
                tone = max(tone,.80*stamp*mirror,(.13+.64*stamp)*fade)
            else:
                mirror = stamp>0 and ((t-.82)/(stamp*.15))**2 + ((s+.04)/.29)**2 < 1
                tone = max(tone,.62 if mirror else 0,.67*fade if stamp>0 else .19*fade)
        elif coastal and effort is None:
            # Светлая кромка образуется самими второстепенными маховыми перьями.
            tone += (.69-tone)*smooth(.81,1.,t)
        tone *= 1+.085*math.cos(79*t+11*s)*math.cos(9*t)
        colors.append((tone*.95,tone*.982,tone*1.032,1))
    wing = "L" if a.y>0 else "R"
    weights = [wing_weights(abs(point.y)*.65+abs(a.y)*.35,wing) for point in points] if coastal else [wing_weights(abs(a.y),wing)]*len(points)
    skin.part(points,polys,uv,colors,weights,plumage)


def upper_surface(span, chord, side):
    spans = [station[0] for station in SKETCH]
    leading, trailing, center, thickness = (
        np.interp(span, spans, [station[i] for station in SKETCH]) for i in range(1,5)
    )
    crown = math.sin(math.acos(1-2*chord))-.49*chord**.73
    return leading+(trailing-leading)*chord, side*span, center+thickness*crown


for sign, label in ((1,"L"),(-1,"R")):
    airfoil(sign,label)
    for i in range(14):
        u = i/13
        # Маховые входят под верхний ярус и перекрывают друг друга от корня до запястья.
        a = (-.094+.026*u,sign*(.16+.545*u),.079+.016*math.sin(math.pi*u))
        b = (.301-.026*u+.014*math.sin(i*1.27),sign*(.177+.567*u),.026+.012*math.sin(math.pi*u))
        if coastal:
            a = tuple(upper_surface(.150+.514*u,.44,sign))
            edge = upper_surface(.179+.52*u,1,sign)
            b = (edge[0]+.014+.007*math.sin(1.81*i),edge[1],edge[2]-.008)
        feather(remiges[i],a,b,.092-.014*u,.007 if coastal else .011,.35-.038*u,None if coastal else False,0)
    for i in range(10):
        u = i/9
        a = (-.131+.189*u,sign*(.668+.255*u),.080-.030*u)
        b = (.272+.051*math.sin(math.pi*u)-.102*u,sign*(.739+.448*u),.033-.077*u)
        if coastal:
            a = tuple(upper_surface(.642+.312*u,.46-.23*u,sign))
            b = (.196+.013*math.sin(math.pi*u)-.061*u,sign*(.725+.415*u),.028-.037*u)
        feather(primary_remiges[i],a,b,.114-.048*u if coastal else .106-.045*u,.008 if coastal else .012,
                .30,True,(.84 if coastal else .52) if i in (7,9) else 0)
    for row in range(2 if coastal else 3):
        for i in range(18):
            u = i/17
            span = .141+.756*u + .008*math.sin(i*1.82+row*.71)
            a = Vector(upper_surface(span,.19+.16*row,sign))
            b = Vector(upper_surface(span+.021+.013*u,.49+.187*row,sign))
            a.z+= .004+.001*row
            b.z+= .009+.002*math.sin(i*2.12)
            tone = (.34-.03*u+.021*math.sin(i*1.64+row))*(1-.55*smooth(.71,.9,span))
            if coastal:
                a.z -= .007
                b.z -= .007
                tone = .291 + .015*math.sin(i*1.33+row) - .11*smooth(.77,.9,span)
            feather(coverts[(i+row)%len(coverts)],a,b,.053-.009*u,.0024 if coastal else .008,tone,False,0)


for obj in donor.values():
    bpy.data.objects.remove(obj,do_unlink=True)
mesh = bpy.data.meshes.new("Larus argentatus · vol")
mesh.from_pydata(skin.vertices,[], skin.faces)
mesh.update()
for mat in skin.materials:
    mesh.materials.append(mat)
for poly,index in zip(mesh.polygons,skin.parts):
    poly.material_index = index
    poly.use_smooth = True
uv_layer = mesh.uv_layers.new(name="UV")
uv_layer.data.foreach_set("uv",np.asarray(skin.uvs,dtype=np.float32).ravel())
color_layer = mesh.color_attributes.new(name="Pigment", type="FLOAT_COLOR",domain="POINT")
color_layer.data.foreach_set("color", np.asarray(skin.colors,dtype=np.float32).ravel())
gull = bpy.data.objects.new("Gull_Skin",mesh)
bpy.context.collection.objects.link(gull)

skeleton = bpy.data.armatures.new("Larus argentatus")
rig = bpy.data.objects.new("Gull_Rig",skeleton)
bpy.context.collection.objects.link(rig)
rig.show_in_front=True
rig.display_type="WIRE"
skeleton.display_type="OCTAHEDRAL"
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def bone(name, head, tail, parent=None):
    item = skeleton.edit_bones.new(name)
    item.head,item.tail=head,tail
    if parent:
        item.parent=skeleton.edit_bones[parent]
    item.align_roll(Vector((0,0,1)))


bone("ROOT",(.10,0,.005),(.27,0,.005))
bone("CHEST",(.02,0,.014),(-.205,0,.055),"ROOT")
bone("HEAD",(-.216,0,.067),(-.545,0,.146),"CHEST")
bone("TAIL",(.265,0,-.002),(.644,0,-.042),"ROOT")
for side,name in ((1,"L"),(-1,"R")):
    shoulder=(-.12,side*.14,.062)
    elbow=(.034,side*.437,.107)
    wrist=(-.069,side*.741,.095)
    bone("SHOULDER_"+name,shoulder,elbow,"CHEST")
    bone("ELBOW_"+name,elbow,wrist,"SHOULDER_"+name)
    bone("WRIST_"+name,wrist,(.16,side*1.207,-.045),"ELBOW_"+name)
    bone("LEG_"+name,(.13,side*.089,-.105),(.482,side*.09,-.154),"ROOT")
bpy.ops.object.mode_set(mode="OBJECT")
gull.parent=rig
deform=gull.modifiers.new("Веса крыльев и головы","ARMATURE")
deform.object=rig
groups={b.name:gull.vertex_groups.new(name=b.name) for b in skeleton.bones}
for i, weights in enumerate(skin.weights):
    kept={name:w for name,w in weights.items() if w>1e-6}
    norm=sum(kept.values())
    for name, value in kept.items():
        groups[name].add([i],value/norm,"REPLACE")

scene=bpy.context.scene
scene.render.fps=24
scene.frame_start=1
scene.frame_end=49
rest={b.name:b.matrix_local.to_quaternion() for b in skeleton.bones}
rig.animation_data_create()


def rotation(name, roll=0., pitch=0., yaw=0.):
    xyz=Quaternion((1,0,0),roll)@Quaternion((0,1,0),pitch)@Quaternion((0,0,1),yaw)
    q=rest[name]
    rig.pose.bones[name].rotation_quaternion=q.inverted()@xyz@q


ACTIONS = {
    "Gull_FlapSlow": (25,.48,0.),
    "Gull_FlapFast": (17,.68,0.),
    "Gull_Glide": (49,0.,0.),
    "Gull_BankLeft": (49,0.,-.24),
    "Gull_BankRight": (49,0.,.24),
    "Gull_Trim": (49,0.,0.),
}
for title,(last,amplitude,bank) in ACTIONS.items():
    action=bpy.data.actions.new(title)
    rig.animation_data.action=action
    for frame in range(1,last+1):
        t=(frame-1)/(last-1)
        phi=math.tau*(t/.83 if t<.415 else .5+(t-.415)/1.17)
        lift=math.cos(phi)
        recovery=math.sin(phi-math.pi)**2 if phi>math.pi else 0.
        trim = math.sin(math.tau*t)
        for b in rig.pose.bones:
            b.rotation_mode="QUATERNION"
            b.rotation_quaternion=(1,0,0,0)
        for side,label in ((1,"L"),(-1,"R")):
            flex = (math.cos(phi-.35) if amplitude else .45*trim)
            rotation("SHOULDER_"+label,roll=side*(.025+amplitude*lift)+bank,
                     yaw=side*(-.055*recovery if amplitude else -.022*trim))
            rotation("ELBOW_"+label,roll=side*(.025+.19*amplitude*flex)+.29*bank,
                     yaw=side*(.12*amplitude*recovery+bank*.07))
            rotation("WRIST_"+label,roll=side*(.024+.36*amplitude*math.cos(phi-.8))+.16*bank,
                     pitch=.13*amplitude*math.sin(phi-.45),yaw=side*.36*amplitude*recovery)
            rotation("LEG_"+label,pitch=.027*amplitude*math.cos(phi-.16))
        head_yaw=.18*trim if title=="Gull_Trim" else .03*trim-.19*bank
        rotation("HEAD",pitch=-.04*amplitude*lift+.025*trim,yaw=head_yaw)
        rotation("TAIL",roll=.20*bank,pitch=.043*trim+.082*amplitude*math.cos(phi-.38), yaw=.26*bank)
        rotation("CHEST",pitch=.055*amplitude*lift+.013*trim)
        for b in rig.pose.bones:
            b.keyframe_insert(data_path="rotation_quaternion",frame=frame,group=b.name)
    action.use_fake_user=True
    track=rig.animation_data.nla_tracks.new()
    track.name=title
    strip=track.strips.new(title,1,action)
    strip.extrapolation="NOTHING"
    rig.animation_data.action=None
    track.mute=True

rig["reference"]="Larus argentatus, Innerscene CC0 anatomy adapted with new left/right flight arrangement."
rig["meters"]=True
rig["forward"]="-X"
gull["sourceSha256"]=hashlib.sha256(args.source.read_bytes()).hexdigest()
if coastal:
    gull["coastalSourceSha256"]=hashlib.sha256(args.coastal_donor.read_bytes()).hexdigest()
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True)
gull.select_set(True)
bpy.context.view_layer.objects.active=rig
if not args.still_only:
    for track in rig.animation_data.nla_tracks:
        track.mute=False
    bpy.ops.export_scene.gltf(filepath=str((args.out/"gull-v3-source.glb").resolve()),
                             use_selection=True,export_format="GLB",export_yup=True,
                             export_animations=True,export_animation_mode="NLA_TRACKS",
                             export_force_sampling=True,export_frame_range=False,export_skins=True,
                             export_vertex_color="MATERIAL",export_extras=True,export_image_format="AUTO")
    for track in rig.animation_data.nla_tracks:
        track.mute=True
    if args.export_only:
        sys.exit(0)

scene.world=bpy.data.worlds.new("Нейтральная студия")
scene.world.use_nodes=True
scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value=(.145,.145,.145,1)
scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value=.62
for title, p, power, size in (("Верхний ключ",(-2.4,-2.7,4.2),235,3.8),
                               ("Мягкая заливка",(.9,2.35,2.7),190,4.3),
                               ("Мягкий контур",(2.2,.78,3.6),140,3.1)):
    lamp=bpy.data.lights.new(title,"AREA")
    lamp.energy,lamp.size=power,size
    node=bpy.data.objects.new(title,lamp)
    bpy.context.collection.objects.link(node)
    node.location = p
    node.rotation_euler=(-node.location).to_track_quat("-Z","Y").to_euler()
camera=bpy.data.objects.new("Камера студии",bpy.data.cameras.new("Камера студии"))
bpy.context.collection.objects.link(camera)
scene.camera=camera
camera.data.type="ORTHO"
scene.render.engine="CYCLES"
scene.cycles.samples=20
scene.cycles.use_denoising=True
scene.view_settings.view_transform="AgX"
scene.render.resolution_x=1000
scene.render.resolution_y=720
scene.render.resolution_percentage=100
for title,location,target,zoom in [
    ("dorsal",(-1.83,-2.1,4.5),(-.08,0,.025),2.69),
    ("flight",(-2.53,-3.8,-.77),(-.05,0,.045),2.60),
    ("head",(-1.08,-1.6,.35),(-.34,0,.093),.97),
]:
    scene.frame_set(1)
    camera.location=location
    camera.rotation_euler=(Vector(target)-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.ortho_scale=zoom
    scene.render.filepath=str((args.out/(title+".png")).resolve())
    bpy.ops.render.render(write_still=True)

mesh.calc_loop_triangles()
report={
    "source":str(args.source),"sha256":gull["sourceSha256"],"blender":bpy.app.version_string,
    "vertices":len(mesh.vertices),"triangles":len(mesh.loop_triangles),"materials":len(mesh.materials),
    "bones":[b.name for b in skeleton.bones],
    "wingspanMetres":max(v.co.y for v in mesh.vertices)-min(v.co.y for v in mesh.vertices),
    "bodyLengthMetres":max(v.co.x for v in mesh.vertices)-min(v.co.x for v in mesh.vertices),
    "weightError":max(abs(sum(g.weight for g in v.groups)-1) for v in mesh.vertices),
    "maxInfluences":max(len(v.groups) for v in mesh.vertices),
    "unweighted":sum(not len(v.groups) for v in mesh.vertices),
    "actions": {k: {"frames":v[0],"seconds":(v[0]-1)/24} for k,v in ACTIONS.items()},
}
(args.out/"rig-report.json").write_text(json.dumps(report,indent=2)+"\n")
for track in rig.animation_data.nla_tracks:
    track.mute=track.name!="Gull_FlapSlow"
scene.frame_set(1)
camera.location=(-2.4,-3.46,1.4)
camera.rotation_euler=(Vector((-.05,0,.04))-camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.ortho_scale=2.60
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str((args.out/"gull-v3.blend").resolve()))
print(json.dumps(report,ensure_ascii=False))
