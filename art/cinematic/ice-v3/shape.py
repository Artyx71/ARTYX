"""Собирает ледовый массив по замкнутым сечениям, сканам и локальным карнизам."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

parser = argparse.ArgumentParser()
parser.add_argument("--borebreen", type=Path, default=Path("review/CR-03/sourcing/environment/borebreen/front.obj"))
parser.add_argument("--carlson-grid", type=Path, default=Path("review/CR-01/asset-pivot/iceberg/scan-top.npz"))
parser.add_argument("--output", type=Path, default=Path("review/CR-03/ice-v3"))
args = parser.parse_args()
args.output.mkdir(exist_ok=True, parents=True)

# Центральная полоса фронта Borebreen исключает грубые полигоны долины.
source = np.array(
    [line.split()[1:4] for line in args.borebreen.open() if line.startswith("v ")],
    dtype=np.float32,
)
sample_along = np.linspace(-200, 2370, 460)
sample_across = np.linspace(-150, 174, 246)
center_x = np.interp(
    sample_along, [-200, 0, 450, 950, 1350, 1800, 2100, 2370],
    [-950, -700, -320, -120, 90, 245, 470, 510],
)
xy = np.stack(np.broadcast_arrays(center_x[None, :] + sample_across[:, None], sample_along[None, :]), axis=-1)
dist, nearest = cKDTree(source[:, :2]).query(xy.reshape(-1, 2), k=3)
weights = 1 / (1 + dist)**2
measured = ((source[nearest, 2] * weights).sum(-1) / weights.sum(-1)).reshape(xy.shape[:2])
local = gaussian_filter(measured, (.72, .91))
measured_relief = local - gaussian_filter(local, (10, 16))
measured_limit = np.percentile(np.abs(measured_relief), 92)
measured_relief = np.tanh(measured_relief / measured_limit)


def ramp(low, high, x):
    t = np.clip((x - low) / (high - low), 0.0, 1.0)
    return t*t*(3 - 2*t)


def periodic_delta(angle, center):
    return (angle - center + np.pi) % (2*np.pi) - np.pi


count = 448
theta = np.arange(count) * (2*np.pi / count)
dx, dz = np.cos(theta), np.sin(theta)
angle = theta[np.newaxis, :]
carlson = np.load(args.carlson_grid)
old_planes = [
    (1, .10, 19.1), (.76, .65, 19), (.03, 1, 10.9), (-.74, .67, 17.8),
    (-1, -.07, 17.4), (-.65, -.76, 17.4), (.10, -1, 10.8), (.87, -.51, 20),
]


def ridge_noise(x, z):
    return (
        .48 * np.sin(.31*x + .10*z) * np.cos(.08*x + .30*z)
        + .29 * np.sin(.55*x + .51*z)
        + .16 * np.cos(.93*x - .53*z)
    )


def crown_height(x, z):
    ij = [(x-carlson["origin"][0])/carlson["step"], (z-carlson["origin"][1])/carlson["step"]]
    observed = map_coordinates(carlson["height"], ij, order=1, mode="nearest")
    authored = 8.7 + .17*x - .10*z + 2.1*ridge_noise(x, z)
    authored += 3.5*np.exp(-((x+9)/5.5)**2 - ((z-3)/4)**2)
    authored -= 3.2*np.exp(-((x-3)/5)**2 - ((z+1)/5)**2)
    return .82*observed+.18*authored


def coat_radius(y):
    # Сечение ватерлинии и выше сохраняет опорные плоскости V2.
    neck = 1.9*np.exp(-((y+.8)/2)**2)
    radius = np.full(np.shape(y + dx), np.inf, dtype=np.float64)
    for nx, nz, extent in old_planes:
        direction = nx*dx + nz*dz
        hitting = np.where(direction > 1e-6, direction, 1)
        distance = extent - neck - (.022*nx-.016*nz)*y
        radius = np.minimum(radius, np.where(direction > 1e-6, distance/hitting, np.inf))
    return radius


def drift_radius(y):
    # Глубокий ледовый объём имеет более широкие плечи и разные наклоны сторон.
    taper = np.interp(y, [-40.2, -38.8, -36, -30, -23, -13, -6, -.2], [.37, .49, .63, .76, .94, 1.01, 1, .88])
    exponent = 2.75
    radii = ((np.abs(dx)/18.0)**exponent + (np.abs(dz)/9.3)**exponent)**(-1/exponent)
    radius = radii * taper
    radius *= 1 + .041 * np.sin(angle * 3 + y*.095) + .037 * np.cos(angle * 2 + y*.13)
    radius += .85*np.sin(angle + .091*y)*ramp(-2, -12, y)

    # Карнизы ограничены по длине и высоте. Нижние кромки клина сходятся
    # с основной массой постепенно, а выветренные грани чередуются со свежими.
    ledges = [
        (.66, -5.4, .42, 3.2, .32, 2.50, -5.5),
        (1.38, -9.7, .66, 5.9, .91, 2.95, 8.8),
        (2.02, -16.3, .34, 4.9, 1.08, 2.65, -13.2),
        (1.57, -24.1, .49, 3.8, .64, 1.56, 6.5),
        (.37, -18.8, .22, 7.4, .64, 1.31, -8.8),
        (.93, -30.9, .29, 3.4, .51, 1.84, -11.2),
        (2.48, -7.4, .45, 8.0, .95, 1.97, 5.1),
        (3.48, -15.8, .57, 3.1, .94, 1.65, 11.5),
        (4.21, -23.9, .39, 5.4, .61, 1.59, -11.4),
        (4.96, -11.8, .67, 4.6, .60, 2.17, 7.1),
        (5.74, -7.3, .44, 5.2, .40, 1.48, -10.5),
    ]
    for direction, depth, width, thickness, edge, shift, incline in ledges:
        offset = periodic_delta(angle, direction) / width
        footprint = np.maximum(0, 1 - np.abs(offset)**1.53)**1.12
        relative = y - depth - incline * width * offset - .72 * offset**2
        flank = thickness * (.45 + .55 * footprint)
        folded = ramp(-flank, -edge, relative) * (1 - ramp(edge*.23, .9*edge, relative))
        radius += shift * footprint * folded

    for direction, depth, width, span, advance, skew in [
        (1.06, -16.4, .32, 9.3, 2.8, .20),
        (1.72, -32.2, .57, 6.6, 1.75, -.12),
        (2.56, -20.8, .25, 8.4, 1.35, .14),
        (.48, -12.7, .17, 6.2, 1.17, -.04),
        (5.40, -18.3, .40, 9.7, 1.55, .05),
        (3.02, -28.5, .47, 7.8, 1.05, -.10),
    ]:
        extent = (y-depth) / span
        travel = periodic_delta(angle, direction + skew*extent)
        carve = np.exp(-((travel/width)**2+extent**2)*1.44)
        radius -= advance * carve

    # Два независимых поля кривизны берутся из разных частей измеренного фронта.
    for center, width, shift, reach, strength in [
        (1.39, 1.22, .06, .47, 1.86), (3.55, 1.35, .41, .39, 1.17), (5.46, 1.30, .54, .41, 1.52),
    ]:
        phase = periodic_delta(angle, center) / width
        altitude = (y + 38.0) / 39.0
        u = (shift + (phase + 1)*reach*.50 + .06*altitude) * (measured_relief.shape[1]-1)
        v = (.14 + .70*altitude + .10*phase) * (measured_relief.shape[0]-1)
        scan = map_coordinates(measured_relief, np.broadcast_arrays(v, u), order=1, mode="nearest")
        support = np.maximum(0, 1 - np.abs(phase)**2)
        radius += strength*scan*support*ramp(-.6, -8.0, y)*ramp(-40.0, -34.0, y)

    # В районе ватерлинии сечения плавно переходят к надводной части.
    return radius * ramp(-.2, -5.1, y) + coat_radius(y) * ramp(-5.1, -.2, y)


# Нижние кольца уплотняются возле карнизов и края ватерлинии.
depths = np.concatenate([np.linspace(-39.9, -20, 84, endpoint=False), np.linspace(-20, -.2, 101)])
depth = depths[:, None]
r = drift_radius(depth)
# Ограничение мягко сжимает редкие выступы за гранью действующего габарита.
outer = np.minimum(
    np.where(dx < -1e-4, -18.28/np.minimum(dx, -1e-4), np.where(dx > 1e-4, 20.1/np.maximum(dx,1e-4), np.inf)),
    np.where(dz < -1e-4, -12.70/np.minimum(dz, -1e-4), np.where(dz > 1e-4, 11.62/np.maximum(dz,1e-4), np.inf)),
)
r = r - np.logaddexp(0, (r - outer)/.23)*.23
sway = ramp(-.2, -31, depth)
x = r*dx + .69*sway
z = r*dz - .48*sway
below = np.stack([x, np.broadcast_to(depth, x.shape), z], axis=-1)

t = np.linspace(0, 1, 29)[1:, None]
y_edge = crown_height(coat_radius(8)*dx, coat_radius(8)*dz)
y = -.2 + t*(y_edge + .2)
radius = coat_radius(y)
y_edge = crown_height(radius[-1]*dx, radius[-1]*dz)
y = -.2 + t*(y_edge + .2)
radius = coat_radius(y)
above = np.stack([radius*dx, y, radius*dz], axis=-1)

crown_t = np.linspace(1, .031, 43)[1:, None]
top_x = above[-1, :, 0] * crown_t
top_z = above[-1, :, 2] * crown_t
roof = np.stack([top_x, crown_height(top_x, top_z), top_z], axis=-1)
roof[:3, :, 1] = above[-1, :, 1] + (roof[:3, :, 1] - above[-1, :, 1]) * np.array([.45, .76, .94])[:, None]

toe_t = np.linspace(.08, 1, 11)[:-1, None]
toe_x = below[0, :, 0] * toe_t + .69 * (1-toe_t)
toe_z = below[0, :, 2] * toe_t - .48 * (1-toe_t)
toe_y = np.broadcast_to(-40.15 + (.25-.10*np.cos(angle-.7))*toe_t, toe_x.shape)
bottom = np.stack([toe_x, toe_y, toe_z], axis=-1)

rings = np.concatenate([bottom, below, above, roof]).reshape(-1, 3)
vertices = np.concatenate([rings, [[.69, -40.16, -.48], [0, crown_height(np.array([0]), np.array([0]))[0], 0]]])
row = np.arange(len(rings)//count - 1)[:, None]*count + np.arange(count)[None, :]
adjacent = row - row % count + ((row+1)%count)
inner = np.stack([row, row + count, adjacent + count], axis=-1)
outer = np.stack([row, adjacent + count, adjacent], axis=-1)
fan = np.arange(count)
cap_bottom = np.stack([np.full(count, len(rings)), fan, (fan+1)%count], axis=-1)
cap_top = np.stack([np.full(count, len(rings)+1), len(rings)-count + (fan+1)%count, len(rings)-count+fan], axis=-1)
faces = np.concatenate([inner.reshape(-1,3),outer.reshape(-1,3),cap_bottom,cap_top])
np.savez_compressed(args.output / "shape.npz", vertices=vertices.astype("f"), faces=faces.astype("i"), borebreen=measured_relief.astype("f"))
metadata = {
    "method": "Замкнутые непериодические сечения с локальными конечными пластами и областями эрозии",
    "borebreen": {"sha256": hashlib.sha256(args.borebreen.read_bytes()).hexdigest(), "measuredSourceXYZ": [list(source.min(0)), list(source.max(0))]},
    "carlsonGridSHA256": hashlib.sha256(args.carlson_grid.read_bytes()).hexdigest(),
    "vertices": len(vertices), "triangles":len(faces), "bounds": [vertices.min(0).tolist(), vertices.max(0).tolist()],
    "angularSamples": count, "rings": len(rings)//count,
}
(args.output / "shape-report.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2, default=float)+"\n")
print(json.dumps(metadata, ensure_ascii=False, default=float))
