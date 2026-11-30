# Параметрический ремастер горбача: самостоятельные анатомические поверхности без subdivision.
import bpy, math, json, pathlib, sys, hashlib, shutil
import numpy as np
from mathutils import Vector
ROOT=pathlib.Path(__file__).resolve().parents[4]
ART=pathlib.Path(__file__).resolve().parent
OUT=pathlib.Path(sys.argv[sys.argv.index('--output')+1]).resolve() if '--output' in sys.argv else ROOT/'review/HF-04/quality-whale'
STAGING=pathlib.Path(sys.argv[sys.argv.index('--staging')+1]).resolve() if '--staging' in sys.argv else OUT/'staging'
P=json.loads((ART/'parameters.json').read_text())
TAU=math.tau

def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def mix(a,b,t):return a+(b-a)*t
def xyz(p):return (p[0],-p[2],p[1])
def unxyz(p):return (p[0],p[2],-p[1])
def interp(x,col):
 # Монотонная по X эрмитова интерполяция задаёт новое редактируемое сечение.
 rows=P['profile'];i=next((i for i in range(len(rows)-1) if rows[i+1][0]>=x),len(rows)-2)
 a,b=rows[i],rows[i+1];t=(x-a[0])/(b[0]-a[0]);dx=b[0]-a[0]
 def slope(j):
  lo=max(0,j-1);hi=min(len(rows)-1,j+1);return (rows[hi][col]-rows[lo][col])/(rows[hi][0]-rows[lo][0])
 return (2*t**3-3*t*t+1)*a[col]+(t**3-2*t*t+t)*dx*slope(i)+(-2*t**3+3*t*t)*b[col]+(t**3-t*t)*dx*slope(i+1)
def skin_point(x,a,pleat_strength=1,detailed=False):
 cy,h,w=interp(x,1),max(.007,interp(x,2)),max(.007,interp(x,3));s,c=math.sin(a),math.cos(a)
 head=1-smooth(-4.8,-2.6,x)
 upper=mix(s,s**.64,head) if s>0 else s
 y=cy+upper*h;z=c*w
 # Срединный гребень рострума и мягкие валики нижней челюсти — реальный объём.
 ridge=.052*math.exp(-(c/.16)**2)*max(0,s)*smooth(-6.4,-5.7,x)*(1-smooth(-3.5,-2.7,x))
 y+=ridge
 jaw=.024*math.exp(-((s+.10)/.13)**2)*smooth(-6.3,-5.6,x)*(1-smooth(-3.4,-2.8,x))
 z+=math.copysign(jaw,z)
 throat=(1-smooth(-.19,-.04,s))*smooth(-6.35,-5.7,x)*(1-smooth(-1.1,1.6,x))
 pleat_phase=P['pleat_pairs']*2*a+.10*math.sin(x*.45)
 if detailed:
  # Каждая складка немного меняет шаг, глубину и место окончания вдоль брюха.
  pleat_phase+=.29*math.sin(5*a+.23*x)+.16*math.sin(11*a-.37*x)
  ending=.38*math.sin(7*a+.9)+.23*math.cos(13*a)
  throat*=1-smooth(-1.8+ending,.95+ending,x)
  throat*=.76+.22*math.sin(4*a+.6)**2
 folds=(.5+.5*math.cos(pleat_phase))**4
 depth=P['pleat_depth_m']*throat*folds*pleat_strength
 y-=s*depth;z-=c*depth
 # Продольные сухожильные валики стебля остаются внутри исходной оболочки.
 tendon=.013*math.exp(-((x-5.2)/1.4)**2)*math.cos(4*a)
 y+=s*tendon;z+=c*tendon*.3
 if detailed:
  anatomy=P['anatomy']
  # Плотные сечения описывают поперечный профиль складок и мягкий подвижный валик между ними.
  crease=math.exp(-((math.atan2(math.sin(pleat_phase),math.cos(pleat_phase)))/.24)**2)
  raised=anatomy['pleat_lip_m']*throat*(1-crease)*(.76+.24*math.sin(x*1.8+.16*math.sin(a*5)))
  y+=s*raised;z+=c*raised
  # Выпуклая нижняя челюсть и лопаточный объём отделяют голову от корня длинного плавника.
  jaw_pad=anatomy['jaw_pad_m']*math.exp(-((x+4.45)/1.22)**2)*math.exp(-((s+.42)/.42)**2)
  shoulder=anatomy['shoulder_m']*math.exp(-((x+2.66)/.58)**2)*math.exp(-((abs(c)-.96)/.25)**2)
  shoulder_crease=.010*math.exp(-((x+2.04)/.17)**2)*math.exp(-((abs(c)-.91)/.31)**2)
  contour=jaw_pad+shoulder-shoulder_crease
  y+=s*contour;z+=c*contour
  # Две широкие сухожильные гряды продолжаются к хвостовому стеблю, с плавным затуханием.
  tail_ridge=anatomy['peduncle_ridge_m']*math.exp(-((x-5.55)/1.04)**2)*math.cos(4*a)
  y+=s*tail_ridge;z+=c*tail_ridge*.35
  # Мелкие поперечные складки в зоне сгиба и за корнем плавника имеют собственный объём.
  shoulder_folds=anatomy.get('shoulder_wrinkle_m',0)*math.exp(-((x+2.28)/.38)**2)*math.exp(-((s+.43)/.20)**2)*math.sin(39*x+7*math.sin(a*3)+2*math.sin(x*5))
  throat_cross=anatomy.get('throat_cross_fold_m',0)*throat*math.exp(-((x+1.05)/1.0)**2)*math.sin(32*x+2*math.sin(5*a))
  peduncle_folds=anatomy.get('peduncle_skin_fold_m',0)*math.exp(-((x-5.7)/.8)**2)*math.sin(31*x+2*math.sin(3*a))
  relief=shoulder_folds+throat_cross+peduncle_folds
  y+=s*relief;z+=c*relief
 return (x,y,z)
