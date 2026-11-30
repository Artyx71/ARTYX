import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from build import clearance


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('glb', type=Path)
    parser.add_argument('camera', type=Path)
    parser.add_argument('geometry_report', type=Path)
    parser.add_argument('output', type=Path)
    options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    reference = json.loads(options.geometry_report.read_text())['cleave']
    samples = json.loads(options.camera.read_text())
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(options.glb.resolve()))
    objects = sorted(bpy.context.scene.objects, key=lambda obj: obj.name)
    assert [obj.name for obj in objects] == [node['name'] for node in reference['nodes']]
    for obj in objects:
        assert obj.type == 'MESH' and obj.parent is None
        assert len(obj.data.materials) == 1 and len(obj.data.uv_layers) == 1
    assert len({obj.data.materials[0] for obj in objects}) == 1
    result = clearance(objects, samples)
    for exported_node, source_node in zip(result['nodes'], reference['nodes']):
        assert exported_node['triangles'] == source_node['triangles']
        coordinates = zip([exported_node['pivot'], *exported_node['bounds']],
                          [source_node['pivot'], *source_node['bounds']])
        assert all(abs(a - b) < .0001 for row_a, row_b in coordinates for a, b in zip(row_a, row_b))
    binary = options.glb.read_bytes()
    result['glbBytes'] = len(binary)
    result['glbSha256'] = hashlib.sha256(binary).hexdigest()
    options.output.write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    main()
