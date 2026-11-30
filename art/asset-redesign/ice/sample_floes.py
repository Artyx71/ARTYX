"""Извлекает внешние очертания льдин из размеченного снимка MEDEA."""

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from scipy.ndimage import binary_closing, binary_fill_holes


def outline(mask):
    mask = np.pad(binary_fill_holes(binary_closing(mask, iterations=2)), 1)
    boundary = {}
    for adjacent, start, finish in (
        ((-1, 0), (0, 0), (1, 0)),
        ((0, 1), (1, 0), (1, 1)),
        ((1, 0), (1, 1), (0, 1)),
        ((0, -1), (0, 1), (0, 0)),
    ):
        dy, dx = adjacent
        y, x = np.where(mask & ~np.roll(mask, (-dy, -dx), axis=(0, 1)))
        for xi, yi in zip(x.tolist(), y.tolist()):
            head = (xi + start[0], yi + start[1])
            tail = (xi + finish[0], yi + finish[1])
            boundary.setdefault(head, []).append(tail)

    rings = []
    while boundary:
        initial = next(iter(boundary))
        vertex = initial
        ring = []
        while vertex in boundary:
            ring.append(vertex)
            head = vertex
            vertex = boundary[head].pop()
            if not boundary[head]:
                del boundary[head]
            if vertex == initial:
                rings.append(np.array(ring + [initial], dtype=float))
                break
    return max(rings, key=len)


def normalize(ring):
    distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
    sample = (np.arange(24) + .35) * distance[-1] / 24
    sampled = np.column_stack([np.interp(sample, distance, ring[:, i]) for i in range(2)])
    centered = sampled - sampled.mean(axis=0)
    _, axes = np.linalg.eigh(centered.T @ centered)
    points = centered @ axes[:, ::-1]
    X, Y = points.T
    if np.dot(X, np.roll(Y, -1)) < np.dot(Y, np.roll(X, -1)):
        points = points[::-1]
    return np.round(points / np.linalg.norm(points, axis=1).max(), 3).tolist()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with TemporaryDirectory() as temp:
        raster = Path(temp) / "floe-labels.bin"
        result = subprocess.run(
            ["h5dump", "-d", "/Lbc", "-b", "LE", "-o", str(raster), str(args.source)],
            capture_output=True, text=True, check=True,
        )
        shape = re.search(r"DATASPACE\s+SIMPLE\s*\{\s*\(\s*(\d+),\s*(\d+)", result.stdout)
        if not shape:
            raise ValueError("Матрица контуров Lbc отсутствует или имеет неверный формат")
        labels = np.fromfile(raster, dtype="<f8").reshape(*map(int, shape.groups())).T

    identities = [2598, 2688, 5618, 11280, 3632, 7511]
    floes = []
    for identity in identities:
        yy, xx = np.where(labels == identity)
        local = labels[yy.min():yy.max() + 1, xx.min():xx.max() + 1] == identity
        floes.append(normalize(outline(np.pad(local, 3))))
    source_md5 = hashlib.file_digest(args.source.open("rb"), "md5").hexdigest()
    record = {"sourceMD5": source_md5, "labels": identities, "contours": floes}
    args.output.write_text(json.dumps(record, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
