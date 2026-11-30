# BVH-проверка новой деформированной поверхности тем же методом, что принятый baseline.
import json
import math
import os
import struct
import sys
from pathlib import Path
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree


def model(name, placement):
    raw = scratch.joinpath("models", name + ".glb").read_bytes()
    length = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+length])
    data = raw[28+length:]
    vertices, faces = [], []

    def accessor(index, width):
        acc = doc['accessors'][index]
        view = doc['bufferViews'][acc['bufferView']]
        fmt = '<' + {5121:'B', 5123:'H', 5125:'I', 5126:'f'}[acc['componentType']] * width
        offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        stride = view.get('byteStride', struct.calcsize(fmt))
        return [struct.unpack_from(fmt, data, offset+i*stride) for i in range(acc['count'])]

    def visit(index, parent):
        node = doc['nodes'][index]
        x,y,z,w = node.get('rotation', [0,0,0,1])
        world = parent @ Matrix.LocRotScale(Vector(node.get('translation',[0,0,0])),
            Quaternion((w,x,y,z)), Vector(node.get('scale',[1,1,1])))
        if 'mesh' in node:
            for part in doc['meshes'][node['mesh']]['primitives']:
                points = accessor(part['attributes']['POSITION'], 3)
                idx = accessor(part['indices'], 1)
                start = len(vertices)
                vertices.extend(world @ Vector(p) for p in points)
                faces.extend(tuple(start+idx[i+j][0] for j in range(3)) for i in range(0,len(idx),3))
        for child in node.get('children', []):
            visit(child, world)

    for node in doc['scenes'][doc.get('scene',0)]['nodes']:
        visit(node, placement)
    return BVHTree.FromPolygons(vertices, faces, all_triangles=True)


scratch = Path(sys.argv[-2])
scene = json.loads((scratch/'scene.json').read_text())
eye = Vector(scene['camera'])
ice = []
for block in scene['iceBlocks']:
    pose = Matrix.Translation(Vector(block['position'])) @ Matrix.Rotation(block['yaw'],4,'Y')
    pose @= Matrix.Diagonal(Vector([*block['scale'],1]))
    ice.append(model("iceberg", pose))
ship_pose = Matrix.Translation(Vector((0,-49,-6))) @ Matrix.Rotation(.16,4,'X') @ Matrix.Rotation(-.1,4,'Z')
vessel = [model("wreck-exterior",ship_pose), model("wreck-interior",ship_pose)]
shelves = []
for block in scene['ledges']:
    tr = Matrix.Translation(Vector((block['x'],block['y'],block['z'])))
    for axis, angle in [('X',block['rx']),('Y',block['a']),('Z',block['rz'])]:
        tr @= Matrix.Rotation(angle,4,axis)
    tr @= Matrix.Diagonal(Vector((block['w'],block['h'],block['w'],1)))
    shelves.append((block,model('coastal-shelf',tr)))
min_shelf = math.inf
closest_shelf = None
shelf_contacts = {}
raydir = Vector((.8711,.2873,.3629)).normalized()
min_ice, min_ship = math.inf, math.inf
inside, occlusion = 0, {}
for i,(t,x,y,z) in enumerate(struct.iter_unpack('<ffff',(scratch/'surface.bin').read_bytes())):
    point = Vector((x,y,z))
    if z < 0:
        for tree in ice:
            hit, normal, _, distance = tree.find_nearest(point, 3)
            if hit is None:
                continue
            min_ice = min(min_ice, distance)
            if (point-hit).dot(normal) < -.0001:
                origin, hits = point, 0
                for _ in range(32):
                    crossing = tree.ray_cast(origin,raydir)[0]
                    if crossing is None:
                        break
                    hits += 1
                    origin = crossing + .00005*raydir
                inside += hits % 2
    if y < -33 and i % 4 == 0:
        for k,(b,tree) in enumerate(shelves):
            if abs(b['x']-x)>b['w']*6+3 or abs(b['z']-z)>b['w']*6+3:
                continue
            hit,normal,_,dist=tree.find_nearest(point,3)
            if hit is not None:
                if dist<min_shelf:
                    min_shelf=dist;closest_shelf={'time':t,'point':list(point),'block':k,'distance':dist}
                if dist<.025:
                    shelf_contacts[k]=1+shelf_contacts.get(k,0)
        for tree in vessel:
            hit, _, _, distance = tree.find_nearest(point,10)
            if hit is not None:
                min_ship = min(min_ship,distance)
    if i % 23 == 0:
        tally = occlusion.setdefault(int(t), [0,0])
        tally[0] += 1
        beam = point-eye
        if any(tree.ray_cast(eye,beam.normalized(),beam.length-.001)[0] is not None for tree in ice):
            tally[1] += 1

scene.update(closestShelf=closest_shelf,shelfContacts=shelf_contacts,minShelfWithinThreeMetres=min_shelf if math.isfinite(min_shelf) else None,minIce=min_ice, minVessel=min_ship, samplesInsideIce=inside,
    fractionOccludedPerSecond={k:round(b/a,3) for k,(a,b) in occlusion.items()})
output = Path(os.environ.get('ARTYX_WHALE_EVIDENCE', 'review/HF-04/quality-whale'))
(output / ('clearance-'+sys.argv[-1]+'.json')).write_text(json.dumps(scene,indent=2)+'\n')
print('Расстояния до льда, судна и дна:',min_ice,min_ship,scene['minFloor'])
assert min_ice > .08 and min_ship > 1 and scene['minFloor'] > .08 and inside==0
# Полное укрытие за льдом относится к обороту маршрута, выбранный снимок проверяет клиренс.
if scene.get('sampleMode', 'route') == 'route':
    assert max(scene['fractionOccludedPerSecond'].values()) > .95
