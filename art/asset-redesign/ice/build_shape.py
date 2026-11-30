"""Сводит эхолотные сечения Сермилика и фотограмметрию Диксон-фьорда к ватерлинии ARTYX."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.stats import binned_statistic_2d
from scipy.spatial import cKDTree


def smoothstep(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def utc_seconds(t):
    h, m, s = t.decode().split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def sonar_profile(source, gps):
    raw = np.loadtxt(source, usecols=(0, 1, 2, 3), converters={3: utc_seconds}, encoding="bytes")
    track = np.loadtxt(gps)
    # На момент прохода работает второй GPS. Интерполируются опубликованные
    # пятиминутные записи. Поправка учитывает положение, без ориентации GPS.
    track = track[(track[:, 2] == 16) & (track[:, 9] < 1) & (track[:, 11] < 1)]
    fix_time = track[:, 3:6] @ np.array([3600, 60, 1])
    lat, lon = (np.interp(raw[:, 3], fix_time, track[:, axis]) for axis in (10, 8))
    north = (raw[:, 0] - lat) * 111320
    east = (raw[:, 1] - lon) * (111320 * np.cos(np.deg2rad(np.median(lat))))
    horizontal = np.column_stack((east, north))
    shallow = (raw[:, 2] > 7) & (raw[:, 2] < 36)
    _, axes = np.linalg.eigh(np.cov(horizontal[shallow].T))
    xy = horizontal @ np.column_stack((-axes[:, 1], axes[:, 0]))
    box = np.percentile(xy[shallow], [2, 98], axis=0)
    xy -= box.mean(axis=0)
    xy /= (box[1] - box[0]) * .5
    xy *= [17.2, 9.35]

    angle = np.mod(np.arctan2(xy[:, 1], xy[:, 0]), 2 * np.pi)
    radius = np.linalg.norm(xy, axis=1)
    depth = raw[:, 2]
    # Сечение строится по медиане, выбросы отсекаются до периодического сглаживания.
    valid = (depth > 6) & (depth < 195) & (radius < 23)
    bins = (160, 96)
    ranges = ((0, 2 * np.pi), (6, 195))
    median = binned_statistic_2d(angle[valid], depth[valid], radius[valid], statistic="median", bins=bins, range=ranges).statistic
    count = binned_statistic_2d(angle[valid], depth[valid], radius[valid], statistic="count", bins=bins, range=ranges).statistic
    weights = np.sqrt(np.clip(count / 10, 0, 1))
    support = gaussian_filter(weights, (1.7, 1.8), mode=("wrap", "nearest"))
    field = gaussian_filter(np.nan_to_num(median) * weights, (1.7, 1.8), mode=("wrap", "nearest")) / np.maximum(support, .001)
    shallow_weights = support[:, :14]
    shoulder = (field[:, :14] * shallow_weights).sum(axis=1) / np.maximum(shallow_weights.sum(axis=1), .001)
    return field, support, shoulder, len(raw)


def carlson_profile(source):
    a = np.asarray([row.split()[1:7] for row in source.open() if row.startswith("v ")], dtype=np.float32)
    center = (a[:, :3].min(axis=0) + a[:, :3].max(axis=0)) * .5
    xyz = np.column_stack((
        (a[:, 1] - center[1]) * .52,
        .52 * (a[:, 2] - a[:, 2].min()) + 1.2,
        -(a[:, 0] - center[0]) * .52,
    ))
    polar = np.mod(np.arctan2(xyz[:, 2], xyz[:, 0]), 2*np.pi)
    radius = np.hypot(xyz[:, 0], xyz[:, 2])
    near_surface = xyz[:, 1] < 9.6
    ranges = ((0, 2 * np.pi), (1.2, 10.1))
    radial = binned_statistic_2d(
        polar[near_surface], xyz[near_surface, 1], radius[near_surface],
        statistic=lambda cell: np.percentile(cell, 93), bins=(160, 57), range=ranges,
    ).statistic
    valid = np.isfinite(radial)
    support = gaussian_filter(valid.astype(float), (1.5, 1.2), mode=("wrap", "nearest"))
    field = gaussian_filter(np.nan_to_num(radial), (1.5, 1.2), mode=("wrap", "nearest")) / np.maximum(support, .001)
    return xyz, a[:, 3:6], field, support


def periodic_sample(grid, angle, vertical):
    extended = np.concatenate([grid[-3:], grid, grid[:3]], axis=0)
    columns = angle / (2 * np.pi) * grid.shape[0] + 2.5
    return map_coordinates(extended, [columns, vertical], order=1, mode="nearest")


def shape(source, sonar, gps, carlson):
    # Исходная оболочка задаёт замыкания, габарит и водолинию. Сечения меняются
    # на измеренные там, где есть достаточное покрытие эхолота и фотограмметрии.
    stage = np.load(source)["vertices"]
    rows = stage[:-2].reshape(-1, 448, 3)
    waterline_row = 194
    submerged_rows = np.arange(0, waterline_row + 1, 2)
    emerged_rows = np.arange(waterline_row + 1, len(rows), 2)
    samples = np.r_[submerged_rows, emerged_rows]
    shell = rows[samples, ::2].copy()
    x, y, z = shell.transpose(2, 0, 1)
    angle = np.broadcast_to(np.arange(shell.shape[1]) * (2 * np.pi / shell.shape[1]), x.shape)

    values, coverage, reference, hit_count = sonar_profile(sonar, gps)
    measurement = (np.clip(-y, 0, 40) * 4.62 + 9 - 6) * (values.shape[1] / 189) - .5
    r = periodic_sample(values, angle, measurement)
    spatial_support = periodic_sample(coverage, angle, measurement)
    top = periodic_sample(reference[:, None], angle, np.zeros_like(angle))
    shift = np.clip(r - top, -6.5, 3.7)
    # Эхолот не видит часть придонной кромки. Сохранённый стык скрывает области
    # без измерений, а боковые промоины и смещение массы следуют реальному льду.
    support = smoothstep(.08, .52, spatial_support) * smoothstep(2.3, 8.2, -y) * smoothstep(39.9, 25, -y)
    skeleton = gaussian_filter(np.hypot(x, z), (2.5, 4), mode=("nearest", "wrap"))
    target = skeleton + .86 * shift
    lower_delta = np.clip(target - np.hypot(x, z), -4.8, 1.55) * support
    x += np.cos(angle) * lower_delta
    z += np.sin(angle) * lower_delta

    scan_xyz, colours, measured, air_coverage = carlson_profile(carlson)
    vertical = (y - 1.2) * (measured.shape[1] / 8.9) - .5
    observed = periodic_sample(measured, angle, vertical)
    support = periodic_sample(air_coverage, angle, vertical)
    # Стык с обмеренной верхней поверхностью проходит по последнему кольцу стенки.
    crown_transition = smoothstep(222, 215, samples[:, None])
    wall_weight = smoothstep(0.7, 2.4, y) * crown_transition
    upper_delta = np.clip(observed - np.hypot(x, z), -4.5, 2.0)
    upper_delta *= wall_weight * smoothstep(.16, .81, support)
    x += np.cos(angle) * upper_delta
    z += np.sin(angle) * upper_delta

    points = shell.reshape(-1, 3)
    air = np.where(points[:, 1] > 0)[0]
    distance, nearest = cKDTree(scan_xyz).query(points[air], k=5)
    weight = 1 / (distance + .12)**2
    colour = (colours[nearest] * weight[..., None]).sum(axis=1) / weight.sum(axis=1)[:, None]
    pixels = np.full((len(points), 4), .55, dtype=np.float32)
    # Баланс белого ослабляет встроенное освещение дронового кадра.
    pixels[air, :3] = np.clip((colour - [.23, .31, .36]) * 1.55 + [.64, .68, .71], .32, .95)
    # Канал A несёт относительную толщину области по радиальному сечению.
    pixels[:, 3] = np.clip((np.hypot(points[:, 0], points[:, 2]) - 1) / 19, 0, 1)
    return shell, stage[-2:], pixels.reshape(*shell.shape[:2], 4), hit_count


def export(root, shell, caps, colors):
    height, width = shell.shape[:2]
    points = np.concatenate([shell, shell[:, :1]], axis=1).reshape(-1, 3)
    colors = np.concatenate([colors, colors[:, :1]], axis=1).reshape(-1, 4)
    stride = width + 1
    row = np.arange((height - 1) * stride).reshape(-1, stride)[:, :-1]
    triangles = np.stack((row, row + stride, row + stride + 1, row, row + stride + 1, row + 1), axis=-1).reshape(-1, 3)
    end = np.arange(width)
    first_cap = len(points)
    last_ring = (height - 1) * stride
    bottom = np.stack((np.full(width, first_cap), end, end + 1), axis=-1)
    top = np.stack((np.full(width, first_cap + 1), last_ring + end + 1, last_ring + end), axis=-1)
    faces = np.concatenate((triangles, bottom, top))
    points = np.concatenate((points, caps))
    colors = np.concatenate((colors, [[.55, .55, .55, 0], [.85, .87, .90, 0]]))
    u = np.tile(np.arange(stride) / width, height)
    uv = np.column_stack((np.r_[u, .5, .5], 1 - np.clip((points[:, 1] + 40.16) / 50.7, 0, 1)))
    normals = np.zeros_like(points)
    force = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    for index in range(3):
        np.add.at(normals, faces[:, index], force)
    ring_vertices = normals[:-2].reshape(height, stride, 3)
    meridian = ring_vertices[:, 0] + ring_vertices[:, -1]
    ring_vertices[:, 0] = meridian
    ring_vertices[:, -1] = meridian
    normals /= np.linalg.norm(normals, axis=1)[:, None]
    for name, array in (("position", points), ("normal", normals), ("color", colors), ("uv", uv)):
        array.astype("<f4").tofile(root / f"{name}.bin")
    faces.astype("<u4").tofile(root / "indices.bin")
    return {"vertices": len(points), "triangles": len(faces), "bounds": [points.min(axis=0).tolist(), points.max(axis=0).tolist()]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("shape", "sonar", "gps", "carlson", "output"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    shell, caps, colors, hit_count = shape(args.shape, args.sonar, args.gps, args.carlson)
    report = export(args.output, shell, caps, colors)
    report["sonarHits"] = hit_count
    report["sourceSha256"] = {
        source.name: hashlib.file_digest(source.open("rb"), "sha256").hexdigest()
        for source in (args.shape, args.sonar, args.gps, args.carlson)
    }
    (args.output / "shape-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report))


if __name__ == "__main__":
    main()
