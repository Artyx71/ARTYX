"""Готовит браузерные PBR-карты из неизменённых JPG Poly Haven."""
from pathlib import Path
import sys
from PIL import Image

source = Path(__file__).resolve().parent / 'cc0'
target = Path(sys.argv[1])
target.mkdir(exist_ok=True, parents=True)

def tone(rgb, slug):
    r, g, b = rgb
    l = .25*r + .58*g + .17*b
    if slug == 'green_metal_rust':
        # Старая эмаль холодная, потёки и голый металл сохраняют цвет скана.
        paint = min(1,max(0,(g-r+8)/18))*min(1,max(0,(g-b+4)/16))
        steel = (l*.85+15,l*1.05+17,l*1.08+20)
        result = tuple(v*1.04*(1-paint) + x*paint for v,x in zip(rgb,steel))
    elif slug == 'metal_plate_02':
        result = (.78*r+.22*l+4,.81*g+.19*l+8,.85*b+.15*l+10)
    else:
        result = (.69*r+.31*l+2,.69*g+.31*l+5,.64*b+.36*l+6)
    return tuple(round(min(255,max(0,v))) for v in result)

for slug in ('green_metal_rust','metal_plate','metal_plate_02'):
    diffuse=Image.open(source/(slug+'_diff_1k.jpg')).convert('RGB')
    diffuse.putdata([tone(color,slug) for color in diffuse.getdata()])
    diffuse.save(target/(slug+'-color.jpg'),quality=89,optimize=True)
    normal=Image.open(source/(slug+'_nor_gl_1k.jpg')).convert('RGB')
    normal.save(target/(slug+'-normal.jpg'),quality=86,optimize=True)
    packed=Image.open(source/(slug+'_arm_1k.jpg')).convert('RGB')
    ao,rough,metal=packed.split()
    # Вода и налёт ослабляют металлический отклик, особенно в углублениях настила.
    rough=rough.point(lambda v:44+.83*v)
    metal=metal.point(lambda v:10+.48*v)
    Image.merge('RGB',(ao,rough,metal)).save(target/(slug+'-orm.jpg'),quality=85,optimize=True)