def pigment(p,kind='body',a=0,t=0):
 x,y,z=p;n=.5+.25*math.sin(x*2.7+z*4.1)*math.cos(y*7.3-x*.8)+.12*math.sin(x*12.1+z*9)
 low=np.array((.48,.47,.43));high=np.array((.062,.075,.080))
 if kind=='body':
  belly=1-smooth(-.5,-.10,math.sin(a)+.08*math.sin(x*2.2+z*3));c=high*(.84+.26*n)*(1-belly)+low*(.70+.26*n)*belly
 elif kind=='pectoral':
  pale=.72+.20*t-.37*math.exp(-t*9)+.06*math.sin(a);c=high*(1-pale)+low*pale;c*=.84+.17*n
 else:
  pale=.12+.56*max(0,-math.sin(a))+.16*t;c=high*(1-pale)+low*pale;c*=.84+.17*n
 return tuple(np.clip(c,0,1))

class Builder:
 def __init__(self):self.v=[];self.f=[];self.uv=[];self.c=[]
 def vertex(self,p,uv,c):self.v.append(p);self.uv.append(uv);self.c.append(c);return len(self.v)-1
 def grid(self,rows,sides,fn,uvfn,colfn,reverse=False):
  start=len(self.v)
  # Шов дублирован для UV; пространственные нормали будут сшиты после создания.
  for j in range(rows+1):
   for k in range(sides+1):
    t,a=j/rows,k/sides*TAU;p=fn(t,a);self.vertex(p,uvfn(t,a),colfn(p,t,a))
  for j in range(rows):
   for k in range(sides):
    q=start+j*(sides+1)+k;r=q+sides+1
    face=(q,r,r+1,q+1);self.f.append(tuple(reversed(face)) if reverse else face)
 def ellipsoid(self,p,r,c,segments,rings,slot,sculpt=False):
  # Каждая деталь получает отдельную ячейку атласа, без наложения цветных глаз и кожи.
  col,row=slot%16,slot//16
  def fn(t,a):
   e=math.pi*t
   local=(math.cos(e),math.sin(e)*math.sin(a),math.sin(e)*math.cos(a))
   if sculpt:
    # Неравномерный валик кожи окружает бугорок, а на вершине видна небольшая ямка.
    relief=1+.055*math.sin(5*a+.43*slot)*math.sin(e)**2
    dimple=.12*math.exp(-((local[0]-.11)**2+(local[1]-.15)**2)/.07)
    local=(local[0]*relief,local[1]*relief,local[2]*relief*(1-dimple))
   return tuple(p[i]+r[i]*v for i,v in enumerate(local))
  start=len(self.f)
  self.grid(rings,segments,fn,lambda t,a:((col+.08+.84*t)/16,(row+.08+.84*a/TAU)/16),lambda p,t,a:c,True)
  # Полюса — треугольные вееры, без вырожденной половины четырёхугольника.
  for k in range(segments):
   self.f[start+k]=self.f[start+k][:3]
   f=self.f[start+(rings-1)*segments+k];self.f[start+(rings-1)*segments+k]=(f[0],f[1],f[3])
 def tube(self,points,radius,c,sides=10):
  start=len(self.v);n=len(points)
  for i,p in enumerate(points):
   tangent=Vector(points[min(n-1,i+1)])-Vector(points[max(0,i-1)]);tangent.normalize();u=tangent.cross(Vector((0,1,0))).normalized();v=tangent.cross(u).normalized()
   for k in range(sides+1):
    a=k/sides*TAU;local_radius=.004+radius*max(0,math.sin(math.pi*i/(n-1)))**.45;pos=Vector(p)+local_radius*(math.cos(a)*u+math.sin(a)*v);self.vertex(tuple(pos),(i/(n-1),.94+.055*k/sides),c)
  for i in range(n-1):
   for k in range(sides):
    q=start+i*(sides+1)+k;r=q+sides+1;self.f.append((q,q+1,r+1,r))
 def barnacle(self,center,side,scale,slot):
  # Ракушка имеет выпуклые стенки, шесть пластин, толстую кромку и углублённое устье.
  sections=[(0,.78),(.18,1),(.55,.92),(1,.67),(1.04,.54),(.65,.44),(.39,.17)]
  col,row=slot%16,slot//16
  start=len(self.v);sides=24
  for ring,(height,radius) in enumerate(sections):
   for k in range(sides+1):
    angle=k/sides*TAU
    plate=1+.13*math.cos(6*angle)+.035*math.sin(13*angle+slot)
    rim=.05*math.cos(6*angle+.27)*math.sin(math.pi*ring/(len(sections)-1))
    p=(center[0]+scale*radius*plate*math.cos(angle),center[1]+scale*radius*plate*math.sin(angle),center[2]+side*scale*(height+rim))
    shade=.58+.33*height-.15*(ring>=5)
    self.vertex(p,((col+.08+.84*ring/(len(sections)-1))/16,(row+.08+.84*k/sides)/16),(.32*shade,.31*shade,.27*shade))
    if ring and k:
     q=start+(ring-1)*(sides+1)+k-1;r=q+sides+1
     face=(q,q+1,r+1,r)
     self.f.append(face if side>0 else tuple(reversed(face)))

