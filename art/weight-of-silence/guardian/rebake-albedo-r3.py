"""Перезапекает только albedo непрерывного камня, сохраняя проверенную сетку R2."""
import bpy,json,hashlib,math
from pathlib import Path
import numpy as np
out=Path('review/WS-03/guardian/sculpt-r3');source=Path('review/WS-03/guardian/sculpt-r2/aligned/guardian-editable.blend')
bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=1;scene.render.threads_mode='FIXED';scene.render.threads=3
low=bpy.data.objects['Guardian_LOD0'];original_material=low.data.materials[0]
def signature(mesh):
 return hashlib.sha256(repr(([tuple(v.co)for v in mesh.vertices],[tuple(p.vertices)for p in mesh.polygons],[tuple(x.uv)for x in mesh.uv_layers.active.data],[tuple(n.vector)for n in mesh.corner_normals])).encode()).hexdigest()
before=signature(low.data)
material=bpy.data.materials.new('R3 непрерывный пространственный камень');material.use_nodes=True;nodes=material.node_tree.nodes;nodes.clear();links=material.node_tree.links
coords=nodes.new('ShaderNodeTexCoord');scale=nodes.new('ShaderNodeVectorMath');scale.operation='SCALE';scale.inputs['Scale'].default_value=.18;links.new(coords.outputs['Object'],scale.inputs[0]);split=nodes.new('ShaderNodeSeparateXYZ');links.new(scale.outputs[0],split.inputs[0])
photo_path=Path('review/WS-02/assets/source/rock_surface/rock_surface_Diffuse_2k.jpg');photo=bpy.data.images.load(str(photo_path),check_existing=True)
weighted=[]
for axes,offset,weight in [('XZ',(0.173,.419,0),.5),('XY',(.533,.061,0),.3),('YZ',(.281,.673,0),.2)]:
 uv=nodes.new('ShaderNodeCombineXYZ');links.new(split.outputs[axes[0]],uv.inputs['X']);links.new(split.outputs[axes[1]],uv.inputs['Y']);add=nodes.new('ShaderNodeVectorMath');add.operation='ADD';links.new(uv.outputs[0],add.inputs[0]);add.inputs[1].default_value=offset
 texture=nodes.new('ShaderNodeTexImage');texture.image=photo;texture.extension='REPEAT';texture.projection='FLAT';links.new(add.outputs[0],texture.inputs['Vector']);mul=nodes.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;mul.inputs[2].default_value=(weight,weight,weight,1);links.new(texture.outputs['Color'],mul.inputs[1]);weighted.append(mul.outputs[0])
combined=weighted[0]
for color in weighted[1:]:
 add=nodes.new('ShaderNodeMixRGB');add.blend_type='ADD';add.inputs[0].default_value=1;links.new(combined,add.inputs[1]);links.new(color,add.inputs[2]);combined=add.outputs[0]
sat=nodes.new('ShaderNodeHueSaturation');sat.inputs['Saturation'].default_value=.20;sat.inputs['Value'].default_value=.76;links.new(combined,sat.inputs['Color'])
noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=.52;noise.inputs['Detail'].default_value=2;links.new(coords.outputs['Object'],noise.inputs['Vector']);ramp=nodes.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.2;ramp.color_ramp.elements[0].color=(.68,.78,.80,1);ramp.color_ramp.elements[1].position=.8;ramp.color_ramp.elements[1].color=(.94,1.01,1.02,1);links.new(noise.outputs['Fac'],ramp.inputs['Fac']);tint=nodes.new('ShaderNodeMixRGB');tint.blend_type='MULTIPLY';tint.inputs[0].default_value=1;links.new(sat.outputs[0],tint.inputs[1]);links.new(ramp.outputs['Color'],tint.inputs[2])
emission=nodes.new('ShaderNodeEmission');links.new(tint.outputs[0],emission.inputs['Color']);output=nodes.new('ShaderNodeOutputMaterial');links.new(emission.outputs[0],output.inputs['Surface'])
image=bpy.data.images.new('guardian-r3-basecolor',width=2048,height=2048,alpha=True);image.generated_color=(0,0,0,0);image.colorspace_settings.name='sRGB';target=nodes.new('ShaderNodeTexImage');target.image=image
for n in nodes:n.select=False
target.select=True;nodes.active=target
low.data.materials[0]=material;bpy.ops.object.select_all(action='DESELECT');low.hide_viewport=False;low.hide_render=False;low.select_set(True);bpy.context.view_layer.objects.active=low
scene.render.bake.use_selected_to_active=False;scene.render.bake.use_clear=True;scene.render.bake.margin=64;scene.render.bake.margin_type='EXTEND';bpy.ops.object.bake(type='EMIT')
pixels=np.empty(len(image.pixels),dtype=np.float32);image.pixels.foreach_get(pixels);pixels=pixels.reshape((2048,2048,4));rgb=pixels[:,:,:3].copy();valid=rgb.max(axis=2)>.002;mean=rgb[valid].mean(axis=0);missing=int((~valid).sum());padding_steps=0
# Cycles оставляет alpha=1 даже у пустых чёрных texels; alpha не является маской bake.
# Расширяется только незаписанный фон, значения реальных фотографических texels сохраняются.
# Многоуровневое расширение O(N) вместо сотен полноразмерных проходов.
layers=[(rgb.copy(),valid.copy())]
while not layers[-1][1].all() and min(layers[-1][1].shape)>1:
 values,mask=layers[-1];h,w=mask.shape
 counts=mask.reshape(h//2,2,w//2,2).sum(axis=(1,3))
 sums=(values*mask[:,:,None]).reshape(h//2,2,w//2,2,3).sum(axis=(1,3))
 coarse=sums/np.maximum(counts,1)[:,:,None];layers.append((coarse,counts>0))
padding_steps=len(layers)-1
filled=layers[-1][0]
for values,mask in reversed(layers[:-1]):
 expanded=np.repeat(np.repeat(filled,2,axis=0),2,axis=1)
 values[~mask]=expanded[~mask];filled=values
rgb=filled;valid=rgb.max(axis=2)>.002
if not valid.all():rgb[~valid]=mean
pixels[:,:,:3]=rgb;pixels[:,:,3]=1;image.pixels.foreach_set(pixels.reshape(-1));image.update();image.filepath_raw=str(out/'guardian-r3-basecolor.png');image.file_format='PNG';image.save();image.pack()
low.data.materials[0]=original_material
base=next(n for n in original_material.node_tree.nodes if n.type=='TEX_IMAGE' and n.image and n.image.name.startswith('guardian-basecolor'))
base.image=image
assert signature(low.data)==before,'Геометрия/UV/нормали изменились'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'guardian-r3-editable.blend'))
report={'sourceBlend':str(source),'sourceBlendSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'photo':str(photo_path),'photoSha256':hashlib.sha256(photo_path.read_bytes()).hexdigest(),'license':'CC0 1.0, Amal Kumar, Rock Surface / Poly Haven','meshUvNormalSignature':before,'unchanged':True,'imageSize':[2048,2048],'bake':'EMIT, self, CPU3threads,1sample','projection':'Непрерывные XY/XZ/YZ, фиксированное смешивание0.3/0.5/0.2; без зависимости от нормалей полигонов','paddingPixels':64,'unwrittenTexels':missing,'continuousPaddingSteps':padding_steps,'unwrittenAfterPadding':int((~valid).sum()),'validMean':mean.tolist()}
(out/'albedo-build-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(report)
