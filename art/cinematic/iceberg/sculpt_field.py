"""Строит объёмную поверхность льда по плоскостям раскола и локальным промоинам."""

import json
from pathlib import Path
import numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates

OUT = Path("review/CR-01/asset-pivot/iceberg")
OUT.mkdir(parents=True, exist_ok=True)
step = 0.27
origin = np.array([-23.0, -43.0, -16.0], dtype=np.float32)
axes = [
    np.arange(origin[0], 25.0, step, dtype=np.float32),
    np.arange(origin[1], 20.0, step, dtype=np.float32),
    np.arange(origin[2], 17.0, step, dtype=np.float32),
]
x, y, z = np.meshgrid(*axes, indexing="ij", sparse=True)
shape = (len(axes[0]), len(axes[1]), len(axes[2]))


def noise(px, py, pz):
    return (
        0.48
        * np.sin(px * 1.17 + py * 0.73 + pz * 0.39)
        * np.cos(px * 0.31 - py * 0.83 + pz * 1.13)
        + 0.29 * np.sin(px * 2.37 - py * 1.46 + pz * 1.91)
        + 0.16 * np.cos(px * 4.13 + py * 3.31 - pz * 2.17)
    )


lattice = np.random.default_rng(604).uniform(-1.0, 1.0, (64, 64, 64)).astype(np.float32)


def meso(px, py, pz):
    coordinates = np.stack(
        np.broadcast_arrays(px + 23.71, py + 17.19, pz + 31.83), axis=0
    )
    return map_coordinates(lattice, coordinates, order=1, mode="wrap")


# Плоскости задают несимметричное сечение, которое расширяется под водяным поясом.
planes = [
    (1.0, 0.10, 19.1),
    (0.76, 0.65, 19.0),
    (0.03, 1.0, 10.9),
    (-0.74, 0.67, 17.8),
    (-1.0, -0.07, 17.4),
    (-0.65, -0.76, 17.4),
    (0.10, -1.0, 10.8),
    (0.87, -0.51, 20.0),
]
neck = 1.9 * np.exp(-(((y + 0.8) / 2.0) ** 2))
foot = np.clip((-y - 19.0) / 22.0, 0.0, 1.0)
taper = 10.5 * foot**1.42
field = np.full(shape, -100.0, dtype=np.float32)
for nx, nz, dist in planes:
    tilt = 0.022 * nx * y - 0.016 * nz * y
    ledge = (
        0.37
        * np.tanh((y + 13.2 + 3.1 * nx + 0.15 * x - 0.21 * z) / 0.42)
        * np.exp(-(((x - 7.0 * nx) / 13.0) ** 2))
    )
    ledge -= (
        0.40
        * np.tanh((y + 21.8 - 4.7 * nz - 0.21 * x + 0.13 * z) / 0.57)
        * np.exp(-(((z - 4.0 * nz) / 8.0) ** 2))
    )
    local = nx * x + nz * z - dist + neck + taper + tilt + ledge
    field = np.maximum(field, local)
