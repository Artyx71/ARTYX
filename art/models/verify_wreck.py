"""Повторно импортирует оба GLB в чистую сцену и проверяет размещение маркеров."""
import bpy
import json
import struct
from pathlib import Path
from mathutils import Vector

models=Path(__file__).resolve().parents[2]/'public/models'
bounds={'wreck-exterior':(26.11,12.87,8.48),'wreck-interior':(6.98,2.89,6.15)}
markers={'entry':(0,1.4,2.75),'corridor':(0,1.55,1.8),'bridge':(0,1.6,-.1),'crt-screen':(-.87,1.35,-2.65)}
for stem in ('wreck-exterior','wreck-interior'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(models/(stem+'.glb')))
    objects=[o for o in bpy.data.objects if o.type=='MESH']
    assert objects
    corners=[o.matrix_world@Vector(p) for o in objects for p in o.bound_box]
    dimensions=[round(max(p[a] for p in corners)-min(p[a] for p in corners),2) for a in (0,2,1)]
    assert all(abs(actual-expected)<.025 for actual,expected in zip(dimensions,bounds[stem]))
    print(stem,'габариты XYZ, м',dimensions,'треугольники',sum(len(o.data.polygons) for o in objects))
    # В GLB проверяем целевой узел, движение и совпадение крайних поз цикла.
    binary=(models/(stem+'.glb')).read_bytes()
    json_size=struct.unpack_from('<I',binary,12)[0]
    model=json.loads(binary[20:20+json_size])
    buffer=memoryview(binary)[28+json_size:]
    clips=model['animations']
    expected={'Current on hoist','Current on marker buoy'} if stem=='wreck-exterior' else {f'Gauge {i} drift' for i in (1,2,3)}
    assert {clip['name'] for clip in clips}==expected
    for clip in clips:
        channel=clip['channels'][0]
        assert channel['target']['path']=='rotation'
        track=clip['samplers'][channel['sampler']]
        samples=model['accessors'][track['output']]
        assert samples['componentType']==5126 and samples['type']=='VEC4'
        view=model['bufferViews'][samples['bufferView']]
        start=view.get('byteOffset',0)+samples.get('byteOffset',0)
        stride=view.get('byteStride',16)
        poses=[struct.unpack_from('<4f',buffer,start+n*stride) for n in range(samples['count'])]
        assert sum(abs(x-y) for x,y in zip(poses[0],poses[-1]))<.0001
        assert any(sum(abs(x-y) for x,y in zip(poses[0],q))>.012 for q in poses)
        time=model['accessors'][track['input']]
        duration=time['max'][0]-time['min'][0]
        assert abs(duration-10)<.001
        print('Клип',clip['name'],'длительность',round(duration,2),'с')
    if stem=='wreck-exterior':
        for name,expected in markers.items():
            ob=bpy.data.objects.get(name)
            assert ob
            actual=(ob.location.x,ob.location.z,-ob.location.y)
            assert all(abs(a-b)<.001 for a,b in zip(actual,expected))
            print(name,tuple(round(v,3) for v in actual))
