"""Сборка Quiet Beyond из проверенных доноров и собственных предметов ARTYX."""
import argparse,bpy,json,math,hashlib,sys
from pathlib import Path
from mathutils import Vector
p=argparse.ArgumentParser();p.add_argument('--output',type=Path,default=Path('review/WS-05/workspace/build'));p.add_argument('--notebook',type=Path,default=Path('review/WS-02/notebook/first/engineering-notebook.png'));a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);a.output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
origin=Vector((213,-173.148,-326.4))
source=Path('review/WS-02/assets/source')
inputs=[]
def activate(o):
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def apply(o):
 activate(o);bpy.context.view_layer.update();bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
def import_mesh(path):
 inputs.append({'path':str(path),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()});old=set(bpy.data.objects)
 bpy.ops.import_scene.gltf(filepath=str(path));objects=[o for o in bpy.data.objects if o not in old and o.type=='MESH']
 for o in objects:
  matrix=o.matrix_world.copy();o.parent=None;o.matrix_world=matrix;apply(o)
 for o in list(bpy.data.objects):
  if o not in old and o.type!='MESH':bpy.data.objects.remove(o,do_unlink=True)
 return objects
def mat(name,color,rough=.5,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;s=m.node_tree.nodes.get('Principled BSDF');s.inputs['Base Color'].default_value=(*color,1);s.inputs['Roughness'].default_value=rough;s.inputs['Metallic'].default_value=metal;return m
def cube(name,loc,dimensions,m,bevel=.001):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=dimensions;apply(o);o.data.materials.append(m)
 if bevel:
  mod=o.modifiers.new('Мягкие рабочие кромки','BEVEL');mod.width=bevel;mod.segments=3;activate(o);bpy.ops.object.modifier_apply(modifier=mod.name)
 return o
def bounds(objects):
 pts=[o.matrix_world@Vector(c) for o in objects for c in o.bound_box];return {'min':[min(v[i]for v in pts)for i in range(3)],'max':[max(v[i]for v in pts)for i in range(3)]}
def world(v):return list(origin+Vector((v[0],v[2],-v[1])))
def marker(name,v):
 o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);o.location=v;return o
# Высота стола приводится к утверждённой отметке столешницы.
table=import_mesh(source/'wooden_table_02/wooden_table_02_1k.gltf')
for o in table:o.name='Desk';o.scale.z=.75/.7994177341461182;apply(o)
chair=import_mesh(source/'painted_wooden_chair_01/painted_wooden_chair_01_1k.gltf')
for o in chair:o.name='Empty_chair';o.rotation_mode='XYZ';o.rotation_euler.z=math.pi-.12;o.location=(.54,-.66,.000742);apply(o)
lamp=import_mesh(source/'desk_lamp_arm_01/desk_lamp_arm_01_1k.gltf')
for o in lamp:o.name='Lamp';o.rotation_mode='XYZ';o.rotation_euler.z=math.pi+.30;o.location=(-.43,.30,.75);apply(o)
# Светящийся участок лампы сохраняет собственную поверхность и anchor.
emitter_vertices=[]
for o in lamp:
 for poly in o.data.polygons:
  m=o.data.materials[poly.material_index]
  if 'light' in m.name.lower():
   emitter_vertices.extend([o.data.vertices[i].co.copy()for i in poly.vertices])
   s=m.node_tree.nodes.get('Principled BSDF')
   if s:
    s.inputs['Emission Color'].default_value=(1,.60,.25,1);s.inputs['Emission Strength'].default_value=2
