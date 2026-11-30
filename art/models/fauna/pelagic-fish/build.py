"""Анатомические LOD0 и восстановление LOD1/2: Blender 4.5.3, только собственная геометрия."""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('--out', required=True)
parser.add_argument('--evidence', required=True)
parser.add_argument('--render', action='store_true')
parser.add_argument('--compare-from', type=Path)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
root = Path(__file__).resolve().parent
out = Path(args.out).resolve()
evidence = Path(args.evidence).resolve()
out.mkdir(parents=True, exist_ok=True)
evidence.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 64
scene.cycles.use_denoising = False
scene.render.threads_mode = 'FIXED'
scene.render.threads = 4
scene.render.resolution_x = 900
scene.render.resolution_y = 600
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.view_settings.exposure = 0
scene.view_settings.gamma = 1
scene.world = bpy.data.worlds.new('Нейтральный фон')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.075, 0.075, 0.075, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
TAU = math.tau


def rgb(hexcode):
    a = [int(hexcode[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in a)


def mix(a, b, t):
    return tuple(x * (1 - t) + y * t for x, y in zip(a, b))


def smooth(a, b, v):
    t = max(0, min(1, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


ARCHIVE_HERRING = [[-.56,.037,.012,.012],[-.51,.025,.052,.036],[-.44,.02,.094,.058],[-.34,.018,.133,.088],[-.25,.007,.153,.096],[-.12,.004,.165,.1],[.02,.005,.15,.089],[.15,.004,.117,.064],[.28,.008,.069,.04],[.39,.018,.028,.021],[.425,.018,.023,.016]]
ARCHIVE_COD = [[-.56,-.012,.043,.032],[-.49,.002,.088,.076],[-.39,.01,.128,.108],[-.26,.013,.162,.127],[-.12,.023,.149,.114],[.02,.03,.128,.091],[.16,.029,.105,.075],[.28,.026,.084,.058],[.41,.026,.044,.032]]
HERRING = [
    [-.56,.035,.012,.012], [-.54,.031,.031,.024], [-.51,.024,.052,.036],
    [-.47,.021,.076,.049], [-.44,.020,.094,.060], [-.397,.016,.112,.075],
    [-.365,.013,.123,.086], [-.34,.017,.133,.088], [-.25,.007,.153,.096],
    [-.12,.004,.165,.1], [.02,.005,.15,.089], [.15,.004,.117,.064],
    [.28,.008,.069,.04], [.341,.014,.041,.026], [.39,.018,.028,.021],
    [.425,.018,.023,.016],
]
COD = [
    [-.56,-.012,.043,.032], [-.529,-.007,.063,.051], [-.49,.002,.088,.076],
    [-.455,.006,.105,.095], [-.415,.009,.119,.107], [-.39,.007,.129,.113],
    [-.345,.008,.140,.120], [-.30,.011,.152,.125], [-.26,.013,.162,.127],
    [-.12,.023,.149,.114], [.02,.03,.128,.091], [.16,.029,.105,.075],
    [.28,.026,.084,.058], [.35,.024,.062,.042], [.41,.026,.044,.032],
]


class Fish:
    def __init__(self, name, source, *, archive=False):
        self.name = name
        self.cod = name == 'polar-cod'
        if archive:
            self.sections = ARCHIVE_COD if self.cod else ARCHIVE_HERRING
        else:
            self.sections = COD if self.cod else HERRING
        self.source = source
        self.v, self.faces, self.colors, self.uv, self.mask = [], [], [], [], []
        self.parts = {}
        self.pale = rgb('#c7be98' if self.cod else '#e8e8d5')
        self.flank = rgb('#9b9274' if self.cod else '#b4c6c4')
        self.back = rgb('#585747' if self.cod else '#375963')
        self.tissue = rgb('#999376' if self.cod else '#a1b4ae')

    def section(self, x):
        s = self.sections
        index = next((i for i in range(1, len(s)) if s[i][0] >= x), len(s) - 1)
        a, b = s[index - 1], s[index]
        t = max(0, min(1, (x - a[0]) / (b[0] - a[0])))
        result = [x]
        for k in range(1, 4):
            d = (b[k] - a[k]) / (b[0] - a[0])
            left, right = s[max(0, index - 2)], s[min(len(s) - 1, index + 1)]
            da = (b[k] - left[k]) / (b[0] - left[0])
            db = (right[k] - a[k]) / (right[0] - a[0])
            if d == 0:
                da = db = 0
            else:
                da = math.copysign(min(abs(da), abs(3 * d)), d) if da * d > 0 else 0
                db = math.copysign(min(abs(db), abs(3 * d)), d) if db * d > 0 else 0
            v = (2*t**3-3*t*t+1)*a[k]+(t**3-2*t*t+t)*da*(b[0]-a[0])+(-2*t**3+3*t*t)*b[k]+(t**3-t*t)*db*(b[0]-a[0])
            result.append(max(min(a[k], b[k]), min(max(a[k], b[k]), v)))
        return result

    def surface(self, x, y):
        _, cy, ry, rz = self.section(x)
        return rz * math.sqrt(max(.012, 1 - ((y - cy) / ry)**2))

    def vertex(self, p, color, uv=(.93,.6), mask=0):
        self.v.append(tuple(float(k) for k in p))
        self.colors.append((*color[:3], 1))
        self.uv.append(uv)
        self.mask.append(mask)
        return len(self.v) - 1

    def quad(self, a, b, c, d):
        self.faces.extend([(a,b,c),(a,c,d)])

    def record(self, label, start):
        self.faces[start:] = [f for f in self.faces[start:] if (Vector(self.v[f[1]])-Vector(self.v[f[0]])).cross(Vector(self.v[f[2]])-Vector(self.v[f[0]])).length_squared > 1e-20]
        self.parts[label] = len(self.faces) - start

    def body(self):
        start = len(self.faces)
        rings, around = (70, 50) if self.cod else (60, 44)
        for i in range(rings):
            # Больше независимых анатомических сечений у головы и хвостового стебля.
            t = i / (rings - 1)
            x = -.56 + (self.sections[-1][0] + .56) * (.5 - .5 * math.cos(math.pi * t))
            _, cy, ry, rz = self.section(x)
            for j in range(around + 1):
                a = j / around * TAU
                u = math.cos(a)
                # Боковые мышечные дорожки имеют амплитуду менее миллиметра.
                relief = .00065 * math.cos(9*a + 1.3*x) * smooth(-.4,-.25,x) * (1-smooth(.27,.4,x))
                y, z = cy + ry*u, (rz+relief)*math.sin(a)
                c = mix(self.flank, self.pale, smooth(-.05,.9,-u))
                c = mix(c, self.back, smooth(.22,.88,u))
                if not self.cod:
                    c = mix(c, rgb('#e5e3c9'), .3*math.exp(-(u-.15)**2/.025))
                elif x > -.33:
                    m = math.sin(x*33+math.sin(y*47)*1.5)*math.cos(y*57+x*6)
                    c = tuple(v*(1-.27*smooth(-.21,.75,m)*smooth(-.089,.085,y)) for v in c)
                self.vertex((x,y,z), c, (.01+.77*(x+.56)/1.164, .01+.98*j/around), 2 if self.cod else 1)
                if i and j:
                    n = i*(around+1)+j
                    self.quad(n-around-2,n-around-1,n,n-1)
        for i, flip in [(0,True),(rings-1,False)]:
            _, cy, _, _ = self.section(self.v[i*(around+1)][0])
            center = self.vertex((self.v[i*(around+1)][0],cy,0),self.flank,(.9,.5),2 if self.cod else 1)
            for j in range(around):
                a,b=i*(around+1)+j,i*(around+1)+j+1
                self.faces.append((center,b,a) if flip else (center,a,b))
        self.record('body_anatomical_sections',start)

    def fin(self, name, basea, baseb, outer, rays, across=None):
        start=len(self.faces)
        across = across or rays*4
        span = (0., .09, .22, .38, .54, .68, .79, .89, .96, 1.)
        radial=len(span)-1
        av,bv=Vector(basea),Vector(baseb)
        for side in [-1,1]:
            offset=len(self.v)
            for j in range(across+1):
                t=j/across
                r=av.lerp(bv,t)
                p=t*(len(outer)-1)
                k=min(len(outer)-2,int(p))
                tip=Vector(outer[k]).lerp(Vector(outer[k+1]),p-k)
                normal=(bv-av).cross(tip-r).normalized()
                if normal.length < .5: normal=Vector((0,0,1))
                # Лучи плотнее у корня и раздваиваются к краю тонкой мембраны.
                root_ray=(.5+.5*math.cos(TAU*t*rays))**4
                fork=(.5+.5*math.cos(TAU*t*rays*2 + .38))**5
                for q,s in enumerate(span):
                    ray=root_ray*(1-.55*smooth(.48,.9,s))+.50*fork*smooth(.47,.9,s)
                    web=math.sin(math.pi*s)
                    # Раздвоенные лучи приподнимают мембрану и стягивают открытый край.
                    terminal=smooth(.72,1.,s)*math.sin(TAU*t*rays*2+.38)
                    thickness=.00018+.0026*(1-s)**2+.0035*ray*web
                    camber=web*math.sin(math.pi*t)*(.008+.004*math.cos(TAU*t))
                    camber+=.0028*web*math.sin(TAU*t*rays+.8*s)
                    v=r.lerp(tip,s)+normal*(camber+.0013*terminal+side*thickness)
                    c=tuple(k*(.87+.14*s-.19*ray) for k in self.tissue)
                    self.vertex(v,c,(.84+.13*t,.5+.45*s))
                    if j and q:
                        n=offset+j*(radial+1)+q
                        if side==1:self.quad(n-radial-2,n-1,n,n-radial-1)
                        else:self.quad(n-radial-2,n-radial-1,n,n-1)
        stride=(across+1)*(radial+1)
        origin=len(self.v)-2*stride
        for j in range(across):
            for q in [0,radial]:
                a=origin+j*(radial+1)+q;b=a+radial+1
                self.quad(a,b,b+stride,a+stride)
        for j in [0,across]:
            for q in range(radial):
                a=origin+j*(radial+1)+q
                self.quad(a,a+stride,a+stride+1,a+1)
        self.record(name,start)

    def fins(self):
        if self.cod:
            self.fin('caudal_fork',(.36,.05,0),(.36,-.008,0),[(.53,.107,0),(.6,.077,0),(.502,.019,0),(.6,-.063,0),(.53,-.084,0)],12)
            for i,(a,b,h) in enumerate([(-.25,-.083,.235),(-.048,.13,.217),(.165,.34,.165)]):
                _,ya,ra,_=self.section(a);_,yb,rb,_=self.section(b)
                self.fin('dorsal_'+str(i),(a,ya+ra-.01,0),(b,yb+rb-.014,0),[(a,ya+ra,0),(a+.047,h,0),(b-.027,h-.025,0),(b,yb+rb,0)],7)
        else:
            self.fin('caudal_fork',(.375,.047,0),(.375,-.012,0),[(.604,.167,0),(.558,.073,0),(.499,.022,0),(.566,-.061,0),(.6,-.126,0)],16)
            self.fin('single_dorsal',(-.115,.158,0),(.092,.125,0),[(-.104,.171,0),(-.045,.246,0),(.02,.212,0),(.115,.14,0)],9)
        for i,(a,b,depth) in enumerate([(-.06,.135,.038),(.17,.35,.038)] if self.cod else [(.134,.325,.045)]):
            _,ya,ra,_=self.section(a);_,yb,rb,_=self.section(b)
            self.fin('anal_'+str(i),(a,ya-ra+.004,0),(b,yb-rb+.004,0),[(a,ya-ra,0),(a+.036,ya-ra-depth,0),(b-.025,yb-rb-depth*.7,0),(b,yb-rb,0)],5 if self.cod else 8)
        for side in [-1,1]:
            self.fin('pectoral_'+str(side),(-.313,.009,side*self.surface(-.313,.009)),(-.282,-.056,side*self.surface(-.282,-.056)),[(-.183,.012,side*.131),(-.122,-.067,side*(.22 if self.cod else .17)),(-.19,-.095,side*.147)],8)
            a,b=(-.325,-.273) if self.cod else (-.03,.04)
            _,ya,ra,_=self.section(a);_,yb,rb,_=self.section(b)
            ya-=ra*.91;yb-=rb*.91
            self.fin('pelvic_'+str(side),(a,ya,side*self.surface(a,ya)),(b,yb,side*self.surface(b,yb)),[(a+.012,ya-.022,side*.061),(b+.072,yb-.032,side*.081),(b+.055,yb-.019,side*.04)],5)

    def eyes(self):
        start=len(self.faces)
        steps,rings=(42,12) if self.cod else (36,10)
        ex,ey,er=-.43,.048 if self.cod else .058,.037 if self.cod else .029
        for side in [-1,1]:
            offset=len(self.v)
            for i in range(rings):
                r=1.15*(1-i/(rings-1))
                for j in range(steps+1):
                    a=j/steps*TAU
                    x,y=ex+er*r*math.cos(a),ey+er*r*math.sin(a)
                    lid=.0027*math.exp(-((r-.94)/.12)**2)*(.58+.42*math.cos(a-.35))
                    depth=.0015+.011*math.sqrt(max(0,1-(r/1.15)**2))+lid
                    if r>.98:c=self.flank
                    elif r>.76:c=rgb('#c1c5ae')
                    elif r>.48:c=mix(rgb('#adb49c'),rgb('#737c67'),.5+.5*math.cos(19*a))
                    else:c=rgb('#141f20')
                    self.vertex((x,y,side*(self.surface(x,y)+depth)),c,(.94,.12))
                    if i and j:
                        n=offset+i*(steps+1)+j
                        self.quad(n-steps-2,n-steps-1,n,n-1) if side == 1 else self.quad(n-steps-2,n-1,n,n-steps-1)
        self.record('convex_cornea_iris_pupil',start)

    def operculum(self):
        start=len(self.faces)
        steps=48 if self.cod else 40
        rings=10
        for side in [-1,1]:
            offset=len(self.v)
            for i in range(rings):
                r=i/(rings-1)
                for j in range(steps+1):
                    a=j/steps*TAU
                    sin_a,cos_a=math.sin(a),math.cos(a)
                    x=-.355+.066*r*cos_a-.015*r*sin_a**2+.005*r*sin_a
                    y=.002+.104*r*sin_a*(1-.08*cos_a)
                    posterior=smooth(-.75,.7,math.cos(a))
                    cheek=.0048*(1-r*r)*(.78+.22*r*sin_a)
                    bevel=.0036*posterior*math.exp(-((r-.86)/.11)**2)*smooth(.05,.30,r)
                    lip=.0012+cheek+bevel
                    _,cy,ry,_=self.section(x)
                    u=(y-cy)/ry
                    c=mix(self.flank,self.pale,smooth(-.05,.9,-u))
                    c=mix(c,self.back,smooth(.22,.88,u))
                    if not self.cod:c=mix(c,rgb('#e5e3c9'),.3*math.exp(-(u-.15)**2/.025))
                    if r>.95:c=tuple(v*(1-.33*posterior) for v in c)
                    self.vertex((x,y,side*(self.surface(x,y)+lip)),c,(.91,.4))
                    if i and j:
                        n=offset+i*(steps+1)+j
                        self.quad(n-steps-2,n-1,n,n-steps-1) if side == 1 else self.quad(n-steps-2,n-steps-1,n,n-1)
        self.record('raised_operculum_rim',start)

    def jaw_anatomy(self):
        # Дуги под крышкой повторяют движение мягкой жаберной перепонки к горлу.
        start=len(self.faces)
        count=6 if self.cod else 5
        across=5
        membrane=rgb('#344743')
        for side in [-1,1]:
            for rib in range(count):
                offset=len(self.v)
                for j in range(19):
                    t=j/18
                    taper=math.sin(math.pi*t)**.8
                    x=-.346+.043*t+.014*t*t+.0045*rib
                    y=-.109+.083*t-.0035*rib*math.sin(math.pi*t)
                    for k in range(across):
                        u=2*k/(across-1)-1
                        py=y+(.0011+.0029*taper)*u
                        relief=.0021+.0045*taper*(1-u*u)
                        hue=mix(membrane,self.pale,.43+.30*taper*(1-u*u))
                        self.vertex((x,py,side*(self.surface(x,py)+relief)),hue,(.91,.46))
                        if j and k:
                            n=offset+j*across+k
                            face=(n-across-1,n-1,n,n-across)
                            self.quad(*(face if side==1 else face[::-1]))
        self.record('branchiostegal_membrane_folds',start)

        # Входы носовых отверстий имеют низкую кромку и вогнутый центр.
        start=len(self.faces)
        for side in [-1,1]:
            for ex,ey,rx,ry in [(-.510,.042,.010,.0058),(-.477,.052,.009,.0066)]:
                offset=len(self.v)
                for i,r in enumerate((1.,.77,.41,.015)):
                    for j in range(19):
                        a=j/18*TAU
                        x,y=ex+rx*r*math.cos(a),ey+ry*r*math.sin(a)
                        edge=.004*math.exp(-((r-.76)/.18)**2)
                        color=mix(rgb('#1e292b'),self.flank,smooth(.29,1,r))
                        self.vertex((x,y,side*(self.surface(x,y)+.0008+edge)),color,(.9,.43))
                        if i and j:
                            n=offset+i*19+j
                            face=(n-20,n-19,n,n-1)
                            self.quad(*(face if side==1 else face[::-1]))
        self.record('incised_olfactory_rims',start)

    def ribbon(self,name,points,width,color,lift):
        start=len(self.faces)
        for side in [-1,1]:
            offset=len(self.v)
            for j,(x,y) in enumerate(points):
                for k in [-1,0,1]:
                    py=y+k*width
                    self.vertex((x,py,side*(self.surface(x,py)+lift*(1-.45*abs(k)))),mix(color,self.flank,.6*abs(k)),(.9,.4))
                    if j and k>-1:
                        n=offset+j*3+k+1
                        self.quad(n-4,n-1,n,n-3) if side == 1 else self.quad(n-4,n-3,n,n-1)
        self.record(name,start)

    def detail(self):
        points=[]
        for j in range(29):
            t=j/28;x=-.555+.121*t
            y=(-.011-.027*math.sin(math.pi*t*.7)) if self.cod else (.032-.059*t+.01*t*t)
            points.append((x,y))
        self.ribbon('jaw_gape_and_lip',points,.0035,rgb('#24302e'),.004)
        points=[]
        for j in range(37):
            t=j/36;x=-.29+.66*t
            y=.047-.032*t+.012*math.sin(math.pi*t)
            points.append((x,y))
        self.ribbon('lateral_sensory_ridge',points,.0014 if self.cod else .0007,rgb('#c9d0bc') if self.cod else rgb('#819b9c'),.0016)

    def scale_shingles(self):
        # У рыб чешуйки утоплены передней частью. У свободного заднего края есть настоящий рельеф.
        start = len(self.faces)
        rows, columns = (18, 38) if self.cod else (15, 33)
        for side in (-1, 1):
            for row in range(rows):
                for col in range(columns):
                    x0 = -.278 + .586 * (col + .5 * (row % 2)) / columns
                    band = -.86 + 1.72 * (row + .5) / rows
                    origin = len(self.v)
                    profile = ((.54,0.),(0.,0.),(.26,-.86),(.74,-.81),
                               (1.,0.),(.74,.81),(.26,.86))
                    for t, u in profile:
                        x = x0 + (t - .48) * .72 / columns
                        _, cy, ry, _ = self.section(x)
                        flank_height = band + u * .73 / rows
                        y = cy + ry * flank_height
                        relief = (.0003 + .0012 * t) * (1 - .44 * u*u)
                        z = side * (self.surface(x, y) + relief)
                        theta = math.acos(flank_height) / TAU
                        if side < 0: theta = 1 - theta
                        color = mix(self.flank, self.pale, smooth(-.05,.9,-flank_height))
                        color = mix(color, self.back, smooth(.22,.88,flank_height))
                        self.vertex((x,y,z), color, (.01+.77*(x+.56)/1.164,.01+.98*theta), 2 if self.cod else 1)
                    for edge in range(6):
                        face = (origin, origin+1+edge, origin+1+(edge+1)%6)
                        self.faces.append(face if side == 1 else face[::-1])
        self.record('overlapping_scale_free_edges', start)

    def object(self,lod):
        mesh=bpy.data.meshes.new(self.name+'_lod'+str(lod))
        mesh.from_pydata([(x,-z,y) for x,y,z in self.v],[],self.faces)
        mesh.update()
        attr=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
        for i,c in enumerate(self.colors):attr.data[i].color=c
        mark=mesh.attributes.new('_scaleMask',type='FLOAT',domain='POINT')
        for i,v in enumerate(self.mask):mark.data[i].value=v
        uv=mesh.uv_layers.new(name='UVMap')
        for poly in mesh.polygons:
            poly.use_smooth=True
            for loop in poly.loop_indices:uv.data[loop].uv=self.uv[mesh.loops[loop].vertex_index]
        obj=bpy.data.objects.new(self.name+'_LOD'+str(lod),mesh)
        scene.collection.objects.link(obj)
        obj['inputSHA']='90691c71072fa127a73951dcfec036729e661fa0'
        obj['head_axis']='-X'
        obj['tail_deformation']='position.x: existing fishMaterial wave, no skin or morph'
        obj['scaleMask']='1=herring body,2=cod body,0=eyes/fins/operculum/lips'
        return obj


def textures(name,cod):
    n=512
    yy,xx=np.mgrid[0:n,0:n]
    u,v=xx/n,yy/n
    bx=u/.8*48
    by=v*34
    cellx=(bx+.5*(np.floor(by)%2))%1-.5
    celly=by%1-.5
    dist=np.sqrt((cellx+.27)**2+(celly*1.24)**2)
    scale=np.exp(-((dist-.53)/.035)**2)
    noise=np.sin(xx*1.731+np.sin(yy*.313))*np.sin(yy*1.113+xx*.117)
    body=u<.8
    height=np.where(body,.16*scale+.025*noise,0)
    gy,gx=np.gradient(height)
    normal=np.stack([-gx,-gy,np.ones_like(gx)],axis=-1)
    normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    normal=(normal+1)/2
    rough=np.where(body,(.58 if cod else .36)+.055*scale+.015*noise,.46)
    eye=(u>.8)&(v<.25)
    rough=np.where(eye,.17,rough)
    metal=np.where(body,.035 if cod else .19,.015)
    value=np.where(body,.98-.085*scale+.012*noise,1)
    maps={'basecolor':np.stack([value,value,value,np.ones_like(u)],axis=-1),'normal':np.concatenate([normal,np.ones((*normal.shape[:2],1))],axis=-1),'orm':np.stack([np.ones_like(u),rough,metal,np.ones_like(u)],axis=-1)}
    images={}
    for key,pixels in maps.items():
        image=bpy.data.images.new(name+'_'+key,width=n,height=n,alpha=True)
        image.colorspace_settings.name='sRGB' if key=='basecolor' else 'Non-Color'
        image.pixels.foreach_set(pixels.astype(np.float32).reshape(-1))
        image.filepath_raw=str(out/(name+'-'+key+'.png'))
        image.file_format='PNG'
        image.save()
        images[key]=image
    mat=bpy.data.materials.new(name+'_single_PBR_atlas')
    mat.use_nodes=True
    mat.use_backface_culling=False
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    bsdf=nodes.get('Principled BSDF')
    col=nodes.new('ShaderNodeVertexColor');col.layer_name='Color'
    base=nodes.new('ShaderNodeTexImage');base.image=images['basecolor']
    multiply=nodes.new('ShaderNodeMixRGB');multiply.blend_type='MULTIPLY';multiply.inputs[0].default_value=1
    links.new(col.outputs['Color'],multiply.inputs[1]);links.new(base.outputs['Color'],multiply.inputs[2]);links.new(multiply.outputs[0],bsdf.inputs['Base Color'])
    orm=nodes.new('ShaderNodeTexImage');orm.image=images['orm'];split=nodes.new('ShaderNodeSeparateColor');links.new(orm.outputs['Color'],split.inputs[0]);links.new(split.outputs['Green'],bsdf.inputs['Roughness']);links.new(split.outputs['Blue'],bsdf.inputs['Metallic'])
    tex=nodes.new('ShaderNodeTexImage');tex.image=images['normal'];normalnode=nodes.new('ShaderNodeNormalMap');normalnode.inputs['Strength'].default_value=.65;links.new(tex.outputs['Color'],normalnode.inputs['Color']);links.new(normalnode.outputs[0],bsdf.inputs['Normal'])
    bsdf.inputs['IOR'].default_value=1.38
    return mat,images


def baseline_materials(obj):
    # Импортёр Blender восстанавливает исходные vertex color и alpha из GLB.
    for mat in obj.data.materials:
        if mat and mat.use_nodes:
            bsdf=mat.node_tree.nodes.get('Principled BSDF')
            if bsdf:bsdf.inputs['Metallic'].default_value=0


def export(obj,path):
    bpy.ops.object.select_all(action='DESELECT')
    obj.hide_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,export_attributes=True,export_vertex_color='NAME',export_vertex_color_name='Color',export_all_vertex_colors=False,export_extras=True,export_texcoords=True,export_normals=True,export_tangents=obj.name.endswith('LOD0'),export_materials='EXPORT',export_animations=False)
    obj.select_set(False)


def look_at(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


def studio():
    for name,loc,power,size in [('Большой белый софтбокс',(-1.7,-2,2.6),150,3),('Заполняющий софтбокс',(1.5,-1.2,.5),60,2),('Контурный софтбокс',(0,1,1.4),100,2)]:
        light=bpy.data.lights.new(name,'AREA');light.energy=power;light.shape='DISK';light.size=size
        obj=bpy.data.objects.new(name,light);scene.collection.objects.link(obj);obj.location=loc;look_at(obj,(0,0,0))
    camera=bpy.data.objects.new('Нейтральная ортографическая камера',bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(camera);scene.camera=camera;camera.data.type='ORTHO';camera.data.clip_start=.01;camera.data.clip_end=30
    return camera


manifest={'inputSHA':'90691c71072fa127a73951dcfec036729e661fa0','blender':bpy.app.version_string,'seed':2049,'randomSelections':False,'render':{'engine':'CYCLES','device':'CPU','samples':64,'threads':4,'viewTransform':'Standard','denoise':False,'resolution':[900,600]},'assets':[]}
models={}
packed_maps={}
for name in ['silver-fish','polar-cod']:
    source=json.loads((root/'inputs'/(name+'-lod1.json')).read_text())
    high=Fish(name,source)
    high.body();high.fins();high.eyes();high.operculum();high.detail();high.jaw_anatomy();high.scale_shingles()
    points=np.array(high.v)
    lo,hi=points.min(axis=0),points.max(axis=0)
    targetlo,targethi=np.array(source['bounds']['min']),np.array(source['bounds']['max'])
    high.v=[tuple(p) for p in ((points-lo)/(hi-lo)*(targethi-targetlo)+targetlo)]
    low=bpy.data.objects[:]
    comparison = args.compare_from/(name+'-lod0.glb') if args.compare_from else root/'inputs'/(name+'-before.glb')
    bpy.ops.import_scene.gltf(filepath=str(comparison))
    old=next(o for o in bpy.data.objects if o not in low and o.type=='MESH')
    old.name=name+'_BEFORE'
    if args.compare_from is None:
        baseline_materials(old)
    mat,packed_maps[name]=textures(name,high.cod)
    models[name]={}
    for lod in [0,1,2]:
        if lod==0:
            builder=high
        else:
            data=json.loads((root/'inputs'/(name+'-lod'+str(lod)+'.json')).read_text())
            builder=Fish(name,source,archive=True)
            builder.v=list(zip(data['position'][::3],data['position'][1::3],data['position'][2::3]))
            builder.faces=list(zip(data['index'][::3],data['index'][1::3],data['index'][2::3]))
            builder.colors=list(zip(data['color'][::4],data['color'][1::4],data['color'][2::4],data['color'][3::4]))
            builder.mask=data['scaleMask']
            builder.uv=[(.01+.77*(x+.56)/1.164,.01+.98*((math.atan2(z,y-builder.section(x)[1])/TAU)%1)) if m else (.93,.6) for (x,y,z),m in zip(builder.v,builder.mask)]
        obj=builder.object(lod)
        if lod==0:
            obj.data.materials.append(mat)
        else:
            cheap=bpy.data.materials.new(name+'_LOD'+str(lod)+'_vertex_PBR')
            cheap.use_nodes=True
            cheap.use_backface_culling=False
            bsdf=cheap.node_tree.nodes.get('Principled BSDF')
            bsdf.inputs['Metallic'].default_value=.03 if high.cod else .19
            bsdf.inputs['Roughness'].default_value=.63 if high.cod else .37
            col=cheap.node_tree.nodes.new('ShaderNodeVertexColor');col.layer_name='Color'
            cheap.node_tree.links.new(col.outputs['Color'],bsdf.inputs['Base Color'])
            obj.data.materials.append(cheap)
        export(obj,out/(name+'-lod'+str(lod)+'.glb'))
        tris=len(obj.data.polygons)
        limit=(29000,35000) if high.cod else (23500,28000)
        if lod==0: assert limit[0]<=tris<=limit[1], (name,tris,limit)
        if lod==1:assert tris<=(3000 if high.cod else 2000)
        if lod==2:assert tris<=(600 if high.cod else 400)
        bounds=np.array(builder.v)
        manifest['assets'].append({'id':name,'lod':lod,'triangles':tris,'vertices':len(builder.v),'parts':builder.parts,'materials':1,'primitives':1,'bounds':{'min':bounds.min(axis=0).tolist(),'max':bounds.max(axis=0).tolist()},'origin':[0,0,0],'scale':[1,1,1],'headAxis':'-X','customAttributes':{'_scaleMask':'FLOAT/POINT'},'glb':name+'-lod'+str(lod)+'.glb'})
        models[name][lod]=obj
        obj.hide_render=True
    models[name]['before']=old
    old.hide_render=True
(out/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))
camera=studio()
settings=[]
if args.render:
    for name,objects in models.items():
        for view,position,target,scale in [('side',(0,-3,.045),(0,0,.045),1.39),('three-quarter',(-1.8,-2.8,.68),(0,0,.035),1.39),('head',(-.45,-2,.10),(-.39,0,.02),.46)]:
            camera.location=position;look_at(camera,target);camera.data.ortho_scale=scale
            settings.append({'species':name,'view':view,'position':position,'target':target,'orthographicScale':scale})
            for state,key in [('before','before'),('after',0)]:
                obj=objects[key];obj.hide_render=False
                scene.render.filepath=str(evidence/(name+'-'+view+'-'+state+'.png'))
                bpy.ops.render.render(write_still=True)
                obj.hide_render=True
(evidence/'studio-settings.json').write_text(json.dumps(settings,indent=2))
# Восстановленный Blender исходник содержит все LOD и неизменённую базу для сравнения.
for objects in models.values():objects[0].hide_render=False
for name in ['silver-fish','polar-cod']:
    for key,image in packed_maps[name].items():
        image.filepath=str(out/(name+'-'+key+'.png'))
        image.source='FILE';image.reload();image.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(evidence/'pelagic-fish.blend'),compress=True)
print('ARTYX_FISH_COMPLETE',json.dumps(manifest['assets'],ensure_ascii=False))
