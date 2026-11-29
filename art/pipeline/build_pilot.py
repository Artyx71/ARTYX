"""Воспроизводимый пилот панели: Blender 4.5.3, запуск из корня с -- --out DIR."""
import argparse
import json
import math
from pathlib import Path
import sys
import bpy

# Идентификатор генерации; случайных выборок нет, шум задан параметрами Blender.
SEED = 2049
args = argparse.ArgumentParser()
args.add_argument('--out', required=True)
out = Path(args.parse_args(sys.argv[sys.argv.index('--') + 1:]).out).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 1
scene.render.threads_mode = 'FIXED'
scene.render.threads = 4
scene.render.bake.margin = 8
scene.render.bake.use_selected_to_active = True
scene.render.bake.cage_extrusion = 0.025
scene.render.bake.max_ray_distance = 0.06
scene.unit_settings.system = 'METRIC'


def apply(obj):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for modifier in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def panel(segments, high=False):
    parts = []
    bpy.ops.mesh.primitive_cube_add()
    slab = bpy.context.object
    slab.dimensions = (1.2, 0.8, 0.06)
    apply(slab)
    bevel = slab.modifiers.new('Кромка', 'BEVEL')
    bevel.width = 0.012
    bevel.segments = segments
    apply(slab)
    if high:
        sub = slab.modifiers.new('Сетка микрорельефа', 'SUBSURF')
        sub.subdivision_type = 'SIMPLE'
        sub.levels = 4
        apply(slab)
        texture = bpy.data.textures.new('Прокат', type='CLOUDS')
        texture.noise_scale = 0.055
        texture.noise_depth = 2
        displacement = slab.modifiers.new('Микровмятины', 'DISPLACE')
        displacement.texture = texture
        displacement.strength = 0.0012
        displacement.mid_level = 0.5
        apply(slab)
    parts.append(slab)
    for x in (-0.49, 0.49):
        for y in (-0.29, 0.29):
            bpy.ops.mesh.primitive_cylinder_add(vertices=64 if high else {4:32,2:16,1:8}[segments], radius=0.038, depth=0.028, location=(x,y,0.044))
            bolt = bpy.context.object
            bevel = bolt.modifiers.new('Фаска болта', 'BEVEL')
            bevel.width = 0.004
            bevel.segments = segments
            apply(bolt)
            parts.append(bolt)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = slab
    bpy.ops.object.join()
    scene.cursor.location = (0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    for poly in slab.data.polygons:
        poly.use_smooth = True
    return slab

high = panel(6, True)
high.name = 'SOURCE_high'
material = bpy.data.materials.new('SOURCE_original_steel')
material.use_nodes = True
nodes = material.node_tree.nodes
links = material.node_tree.links
shader = nodes.get('Principled BSDF')
shader.inputs['Metallic'].default_value = 0.85
noise = nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 24
noise.inputs['Detail'].default_value = 3
noise.inputs['Roughness'].default_value = 0.7
ramp = nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position = 0.25
ramp.color_ramp.elements[0].color = (0.035,0.052,0.057,1)
ramp.color_ramp.elements[1].position = 0.75
ramp.color_ramp.elements[1].color = (0.18,0.25,0.26,1)
links.new(noise.outputs['Fac'],ramp.inputs[0])
links.new(ramp.outputs['Color'],shader.inputs['Base Color'])
links.new(noise.outputs['Fac'],shader.inputs['Roughness'])
high.data.materials.append(material)
high.hide_render = False
stats = []
for lod, segments in enumerate((4,2,1)):
    low = panel(segments)
    low.name = 'Panel_mesh'
    low.modifiers.new('Триангуляция для tangent', 'TRIANGULATE')
    apply(low)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.select_all(action='DESELECT')
    low.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.025)
    bpy.ops.object.mode_set(mode='OBJECT')
    target = bpy.data.materials.new(f'Baked_steel_LOD{lod}')
    target.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(target)
    maps = {}
    for kind, bake_type in [('basecolor','DIFFUSE'),('normal','NORMAL'),('roughness','ROUGHNESS')]:
        img = bpy.data.images.new(f'pilot-lod{lod}-{kind}',width=256,height=256,alpha=False)
        img.colorspace_settings.name = 'sRGB' if kind == 'basecolor' else 'Non-Color'
        node = target.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        target.node_tree.nodes.active = node
        bpy.ops.object.select_all(action='DESELECT')
        low.select_set(True)
        high.select_set(True)
        bpy.context.view_layer.objects.active = low
        scene.render.bake.use_pass_direct = False
        scene.render.bake.use_pass_indirect = False
        scene.render.bake.use_pass_color = True
        bpy.ops.object.bake(type=bake_type)
        img.filepath_raw = str(out / f'pilot-lod{lod}-{kind}.png')
        img.file_format = 'PNG'
        img.save()
        maps[kind] = node
    bsdf = target.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Metallic'].default_value = 0.85
    links_low = target.node_tree.links
    links_low.new(maps['basecolor'].outputs['Color'],bsdf.inputs['Base Color'])
    links_low.new(maps['roughness'].outputs['Color'],bsdf.inputs['Roughness'])
    normal = target.node_tree.nodes.new('ShaderNodeNormalMap')
    links_low.new(maps['normal'].outputs['Color'],normal.inputs['Color'])
    links_low.new(normal.outputs['Normal'],bsdf.inputs['Normal'])
    root = bpy.data.objects.new('HF02_Panel',None)
    scene.collection.objects.link(root)
    root['asset_id'] = 'HF02_original_panel_v1'
    root['seed'] = SEED
    low.parent = root
    marker = bpy.data.objects.new('ATTACH_center',None)
    scene.collection.objects.link(marker)
    marker.parent = root
    marker.location = (0,0,0.065)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (root,low,marker):
        obj.select_set(True)
    low.data.calc_loop_triangles()
    stats.append({'lod':lod,'triangles':len(low.data.loop_triangles),'vertices':len(low.data.vertices),'dimensions_blender':list(low.dimensions),'marker_blender':list(marker.location),'uv_layers':len(low.data.uv_layers),'materials':1})
    bpy.ops.export_scene.gltf(filepath=str(out / f'pilot-lod{lod}.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_animations=False,export_extras=True,export_tangents=True)
    bpy.data.objects.remove(marker,do_unlink=True)
    bpy.data.objects.remove(low,do_unlink=True)
    bpy.data.objects.remove(root,do_unlink=True)
# Исходник остаётся редактируемым: high-poly и процедурный материал.
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'pilot-high.blend'))
report = {
    'seed': SEED,
    'blender': bpy.app.version_string,
    'high_triangles': sum(len(p.vertices) - 2 for p in high.data.polygons),
    'lods': stats,
    'animations': [],
    'shape_keys': [],
    'source': 'original procedural geometry and noise; no external media',
}
(out / 'build-report.json').write_text(json.dumps(report,indent=2)+'\n')
print('HF02_BUILD_COMPLETE',json.dumps(report))