lamp_point=sum(emitter_vertices,Vector())/max(1,len(emitter_vertices));marker('ANCHOR_lamp_emission',lamp_point)
laptop=import_mesh(Path('review/WS-02/assets/original/original-laptop.glb'))
screen=next(o for o in laptop if o.name=='DisplaySurface')
# Уменьшается нижний зазор крышки; корпус остаётся над столом, quad сохраняется.
base_z=.7511
old_center=sum((v.co for v in screen.data.vertices),Vector())/len(screen.data.vertices)
target_center=Vector((0,.15,.858))
shift=Vector((0,target_center.y-old_center.y,base_z))
quad_lower=target_center.z-(old_center.z+base_z)
for o in laptop:
 if o==screen:
  for v in o.data.vertices:v.co.z+=quad_lower
 elif o.name=='Display enclosure':
  old_lid_center=sum((v.co for v in o.data.vertices),Vector())/len(o.data.vertices)
  up=Vector((0,math.sin(math.radians(12)),math.cos(math.radians(12))))
  front=Vector((0,-math.cos(math.radians(12)),math.sin(math.radians(12))))
  new_lid_center=target_center-front*.004-shift
  for v in o.data.vertices:
   delta=v.co-old_lid_center
   v.co=new_lid_center+Vector((delta.x,0,0))+up*(delta.dot(up)*.198/.211)+front*delta.dot(front)
 else:
  for v in o.data.vertices:v.co.z*=.8
 o.location+=shift;apply(o)
 for m in o.data.materials:
  if not m or not m.use_nodes:continue
  s=m.node_tree.nodes.get('Principled BSDF')
  if 'алюминий' in m.name:
   s.inputs['Base Color'].default_value=(.29,.31,.32,1);s.inputs['Roughness'].default_value=.32
   grain=bpy.data.images.get('Aluminium_subtle_wear_256')
   if grain is None:
    grain=bpy.data.images.new('Aluminium_subtle_wear_256',width=256,height=256,alpha=False);grain.colorspace_settings.name='Non-Color'
    pixels=[]
    for py in range(256):
     for px in range(256):
      value=.29+.04*math.sin(px*.075+math.sin(py*.04))+.018*math.sin(py*2.7)
      pixels.extend((value,value,value,1))
    grain.pixels.foreach_set(pixels);grain.filepath_raw=str(a.output/'aluminium-roughness.png');grain.file_format='PNG';grain.save();grain.pack()
   texture=m.node_tree.nodes.get('Aluminium_roughness')
   if texture is None:texture=m.node_tree.nodes.new('ShaderNodeTexImage');texture.name='Aluminium_roughness';texture.image=grain;m.node_tree.links.new(texture.outputs['Color'],s.inputs['Roughness'])
# Экран — единственный quad с прежним UV; временное тёмное стекло.
screen.name='DisplaySurface';glass=mat('Runtime_screen_dark_glass',(.004,.006,.009),.22,.05);screen.data.materials.clear();screen.data.materials.append(glass)
marker('ANCHOR_screen',target_center)
# Стопка трёх книг, одна тетрадь, карандаш и чашка.
paper=mat('Торцы бумажных страниц',(.62,.56,.43),.83)
covers=[mat('Обложка серо-синяя',(.075,.12,.15),.75),mat('Обложка шалфей',(.12,.17,.13),.79),mat('Обложка графит',(.075,.075,.067),.76)]
for i in range(3):
 x,y,z=.35,.17,.75+i*.026
 cube('Book_pages',(x,y,z+.013),(.16,.215,.022),paper,.001)
 for zz in (z+.001,z+.025):cube('Book_cover',(x,y,zz),(.168,.223,.002),covers[i],.001)
book_loc=(-.32,-.105,.756)
cube('Notebook_page_block',book_loc,(.278,.207,.008),paper,.0015)
notebook=bpy.data.materials.new('Engineering_notebook_real_formulas');notebook.use_nodes=True
image_path=a.notebook;inputs.append({'path':str(image_path),'sha256':hashlib.sha256(image_path.read_bytes()).hexdigest()});image=bpy.data.images.load(str(image_path));image.pack()
n=notebook.node_tree.nodes.new('ShaderNodeTexImage');n.image=image;notebook.node_tree.links.new(n.outputs['Color'],notebook.node_tree.nodes['Principled BSDF'].inputs['Base Color']);notebook.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.91
vertices=[(-.14,-.105,.004),(-.003,-.105,.009),(0,-.105,.006),(.003,-.105,.009),(.14,-.105,.004),(-.14,.105,.004),(-.003,.105,.009),(0,.105,.006),(.003,.105,.009),(.14,.105,.004)]
faces=[(0,1,6,5),(1,2,7,6),(2,3,8,7),(3,4,9,8)]
mesh=bpy.data.meshes.new('Открытый разворот');mesh.from_pydata(vertices,[],faces);mesh.uv_layers.new(name='NotebookUV')
for poly in mesh.polygons:
 for li in poly.loop_indices:
  v=mesh.vertices[mesh.loops[li].vertex_index].co;mesh.uv_layers.active.data[li].uv=((v.x+.14)/.28,(v.y+.105)/.21)
