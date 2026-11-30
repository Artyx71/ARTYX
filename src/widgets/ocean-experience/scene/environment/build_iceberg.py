"""Строит замкнутый полярный лёд в метрах; --blend сохраняет исходник через Blender."""
import argparse
import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
parser = argparse.ArgumentParser(description='Детерминированная геометрия льда HF-03, метры, Y вверх.')
parser.add_argument('--output', type=Path, default=ROOT / 'public/models/iceberg.glb')
parser.add_argument('--blend', type=Path, help='Необязательный редактируемый исходник внутри разрешённого каталога.')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else
                         ([] if 'bpy' in sys.modules else sys.argv[1:]))
COLUMNS = 256
PROFILE = [
    (-41, .015), (-37, .31), (-31, .66), (-24, .72), (-18, .9),
    (-11, .98), (-5, 1.05), (-1.8, 1.045), (0, .985), (1.6, 1.0),
    (3.5, .92), (5.4, .85), (6.4, .69), (8.6, .67), (10.4, .58),
    (12.1, .54), (13.4, .44), (14.7, .21), (15.15, .022),
]


def profile_width(height):
    for (y0, r0), (y1, r1) in zip(PROFILE, PROFILE[1:]):
        if height <= y1:
            t = (height - y0) / (y1 - y0)
            return r0 + (r1 - r0) * t
    return PROFILE[-1][1]


