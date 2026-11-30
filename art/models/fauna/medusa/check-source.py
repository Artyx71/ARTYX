"""Независимо открывает Blender источник и проверяет локальные базы и морфы."""
import argparse
import json
from pathlib import Path
import sys
import bpy
p=argparse.ArgumentParser();p.add_argument('--source',required=True);p.add_argument('--out',required=True)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);bpy.ops.wm.open_mainfile(filepath=str(Path(a.source).resolve()))
expected={'before':24728,'lod0':109152,'lod1':9248,'lod2':1486};records=[]
for root in bpy.context.scene.objects:
    label=root.get('variant')
    if label not in expected:continue
    objects=list(root.children_recursive);meshes=[o for o in objects if o.type=='MESH'];assert len(meshes)==5
    count=sum(len(o.data.polygons) for o in meshes);assert count==expected[label]
    for obj in [root]+objects:
        assert tuple(obj.location)==(0,0,0);assert tuple(obj.rotation_euler)==(0,0,0);assert tuple(obj.scale)==(1,1,1)
        if obj.get('part') in ['oral_arms','marginal_tentacles']:
            keys=obj.data.shape_keys;assert keys.use_relative;assert [k.name for k in keys.key_blocks]==['Basis','wave_cos','wave_sin'];assert all(k.value==0 for k in keys.key_blocks)
            assert all(k.slider_min==-1 and k.slider_max==1 for k in list(keys.key_blocks)[1:])
    records.append({'label':label,'triangles':count,'meshes':len(meshes),'origin':'identity','relativeMorphOrder':['wave_cos','wave_sin']})
assert len(records)==4
assert not any(o.get('renderHelperOnly') for o in bpy.context.scene.objects)
Path(a.out).write_text(json.dumps({'result':'PASS','variants':records,'externalImages':sum(i.source=='FILE' for i in bpy.data.images),'lineHelperObjects':0,'cyclesSeed':bpy.context.scene.cycles.seed,'renderResolution':[bpy.context.scene.render.resolution_x,bpy.context.scene.render.resolution_y]},indent=2))
print('PASS: Blender источник, четыре варианта, identity базы и реальные относительные морфы')
