"""Нормализует измеренные очертания MOSAiC для источника форм дрейфующего льда."""
import argparse
import json
from pathlib import Path
from struct import unpack_from

import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, default=Path("review/CR-03/sourcing/environment/mosaic/Floe_contour.shp"))
opts = parser.parse_args()
raw = opts.source.read_bytes()
at = 100
contours = []
while at < len(raw):
    _, words = unpack_from(">ii", raw, at)
    body = at + 8
    shape_type, = unpack_from("<i", raw, body)
    if shape_type != 15:
        raise ValueError(f"Для кольца PolygonZ получен тип {shape_type}")
    parts, points = unpack_from("<ii", raw, body + 36)
    starts = list(unpack_from(f"<{parts}i", raw, body + 44)) + [points]
    vertices = np.frombuffer(raw, dtype="<f8", count=2*points, offset=body+44+4*parts).reshape(-1, 2)
    contours.append(max((vertices[a:b-1].copy() for a, b in zip(starts, starts[1:])), key=len))
    at = body+2*words


def normalize(contour, n, offset):
    closed = np.vstack([contour, contour[0]])
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))])
    distances = ((np.arange(n)+offset)/n) * length[-1]
    sampled = np.stack([np.interp(distances, length, closed[:, axis]) for axis in [0,1]], axis=1)
    centered = sampled - sampled.mean(0)
    _, basis = np.linalg.eigh(centered.T@centered)
    coords = centered@basis[:, ::-1]
    if np.max(coords[:, 0]) < -np.min(coords[:, 0]):
        coords[:, 0] *= -1
    x, y = coords.T
    area = np.dot(x, np.roll(y, -1))-np.dot(y, np.roll(x, -1))
    if area < 0:
        coords = coords[::-1]
    coords[:, 1] *= max(1, .44 * np.ptp(coords[:, 0])/np.ptp(coords[:, 1]))
    return np.round(coords/np.max(np.linalg.norm(coords, axis=1)), 3)


result = [normalize(contours[i], n, off).tolist() for i, n, off in [
    (0, 24, .1), (2, 24, .4), (3, 24, .5), (4, 24, .2),
]]
print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
