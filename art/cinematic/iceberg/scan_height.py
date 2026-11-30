"""Выделяет надводный рельеф фотограмметрии с одинаковым масштабом по всем осям."""

from pathlib import Path
import json
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter

OUT = Path("review/CR-01/asset-pivot/iceberg")
path = OUT / "source/carlson-20180821T1709.obj"
points = []
for line in path.open():
    if line.startswith("v "):
        points.append([float(v) for v in line.split()[1:4]])
a = np.array(points, dtype=np.float32)
center = (a.min(0) + a.max(0)) * 0.5
scale = 0.52
x = (a[:, 1] - center[1]) * scale
z = -(a[:, 0] - center[0]) * scale
y = (a[:, 2] - a[:, 2].min()) * scale + 1.2
# В локальной ячейке берётся верхняя видимая поверхность надводного скана.
step = 0.18
xmin, zmin = x.min(), z.min()
nx = int(np.ceil((x.max() - xmin) / step)) + 1
nz = int(np.ceil((z.max() - zmin) / step)) + 1
ix = np.minimum(nx - 1, ((x - xmin) / step).astype(int))
iz = np.minimum(nz - 1, ((z - zmin) / step).astype(int))
height = np.full((nx, nz), -np.inf, dtype=np.float32)
np.maximum.at(height, (ix, iz), y)
valid = np.isfinite(height)
coords = np.column_stack(np.where(valid))
missing = np.column_stack(np.where(~valid))
height[~valid] = height[tuple(coords[cKDTree(coords).query(missing)[1]].T)]
height = gaussian_filter(height, 0.65)
np.savez_compressed(
    OUT / "scan-top.npz", height=height, origin=np.array([xmin, zmin]), step=step
)
(OUT / "source/scan-transform.json").write_text(
    json.dumps(
        {
            "scaleUniform": scale,
            "centerOriginal": center.tolist(),
            "threeTransform": "x=.52*(OBJ.y-center.y), z=-.52*(OBJ.x-center.x), y=.52*(OBJ.z-min.z)+1.2",
            "topGrid": [nx, nz],
            "step": step,
        },
        indent=2,
    )
    + "\n"
)
