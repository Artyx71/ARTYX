import argparse
import json
from math import radians, tan
from pathlib import Path
import sys

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


UP = Vector((0, 1, 0))
NEAR = .045


def load_geometry(source):
    vertices, triangles, owners, placements = [], [], [], []
    for row in source['poses']:
        geo = source['geometry'][row['node']]
        positions = geo['positions']
        indices = geo['indices']
        matrix = Matrix(tuple(tuple(row['matrix'][4 * col + line] for col in range(4)) for line in range(4)))
        offset = len(vertices)
        world = [matrix @ Vector(positions[index:index + 3]) for index in range(0, len(positions), 3)]
        vertices.extend(world)
        triangles.extend(tuple(offset + item for item in indices[index:index + 3])
                         for index in range(0, len(indices), 3))
        owners.extend([row['id']] * (len(indices) // 3))
        bounds = [[round(f(point[axis] for point in world), 4) for axis in range(3)] for f in (min, max)]
        placements.append({'id': row['id'], 'node': row['node'], 'triangles': len(indices) // 3,
                           'worldBounds': bounds})
    return BVHTree.FromPolygons(vertices, triangles, all_triangles=True), owners, placements


def camera_frame(pose):
    eye = Vector(pose['eye'])
    forward = (Vector(pose['target']) - eye).normalized()
    right = forward.cross(UP).normalized()
    up = right.cross(forward).normalized()
    return eye, forward, right, up


def inspect_coverage(bvh, owners, row, aspect):
    eye, forward, right, up = camera_frame(row)
    tangent = tan(radians(row['fov']) / 2)
    count_x, count_y = 33, 25
    hit_counts, back_side = {}, {}
    for px in range(count_x):
        for py in range(count_y):
            x = ((px + .5) / count_x * 2 - 1) * tangent * aspect
            y = ((py + .5) / count_y * 2 - 1) * tangent
            ray = (forward + right * x + up * y).normalized()
            _, normal, index, _ = bvh.ray_cast(eye, ray, 90)
            if index is None:
                continue
            owner = owners[index]
            hit_counts[owner] = hit_counts.get(owner, 0) + 1
            if ray.dot(normal) >= 0:
                back_side[owner] = back_side.get(owner, 0) + 1
    return {'second': row['second'], 'rays': count_x * count_y, 'hits': hit_counts, 'backfaceHits': back_side}


def inspect_view(bvh, owners, view, hz):
    aspect = view['width'] / view['height']
    previous, closest, near = None, None, float('inf')
    intervals, violations = 0, 0
    for row in view['poses']:
        eye, forward, right, up = camera_frame(row)
        _, _, index, distance = bvh.find_nearest(eye)
        candidate = {'meters': distance, 'second': row['second'], 'placement': owners[index]}
        if closest is None or distance < closest['meters']:
            closest = candidate
        if distance <= .75:
            violations += 1
        offset = NEAR * tan(radians(row['fov']) / 2)
        # Независимая от угла взгляда нижняя граница зазора по сфере вокруг камеры.
        near = min(near, distance - (NEAR ** 2 + offset ** 2 * (1 + aspect ** 2)) ** .5)
        if previous is not None:
            delta = eye - previous
            if delta.length > 1e-6 and bvh.ray_cast(previous, delta.normalized(), delta.length)[0] is not None:
                intervals += 1
        previous = eye
    assert intervals == 0 and violations == 0 and near > .65, (closest, intervals, violations)
    return {'viewport': [view['width'], view['height']], 'samples': len(view['poses']),
            'nearest': closest, 'minimumNearPlaneLowerBoundM': near, 'segmentHits': intervals,
            'withinPoint75Meters': violations,
            'coverage': [inspect_coverage(bvh, owners, view['poses'][second * hz], aspect)
                         for second in (6, 15, 25, 35, 45)]}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('scans', type=Path)
    parser.add_argument('camera', type=Path)
    parser.add_argument('report', type=Path)
    options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    geometry = json.loads(options.scans.read_text())
    camera = json.loads(options.camera.read_text())
    bvh, owners, placements = load_geometry(geometry)
    report = {'sourceSha256': geometry['sha256'], 'placements': placements,
              'totalPlacedTriangles': len(owners), 'samplingHz': camera['hz'],
              'nearPlaneM': NEAR, 'views': [inspect_view(bvh, owners, view, camera['hz'])
                                           for view in camera['views']]}
    options.report.write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
