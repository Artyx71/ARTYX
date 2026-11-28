"""Рисует оригинальные шкалы, люминофор и стёкла полярной рубки."""
from math import cos, sin, pi, exp
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFilter, ImageChops

root = Path(__file__).resolve().parent
rng = Random(1982)

def noise(width, height):
    return Image.frombytes('L',(width,height),rng.randbytes(width*height))

def field(size, width, height):
    return noise(width,height).resize(size,Image.Resampling.BICUBIC)

def dials():
    atlas=Image.new('RGB',(768,256))
    for i,unit in enumerate(('bar','RPM','°C')):
        face=Image.new('RGB',(256,256),(151,151,117))
        face=Image.blend(face,Image.merge('RGB',(field(face.size,24,24),)*3),.11)
        d=ImageDraw.Draw(face)
        for n in range(61):
            angle=pi*(.80+1.4*n/60)
            c,s=cos(angle),sin(angle)
            r=83 if n%10==0 else 88 if n%5==0 else 94
            d.line((128+c*r,127+s*r,128+c*101,127+s*101),fill=(68,41,32) if n>52 else (37,46,44),width=3 if n%5==0 else 1)
            if n%10==0:
                d.text((128+c*68,127+s*68),str(n//(10 if i==0 else 1)),anchor='mm',fill=(43,46,42),font_size=16)
        d.arc((16,15,240,239),145,358,fill=(62,61,48),width=1)
        d.text((128,162),unit,anchor='mm',fill=(44,51,47),font_size=19)
        d.line((78,181,178,181),fill=(91,94,75))
        d.text((128,193),('0 – 6','× 100','−20 / 60')[i],anchor='mm',fill=(61,66,56),font_size=11)
        atlas.paste(face,(i*256,0))
    atlas.save(root/'dials.jpg',quality=92)

def phosphor():
    w,h=512,288
    img=Image.new('RGB',(w,h))
    for y in range(h):
        for x in range(w):
            u,v=(2*x/w-1),(2*y/h-1)
            falloff=max(0,1-.56*u*u-.43*v*v)
            reflection=exp(-((u+.55)*1.12+(v+.66)*2.9)**2*3)*max(0,-v)**2
            grain=rng.random()*2+2*cos(pi*y)
            img.putpixel((x,y),(int(12+31*falloff+8*reflection+grain),int(11+15*falloff+8*reflection+grain*.48),int(7+7*falloff+7*reflection)))
    img.save(root/'phosphor.jpg',quality=90)

dials()
phosphor()

def salted_glass():
    w,h=384,320
    speck=field((w,h),46,53)
    run=field((w,h),120,8)
    image=Image.new('RGBA',(w,h))
    for y in range(h):
        for x in range(w):
            u,v=x/(w-1),y/(h-1)
            edge=min(u,1-u,v,1-v)
            grit=speck.getpixel((x,y))/255
            drip=run.getpixel((x,y))/255
            crust=exp(-edge*28)*(.36+grit*.75)
            oblique=exp(-((u+v*.42-.59)/.056)**2)
            a=int(min(.78,.035+crust*.48+.045*drip+.035*oblique)*255)
            image.putpixel((x,y),(int(81+61*grit),int(122+43*grit),int(124+49*grit),a))
    draw=ImageDraw.Draw(image)
    for _ in range(26):
        x,y=rng.randrange(w),rng.randrange(h)
        draw.line((x,y,x+rng.randrange(-14,14),y+rng.randrange(3,13)),fill=(144,179,174,43))
    image.save(root/'glazing.png',optimize=True)

salted_glass()

def station_log():
    page=Image.new('RGB',(512,320),(179,168,129))
    page=Image.blend(page,Image.merge('RGB',(field(page.size,32,30),)*3),.10)
    d=ImageDraw.Draw(page)
    for start in (12,267):
        d.text((start+7,15),'STATION 07' if start==12 else 'WATER SAMPLES',fill=(51,67,60),font_size=16)
        for j in range(12):
            y=51+j*21
            d.line((start,y,start+226,y),fill=(123,132,115))
            if j>8:continue
            d.text((start+7,y-11),f'{j+4:02d}  /  {j*17%59:02d}',fill=(60,66,58),font_size=9)
            for col in range(2):
                off=start+84+70*col
                yy=y-4
                for k in range(3):
                    pts=[(off+k*14+t,yy+rng.randrange(-5,3)) for t in range(0,12,2)]
                    d.line(pts,fill=(59,72,77),width=1)
        for x in (start+72,start+145):
            d.line((x,42,x,284),fill=(126,134,116))
    d.line((255,6,255,311),fill=(86,74,54),width=3)
    d.ellipse((421,254,474,275),outline=(131,91,75),width=2)
    page.save(root/'station-log.jpg',quality=86)

station_log()

def oilskin_canvas():
    size=(256,256)
    coarse=field(size,23,26)
    texture=Image.new('RGB',size)
    for y in range(size[1]):
        for x in range(size[0]):
            warp=5 if (x+2*(y%2))%4==0 else -1
            wear=(coarse.getpixel((x,y))-128)/7+rng.uniform(-5,5)+warp
            texture.putpixel((x,y),(int(153+wear),int(117+wear*.84),int(53+wear*.54)))
    texture.save(root/'oilskin.jpg',quality=84)

oilskin_canvas()

def keyboard_atlas():
    keys=("1234567890+-← ", "QWERTYUIOP[]  ", "ASDFGHJKL: ;  ", "ZXCVBNM,./    ")
    image=Image.new('RGB',(14*48,4*48))
    pen=ImageDraw.Draw(image)
    for j,row in enumerate(keys):
        for i,char in enumerate(row):
            x,y=i*48,j*48
            wear=rng.uniform(0,12)
            for py in range(48):
                for px in range(48):
                    dip=1-min(1,((px-24)/30)**2+((py-23)/30)**2)
                    c=int(63+wear+dip*9+rng.uniform(-3,3))
                    image.putpixel((x+px,y+py),(c+6,c+3,c-2))
            pen.text((x+9,y+5),char,fill=(193,184,150),font_size=21)
    image.save(root/'keycaps.jpg',quality=91)
keyboard_atlas()
