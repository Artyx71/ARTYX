"""Возобновляет недостающие CPU-кадры из повторного Blender источника без новой генерации."""
import argparse
import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector
p=argparse.ArgumentParser();p.add_argument('--source',required=True);p.add_argument('--evidence',required=True);p.add_argument('--after-only',action='store_true');p.add_argument('--species');p.add_argument('--view');p.add_argument('--draft-check',action='store_true')
p.add_argument('--tail-time', type=float)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);out=Path(a.evidence).resolve()
bpy.ops.wm.open_mainfile(filepath=str(Path(a.source).resolve()))
out.mkdir(parents=True,exist_ok=True)
scene=bpy.context.scene;scene.render.threads_mode='FIXED';scene.render.threads=2
camera=scene.camera
if a.draft_check:
    scene.cycles.samples=16;scene.render.resolution_x=600;scene.render.resolution_y=400
for obj in scene.objects:
    if obj.type=='MESH':obj.hide_render=True

def apply_tail(obj, time):
    # Волна совпадает с fishMaterial для индекса особи 0. Ось +Z экспедиции соответствует −Y в Blender.
    seed=math.sin(1.3)*1918.41
    phase=(seed-math.floor(seed))*6.2832
    original=[vertex.co.copy() for vertex in obj.data.vertices]
    for vertex, point in zip(obj.data.vertices, original):
        x=point.x
        weight=max(0.,min(1.,(x+.19)/.80))
        weight=weight*weight*(3.-2.*weight)
        vertex.co.x-=.023*weight*(1.-math.cos(1.5*x))*abs(math.sin(time*5.9+phase))
        vertex.co.y-=.113*weight*math.sin(time*(5.9+.5*math.sin(phase))+phase-3.4*x)
    obj.data.update()
    return original

settings=[]
for name in ['silver-fish','polar-cod']:
    if a.species and name!=a.species:continue
    for view,position,target,scale in [('side',(0,-3,.045),(0,0,.045),1.39),('three-quarter',(-1.8,-2.8,.68),(0,0,.035),1.39),('head',(-.45,-2,.10),(-.39,0,.02),.46)]:
        if a.view and view!=a.view:continue
        camera.location=position;camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=scale
        settings.append({'species':name,'view':view,'position':position,'target':target,'orthographicScale':scale,'engine':'Cycles CPU','samples':scene.cycles.samples,'resumeThreads':scene.render.threads,'resolution':[scene.render.resolution_x,scene.render.resolution_y],'tailTime':a.tail_time})
        for state,suffix in [('before','BEFORE'),('after','LOD0')]:
            path=out/(name+'-'+view+'-'+state+'.png')
            if a.after_only and state=='before':continue
            if not a.after_only and path.exists():continue
            obj=bpy.data.objects[name+'_'+suffix];obj.hide_render=False;scene.render.filepath=str(path)
            coordinates=apply_tail(obj,a.tail_time) if a.tail_time is not None else None
            try:
                bpy.ops.render.render(write_still=True)
            finally:
                obj.hide_render=True
                if coordinates is not None:
                    for vertex,point in zip(obj.data.vertices,coordinates):
                        vertex.co=point
                    obj.data.update()
            (out/'render-progress.json').write_text(json.dumps({'completed':path.name},indent=2))
(out/'studio-settings.json').write_text(json.dumps(settings,indent=2))
for name in ['silver-fish','polar-cod']:
    for key in ['basecolor','normal','orm']:
        image=bpy.data.images[name+'_'+key]
        if image.packed_file:continue
        image.filepath=bpy.path.abspath(image.filepath)
        image.source='FILE';image.reload();image.pack()
bpy.data.objects['silver-fish_LOD0'].hide_render=False
bpy.ops.wm.save_as_mainfile(filepath=str(out/'pelagic-fish.blend'),compress=True)
(out/'render-resume.exit').write_text('0\n')
