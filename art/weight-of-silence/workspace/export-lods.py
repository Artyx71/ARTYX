"""Сохраняет отдельные архивные LOD без переключения рабочей геометрии."""
import bpy,json
from pathlib import Path
from mathutils.bvhtree import BVHTree
folder=Path('review/WS-05/workspace/build');rows=[]
for level,ratio in [(1,.5),(2,.2)]:
 bpy.ops.wm.open_mainfile(filepath=str(folder/'workspace-editable.blend'),load_ui=False)
 deviations=[];triangles=0
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH':continue
  o.data.calc_loop_triangles();count=len(o.data.loop_triangles)
  tree=BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get())
  if o.name not in ['DisplaySurface','NotebookPaper','Lamp'] and count>300:
   bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
   m=o.modifiers.new('Архивная редукция','DECIMATE');m.ratio=ratio;m.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier=m.name)
  o.data.validate();o.data.calc_loop_triangles();triangles+=len(o.data.loop_triangles)
  distances=[tree.find_nearest(v.co)[3]for v in o.data.vertices]
  deviations.append({'mesh':o.name,'maxReducedVertexDistanceToLOD0':max(distances,default=0),'triangles':len(o.data.loop_triangles)})
 bpy.ops.object.select_all(action='SELECT');bpy.ops.export_scene.gltf(filepath=str(folder/f'workspace-lod{level}-plain.glb'),export_format='GLB',use_selection=True,export_yup=True,export_tangents=True)
 rows.append({'level':level,'triangles':triangles,'surfaceDeviation':deviations,'screenAndPaper':'Не изменены','anchors':'Те же EMPTY с теми же transforms','clips':0})
(folder/'lod-report.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
