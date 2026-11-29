"""Проверка геометрии, контрактов и сохранности непричастных видов без Blender."""
import json
from pathlib import Path
import struct
from hashlib import sha256

ROOT = Path('review/HF-04/quality-benthos-krill/attempt2')
PREVIOUS = ROOT.parent / 'reframed/staging'


def inspect(path):
    data = path.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+length])
    triangles = vertices = 0
    low = [float('inf')] * 3
    high = [-float('inf')] * 3
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            acc = doc['accessors'][primitive['attributes']['POSITION']]
            vertices += acc['count']
            triangles += doc['accessors'][primitive['indices']]['count'] // 3
            low = [min(x, y) for x, y in zip(low, acc['min'])]
            high = [max(x, y) for x, y in zip(high, acc['max'])]
    return {'triangles': triangles, 'uploadVertices': vertices, 'bounds': [low, high],
            'materials': len(doc.get('materials', [])), 'meshes': len(doc['meshes']),
            'primitives': sum(len(m['primitives']) for m in doc['meshes']),
            'animations': len(doc.get('animations', [])), 'textures': len(doc.get('textures', [])),
            'nodes': doc['nodes'], 'bytes': len(data), 'sha256': sha256(data).hexdigest()}


report = {'inputSHA': 'ede9d363cb5dd650a8882769fae580296c00fa5c',
          'origin': [0, 0, 0], 'seed': [31, 632, 143, 255],
          'runtimeMeasurement': 'Сценовую интеграцию и renderer.info проверяет ведущий.', 'assets': {}}
for asset in ('coral_31', 'coral_632', 'vase_sponge', 'finger_sponge'):
    limits = (12000, 15000, 3000, 500) if asset.startswith('coral') else (6400, 8000, 2000, 400)
    entry = {'previous': inspect(PREVIOUS / f'{asset}_lod0.glb')}
    for lod in range(3):
        actual = inspect(ROOT / 'staging' / f'{asset}_lod{lod}.glb')
        assert actual['meshes'] == actual['materials'] == actual['primitives'] == 1
        assert actual['textures'] == actual['animations'] == 0
        assert actual['nodes'][0]['name'] == f'{asset}_lod{lod}', actual['nodes']
        assert actual['nodes'][0].get('translation', [0, 0, 0]) == [0, 0, 0]
        assert actual['nodes'][0].get('scale', [1, 1, 1]) == [1, 1, 1]
        assert actual['nodes'][0].get('rotation', [0, 0, 0, 1]) == [0, 0, 0, 1]
        # Редукция допускает менее 1 мм пересечения опорной плоскости; pivot остаётся ровно нулевым.
        assert abs(actual['bounds'][0][1]) < .001, actual['bounds']
        if lod == 0:
            assert limits[0] <= actual['triangles'] <= limits[1]
        else:
            assert actual['triangles'] <= limits[lod+1]
        entry[f'lod{lod}'] = actual
    report['assets'][asset] = entry
report['unaffected'] = {}
for asset in ('krill', 'gorgonian', 'anemone', 'brittle_star'):
    for lod in (0, 2):
        filename = f'{asset}_lod{lod}.glb'
        same = (ROOT / 'staging' / filename).read_bytes() == (PREVIOUS / filename).read_bytes()
        assert same, filename
        report['unaffected'][filename] = 'Совпадает побайтно с входом'
report['bundles'] = {f'lod{i}': inspect(ROOT / 'staging' / f'benthos-krill-lod{i}.glb') for i in range(3)}
(ROOT / 'contract-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
print('PASS: бюджеты, identity transforms, якорь origin=0 и опора ±1 мм, имена, материалы, отсутствие клипов; остальные 8 GLB побайтно прежние.')
