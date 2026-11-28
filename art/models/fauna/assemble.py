from pathlib import Path
import bpy
root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
for path in sorted(root.glob('*.glb')):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    coll = bpy.data.collections.new(path.stem)
    bpy.context.scene.collection.children.link(coll)
    for obj in set(bpy.data.objects) - before:
        for src in list(obj.users_collection):
            src.objects.unlink(obj)
        coll.objects.link(obj)
    coll.hide_viewport = path.stem != 'humpback'
    coll.hide_render = path.stem != 'humpback'
bpy.context.scene.frame_end = 145
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'fauna.blend'),compress=True)
