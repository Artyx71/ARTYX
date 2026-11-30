import argparse
import hashlib
import json
from math import radians, tan
from pathlib import Path
import sys

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


UP = Vector((0, 1, 0))
SAMPLES = (-.5, 0, .5)


def build_bvh(source, extra=(0, 0, 0)):
    vertices, triangles, owners = [], [], []
    shift = Vector(extra)
    for pose in source['poses']:
        geo = source['geometry'][pose['node']]
        positions = geo['positions']
        indices = geo['indices']
        matrix = Matrix(tuple(tuple(pose['matrix'][4 * col + row] for col in range(4)) for row in range(4)))
        offset = len(vertices)
        vertices.extend(matrix @ Vector(positions[i:i + 3]) + shift for i in range(0, len(positions), 3))
        triangles.extend(tuple(offset + item for item in indices[i:i + 3]) for i in range(0, len(indices), 3))
        owners.extend([pose['id']] * (len(indices) // 3))
    tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    return tree, vertices, triangles, owners


def frame(row, view):
    eye = Vector(row['eye'])
    forward = (Vector(row['target']) - eye).normalized()
    right = forward.cross(UP).normalized()
    up = right.cross(forward).normalized()
    tangent = tan(radians(row['fov']) / 2)
    width, height = view
    return eye, forward, right, up, tangent * width / height, tangent, width, height


def project(point, current):
    eye, forward, right, up, horizontal, vertical, _, _ = current
    offset = point - eye
    distance = offset.dot(forward)
    if distance <= .045:
        return None
    return (offset.dot(right) / (distance * horizontal), offset.dot(up) / (distance * vertical))


def score_visibility(mark, views, trees, mono_owners):
    center, normal, up, size, node = mark
    right = up.cross(normal).normalized()
    corners = [center + (right * x + up * y) * size for x in SAMPLES for y in SAMPLES]
    result = {}
    for view, poses in views.items():
        visible = []
        failed = {}
        for second, current in poses:
            eye = current[0]
            facing = (eye - center).normalized().dot(normal)
            if facing < .35:
                continue
            projected = [project(point, current) for point in corners]
            if any(not xy or max(abs(c) for c in xy) > .965 for xy in projected):
                continue
            width_px = (max(x for x, _ in projected) - min(x for x, _ in projected)) * current[6] / 2
            height_px = (max(y for _, y in projected) - min(y for _, y in projected)) * current[7] / 2
            if min(width_px, height_px) < 6:
                continue
            blockers = []
            for point in corners:
                vector = point - eye
                length = vector.length
                ray = vector.normalized()
                for name, tree, valid in trees:
                    if not valid(second):
                        continue
                    _, _, hit, distance = tree.ray_cast(eye, ray, length + .01)
                    if name == 'monoliths':
                        if hit is None or mono_owners[hit] != node or abs(distance - length) > .015:
                            blockers.append(mono_owners[hit] if hit is not None else 'monolith-surface')
                    elif hit is not None and distance < length - .004:
                        blockers.append(name)
            if blockers:
                stopped_by = set(blockers)
                for name in sorted(stopped_by):
                    failed[name] = failed.get(name, 0) + 1
                continue
            visible.append({'second': second, 'facing': round(facing, 4),
                            'frameMargin': round(1 - max(max(abs(c) for c in xy) for xy in projected), 4),
                            'signWidthPx': round(width_px, 1), 'signHeightPx': round(height_px, 1)})
        result[view] = {'visible': visible, 'occludedSamplesBySource': failed}
    return result


def candidate_triangles(vertices, triangles, owners):
    for index, (ia, ib, ic) in enumerate(triangles):
        a, b, c = vertices[ia], vertices[ib], vertices[ic]
        normal = (b - a).cross(c - a)
        sides = [(b - c).length, (a - c).length, (a - b).length]
        perimeter = sum(sides)
        radius = normal.length / perimeter
        if radius < .59:
            continue
        normal.normalize()
        center = (a * sides[0] + b * sides[1] + c * sides[2]) / perimeter
        up = (UP - normal * normal.dot(UP)).normalized()
        if up.length_squared < .9:
            continue
        for size in (1.45, 1.2, .9, .82):
            if radius >= size * .72:
                yield center, normal, up, size, owners[index]
                break


def vector(point):
    return [round(component, 7) for component in point]


def entry(mark, result):
    center, normal, up, size, node = mark
    return {'node': node, 'position': vector(center), 'normal': vector(normal), 'up': vector(up),
            'rendererOffsetMeters': .014, 'recommendedWidthMeters': size, 'views': result}


def main():
    parser = argparse.ArgumentParser()
    for key in ('assets', 'descent', 'camera', 'output'):
        parser.add_argument(key, type=Path)
    options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    assets = json.loads(options.assets.read_text())
    descent = json.loads(options.descent.read_text())
    trajectory = options.camera.read_bytes()
    camera = json.loads(trajectory)
    mono, vertices, triangles, owners = build_bvh(assets['monoliths'])
    tree_by_asset = {'monoliths': mono, 'descent': build_bvh(descent)[0]}
    for key in ('riftFoundation', 'riftScans', 'guardian'):
        offset = (48, -239, -106) if key == 'guardian' else (0, 0, 0)
        tree_by_asset[key] = build_bvh(assets[key], offset)[0]
    trees = [(key, tree, (lambda second: second < 35) if key.startswith('rift') else
              (lambda second: second > 30) if key == 'guardian' else (lambda second: True))
             for key, tree in tree_by_asset.items()]
    hz = camera['hz']
    names = ('desktop', 'portrait')
    full = {name: [(row['second'], frame(row, (view['width'], view['height'])))
                   for row in view['poses'][25 * hz:36 * hz + 1]]
            for name, view in zip(names, camera['views'])}
    views = {name: frames[::hz // 4] for name, frames in full.items()}
    old = (Vector((39.632236, -205.630463, -68.721443)), Vector((.129137, -.271347, .953779)),
           Vector((.036407, .962482, .268894)), .9, 'WS_Monolith_03')
    candidates = []
    for mark in candidate_triangles(vertices, triangles, owners):
        result = score_visibility(mark, views, trees, owners)
        desktop, portrait = (result[key]['visible'] for key in views)
        if not desktop and not portrait:
            continue
        duration = min(len(desktop), len(portrait))
        def measure(rows):
            return sum(row['facing'] * row['frameMargin'] * min(row['signHeightPx'], row['signWidthPx']) for row in rows)
        score = 2 * duration + measure(desktop) + 2 * measure(portrait)
        candidates.append((score, mark, result))
    candidates.sort(key=lambda row: row[0], reverse=True)
    selected = []
    for score, mark, result in candidates:
        if not selected or all((Vector(row['position']) - mark[0]).length > 2.5 for row in selected):
            row = entry(mark, result)
            dense = score_visibility(mark, full, trees, owners)
            row['frameVerification'] = {name: {'samples': len(full[name]),
                                               'visibleSamples': len(data['visible']),
                                               'occludedSamplesBySource': data['occludedSamplesBySource']}
                                        for name, data in dense.items()}
            selected.append(row)
        if len(selected) == 2:
            break
    report = {'assets': {name: value['sha256'] for name, value in assets.items()} | {'descent': descent['sha256']},
              'descentContractSha256': descent['contractSha256'],
              'cameraSamplesSha256': hashlib.sha256(trajectory).hexdigest(),
              'seconds': [25, 36], 'sampleHz': 4, 'verificationHz': hz,
              'old': entry(old, score_visibility(old, views, trees, owners)),
              'candidates': selected, 'eligibleCandidates': len(candidates)}
    options.output.write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