def ice_point(a, h):
    w = profile_width(h)
    # Большие разломы проходят через уровень воды, мелкие ложбины огибают уступы.
    twist = a + .035 * math.sin(h * .17 + a * 2) + .008 * h
    ridge = math.cos(3 * a - .7) * .081 + math.sin(5 * a + 1.2) * .088
    flute = math.sin(12 * twist + math.sin(5 * a)) + .65 * math.cos(19 * twist - .8)
    lip = max(0, math.cos(15 * twist + .22 * h + math.sin(a * 6))) ** 3
    fissure = sum(depth * math.exp(-((math.sin((twist - center) / 2) * 2 / span) ** 2))
                  for center, span, depth in [(1.14, .12, .22), (2.09, .10, .21), (2.59, .14, .16), (3.5, .17, .18)])
    r = w * (1 + ridge + .06 * flute - .066 * lip - fissure + .018 * math.sin(38 * twist))
    bend = 1.4 * math.sin(2 * a - .6) + .67 * math.cos(5 * a + .27 * h)
    cut = .52 * math.sin(11 * a + .2 * h) + .29 * math.sin(19 * twist - .43 * h)
    y = h + min(1, w * 3) * (bend + cut)
    # Подводный срез состоит из широких плоскостей откола. Их пересечения
    # меняются по высоте, а водяной пояс сохраняет прежнюю оболочку.
    submerged = max(0., min(1., (-y - 2.2) / 4.2))
    submerged = submerged * submerged * (3. - 2. * submerged)
    if submerged:
        planes = [(.06, .82, -.009), (.73, .86, .006), (1.36, .75, -.004),
                  (1.95, .81, .008), (2.63, .84, -.005), (3.27, .86, .004),
                  (3.94, .83, -.006), (4.55, .85, .003), (5.31, .80, -.004),
                  (5.88, .85, .005)]
        faceted = 2.
        for direction, distance, slope in planes:
            facing = math.cos(a - direction)
            if facing > .2:
                ledge = .025 * math.tanh((h + 12.6 + 2.1 * math.sin(direction * 2.7)) / .7)
                ledge -= .038 * math.exp(-((h + 18.3 - 3.2 * math.cos(direction * 1.8)) / 2.6) ** 2)
                faceted = min(faceted, (distance + slope * (h + 10.) + ledge) / facing)
        target = max(.40, faceted) * w
        # Ограниченный откол сохраняет массу, закрывающую дальний оборот горбача.
        # Широкая плоскость меняет мезорельеф в пределах прежнего силуэта.
        r += .12 * submerged * (min(r, target) - r)
    exposed = max(h, 0)
    x = 17.5 * r * math.cos(a) + .24 * exposed
    z = 11.8 * r * math.sin(a) - .19 * exposed
    # Складки на поверхности и длинные наклонные пласты дают разные профили береговых срезов.
    # У крупного подводного откола широкие слои имеют собственный наклон.
    # Высокочастотная волна береговой эрозии остаётся в поясе прибоя.
    deep_guard = submerged * max(0., min(1., (h + 40.) / 3.))
    broad_layer = h + min(1., w * 3) * (.71 * math.sin(2. * a - .6)
                                     + .31 * math.cos(3. * a + .11 * h))
    y += .12 * deep_guard * (broad_layer - y)
    y += exposed * w * (.37 * math.cos(a - 1.9) + .19 * math.sin(3 * a + .3))
    # Край откола образует почти вертикальную стенку; на гребне сохраняются отдельные зубцы льда.
    lip_height = min(1, max(0, (h - 4) / 8))
    y += lip_height * (2.6 * math.sin(x * .43 + z * .29)
                        + 1.05 * math.sin(x * .88 - z * .25)
                        + .52 * math.sin(z * 1.24 + .29 * x))
    bowl = math.exp(-((x - 2.4) / 4.7)**2 - ((z + .8) / 6)**2)
    y -= 3.25 * lip_height * bowl
    notch = math.exp(-((h - .3) / .85)**2) * (.5 + .5 * math.cos(a * 4 + .8))
    if h > 0:
        # Северный срез смят при отколе. Горизонтальные уступы заканчиваются
        # в трёх разных плоскостях излома, к западу гребень постепенно уходит в воду.
        above = min(1., h / 2.5)
        forward = max(0., math.sin(a))
        dent = math.exp(-((a - 2.14) / .23)**2)
        shelf = math.exp(-((a - 1.77) / .37)**2)
        shoulder = math.exp(-((h - 5.6) / 2.4)**2)
        undercut = math.exp(-((h - 2.2) / 1.65)**2)
        lean = 2.7 * math.exp(-((x - .5) / 3.7)**2)
        y += above * (.29 * x - 2.4 - 1.9 * dent - lean * forward)
        z += above * (shelf * (3.8 * shoulder - 2.4 * undercut)
                      - dent * (2.7 + .23 * h) + .085 * x * forward)
        x += above * (.105 * h + 1.25 * math.sin(a * 3. + h * .115))
        # Две плоскости крупного откола пересекают старый округлый край.
        # Под полкой скол отступает вглубь, и ледяной козырёк перекрывает нижнюю стенку.
        if math.sin(a) > .10:
            joint = math.exp(-((x + .15 * h + 2.35) / .59)**2)
            ledge = .5 + .5 * math.tanh((h - 3.6) / .32)
            overhang = math.exp(-((x + 1.5) / 5.1)**2)
            front = min(7.05 - .15 * x, 7.2 + .28 * x) + .16 * h
            front += (2.6 * ledge - .85) * overhang - 1.2 * joint
            front += .15 * math.sin(2.6 * x + .42 * h) + .07 * math.sin(5.8 * x - .33 * h)
            z += min(0., front - z) * min(1., h / 1.25)

    return (x - .62 * notch * math.cos(a), y, z - .62 * notch * math.sin(a))


heights = set(h for h, _ in PROFILE)
h = -41
while h < PROFILE[-1][0]:
    heights.add(round(h, 3))
    h += .225 if h < -2 else .185
heights = sorted(heights)
vertices = []
faces = []
for row, h in enumerate(heights):
    for col in range(COLUMNS):
        a = math.tau * (col + .10 * math.sin(col * 2.19 + row * 1.33)) / COLUMNS
        vertices.append(ice_point(a, h))
        if row:
            k = row * COLUMNS + col
            n = row * COLUMNS + (col + 1) % COLUMNS
            faces.extend(((k, n-COLUMNS, k-COLUMNS), (k, n, n-COLUMNS)))

