"""Сравнивает архивные силуэты одной действующей камерой в метрах."""
import bpy,json,math
from pathlib import Path
from mathutils import Vector
folder=Path('review/WS-05/workspace');data=json.loads((folder/'camera-probes.json').read_text());shot=next(s for s in data['shots']if s['second']==210 and s['layout']=='wide');out=folder/'lod-stand';out.mkdir(exist_ok=True)
for level in [0,1,2]:
 bpy.ops.wm.read_factory_settings(use_empty=True);path=folder/'build'/('workspace-plain.glb'if level==0 else f'workspace-lod{level}-plain.glb');bpy.ops.import_scene.gltf(filepath=str(path))
 scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=4;scene.cycles.device='CPU';scene.render.threads_mode='FIXED';scene.render.threads=3
 m=bpy.data.materials.new('Нейтральный силуэт');m.use_nodes=True;m.node_tree.nodes.clear();em=m.node_tree.nodes.new('ShaderNodeEmission');em.inputs['Color'].default_value=(1,1,1,1);outnode=m.node_tree.nodes.new('ShaderNodeOutputMaterial');m.node_tree.links.new(em.outputs[0],outnode.inputs['Surface']);scene.view_layers[0].material_override=m
 world=bpy.data.worlds.new('Чёрный фон');world.use_nodes=True;world.node_tree.nodes['Background'].inputs['Strength'].default_value=0;scene.world=world
 root=Vector((213,-173.148,-326.4))
 def local(p):
  d=Vector(p)-root;return Vector((d.x,-d.z,d.y))
 c=bpy.data.cameras.new('Камера210');c.sensor_fit='VERTICAL';c.sensor_height=36;c.lens=18/math.tan(math.radians(shot['fov'])/2);o=bpy.data.objects.new('Камера',c);scene.collection.objects.link(o);o.location=local(shot['eye']);o.rotation_euler=(local(shot['target'])-o.location).to_track_quat('-Z','Y').to_euler();scene.camera=o
 scene.render.resolution_x=640;scene.render.resolution_y=360;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.filepath=str(out/f'lod{level}-210.png');bpy.ops.render.render(write_still=True)
