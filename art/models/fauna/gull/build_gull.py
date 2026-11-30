# Самостоятельная анатомическая чайка: сопряжённые объёмные поверхности и оперение.
import bpy,math,json,pathlib,sys
import numpy as np
from mathutils import Vector
ART=pathlib.Path(__file__).resolve().parent;ROOT=ART.parents[3];OUT=pathlib.Path(sys.argv[sys.argv.index('--evidence')+1]) if '--evidence' in sys.argv else ROOT/'review/HF-04/quality-gull';STAGE=pathlib.Path(sys.argv[sys.argv.index('--staging')+1]) if '--staging' in sys.argv else OUT/'staging'
P=json.loads((ART/'parameters.json').read_text());TAU=math.tau
WHITE=(.82,.81,.76);GREY=(.38,.42,.46);INK=(.012,.018,.025)
def xyz(p):return (p[0],-p[2],p[1])
def unxyz(p):return (p[0],p[2],-p[1])
def smooth(a,b,x):t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def blend(a,b,t):return tuple(x*(1-t)+y*t for x,y in zip(a,b))
def interp(rows,t):
 f=t*(len(rows)-1);i=min(len(rows)-2,int(f));u=f-i
 def p(k):return np.array(rows[max(0,min(len(rows)-1,k))],float)
 a,b,c,d=p(i-1),p(i),p(i+1),p(i+2)
 return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)