def new_mesh(name,b,parent,pivot=(0,0,0),keys=None):
 mesh=bpy.data.meshes.new(name+'_geometry');mesh.from_pydata([xyz(v) for v in b.v],[],b.f);mesh.update()
 obj=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(obj);obj.parent=parent;obj.location=xyz(pivot)
 for poly in mesh.polygons:poly.use_smooth=True
 uv=mesh.uv_layers.new(name='UVMap');color=mesh.color_attributes.new(name='Albedo',type='FLOAT_COLOR',domain='POINT')
 for i,c in enumerate(b.c):color.data[i].color=(*c,1)
 for loop in mesh.loops:uv.data[loop.index].uv=b.uv[loop.vertex_index]
 # Совпадающие вершины UV-шва получают одну нормаль, без изменения топологии.
 mesh.set_sharp_from_angle(angle=math.pi)
 if keys:
  obj.shape_key_add(name='Basis')
  for name,fn in keys:
   key=obj.shape_key_add(name=name)
   for i,p in enumerate(b.v):key.data[i].co=xyz(fn(p))
 obj['three_axis']='-X forward, +Y up, metres';return obj

def empty(name,parent=None,pivot=(0,0,0)):
 o=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(o);o.parent=parent;o.location=xyz(pivot);return o

def tail_wave(x,phase):
 u=max(0,(x+1.95)/8.31);return 1.29*u**1.65*math.sin(phase-1.38*u)

