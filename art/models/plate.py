"""Генерирует бесшовную окрашенную сталь с очагами коррозии."""
import random
from pathlib import Path
from PIL import Image, ImageDraw
from math import floor

size = 512
rng = random.Random(71)

def field(resolution):
    grid = [rng.uniform(-1, 1) for _ in range(resolution**2)]
    def sample(x, y):
        x, y = x*resolution/size, y*resolution/size
        a, b = floor(x), floor(y)
        fx, fy = x-a, y-b
        fx, fy = fx*fx*(3-2*fx), fy*fy*(3-2*fy)
        def at(i,j):
            return grid[i%resolution + j%resolution * resolution]
        return ((1-fx)*at(a,b)+fx*at(a+1,b))*(1-fy)+((1-fx)*at(a,b+1)+fx*at(a+1,b+1))*fy
    return sample

scales = [field(res) for res in (5,11,37,96)]
img = Image.new("RGB",(size,size))
relief = Image.new("L",(size,size))
for y in range(size):
    for x in range(size):
        a,b,c,d = (s(x,y) for s in scales)
        grain = rng.gauss(0,1)
        mix = a*.54+b*.29+c*.19+d*.12+grain*.035
        run = scales[2](x,y*.18)
        value = 1+a*.24 + b*.13 + c*.12 + d*.09 + grain*.07 + max(0,run)*.17
        color = (81,99,100)
        if mix>.31:
            color = (107,73,48) if mix>.36 else (63,54,43)
            value += d*.24+grain*.12
        img.putpixel((x,y),tuple(max(0,min(255,round(v*value))) for v in color))
        relief.putpixel((x,y), min(255,max(0,round(144+grain*9+c*22+d*14-40*(mix>.31)))))
draw=ImageDraw.Draw(img)
for _ in range(95):
    x,y=rng.randrange(size),rng.randrange(size)
    draw.line([(x,y),(x+rng.randrange(-7,8),y+rng.randrange(1,16))],fill=(70,74,67),width=1)
img.save(Path(__file__).with_name('steel.jpg'),quality=87)
normal = Image.new("RGB", (size, size))
for y in range(size):
    for x in range(size):
        dx = (relief.getpixel(((x+1)%size,y))-relief.getpixel(((x-1)%size,y)))/160
        dy = (relief.getpixel((x,(y+1)%size))-relief.getpixel((x,(y-1)%size)))/160
        length = (dx*dx+dy*dy+1)**.5
        normal.putpixel((x,y),tuple(round(127.5*(v/length+1)) for v in (-dx,dy,1)))
normal.save(Path(__file__).with_name('normal.jpg'),quality=77)

# Изобаты нарисованы поверх сетки промеров, все точки заданы процедурно.
from math import sin, cos, pi
chart=Image.new('RGB',(384,480),(159,157,133))
dc=ImageDraw.Draw(chart)
for i in range(0,400,36):dc.line([(i,0),(i,480)],fill=(143,144,125))
for i in range(0,490,36):dc.line([(0,i),(384,i)],fill=(143,144,125))
lines=[]
for k in range(15):
    pts=[]
    for y in range(-4,490,3):
        x=23+21*k + 31*sin(y*.012+k*.04) + 24*sin(.035*y+k*.24) + 7*cos(.11*y+k*.09)+6*sin(y*.28+k*.25)
        pts.append((x,y))
    lines.append(pts)
    dc.line(pts,fill=(95,109,100),width=1+(k%4==0))
dc.polygon([(-10,-10)]+lines[0]+[(-10,490)],fill=(130,129,101),outline=(81,87,74))
for i in range(13):
    for j in range(12):
        x,y=65+i*25+rng.randrange(-8,9),24+j*39+rng.randrange(-6,6)
        dc.text((x,y),str(30+i*12+rng.randint(0,8)),fill=(99,108,96),font_size=7)
dc.rectangle((8,8,375,472),outline=(95,95,79))
chart.save(Path(__file__).with_name('chart.jpg'),quality=85)
