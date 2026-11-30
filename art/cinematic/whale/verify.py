import bpy,bmesh,json,math
from pathlib import Path
from mathutils import Vector
out=Path('review/CR-01/asset-pivot/whale').resolve();bpy.ops.wm.open_mainfile(filepath=str(out/'humpback-studio.blend'));mesh=bpy.data.objects['Humpback_Skin'];arm=bpy.data.objects['Humpback_Rig'];scene=bpy.context.scene
sums=[sum(g.weight for g in v.groups) for v in mesh.data.vertices];empty=sum(s<.999 for s in sums);error=max(abs(s-1) for s in sums)
assert empty==0 and error<1e-5,(empty,error)
bm=bmesh.new();bm.from_mesh(mesh.data);boundary=sum(e.is_boundary for e in bm.edges);nonmanifold=sum(not e.is_manifold for e in bm.edges);degenerate=sum(f.calc_area()<1e-12 for f in bm.faces);bm.free()
assert degenerate==0
tracks=arm.animation_data.nla_tracks;checks=[]
for track in tracks:
 for other in tracks:other.mute=other!=track
 samples=[]
 for frame in [1,13,25,37,49,61,73,85,97]:
  scene.frame_set(frame);evaluated=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());geo=evaluated.to_mesh();points=[list(geo.vertices[i].co) for i in range(0,len(geo.vertices),max(1,len(geo.vertices)//2000))];evaluated.to_mesh_clear();samples.append(points)
 closure=max((Vector(a)-Vector(b)).length for a,b in zip(samples[0],samples[-1]));motion=max((Vector(a)-Vector(b)).length for a,b in zip(samples[0],samples[4]));assert closure<.00002 and motion>.05,(closure,motion)
 checks.append({'clip':track.name,'loopMaxPointErrorM':closure,'maxQuarterCyclePointMotionM':motion,'sampledFrames':[1,13,25,37,49,61,73,85,97]})
report={'weights':{'unweighted':empty,'maxNormalizationError':error,'maxInfluences':max(len(v.groups) for v in mesh.data.vertices)},'topology':{'vertices':len(mesh.data.vertices),'edges':len(mesh.data.edges),'polygons':len(mesh.data.polygons),'boundaryEdges':boundary,'nonmanifoldEdges':nonmanifold,'degenerateFaces':degenerate},'clips':checks,'bones':len(arm.data.bones),'transforms':{'meshScale':list(mesh.scale),'armatureScale':list(arm.scale)}}
(out/'rig-validation.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
