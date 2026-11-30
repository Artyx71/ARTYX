import bpy,json
from pathlib import Path
from mathutils import Vector
out=Path('review/CR-01/asset-pivot/whale').resolve();bpy.ops.wm.open_mainfile(filepath=str(out/'humpback-studio.blend'))
for obj in list(bpy.context.scene.objects):
 if obj.type in ('ARMATURE','MESH'):bpy.data.objects.remove(obj,do_unlink=True)
bpy.ops.import_scene.gltf(filepath=str(out/'humpback-lod0-decoded.glb'))
scene=bpy.context.scene;scene.frame_set(1);cam=scene.camera;cam.location=(0,-20,3);cam.rotation_euler=(Vector((0,0,0))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=16.3;scene.cycles.samples=24
scene.render.filepath=str(out/'studio/optimized-profile.png');bpy.ops.render.render(write_still=True)
