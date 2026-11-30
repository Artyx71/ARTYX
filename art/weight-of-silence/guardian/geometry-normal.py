"""Триангулирует неплоские полигоны и согласует сглаживание с реальными гранями."""
import bmesh,math

def align_geometry_normals(mesh):
 bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='BEAUTY',ngon_method='BEAUTY')
 boundary=[e for e in bm.edges if e.is_boundary]
 if boundary:bmesh.ops.holes_fill(bm,edges=boundary,sides=0)
 bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='BEAUTY',ngon_method='BEAUTY');bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free();mesh.update();mesh.set_sharp_from_angle(angle=math.radians(35));mesh.update()
 flat=set()
 for attempt in range(4):
  mesh.calc_loop_triangles();normals=[x.vector.copy()for x in mesh.corner_normals];bad={t.polygon_index for t in mesh.loop_triangles if min(t.normal.dot(normals[li])for li in t.loops)<.35}
  if not bad:break
  for index in bad:mesh.polygons[index].use_smooth=False
  flat|=bad;mesh.update()
 mesh.calc_loop_triangles();normals=[x.vector.copy()for x in mesh.corner_normals]
 for triangle in mesh.loop_triangles:
  for loop in triangle.loops:
   if triangle.normal.dot(normals[loop])<.35:normals[loop]=triangle.normal.copy()
 mesh.normals_split_custom_set(normals);mesh.update();mesh.calc_loop_triangles();normals=[x.vector.copy()for x in mesh.corner_normals];dots=[t.normal.dot(normals[li])for t in mesh.loop_triangles for li in t.loops]
 return {'flatFoldFaces':len(flat),'triangles':len(mesh.loop_triangles),'minimumCornerDot':min(dots),'negativeCorners':sum(d<0 for d in dots),'method':'Полная триангуляция,35° разрыв,плоские нормали на вырожденных складках сглаживания'}