def spine_rig(root,hull):
 # Кости и веса сохранены в .blend и GLB; Three.js восстанавливает ту же цепь при привязке.
 stations=[-1.95,-.3,1.35,3,4.65,6.36,7.28]
 armature=bpy.data.armatures.new('Humpback_axial_skeleton')
 rig=bpy.data.objects.new('Humpback_axial_rig',armature)
 bpy.context.scene.collection.objects.link(rig);rig.parent=root
 bpy.context.view_layer.objects.active=rig;rig.select_set(True)
 bpy.ops.object.mode_set(mode='EDIT');previous=None
 for index,x in enumerate(stations):
  bone=armature.edit_bones.new('humpback_spine_'+str(index))
  bone.head=xyz((x,0,0));bone.tail=xyz((stations[index+1] if index+1<len(stations) else x+.5,0,0))
  bone.parent=previous;previous=bone
 bpy.ops.object.mode_set(mode='OBJECT')
 groups=[hull.vertex_groups.new(name='humpback_spine_'+str(index)) for index in range(len(stations))]
 for vertex in hull.data.vertices:
  x=vertex.co.x;index=0
  while index<len(stations)-2 and x>stations[index+1]:index+=1
  blend=max(0,min(1,(x-stations[index])/(stations[index+1]-stations[index])))
  groups[index].add([vertex.index],1-blend,'REPLACE');groups[index+1].add([vertex.index],blend,'REPLACE')
 modifier=hull.modifiers.new('Axial_deformation','ARMATURE');modifier.object=rig
 return rig