for col in range(1, COLUMNS - 1):
    top = (len(heights)-1) * COLUMNS
    faces.extend(((top, top+col+1, top+col), (0, col, col+1)))

# Оболочка заново дискретизируется по аналитическому профилю для физических канавок и пластов.
# Координаты Y и пояс ±1.5 м не меняются, поэтому ватерлиния и высоты уступов
# совпадают с исходной постановкой. Дальний предел выемки — меньше метра.
original_bounds = [(min(v[i] for v in vertices), max(v[i] for v in vertices)) for i in range(3)]


def smooth01(t):
    t = max(0., min(1., t))
    return t * t * (3. - 2. * t)


def carve(point, a, h):
    x, y, z = point
    water_guard = smooth01((abs(y) - 1.5) / 2.2)
    # На концах и в экстремумах остаются исходные вершины, габариты точны.
    edge_guard = min(smooth01(min(point[i] - original_bounds[i][0],
                                 original_bounds[i][1] - point[i]) / 1.3) for i in (0, 2))
    end_guard = smooth01((h + 39.) / 4.) * smooth01((14. - h) / 3.)
    # Наклонные пласты прерываются у больших исходных разломов; подрезы
    # имеют резкий верх и мягкое дно вместо равномерных горизонтальных колец.
    bed = h + .85 * math.sin(3. * a + .4) + .46 * math.sin(7. * a - .18 * h)
    strata = 0.
    for level, thickness, depth, azimuth in [(-30., 1.2, .32, .7), (-21., 1.5, .47, 2.1),
                                            (-12.5, 1.25, .56, 1.0), (-5.6, .85, .38, 2.5),
                                            (5.0, .9, .43, 1.4), (8.7, .7, .28, 2.9)]:
        band = smooth01((bed - level + thickness) / thickness)
        band *= 1. - smooth01((bed - level) / .34)
        extent = .25 + .75 * max(0., math.cos(a - azimuth)) ** 2
        strata += depth * band * extent
    # Несколько широких срезов с узким тёмным швом: это мезорельеф,
    # микротрещины по-прежнему рисует существующий процедурный Ice shader.
    fractures = 0.
    for center, slope, low, high, depth in [(1.12, .009, -29., -3., .44),
                                           (2.38, -.014, -23., 11., .52),
                                           (.42, -.012, -18., 10., .32),
                                           (3.7, .011, -32., 7., .38)]:
        angle = math.atan2(math.sin(a - center - slope * h), math.cos(a - center - slope * h))
        window = smooth01((h - low) / 3.) * smooth01((high - h) / 3.)
        seam = math.exp(-(angle / .055) ** 2)
        facet = max(0., 1. - abs(angle - .065) / .16)
        fractures += depth * window * (.72 * seam + .28 * facet)
    # Узкие разветвлённые дренажные каналы и сбитые края пластов получают физическую глубину.
    drainage = 0.
    for center, slope, phase in [(.64, .018, 0.), (1.53, -.025, 1.3), (2.83, .021, 2.6), (4.18, -.017, .7), (5.31, .023, 1.9)]:
        path = center + slope * h + .022 * math.sin(h * .7 + phase)
        delta = math.atan2(math.sin(a-path), math.cos(a-path))
        channel = math.exp(-(delta/.016)**2)
        branches = math.exp(-((delta-.035*math.sin(.42*h+phase))/.011)**2)
        drainage += (.11*channel+.07*branches) * (.4+.6*smooth01((h+28.)/25.))
    broken_lamina = .055 * max(0., math.sin(2.8*h+9*a+.4*math.sin(13*a)))**7
    amount = min(.98, strata + fractures + drainage + broken_lamina) * water_guard * edge_guard * end_guard
    # Для исходной эллиптической оболочки сужение XZ сохраняет открытый проход.
    radius = max(math.hypot(x, z), 1.)
    return (x * (1. - amount / radius), y, z * (1. - amount / radius))