o=bpy.data.objects.new('NotebookPaper',mesh);scene.collection.objects.link(o);o.location=book_loc;o.data.materials.append(notebook);apply(o)
marker('ANCHOR_notebook',book_loc)
# Профиль чашки включает наружную стенку, губу и внутреннюю полость.
ceramic=mat('Использованная глазурованная керамика',(.30,.34,.30),.22)
profile=[(0,0),(.026,0),(.032,.009),(.035,.073),(.034,.079),(.030,.079),(.029,.013),(0,.013)]
verts=[];segments=64
for radius,z in profile:
 for i in range(segments):verts.append((.35+radius*math.cos(i*2*math.pi/segments),-.16+radius*math.sin(i*2*math.pi/segments),.751+z))
faces=[]
for j in range(len(profile)-1):
 for i in range(segments):faces.append((j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i))
mesh=bpy.data.meshes.new('Полая чашка');mesh.from_pydata(verts,[],faces);o=bpy.data.objects.new('Cup',mesh);scene.collection.objects.link(o);o.data.materials.append(ceramic)
for p in mesh.polygons:p.use_smooth=True
bpy.ops.mesh.primitive_torus_add(major_segments=40,minor_segments=12,location=(.389,-.16,.796),rotation=(math.pi/2,0,0),major_radius=.022,minor_radius=.0045);o=bpy.context.object;o.name='Cup_handle';o.scale=(.77,1,1);o.data.materials.append(ceramic);apply(o)
pencil=mat('Дерево карандаша',(.36,.22,.07),.65)
bpy.ops.mesh.primitive_cylinder_add(vertices=6,radius=.003,depth=.145,location=(-.29,-.263,.756),rotation=(0,math.pi/2,-.12));o=bpy.context.object;o.name='Pencil';o.data.materials.append(pencil);apply(o)
graphite=mat('Графит',(.015,.018,.019),.42)
bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=.003,radius2=.0004,depth=.014,location=(-.369,-.253,.756),rotation=(0,-math.pi/2,-.12));o=bpy.context.object;o.name='Pencil_point';o.data.materials.append(graphite);apply(o)
# Контактные bounds вычисляются до группировки, чтобы сохранить происхождение опор.
contacts={}
for name,objects in [('desk',table),('chair',chair)]:
 points=[o.matrix_world@v.co for o in objects for v in o.data.vertices if (o.matrix_world@v.co).z<.035]
 contacts[name]={'boundsLocalBlender':{'min':[min(v[i]for v in points)for i in range(3)],'max':[max(v[i]for v in points)for i in range(3)]},'pointsWorld':[world(v)for v in points]}
# Отделяем материалы донорских мешей, затем объединяем только совместимые группы.
for o in list(scene.objects):
 if o.type!='MESH':continue
 activate(o)
 if len(o.data.materials)>1:
  bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
groups={}
for o in list(scene.objects):
 if o.type!='MESH':continue
 m=o.data.materials[0]
 if o.name in ('DisplaySurface','NotebookPaper') or m.name.startswith('desk_lamp'):continue
 groups.setdefault(m.name,[]).append(o)
for name,objects in groups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for o in objects:o.select_set(True)
 bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();objects[0].name='Static_'+name
objects=[o for o in scene.objects if o.type=='MESH']
for o in objects:
 o.data.validate();o.data.calc_loop_triangles()
triangles=sum(len(o.data.loop_triangles)for o in objects)
quad=[list(v.co)for v in screen.data.vertices]
report={'originWorldThree':list(origin),'axes':'Blender Z вверх/фронт -Y; glTF Y вверх/фронт +Z','screen':{'centerWorldThree':world(target_center),'sizeMeters':[.32,.18],'tiltBackDegrees':12,'cornersLocalBlender':quad,'cornersWorldThree':[world(v)for v in quad],'uvLoops':[list(u.uv)for u in screen.data.uv_layers.active.data]},'lampEmission':{'localBlender':list(lamp_point),'worldThree':world(lamp_point)},'contacts':contacts,'boundsLocalBlender':bounds(objects),'triangles':triangles,'meshes':[{'name':o.name,'triangles':len(o.data.loop_triangles),'materials':[m.name for m in o.data.materials]}for o in objects],'inputs':inputs}
(a.output/'assembly-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(a.output/'workspace-plain.glb'),export_format='GLB',use_selection=True,export_yup=True,export_tangents=True)
bpy.ops.wm.save_as_mainfile(filepath=str(a.output/'workspace-editable.blend'))
print(json.dumps({k:report[k]for k in ['triangles','boundsLocalBlender','lampEmission','screen']},ensure_ascii=False))