def build(lod):
 cfg=P[lod];root=empty('Humpback_'+lod.upper());objects=[]
 detailed=lod=='lod0'
 def skin(x,a,strength=1):return skin_point(x,a,strength,detailed=detailed)
 b=Builder()
 # Дополнительные сечения спереди обслуживают рострум и настоящие складки.
 def body_fn(t,a):
  x=mix(-6.4,7.28,t**1.18)
  # Дальний шаг не должен превращать частые складки в ложную крупную волну.
  strength=min(1,(cfg['body_sides']/72)**4)
  return skin(x,a,strength)
 b.grid(cfg['body_rows'],cfg['body_sides'],body_fn,lambda t,a:(t,a/TAU),lambda p,t,a:pigment(p,'body',a),False)
 obj=new_mesh('humpback_body',b,root,keys=[('WaveSin',lambda p:(p[0],p[1]+tail_wave(p[0],math.pi/2),p[2])),('WaveCos',lambda p:(p[0],p[1]+tail_wave(p[0],0),p[2]))]);objects.append(obj)
 if detailed:spine_rig(root,obj)
 for index,side in enumerate([-1,1]):
  fin=empty('pectoral_'+str(index),root,P['anchors']['pectoral_'+str(index)]);b=Builder()
  def fin_fn(t,a):
   # Эллиптическое законцовочное сужение, восемь самостоятельных бугорков передней кромки.
   taper=math.sqrt(max(.00001,1-t*t));width=(1.24+.73*math.sin(math.pi*t))*taper;axis=-.23+.42*t+2.54*t*t
   lobe=.125*(.5+.5*math.cos(47*t+3*t*t))*math.sin(math.pi*t)**.6
   chord=(1+math.cos(a))/2;leading=axis-lobe;trailing=axis+width
   thick=math.sin(a)*width*(.095+.075*(1-chord));camber=.08*width*math.sin(chord*math.pi)
   # Выпуклость бугорка продолжается на обе поверхности, а не только на контур.
   rootlet=.025*lobe/.125*math.exp(-(chord/.19)**2)*math.sin(a)
   if detailed:
    # У корня виден объём плеча, лучевые складки и асимметричный бугорчатый передний край.
    rootlet+=.024*math.exp(-(t/.20)**2)*math.sin(a)
    rootlet+=.010*math.sin(a)*math.exp(-((chord-.46)/.36)**2)*math.sin(math.pi*t)
    leading-=.017*math.sin(math.pi*t)**.65*(.5+.5*math.cos(47*t+3*t*t))
    trailing+=.012*math.sin(71*t+.23)*math.sin(math.pi*t)*chord
   return (mix(leading,trailing,chord),-.18-2*t+.28*math.sin(TAU*t)+thick+camber+rootlet,side*t*4.3)
  b.grid(cfg['fin_rows'],cfg['fin_sides'],fin_fn,lambda t,a:(t,a/TAU),lambda p,t,a:pigment(p,'pectoral',a,t),side>0)
  objects.append(new_mesh('pectoral_'+str(index)+'_mesh',b,fin))
 flukes=empty('flukes',root,P['anchors']['flukes'])
 for index,side in enumerate([-1,1]):
  b=Builder()
  def fluke_fn(t,a):
   # Глубокая центральная выемка, острые законцовки и нерегулярный задний край.
   taper=math.sqrt(max(.00001,1-t*t));width=(1.13+.47*math.sin(math.pi*t))*taper;axis=-.34+.42*t+1.81*t*t
   chord=(1+math.cos(a))/2;trailing=axis+width+.06*math.sin(50*t)*math.sin(math.pi*t)
   saddle=0
   if detailed:
    # Двойная кривизна хвоста и нерегулярная задняя кромка меняют объём и локальный силуэт.
    saddle=.016*math.sin(a)*math.sin(math.pi*t)*math.sin(math.pi*chord)
    saddle+=.008*math.sin(a)*math.exp(-((chord-.65)/.14)**2)*math.sin(math.pi*t)
    trailing+=.018*math.sin(91*t+.41)*math.sin(math.pi*t)**.7
   return (mix(axis,trailing,chord),.08+.25*t*t-.15*math.sin(math.pi*t)+math.sin(a)*width*(.09+.06*(1-chord))+.08*width*math.sin(chord*math.pi)+saddle,side*t*3.15)
  b.grid(cfg['tail_rows'],cfg['tail_sides'],fluke_fn,lambda t,a:(t,a/TAU),lambda p,t,a:pigment(p,'fluke',a,t),side>0)
  objects.append(new_mesh('fluke_blade_'+str(index),b,flukes,keys=[('Flex',lambda p:(p[0],p[1]+.35*(abs(p[2])/3.15)**1.6,p[2]))]))
 # Низкий спинной горб переходит в оттянутую назад вершину плавника.
 b=Builder();rows=40 if lod=='lod0' else 12;sides=24 if lod=='lod0' else 8
 def dorsal_fn(t,a):
  x=mix(.48,3.28,t);base=interp(x,1)+interp(x,2)*.94
  crest=.72*math.exp(-((x-2.35)/.42)**2)+.08*math.exp(-((x-1.5)/.8)**2)
  return (x-2.16,base+max(0,math.sin(a))*crest,math.cos(a)*(.13*math.sin(math.pi*t)+.002))
 b.grid(rows,sides,dorsal_fn,lambda t,a:(t,a/TAU),lambda p,t,a:(.065,.077,.081),False)
 objects.append(new_mesh('dorsal_fin',b,root,P['anchors']['dorsal_fin']))
 # Головные детали объединены, но остаются самостоятельным мешем без суставной анимации.
 b=Builder();seg=cfg['detail_segments'];rings=cfg['detail_rings'];slot=0
 def bump(p,r,c):
  nonlocal slot
  sculpt=detailed and c[0]>.05 and min(r)>.035
  b.ellipsoid(p,r,c,seg,rings,slot,sculpt=sculpt);slot+=1
 for side in [-1,1]:
  for i in range(10):
   t=[0,.09,.17,.29,.40,.54,.66,.76,.90,1][i];t+=.007*side*math.sin(i*1.9);x=-6.15+3.08*t;a=.24+.22*t+.045*math.sin(i*2.6);p=list(skin(x,a));p[2]*=side;factor=[.75,1,.8,1.2,.95,1.1,.85,1.12,.9,.7][i]
   if detailed:
    # Низкие неодинаковые бугорки следуют за рострумом, с разным смещением справа и слева.
    x+=.040*math.sin(i*2.31+side*.8)
    a+=.055*math.sin(i*1.73+side*.6)
    p=list(skin(x,a));p[2]*=side
    factor*=.72+.24*math.sin(i*2.1+side*.7)**2
   bump(p,((.095+.018*t)*factor,(.060+.014*t)*factor,(.057+.013*t)*factor),(.068,.080,.083) if detailed else (.083,.096,.099))
   # Один неправильный известковый оброст вместо одинаковых шариков по всей голове.
   if i in [0,3,7]:
    for j in range(3):
     q=(p[0]+.044*math.cos(j*2.2),p[1]+.025*math.sin(j*2.2),p[2]+side*.053)
     if detailed:
      b.barnacle(q,side,.022+.002*math.sin(i+j),slot);slot+=1
     else:bump(q,(.019,.017,.014),(.28+.025*j,.27+.02*j,.23+.02*j))
  # Шесть бугорков нижней губы и медиальные образования на роструме.
  for i in range(6):
   t=[0,.13,.31,.53,.71,1][i];factor=[.72,1.12,.87,.9,1.2,.76][i];x=-6.05+2.15*t
   lip_angle=-.14
   if detailed:
    x+=.032*math.sin(i*2.2+side)
    lip_angle+=.024*math.sin(i*1.7+side*.8)
    factor*=.71+.24*math.sin(i*2.5+side*.6)**2
   p=list(skin(x,lip_angle));p[2]*=side;bump(p,(.083*factor,.042*factor,.048*factor),(.11,.12,.12))
  eye=list(skin(-2.85,.21));eye[2]*=side;eye[2]+=side*.025
  bump(eye,(.16,.09,.043),(.12,.125,.12) if detailed else (.055,.064,.066));eye[2]+=side*.031
  bump(eye,(.077,.054,.022) if detailed else (.070,.050,.022),(.009,.014,.016));eye[1]+=.011;eye[2]+=side*.018
  bump(eye,(.017,.013,.006) if detailed else (.014,.011,.006),(.40,.42,.39) if detailed else (.27,.30,.29))
  crown=list(skin(-3.03,1.39));crown[2]*=side;bump(crown,(.23,.046,.079),(.072,.083,.087));crown[1]+=.033;bump(crown,(.15,.016,.041),(.014,.023,.025))
 for i in range(9):
  x=-6.15+2.9*i/8;angle=math.pi/2;factor=1
  if detailed:
   x+=.052*math.sin(i*1.91);angle+=.025*math.sin(i*2.37)
   factor=.63+.29*math.sin(i*1.67+.4)**2
  p=skin(x,angle);bump(p,(.080*factor,.057*factor,.071*factor),(.066,.079,.082) if detailed else (.080,.091,.094))
 # Губа — уплощённый валик с угловой бороздой, следующий геометрии головы.
 for side in [-1,1]:
  n=154 if lod=='lod0' else 32;points=[]
  for i in range(n):
   t=i/(n-1);p=list(skin(-6.35+3.47*t,.075-.15*math.sin(math.pi*t)));p[2]=(p[2]+.014)*side;points.append(p)
  b.tube(points,.026,(.025,.035,.038),18 if lod=='lod0' else 6)
 objects.append(new_mesh('head_details',b,root))
 for o in objects:o['lod']=lod
 return root,objects

