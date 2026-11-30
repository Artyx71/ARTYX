import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Matrix4,Vector3,Box3} from 'three';
const modules=process.argv[2];const folder='review/WS-05/workspace/build';
const require=createRequire(pathToFileURL(modules+'/package.json'));
const {NodeIO}=await import(pathToFileURL(require.resolve('@gltf-transform/core')));
const {ALL_EXTENSIONS}=await import(pathToFileURL(require.resolve('@gltf-transform/extensions')));
const {MeshoptDecoder}=await import(pathToFileURL(require.resolve('meshoptimizer')));await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const file=folder+'/workspace.glb';const bytes=await readFile(file);const doc=await io.read(file);const root=doc.getRoot();const bounds=new Box3();const meshes=[];
for(const node of root.listNodes()){
 const mesh=node.getMesh();if(!mesh)continue;
 const matrix=new Matrix4().fromArray(node.getWorldMatrix());
 for(const primitive of mesh.listPrimitives()){
  const pos=primitive.getAttribute('POSITION');const pts=[];
  for(let i=0;i<pos.getCount();i++){const point=new Vector3().fromArray(pos.getElement(i,[])).applyMatrix4(matrix);bounds.expandByPoint(point);if(node.getName()==='DisplaySurface')pts.push(point.toArray());}
  meshes.push({name:node.getName(),triangles:primitive.getIndices().getCount()/3,vertices:pos.getCount(),material:primitive.getMaterial().getName(),...(pts.length?{screenCornersLocalThree:pts}:{})});
 }
}
const report={path:file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),boundsLocalThree:{min:bounds.min.toArray(),max:bounds.max.toArray()},triangles:meshes.reduce((s,m)=>s+m.triangles,0),primitives:meshes.length,materials:root.listMaterials().length,animations:root.listAnimations().length,skins:root.listSkins().length,meshes,textures:root.listTextures().map(t=>({name:t.getName(),mimeType:t.getMimeType(),size:t.getSize()}))};
await writeFile(folder+'/packed-report.json',JSON.stringify(report,null,2)+'\n');console.log({sha256:report.sha256,bytes:report.bytes,triangles:report.triangles,primitives:report.primitives,materials:report.materials});
