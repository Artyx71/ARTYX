"""Покрытие сварного корпуса: полоса краски, водоросли на ватерлинии и потёки от крепежа."""
from pathlib import Path
import numpy as np
import subprocess

def paint(folder: Path):
    rng = np.random.default_rng(73108)
    width, height = 1024, 512
    x, y = np.meshgrid((np.arange(width) + .5) / width, 1 - (np.arange(height) + .5) / height)
    def field(nx, ny):
        values = rng.uniform(0, 1, (ny + 1, nx + 1))
        values[:, -1] = values[:, 0]
        tx, ty = x * nx, y * ny
        ix, iy = tx.astype(int), ty.astype(int)
        fx, fy = tx - ix, ty - iy
        fx, fy = fx*fx*(3-2*fx), fy*fy*(3-2*fy)
        return ((1-fx)*values[iy,ix]+fx*values[iy,ix+1])*(1-fy) + ((1-fx)*values[iy+1,ix]+fx*values[iy+1,ix+1])*fy
    large = field(14, 8)
    grain = field(154, 91)
    noise = rng.normal(0, .13, (height,width))
    pits = .34*large + .28*field(43,13) + .2*field(87,52) + .18*grain
    flake = pits + noise*.16
    colour = np.where((y>.37)[...,None], [161,161,140], [53,65,60]) + (large[...,None]-.45)*50 + noise[...,None]*60
    seam = np.abs(np.remainder(x*9+.5,1)-.5)
    streak = np.zeros_like(x)
    for n in range(30):
        start = rng.uniform(.41,.95)
        length = rng.uniform(.05,.38)
        center = rng.uniform() + .004*np.sin(y*17+n)
        dx = np.abs(np.remainder(x-center+.5,1)-.5)
        streak += np.exp(-(dx/rng.uniform(.0015,.008))**2)*np.clip((start-y)/.025,0,1)*np.clip(1-(start-y)/length,0,1)
    damage = flake + np.maximum(0,.13-seam)*.6 + streak*.18 + .08*np.exp(-((y-.65)/.028)**2)
    rust = np.clip((damage-.53)*10,0,1)
    oxide = np.stack([71+42*grain+35*large,44+22*grain,29+17*grain],axis=-1)
    colour = colour*(1-rust[...,None])+oxide*rust[...,None]
    algae = np.clip((.29-y+.13*(large-.5))/.12,0,1)
    colour = colour*(1-algae[...,None]*.79) + np.array([25,35,26])*algae[...,None]*.79
    barnacles = ((grain+.3*noise>.77)&(y<.34+.07*large)&(large>.35))
    colour += barnacles[...,None]*np.array([52,50,37])
    relief = (1-rust)*.26 + .34*grain + .07*noise + .5*barnacles
    dy,dx=np.gradient(relief)
    n=np.stack([-dx*1.8,dy*1.8,np.ones_like(dx)],axis=-1)
    n/=np.linalg.norm(n,axis=-1)[...,None]
    # Мокрый пояс следует осадке z=0: UV.y=(z+.9)/1.75, без изменения базовой краски.
    wet=np.clip((.535-y+.018*(large-.5))/.075,0,1)
    dry=.64+.15*rust+.065*(grain-.5)
    roughness=dry*(1-wet)+(.36+.065*grain)*wet
    rough_rgb=np.repeat((np.clip(roughness,0,1)*255)[...,None],3,axis=-1)
    for name, data in [('paint',np.clip(colour,0,255)),('paint-normal',(n*.5+.5)*255),('paint-roughness',rough_rgb)]:
        ppm=folder/(name+'.ppm')
        ppm.write_bytes(f'P6 {width} {height} 255\n'.encode()+data.astype('uint8').tobytes())
        subprocess.run(['python3','-c',"import sys;from PIL import Image;i=Image.open(sys.argv[1]);i.thumbnail((128,64)) if 'roughness' in sys.argv[2] else i.thumbnail((512,256)) if 'normal' in sys.argv[2] else None;i.save(sys.argv[2],quality=85)",str(ppm),str(folder/(name+'.jpg'))],check=True)
