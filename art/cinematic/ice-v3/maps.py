"""Готовит неповторяющиеся карты плотного льда, кромки и пузырьков."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=Path("review/CR-03/ice-v3"))
root = parser.parse_args().output
textures = root / "textures"
textures.mkdir(exist_ok=True, parents=True)
rng = np.random.default_rng(9362)
size = 1024
v, u = np.meshgrid(np.linspace(0, 1, size), np.arange(size)/size, indexing="ij")


def spots(columns, rows):
    grid = rng.normal(size=(rows, columns))
    grid = np.concatenate([grid, grid[:, :1]], axis=1)
    return map_coordinates(grid, [v*(rows-1), u*columns], order=3, mode="nearest")


def ramp(low, high, x):
    t = np.clip((x-low)/(high-low), 0, 1)
    return t*t*(3-2*t)


scan = np.load(root / "shape.npz")["borebreen"]
edge = 1 - np.abs(2*u - 1)**5
observation = map_coordinates(scan, [(.11+.78*v)*(scan.shape[0]-1), (.03+.92*u)*(scan.shape[1]-1)], order=1)
mottling = spots(9, 7)*.76 + spots(25, 26)*.19 + .36*observation*edge
density = ramp(-.75, .95, mottling)
crystal = spots(75, 76)*.39 + spots(172, 183)*.19
air = ramp(.34, .94, crystal + .45*density) * ramp(.18, .85, mottling + .39)
frost = ramp(.80, .99, v + .037*mottling) * (.78+.22*density)
fracture = np.zeros_like(u)
for cx, cy, width, taper, angle in [(.20,.69,.078,.012,.17),(.55,.44,.165,.029,-.31),(.76,.31,.085,.018,.27)]:
    side = (u-cx)/width
    altitude = (v-cy-angle*(u-cx) - .007*mottling) / taper
    fracture += np.exp(-altitude**2) * np.maximum(0, 1-side**2)**1.7
cloud = np.clip(.49*density + .20*air + .17*fracture + .57*frost, 0, 1)
blue = np.array([.205, .401, .485])
snow = np.array([.765, .819, .83])
base = blue + (snow-blue)*cloud[:, :, None]
base += (.025*crystal*edge)[:, :, None]
roughness = np.clip(.245 + .31*cloud + .075*air + .05*spots(47, 42), .18, .67)

height = .0037 * spots(33, 30) + .0029*crystal*edge + .0055*fracture + .0011*observation*edge
height = gaussian_filter(height, (.9, 1.05), mode=("nearest", "wrap"))
vertical, horizontal = np.gradient(height)
normal = np.stack((-horizontal*97, -vertical*112, np.ones_like(u)), axis=-1)
normal /= np.linalg.norm(normal, axis=-1, keepdims=True)


def save(name, data):
    pixels = np.rint(np.clip(np.flip(data, axis=0), 0, 1)*255).astype(np.uint8)
    Image.fromarray(pixels).save(textures / name, optimize=True)


save("basecolor.png", base)
save("roughness.png", roughness)
save("normal.png", normal*.5+.5)