# Наклонные зубчатые плечи и низкий центр выщербленного верха.
top = 8.7 + 0.17 * x - 0.10 * z + 2.1 * noise(x * 0.23, 0.0, z * 0.27)
top += 3.5 * np.exp(-(((x + 9.0) / 5.5) ** 2) - ((z - 3.0) / 4.0) ** 2)
top -= 3.2 * np.exp(-(((x - 3.0) / 5.0) ** 2) - ((z + 1.0) / 5.0) ** 2)
scan = np.load(OUT / "scan-top.npz")
sx, sz = np.meshgrid(axes[0], axes[2], indexing="ij")
coords = np.array(
    [(sx - scan["origin"][0]) / scan["step"], (sz - scan["origin"][1]) / scan["step"]]
)
scanned = map_coordinates(scan["height"], coords, order=1, mode="nearest")[:, None, :]
top = 0.18 * top + 0.82 * scanned
field = np.maximum(field, y - top)
field = np.maximum(field, -40.1 - y)
# Широкая эрозия и острые локальные трещины имеют независимые масштабы.
field += 0.24 * noise(x * 0.38, y * 0.31, z * 0.42) + 0.22 * meso(
    x * 1.35, y * 1.14, z * 1.43
)
for cx, cy, cz, rx, ry, rz in [
    (14.0, -7.5, 10.0, 10.0, 2.8, 3.7),
    (-12.5, -19.3, 10.0, 10.8, 3.1, 3.2),
    (9.0, -30.0, 7.0, 12.0, 2.1, 3.6),
]:
    # Промоина открывается наружу ломаным карнизом и наклонным дном.
    dx = x - cx
    dy = y - cy
    dz = z - cz
    turn = 0.31 * np.sin(cx * 0.7 + cy * 0.13)
    along = dx + turn * dy
    vertical = dy - 0.16 * dx
    front = dz + rz * 0.55 - 0.15 * dx
    side = rx - np.abs(along) - 0.23 * np.abs(vertical)
    roof = (
        0.45 * ry
        - vertical
        - 0.19 * along
        - 0.27 * np.abs(noise(x * 0.43, y * 0.39, z * 0.51))
    )
    roof -= 0.19 * np.maximum(0.0, along + rx * 0.38)
    floor = (
        vertical + ry * 0.25 + 0.11 * along + 0.21 * noise(x * 0.77, y * 0.61, z * 0.63)
    )
    if cx > 12.0:
        # Смещённый клин оставшегося льда сужает глубокую полость по её длине.
        floor -= 1.25 * np.exp(-(((along + 1.8) / 4.1) ** 2))
        floor -= 0.43 * np.maximum(0.0, along / rx + 0.21)
        roof -= 0.36 * np.exp(-(((along - 3.7) / 2.4) ** 2))
        roof -= 0.11 * np.maximum(0.0, np.abs(along + 1.4) - rx * 0.33)
    elif cx < 0.0:
        # Вторичная промоина мелкая, с наклонным выходом и разной толщиной крыши.
        floor -= 0.57 + 0.29 * noise(x * 0.47, y * 0.39, z * 0.51)
        front = front - 0.62 - 0.11 * along
        roof -= 0.13 * np.maximum(0.0, along + rx * 0.35)
    cavity = np.minimum(np.minimum(front, side), np.minimum(roof, floor))
    cavity += 0.14 * noise(x * 0.9, y * 0.77, z * 1.1)
    field = np.maximum(field, cavity)
for offset, slope, depth, width, cy, span in [
    (-8, 0.18, 1.2, 0.18, -8, 14),
    (6, -0.22, 1.5, 0.13, -17, 15),
    (-1, 0.42, 0.7, 0.12, 2, 8),
]:
    cut = (
        width + 0.08 * noise(x, y * 0.31, z) - np.abs(x + offset + slope * y + 0.13 * z)
    )
    gate = 1.0 - ((y - cy) / span) ** 8
    front = z - (8.7 - depth)
    field = np.maximum(field, np.minimum(np.minimum(cut, gate), front))
vertices, faces, normals, values = marching_cubes(
    field, 0.0, spacing=(step, step, step), allow_degenerate=False
)
vertices += origin
np.savez_compressed(OUT / "sculpt.npz", vertices=vertices, faces=faces, normals=normals)
report = {
    "method": "Объёмное поле пересекающихся плоскостей, асимметричных промоин и расколов",
    "grid": shape,
    "stepMetres": step,
    "vertices": len(vertices),
    "triangles": len(faces),
    "bounds": {"min": vertices.min(0).tolist(), "max": vertices.max(0).tolist()},
    "seed": 0,
    "topSource": "Carlson et al. 2020, DOI10.5281/zenodo.4309942 CC-BY-4.0, uniform scale .52",
}
(OUT / "field-report.json").write_text(
    json.dumps(report, ensure_ascii=False, indent=2) + "\n"
)
print(report)