original_vertices = vertices
vertices = [carve(point,
                  math.tau * (col + .10 * math.sin(col * 2.19 + row * 1.33)) / COLUMNS,
                  heights[row])
            for row in range(len(heights)) for col in range(COLUMNS)
            for point in [vertices[row * COLUMNS + col]]]


def face_cross(points, face):
    a, b, c = (points[i] for i in face)
    u = [b[i] - a[i] for i in range(3)]
    v = [c[i] - a[i] for i in range(3)]
    return (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])


# На узких исходных складках локально уменьшаем глубину выемки,
# если нормаль треугольника отклоняется более чем на 72.5 градуса.
# Ограничитель сохраняет индексы, ватерлинию и направление всех граней.
original_crosses = [face_cross(original_vertices, face) for face in faces]
for iteration in range(24):
    limited = set()
    for face, old in zip(faces, original_crosses):
        new = face_cross(vertices, face)
        if sum(a*b for a, b in zip(old, new)) < .30 * math.hypot(*old) * math.hypot(*new):
            limited.update(face)
    if not limited:
        break
    for i in limited:
        vertices[i] = tuple((a+b) * .5 for a, b in zip(vertices[i], original_vertices[i]))
else:
    raise RuntimeError('Локальные выемки не прошли проверку ориентации граней.')

# Сглаженные нормали сохраняются в GLB, чтобы поверхность и исходник выглядели одинаково.
normals = [[0., 0., 0.] for _ in vertices]
for face in faces:
    v0, v1, v2 = (vertices[i] for i in face)
    ax, ay, az = (v1[j]-v0[j] for j in range(3))
    bx, by, bz = (v2[j]-v0[j] for j in range(3))
    cross = (ay*bz-az*by, az*bx-ax*bz, ax*by-ay*bx)
    for idx in face:
        for i in range(3):
            normals[idx][i] += cross[i]
normals = [tuple(c / max(math.hypot(*n), 1e-9) for c in n) for n in normals]


def pack(rows, dtype):
    values = [v for row in rows for v in row]
    return struct.pack('<%s%s' % (len(values), dtype), *values)


index_dtype = 'I' if len(vertices) > 65535 else 'H'
pos, norm, idx = pack(vertices, 'f'), pack(normals, 'f'), pack(faces, index_dtype)
mesh = pos + norm + idx
description = {
    'asset': {'version': '2.0', 'generator': 'ARTYX iceberg'},
    'scene': 0, 'scenes': [{'nodes': [0]}],
    'nodes': [{'name': 'Ice mass', 'mesh': 0}],
    'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1}, 'indices': 2}]}],
    'buffers': [{'byteLength':len(mesh)}],
    'bufferViews': [
        {'buffer':0,'byteLength':len(pos),'target':34962},
        {'buffer':0,'byteOffset':len(pos),'byteLength':len(norm),'target':34962},
        {'buffer':0,'byteOffset':len(pos)+len(norm),'byteLength':len(idx),'target':34963}
    ],
    'accessors': [
        {'bufferView':0,'componentType':5126,'count':len(vertices),'type':'VEC3',
         'min':list(map(min,zip(*vertices))),'max':list(map(max,zip(*vertices)))},
        {'bufferView':1,'componentType':5126,'count':len(normals),'type':'VEC3'},
        {'bufferView':2,'componentType':5125 if index_dtype == 'I' else 5123,'count':3*len(faces),'type':'SCALAR'}
    ]
}
desc = json.dumps(description, separators=(',',':')).encode()
desc += b' ' * ((-len(desc)) % 4)
mesh += b'\x00' * ((-len(mesh)) % 4)
export = args.output.resolve()
export.parent.mkdir(parents=True, exist_ok=True)
export.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(desc)+len(mesh))+struct.pack('<I4s',len(desc),b'JSON')+desc+struct.pack('<I4s',len(mesh),b'BIN\x00')+mesh)

try:
    import bpy
except ModuleNotFoundError:
    bpy = None
if bpy and args.blend:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(export))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)
