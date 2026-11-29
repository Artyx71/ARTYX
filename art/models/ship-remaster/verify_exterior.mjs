// Повторная проверка декодированных мешей, креплений, текстур и клипов всех трёх уровней.
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const [modules, directory, baselinePath] = process.argv.slice(2);
assert(modules && directory && baselinePath,'Нужны node_modules glTF Transform, каталог кандидата и исходный GLB 0530126');
const cached=createRequire(resolve(modules,'@gltf-transform/cli/package.json'));
const imported=name=>import(pathToFileURL(cached.resolve(name)));
const {NodeIO}=await imported('@gltf-transform/core');
const {ALL_EXTENSIONS}=await imported('@gltf-transform/extensions');
const {MeshoptDecoder}=await imported('meshoptimizer');
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const digest=data=>createHash('sha256').update(data).digest('hex');
function matrices(node){
 const base=node.getWorldMatrix();
 const ext=node.getExtension('EXT_mesh_gpu_instancing');
 if(!ext) return [base];
 const t=ext.getAttribute('TRANSLATION'),r=ext.getAttribute('ROTATION'),s=ext.getAttribute('SCALE');
 const count=ext.listAttributes()[0].getCount();
 return Array.from({length:count},(_,i)=>{
  const local=new Matrix4().compose(new Vector3().fromArray(t?.getElement(i,[])??[0,0,0]),new Quaternion().fromArray(r?.getElement(i,[])??[0,0,0,1]),new Vector3().fromArray(s?.getElement(i,[])??[1,1,1]));
  return new Matrix4().fromArray(base).multiply(local).elements;
 });
}
function geometry(document){
 const points=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 let triangles=0;
 for(const node of document.getRoot().listNodes()){
  if(!node.getMesh()) continue;
  for(const matrix of matrices(node)) for(const primitive of node.getMesh().listPrimitives()){
   triangles+=primitive.getIndices().getCount()/3;
   const position=primitive.getAttribute('POSITION');
   for(let i=0;i<position.getCount();i++){
    const p=new Vector3().fromArray(position.getElement(i,[])).applyMatrix4(new Matrix4().fromArray(matrix)).toArray();
    points.push(p);
    for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],p[axis]);max[axis]=Math.max(max[axis],p[axis]);}
   }
  }
 }
 return {points,min,max,triangles};
}
function animations(document){
 return document.getRoot().listAnimations().map(a=>({name:a.getName(),
  channels:a.listChannels().map(c=>({node:c.getTargetNode().getName(),path:c.getTargetPath(),
   input:digest(c.getSampler().getInput().getArray()),output:digest(c.getSampler().getOutput().getArray()),
  })),
 }));
}
function markers(document){
 return document.getRoot().listNodes().filter(n=>['entry','corridor','bridge','crt-screen'].includes(n.getName())).map(n=>({name:n.getName(),matrix:n.getWorldMatrix()}));
}
function error(before,after){
 const step=.003,bins=new Map();
 const bucket=p=>p.map(n=>Math.floor(n/step));
 for(const p of before){const k=bucket(p).join(','); if(!bins.has(k))bins.set(k,[]); bins.get(k).push(p);}
 let max=0;
 for(const p of after){
  const b=bucket(p);let best=Infinity;
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
   const group=bins.get([b[0]+x,b[1]+y,b[2]+z].join(','));
   if(!group)continue;
   for(const q of group)best=Math.min(best,Math.hypot(...p.map((v,i)=>v-q[i])));
  }
  assert(best<.003,'Превышена проверяемая погрешность '+best);
  max=Math.max(max,best);
 }
 return max;
}
const baselineFile=resolve(baselinePath);
const baselineBytes=await readFile(baselineFile);
const baseline=await io.read(baselineFile);
const expectedClips=animations(baseline),expectedMarkers=markers(baseline);
const baselineGeometry=geometry(baseline);
assert.equal(baselineGeometry.triangles,55872,'База должна быть исходным экстерьером до HF-05');
const reports=[];
for(const lod of ['lod0','lod1','lod2']){
 const beforeDoc=await io.read(resolve(directory,'staging',`wreck-exterior-${lod}.glb`));
 const afterDoc=await io.read(resolve(directory,'runtime',`wreck-exterior-${lod}.glb`));
 const before=geometry(beforeDoc),after=geometry(afterDoc);
 assert.equal(before.triangles,after.triangles);
 assert.deepEqual(animations(afterDoc),expectedClips);
 assert.deepEqual(markers(afterDoc),expectedMarkers);
 const images=doc=>doc.getRoot().listTextures().map(t=>digest(t.getImage()));
 assert.deepEqual(images(beforeDoc),images(afterDoc));
 assert.deepEqual(images(afterDoc),images(baseline));
 const worldError=error(before.points,after.points);
 const dimensions=after.max.map((value,i)=>value-after.min[i]);
 const baselineDimensions=baselineGeometry.max.map((value,i)=>value-baselineGeometry.min[i]);
 assert(dimensions.every((v,i)=>Math.abs(v-baselineDimensions[i])<.025),JSON.stringify({lod,dimensions,baselineDimensions}));
 const report={lod,baseline:{path:baselineFile,sha256:digest(baselineBytes),triangles:baselineGeometry.triangles},triangles:after.triangles,expandedUploadVertices:after.points.length,
  maxQuantizationErrorM:worldError,bounds:{min:after.min,max:after.max},dimensions,
  clips:expectedClips,markers:expectedMarkers,imageHashes:images(afterDoc)};
 reports.push(report);
 console.log(lod,after.triangles,after.points.length,worldError,dimensions);
}
await writeFile(resolve(directory,'semantic-report.json'),JSON.stringify(reports,null,2)+'\n');