class Builder:
 def __init__(self):self.v=[];self.f=[];self.uv=[];self.col=[];self.rough=[];self.slot=0;self.features=[]
 def grid(self,ts,sides,fn,color,rough=.8,reverse=False,label=''):
  start=len(self.v);slot=self.slot;self.slot+=1;first=len(self.f)
  for t in ts:
   for k in range(sides+1):
    a=k/sides*TAU;self.v.append(fn(t,a));self.uv.append(((slot%8+.05+.90*t)/8,(slot//8+.05+.90*k/sides)/8));self.col.append(color(t,a));self.rough.append(rough)
  for j in range(len(ts)-1):
   for k in range(sides):
    q=start+j*(sides+1)+k;r=q+sides+1;face=(q,r,r+1,q+1);self.f.append(tuple(reversed(face)) if reverse else face)
  if label:self.features.append({'kind':label,'start':start,'vertices':len(self.v)-start,'faces':len(self.f)-first})
 def sphere(self,p,r,color,segments=12,rings=6,rough=.8):
  first=len(self.f)
  self.grid(np.linspace(0,1,rings+1),segments,lambda t,a:tuple(p[i]+r[i]*v for i,v in enumerate((math.cos(math.pi*t),math.sin(math.pi*t)*math.sin(a),math.sin(math.pi*t)*math.cos(a)))),lambda t,a:color,rough,True)
  for k in range(segments):
   self.f[first+k]=self.f[first+k][:3];f=self.f[first+(rings-1)*segments+k];self.f[first+(rings-1)*segments+k]=(f[0],f[1],f[3])
 def contour(self,rings,rows,sides,color,rough=.8):
  def fn(t,a):
   x,y,h,w=interp(rings,t);return (x,y+max(.001,h)*math.sin(a),max(.001,w)*math.cos(a))
  self.grid(np.linspace(0,1,rows+1),sides,fn,lambda t,a:color,rough)
 def feather(self,base,tip,width,rows,sides,primary=-1,kind='cover',side=1,support=None):
  # Стержень направляет асимметричное опахало; реальная линза толщины мягко сходит к краям.
  dist=math.hypot(tip[0]-base[0],tip[2]-base[2]);nx=-(tip[2]-base[2])/dist;nz=(tip[0]-base[0])/dist
  ts=[0,.70,.86,.97,1] if rows==4 and primary>=0 else list(np.linspace(0,1,rows+1))
  def fn(t,a):
   arch=math.sin(math.pi*t);vane=width*(.004+.996*max(0,arch)**.75)*(1.15-.30*t);across=math.cos(a);lateral=side*across*vane*(.78 if across<0 else 1.10)
   if rows>=10:
    # Неглубокие вырезы на краях опахала разделяют соседние бородки в силуэте.
    notch=.018*(.5+.5*math.cos(t*math.pi*36))**6*smooth(.18,.42,t)*(1-smooth(.91,1,t))
    lateral*=1-notch*abs(across)**8
   covered=kind in ['covert','hand_covert'];bend=(.002 if covered else .007)*arch+vane*(.045 if covered else .11)*(1-across*across);thick=math.sin(a)*vane*(.025 if covered else .055)
   px=base[0]+(tip[0]-base[0])*t+nx*lateral;pz=base[2]+(tip[2]-base[2])*t+nz*lateral
   center_y=support(px,pz) if support else base[1]+(tip[1]-base[1])*t
   return (px,center_y+bend+thick,pz)
  def color(t,a):
   upper=math.sin(a);c=blend(GREY,(.72,.73,.69),smooth(.1,-.1,upper))
   if primary>=0:
    black=smooth(.78-.32*primary,.87-.32*primary,t+.025*math.cos(a));c=blend(c,INK,black)
    mirror=math.exp(-((t-.86)/.026)**2) if primary>.82 else 0;c=blend(c,WHITE,max(mirror,smooth(.975,1,t))*.98)
   else:
    edge=.10*smooth(.78,1,t);c=blend(c,(.68,.69,.66),edge)
   # Мягкая линия стержня и различие соседних перьев не заменяют геометрию.
   shaft=.025*(1-abs(math.cos(a)))*math.sin(math.pi*t);return tuple(min(1,x+shaft) for x in c)
  self.grid(ts,sides,fn,color,.78,side<0,label=kind)
  if rows>=10 and kind in ['primary','secondary','rectrix']:
   # Выпуклый рахис проходит по верхней стороне махового пера и сужается к концу.
   def shaft(t,a):
    s=.04+.92*t;vane=width*max(.004,math.sin(math.pi*s))**.75*(1.15-.30*s)
    x=base[0]+(tip[0]-base[0])*s;z=base[2]+(tip[2]-base[2])*s
    y=support(x,z) if support else base[1]+(tip[1]-base[1])*s
    radius=(.0012 if kind=='rectrix' else .0016)*(1-.86*s)
    y+=.007*math.sin(math.pi*s)+vane*.11+vane*.055+radius
    return (x+nx*radius*math.cos(a),y+radius*math.sin(a),z+nz*radius*math.cos(a))
   self.grid(np.linspace(0,1,13),6,shaft,lambda t,a:blend(GREY,(.63,.65,.62),.28),.72,side<0,label='rachis')

def empty(name,parent=None,pos=(0,0,0)):
 o=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(o);o.parent=parent;o.location=xyz(pos);return o

def obj(name,b,parent):
 m=bpy.data.meshes.new(name+'_geometry');m.from_pydata([xyz(v) for v in b.v],[],b.f);m.update();o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o);o.parent=parent
 for p in m.polygons:p.use_smooth=True
 # UV-шов не должен становиться видимой гранью через середину головы и каждого опахала.
 m.update();normals=[v.normal.copy() for v in m.vertices];groups={}
 for i,v in enumerate(m.vertices):groups.setdefault(tuple(round(x,9) for x in v.co),[]).append(i)
 for group in groups.values():
  if len(group)>1:
   n=sum((normals[i] for i in group),Vector()).normalized()
   for i in group:normals[i]=n
 m.normals_split_custom_set_from_vertices(normals)
 uv=m.uv_layers.new(name='UVMap');color=m.color_attributes.new(name='Albedo',type='FLOAT_COLOR',domain='POINT');rough=m.color_attributes.new(name='Roughness',type='FLOAT_COLOR',domain='POINT')
 for i,(c,r) in enumerate(zip(b.col,b.rough)):color.data[i].color=(*c,1);rough.data[i].color=(r,r,r,1)
 # Каждый остров остаётся в единичном UV-тайле при добавлении кроющих.
 uv_height=max(1,math.ceil(b.slot/8)/8)
 for loop in m.loops:
  u,v=b.uv[loop.vertex_index];uv.data[loop.index].uv=(u,v/uv_height)
 o['features']=json.dumps(b.features);return o

def wing_profile(b,rings,side,sides,cheap=False):
 # Внутренний корень толще, кисть тоньше и сужается до первостепенных.
 ts=np.linspace(0,1,(5 if cheap else len(rings)))
 def fn(t,a):
  z,front,back,y,h=interp(rings,t);c=(1+math.cos(a))/2;return (front+(back-front)*c,y+h*(math.sin(a)+.28*math.sin(math.pi*c)),side*z)
 b.grid(ts,sides,fn,lambda t,a:blend((.72,.72,.68),GREY,smooth(-.1,.1,math.sin(a))),.83,side>0,label='wing_volume')

def wing_top(rings,x,z):
 # Кроющие лежат на несущей поверхности, а не парят над корнем толстым рядом пластин.
 z=abs(z);lo,hi=0,1
 for _ in range(14):
  t=(lo+hi)/2
  if interp(rings,t)[0]<z:lo=t
  else:hi=t
 _,front,back,y,h=interp(rings,(lo+hi)/2);c=max(0,min(1,(x-front)/(back-front)))
 return y+h*(math.sqrt(max(0,1-(2*c-1)**2))+.28*math.sin(math.pi*c))

def build(lod):
 detailed=lod=='lod0';cfg=P[lod];root=empty('Gull_'+lod.upper());parts=[]
 b=Builder();b.contour(P['head_body'],cfg['body_rows'],cfg['body_sides'],WHITE)
 beak=[[-.625,.047,.0015,.0015],[-.596,.059,.008,.008],[-.568,.066,.013,.013],[-.520,.071,.016,.018],[-.466,.073,.019,.025],[-.422,.077,.023,.034],[-.383,.074,.025,.041]]
 b.contour(beak,12 if detailed else 2,12 if detailed else 4,(.69,.46,.12),.52)
 # Нижняя створка и гональный красный мазок — самостоятельный объём крупного LOD.
 if detailed:
  b.contour([[-.604,.047,.0015,.002],[-.570,.049,.006,.012],[-.529,.046,.011,.016],[-.494,.046,.013,.020],[-.448,.048,.013,.026],[-.395,.052,.016,.036]],10,10,(.57,.36,.09),.48)
 for side in [-1,1]:
  # Радужка прижата к поверхности щеки, без выступающего шарообразного глаза.
  ex,ey=-.333,.103
  for rx,ry,z,c,r in [( .024,.017,.094,(.48,.45,.36),.70),(.016,.011,.096,(.50,.45,.25),.42),(.0065,.007,.098,(.009,.012,.009),.30)]:
   if not detailed and rx!=.0065:continue
   b.sphere((ex,ey,z*side),(rx,ry,.002),c,32 if detailed else 4,10 if detailed else 2,r)
  if detailed:
   b.sphere((-.449,.077,.029*side),(.012,.0025,.0015),(.20,.16,.08),12,4,.55);b.sphere((-.521,.040,.017*side),(.013,.004,.0006),(.45,.10,.06),12,4,.48)
   b.sphere((-.336,.106,.100*side),(.002,.0016,.0005),(.9,.9,.84),8,4,.28)
   for p,r in [((.205,-.087,.073*side),(.065,.022,.020)),((.291,-.102,.077*side),(.088,.013,.016))]:b.sphere(p,r,(.56,.32,.27),12,5,.65)
   for toe in [-1,0,1]:b.sphere((.355,-.1-toe*.003,(.077+toe*.012)*side),(.042,.006,.007),(.52,.28,.24),10,4,.68)
   # Лопаточные перья закрывают переход груди к корням, сохраняя свободный плечевой сустав.
   for i in range(12):
    t=i/11;b.feather((-.058,.134-.044*t,(.035+.082*t)*side),(.274-.02*t,.077-.039*t,(.047+.085*t)*side),.025,10,8,kind='scapular',side=side)
   # Малые перекрывающие перья закрывают бок груди и мягко переходят к плечу.
   for i in range(16):
    t=i/15;b.feather((-.208+.085*t,-.027+.020*t,(.083+.015*t)*side),(-.044+.092*t,-.055+.031*t,(.119+.011*t)*side),.012,10,8,kind='breast_covert',side=side)
 parts.append(obj('gull_body_mesh',b,root))
 tail=empty('gull_tail',root,P['tail']);b=Builder()
 for i in range(-5,6):
  t=i/5;b.feather((0,.019*(1-t*t),.045*t),(.33-.036*abs(t),.044-.027*t*t,.176*t),.027,cfg['edge_rows'] if detailed else 2,cfg['edge_sides'] if detailed else 4,kind='rectrix',side=-1 if i<0 else 1)
 parts.append(obj('gull_tail_mesh',b,tail))
 for i,side in enumerate([-1,1]):
  wing=empty('gull_wing_'+str(i),root,(-.055,.047,side*.087));hand=empty('gull_hand_'+str(i),wing,(-.128,.105,side*.51))
  inner,outer=Builder(),Builder();wing_profile(inner,P['inner_profile'],side,16 if detailed else 4,not detailed);wing_profile(outer,P['outer_profile'],side,12 if detailed else 4,not detailed)
  bpoint=lambda x,y,z:(x,y,z*side)
  if detailed:
   # Крылышко состоит из трёх коротких перьев у передней стороны кистевого сустава.
   for j in range(3):
    t=j/2;inner.feather(bpoint(-.151-.010*t,.143,.395+.025*t),bpoint(-.225+.018*t,.172,.485+.032*t),.014,8,8,kind='alula',side=side)
   for j in range(10):
    t=j/9;inner.feather(bpoint(-.008-.125*t,.022+.079*t,.03+.465*t),bpoint(.302-.085*t,.006+.065*t,.105+.55*t),.073-.018*t,cfg['edge_rows'],cfg['edge_sides'],kind='secondary',side=side)
   for row in range(3):
    for j in range(18):
     t=j/17;inner.feather(bpoint(-.061-.12*t,.090+.060*t+row*.012,.505*t),bpoint(.112+.09*(1-row)-.077*t,.092+.050*t+row*.010,.039+.54*t),.030+.006*(2-row),cfg['cover_rows'],cfg['cover_sides'],kind='covert',side=side,support=lambda x,z,row=row:wing_top(P['inner_profile'],x,z)+.001+row*.0013)
  for j in range(10):
   t=j/9;outer.feather(bpoint(.118-.17*t,.005+.022*t,.018+.17*t),bpoint(.399-.08*t-.065*math.sin(math.pi*t),-.026-.115*t,.205+.439*t-.032*smooth(.85,1,t)),.061-.030*t,cfg['primary_rows'] if detailed else 4,cfg['primary_sides'] if detailed else 4,t,'primary',side)
  if detailed:
   for j in range(19):
    t=j/18;outer.feather(bpoint(-.045+.055*t,.047-.018*t,.1*t),bpoint(.226+.057*t,.035-.055*t,.142+.26*t),.028-.006*t,cfg['cover_rows'],cfg['cover_sides'],t*.58,'hand_covert',side,support=lambda x,z:wing_top(P['outer_profile'],x,z)+.001)
  if detailed:
   # Локоть делит несущую поверхность на плечо и предплечье. Перья перекрывают линию сгиба.
   elbow_pos=(-.095,.069,side*.265)
   elbow=empty('gull_elbow_'+str(i),wing,elbow_pos)
   hand.parent=elbow;hand.location=xyz(tuple(a-b for a,b in zip((-.128,.105,side*.51),elbow_pos)))
   upper,forearm=Builder(),Builder()
   for target,is_outer in [(upper,False),(forearm,True)]:
    chosen=[face for face in inner.f if (sum(abs(inner.v[v][2]) for v in face)/len(face)>.265)==is_outer]
    indices=sorted(set(v for face in chosen for v in face));mapping={v:j for j,v in enumerate(indices)}
    target.v=[tuple(a-b for a,b in zip(inner.v[v],elbow_pos)) if is_outer else inner.v[v] for v in indices]
    target.f=[tuple(mapping[v] for v in face) for face in chosen]
    target.uv=[inner.uv[v] for v in indices];target.col=[inner.col[v] for v in indices];target.rough=[inner.rough[v] for v in indices]
    target.features=inner.features if not is_outer else [];target.slot=inner.slot
   parts.extend([obj('gull_wing_'+str(i)+'_mesh',upper,wing),obj('gull_elbow_'+str(i)+'_mesh',forearm,elbow),obj('gull_hand_'+str(i)+'_mesh',outer,hand)])
  else:
   parts.extend([obj('gull_wing_'+str(i)+'_mesh',inner,wing),obj('gull_hand_'+str(i)+'_mesh',outer,hand)])
 return root,parts

def bake(parts):
 folder=STAGE/'textures';folder.mkdir(parents=True,exist_ok=True);size=P['texture_size'];materials={};shared_normal=None
 for f in folder.glob('*.png'):f.unlink()
 for o in parts:
  mat=bpy.data.materials.new(o.name+'_PBR');mat.use_nodes=True;n=mat.node_tree.nodes;n.clear();l=mat.node_tree.links;out=n.new('ShaderNodeOutputMaterial');em=n.new('ShaderNodeEmission');l.new(em.outputs[0],out.inputs[0]);o.data.materials.append(mat)
  maps={}
  for attr,space in [('Albedo','sRGB'),('Roughness','Non-Color')]:
   vc=n.new('ShaderNodeVertexColor');vc.layer_name=attr;l.new(vc.outputs['Color'],em.inputs['Color']);im=bpy.data.images.new(o.name+'_'+attr,width=size,height=size,alpha=False);im.colorspace_settings.name=space;tex=n.new('ShaderNodeTexImage');tex.image=im;n.active=tex
   bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.context.scene.render.bake.margin=3;bpy.ops.object.bake(type='EMIT');im.filepath_raw=str(folder/(im.name+'.png'));im.file_format='PNG';im.save();maps[attr]=im;n.remove(tex);n.remove(vc)
  n.remove(em);bs=n.new('ShaderNodeBsdfPrincipled');l.new(bs.outputs[0],out.inputs[0]);bs.inputs['Metallic'].default_value=0
  for attr,inputname in [('Albedo','Base Color'),('Roughness','Roughness')]:
   tex=n.new('ShaderNodeTexImage');tex.image=maps[attr];l.new(tex.outputs['Color'],bs.inputs[inputname])
  # Только тонкий микрорельеф: без переноса фасеток той же сетки в tangent normal bake.
  if shared_normal is None:
   y,x=np.mgrid[0:size,0:size]/size;nx=.009*np.sin(TAU*(x*128+y*48));ny=.012*np.cos(TAU*(y*128-x*32));nz=np.sqrt(1-nx*nx-ny*ny)
   pixels=np.ones((size,size,4));pixels[:,:,:3]=np.stack((nx,ny,nz),axis=2)*.5+.5
   normal=bpy.data.images.new('feather_micro_normal',width=size,height=size,alpha=False);normal.colorspace_settings.name='Non-Color';normal.pixels.foreach_set(pixels.astype(np.float32).ravel());normal.filepath_raw=str(folder/(normal.name+'.png'));normal.file_format='PNG';normal.save()
   shared_normal=normal
  normal=shared_normal
  nt=n.new('ShaderNodeTexImage');nt.image=normal;nm=n.new('ShaderNodeNormalMap');l.new(nt.outputs['Color'],nm.inputs['Color']);l.new(nm.outputs['Normal'],bs.inputs['Normal'])
  for name in ['Albedo','Roughness']:o.data.color_attributes.remove(o.data.color_attributes[name])
  materials[o.name]=mat
 return materials

def main():
 STAGE.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True);bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=1;reports=[];roots=[]
 for lod in ['lod0','lod2']:
  root,parts=build(lod);roots.append(root)
  if lod=='lod0':bake(parts)
  else:
   m=bpy.data.materials.new('Distant_gull_vertex');m.use_nodes=True;n=m.node_tree.nodes;v=n.new('ShaderNodeVertexColor');v.layer_name='Albedo';bs=n.get('Principled BSDF');m.node_tree.links.new(v.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Roughness'].default_value=.81
   for o in parts:o.data.materials.append(m);o.data.color_attributes.remove(o.data.color_attributes['Roughness'])
  if lod=='lod2':
   for o in roots[0].children_recursive:o.name+='__LOD0'
   for o in [root,*root.children_recursive]:
    if o.name.endswith('.001'):o.name=o.name[:-4]
  bpy.context.view_layer.update();rec=[];points=[]
  for o in parts:
   o.data.calc_loop_triangles();points.extend(unxyz(o.matrix_world@v.co) for v in o.data.vertices);rec.append({'name':o.name,'parent':o.parent.name,'vertices':len(o.data.vertices),'tris':len(o.data.loop_triangles),'features':json.loads(o['features'])})
  if lod=='lod0':assert .8*P['target_triangles']<=sum(r['tris'] for r in rec)<=P['target_triangles']
  reports.append({'lod':lod,'meshes':rec,'tris':sum(r['tris']for r in rec),'bounds':[np.min(points,axis=0).tolist(),np.max(points,axis=0).tolist()]})
  bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
  for o in root.children_recursive:o.select_set(True)
  bpy.ops.export_scene.gltf(filepath=str(STAGE/('gull-'+lod+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_tangents=True,export_materials='EXPORT',export_image_format='AUTO',export_extras=True)
  for o in [root,*root.children_recursive]:o.hide_render=True
 for o in [roots[0],*roots[0].children_recursive]:o.hide_render=False
 # LOD1 — импорт существующей дальней сетки, без повторного моделирования.
 before=set(bpy.context.scene.objects);bpy.ops.import_scene.gltf(filepath=str((STAGE/'gull-lod1.glb') if (STAGE/'gull-lod1.glb').exists() else ROOT/'review/HF-04/quality-gull/staging/gull-lod1.glb'))
 for o in set(bpy.context.scene.objects)-before:
  o.hide_render=True
  if o.name!='Gull_LOD1':o.name=o.name.removesuffix('.001')+'__LOD1'
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(STAGE/'gull-remaster.blend'));OUT.joinpath('source-manifest.json').write_text(json.dumps(reports,indent=2)+'\n');print('BUDGET',[(r['lod'],r['tris'],r['bounds']) for r in reports])
if __name__=='__main__':
 if '--geometry-report' in sys.argv:
  bpy.ops.wm.read_factory_settings(use_empty=True)
  _,parts=build('lod0')
  for part in parts:part.data.calc_loop_triangles()
  print('GEOMETRY',sum(len(part.data.loop_triangles) for part in parts),[(part.name,len(part.data.loop_triangles)) for part in parts])
 else:main()