def bake_materials(objects,folder):
 folder.mkdir(parents=True,exist_ok=True);size=P['texture_size'];scene=bpy.context.scene
 # Микрорельеф — нейтральные поры и тонкие нерегулярные риски без цветной фактуры воды.
 y,x=np.mgrid[0:size,0:size]/size;rng=np.random.default_rng(P['seed'])
 height=.45*np.sin(x*TAU*31+np.sin(y*TAU*7))+.20*np.sin(y*TAU*57+x*TAU*3)+.20*rng.standard_normal((size,size))
 dy,dx=np.gradient(height);norm=np.stack((-dx*.08,-dy*.08,np.ones_like(dx)),axis=2);norm/=np.linalg.norm(norm,axis=2,keepdims=True)
 rough=np.clip(.57+.045*np.sin(x*TAU*8)*np.sin(y*TAU*11)+.016*height,.44,.69)
 def image(name,rgb,space):
  im=bpy.data.images.new(name,width=size,height=size,alpha=False);im.colorspace_settings.name=space
  rgba=np.ones((size,size,4));rgba[:,:,:3]=rgb;im.pixels.foreach_set(rgba.astype(np.float32).ravel());im.filepath_raw=str(folder/(name+'.png'));im.file_format='PNG';im.save();return im
 normal=image('skin_normal',norm*.5+.5,'Non-Color');roughness=image('skin_roughness',np.repeat(rough[:,:,None],3,axis=2),'Non-Color')
 for o in objects:
  mat=bpy.data.materials.new(o.name+'_PBR');mat.use_nodes=True;nodes=mat.node_tree.nodes;nodes.clear();links=mat.node_tree.links
  out=nodes.new('ShaderNodeOutputMaterial');emission=nodes.new('ShaderNodeEmission');col=nodes.new('ShaderNodeVertexColor');col.layer_name='Albedo';links.new(col.outputs['Color'],emission.inputs['Color']);links.new(emission.outputs[0],out.inputs[0])
  im=bpy.data.images.new(o.name+'_basecolor',width=size,height=size,alpha=False);im.colorspace_settings.name='sRGB';tex=nodes.new('ShaderNodeTexImage');tex.image=im;nodes.active=tex;o.data.materials.clear();o.data.materials.append(mat)
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
  scene.cycles.samples=1;scene.render.bake.margin=4;bpy.ops.object.bake(type='EMIT')
  im.filepath_raw=str(folder/(o.name+'_basecolor.png'));im.file_format='PNG';im.save()
  nodes.remove(emission);nodes.remove(col);bs=nodes.new('ShaderNodeBsdfPrincipled');links.new(bs.outputs['BSDF'],out.inputs[0]);links.new(tex.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Metallic'].default_value=0
  nt=nodes.new('ShaderNodeTexImage');nt.image=normal;normalmap=nodes.new('ShaderNodeNormalMap');normalmap.inputs['Strength'].default_value=.32;links.new(nt.outputs['Color'],normalmap.inputs['Color']);links.new(normalmap.outputs['Normal'],bs.inputs['Normal'])
  rt=nodes.new('ShaderNodeTexImage');rt.image=roughness;links.new(rt.outputs['Color'],bs.inputs['Roughness'])
  # Цвет запечён в UV-карту, повторное умножение COLOR_0 при экспорте не нужно.
  o.data.color_attributes.remove(o.data.color_attributes['Albedo'])
 return {o.name:o.data.materials[0] for o in objects}

def manifest(root,objects,lod):
 bpy.context.view_layer.update();records=[];points=[]
 for o in objects:
  o.data.calc_loop_triangles();world=[unxyz(o.matrix_world@v.co) for v in o.data.vertices];points.extend(world)
  records.append({'name':o.name,'parent':o.parent.name,'translation':list(unxyz(o.location)),'quaternion_blender':list(o.rotation_quaternion),'scale':list(o.scale),'vertices':len(o.data.vertices),'triangles':len(o.data.loop_triangles),'uv':'UVMap','morphs':[k.name for k in o.data.shape_keys.key_blocks][1:] if o.data.shape_keys else [],'local_bounds':[np.min([unxyz(v.co) for v in o.data.vertices],axis=0).tolist(),np.max([unxyz(v.co) for v in o.data.vertices],axis=0).tolist()]})
 return {'lod':lod,'seed':P['seed'],'blender':bpy.app.version_string,'input_sha':P['input_sha'],'three_units':'metres','three_forward':'-X','three_up':'+Y','root_origin':[0,0,0],'anchors':P['anchors'],'meshes':records,'triangles':sum(r['triangles'] for r in records),'bounds':[np.min(points,axis=0).tolist(),np.max(points,axis=0).tolist()]}

def main():
 OUT.mkdir(parents=True,exist_ok=True);STAGING.mkdir(parents=True,exist_ok=True);bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=1
 all_roots=[];reports=[];materials=None
 for lod in ['lod0','lod2']:
  root,objects=build(lod)
  if lod=='lod0':materials=bake_materials(objects,STAGING/'textures')
  else:
   mat=bpy.data.materials.new('Distant_vertex_skin');mat.use_nodes=True;nodes=mat.node_tree.nodes;bs=nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.62;bs.inputs['Metallic'].default_value=0
   vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='Albedo';mat.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
   for o in objects:o.data.materials.append(mat)
  # Имена в отдельных GLB должны быть каноническими, без Blender-суффиксов.
  if lod=='lod2':
   for o in list(bpy.context.scene.objects):
    if o not in [root,*objects] and not o.name.endswith('.001'):o.name+='__LOD0'
   for o in list(bpy.context.scene.objects):
    if o.name.endswith('.001'):o.name=o.name[:-4]
  reports.append(manifest(root,objects,lod));all_roots.append(root)
  bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
  for o in root.children_recursive:o.select_set(True)
  bpy.ops.export_scene.gltf(filepath=str(STAGING/('humpback-'+lod+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_morph=True,export_tangents=True,export_normals=True,export_texcoords=True,export_image_format='AUTO',export_materials='EXPORT',export_extras=True)
  if lod=='lod2':
   cheap=[o.data.materials[0] for o in objects]
   for o in objects:o.data.materials[0]=materials[o.name]
   bpy.ops.export_scene.gltf(filepath=str(STAGING/'humpback-lod2-pbr-comparison.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_morph=True,export_tangents=True,export_normals=True,export_texcoords=True,export_vertex_color='NONE',export_image_format='AUTO',export_materials='EXPORT',export_extras=True)
   for o,m in zip(objects,cheap):o.data.materials[0]=m
  # Скрываем только для отдельного редактирования; экспорт нового LOD остаётся явным.
  for o in [root,*root.children_recursive]:o.hide_render=True
 OUT.joinpath('source-manifest.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2)+'\n')
 for o in [all_roots[0],*all_roots[0].children_recursive]:o.hide_render=False
 bpy.ops.file.pack_all()
 bpy.ops.wm.save_as_mainfile(filepath=str(STAGING/'humpback-remaster.blend'))
 print('REMастер',[(r['lod'],r['triangles'],r['bounds']) for r in reports])
if __name__=='__main__':main()
