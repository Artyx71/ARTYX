"""Повторно импортирует оба GLB в чистую сцену и проверяет размещение маркеров."""
import bpy
from pathlib import Path
from mathutils import Vector

models=Path(__file__).resolve().parents[2]/'public/models'
for stem in ('wreck-exterior','wreck-interior'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(models/(stem+'.glb')))
    objects=[o for o in bpy.data.objects if o.type=='MESH']
    assert objects
    corners=[o.matrix_world@Vector(p) for o in objects for p in o.bound_box]
    dimensions=[round(max(p[a] for p in corners)-min(p[a] for p in corners),2) for a in (0,2,1)]
    assert all(0<dimension<30 for dimension in dimensions)
    print(stem,'габариты XYZ, м',dimensions,'треугольники',sum(len(o.data.polygons) for o in objects))
    if stem=='wreck-exterior':
        for name in ('entry','corridor','bridge','crt-screen'):
            ob=bpy.data.objects.get(name)
            assert ob
            print(name,tuple(round(v,3) for v in (ob.location.x,ob.location.z,-ob.location.y)))
