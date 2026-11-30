"""Отделяет дефект геометрии от нормалей и bake в крупном плане."""
import bpy,bmesh,json,math,argparse,sys
from pathlib import Path
from mathutils import Vector
p=argparse.ArgumentParser();p.add_argument('--blend',default='review/WS-03/guardian/build/guardian-editable.blend');p.add_argument('--output',type=Path,default=Path('review/WS-03/guardian/sculpt-r2'));p.add_argument('--stats-only',action='store_true');a=p.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
folder=a.output;folder.mkdir(parents=True,exist_ok=True);bpy.ops.wm.open_mainfile(filepath=a.blend,load_ui=False)
rows=[]
for name in ['Guardian_before','Guardian_high','Guardian_LOD0','Guardian_LOD1','Guardian_LOD2']:
 o=bpy.data.objects[name];bm=bmesh.new();bm.from_mesh(o.data);rows.append({'name':name,'vertices':len(bm.verts),'edgesBoundary':sum(e.is_boundary for e in bm.edges),'edgesNonManifold':sum(not e.is_manifold for e in bm.edges),'signedVolume':bm.calc_volume(signed=True),'zeroAreaFaces':sum(f.calc_area()<1e-10 for f in bm.faces),'headVertices':sum(v.co.z>27 for v in bm.verts)});bm.free()
(folder/'diagnosis.json').write_text(json.dumps(rows,indent=2))
if a.stats_only:sys.exit(0)
for o in bpy.context.scene.objects:o.hide_render=True
low=bpy.data.objects['Guardian_LOD0'];low.hide_render=False
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=8;scene.render.threads_mode='FIXED';scene.render.threads=3
mat=bpy.data.materials.new('Чистая геометрическая глина без normal map');mat.use_nodes=True;mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.24,.27,.25,1);mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.65;scene.view_layers[0].material_override=mat
world=bpy.data.worlds.new('Нейтральный фон');world.use_nodes=True;world.node_tree.nodes['Background'].inputs['Strength'].default_value=.15;scene.world=world
for loc,power in [((30,-44,50),75000),((-30,-20,29),48000)]:
 l=bpy.data.lights.new('Нейтральный свет','AREA');l.energy=power;l.size=24;o=bpy.data.objects.new('Свет',l);scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,-3,19))-o.location).to_track_quat('-Z','Y').to_euler()
c=bpy.data.cameras.new('Камера');c.sensor_fit='VERTICAL';c.sensor_height=36;o=bpy.data.objects.new('Камера',c);scene.collection.objects.link(o);scene.camera=o
root=Vector((48,-239,-106))
def local(v):
 d=Vector(v)-root;return Vector((d.x,-d.z,d.y))
data=json.loads(Path('review/WS-03/guardian/camera-probes.json').read_text())
for shot in data['shots']:
 if shot['layout']!='wide' or shot['second']not in [45,77]:continue
 o.location=local(shot['eye']);o.rotation_euler=(local(shot['target'])-o.location).to_track_quat('-Z','Y').to_euler();c.lens=18/math.tan(math.radians(shot['fov'])/2);scene.render.resolution_x=640;scene.render.resolution_y=360;scene.render.resolution_percentage=100;scene.render.filepath=str(folder/f'clay-{shot["second"]}.png');bpy.ops.render.render(write_still=True)
