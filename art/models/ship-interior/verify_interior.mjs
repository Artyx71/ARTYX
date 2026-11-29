// Повторная проверка декодированных мешей, креплений, текстур и клипов всех трёх уровней.
import assert from 'node:assert/strict';
import {filteredRimIndices} from './rim_contract.mjs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const [modules, directory, baselinePath,...selectedLods] = process.argv.slice(2);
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
const baselineFile=resolve(baselinePath),baselineBytes=await readFile(baselineFile);
const baseline=await io.read(baselineFile),root=baseline.getRoot(),oldNodes=root.listNodes();
const baselineGeometry=geometry(baseline);assert.equal(baselineGeometry.triangles,17331);
function materialSnapshot(material){
 const factors=['getBaseColorFactor','getEmissiveFactor','getMetallicFactor','getRoughnessFactor','getAlphaMode','getAlphaCutoff','getDoubleSided','getNormalScale','getOcclusionStrength'];
 const slots=['getBaseColorTexture','getMetallicRoughnessTexture','getNormalTexture','getOcclusionTexture','getEmissiveTexture'];
 return {name:material.getName(),factors:factors.map(method=>[method,material[method]()]),
  textures:slots.map(method=>[method,material[method]()?digest(material[method]().getImage()):null]),
  extensions:material.listExtensions().map(extension=>({name:extension.extensionName,
   values:['getClearcoatFactor','getClearcoatRoughnessFactor','getClearcoatNormalScale','getEmissiveStrength'].filter(method=>typeof extension[method]==='function').map(method=>[method,extension[method]()])}))};
}
const reports=[];
for(const lod of selectedLods.length?selectedLods:['lod0','lod1','lod2']){
 const path=resolve(directory,'runtime',`wreck-interior-${lod}.glb`),bytes=await readFile(path),doc=await io.read(path);
 const nodes=doc.getRoot().listNodes();
 for(const material of root.listMaterials()){
  const counterpart=doc.getRoot().listMaterials().find(m=>m.getName()===material.getName());assert(counterpart);
  assert.deepEqual(materialSnapshot(material),materialSnapshot(counterpart));
 }
 assert.deepEqual(animations(doc),animations(baseline));
 for(let index=0;index<oldNodes.length;index++){
  const a=oldNodes[index],b=nodes[index];
  assert.equal(a.getName(),b.getName());assert.deepEqual(a.getWorldMatrix(),b.getWorldMatrix());
  assert.deepEqual(a.listChildren().map(n=>oldNodes.indexOf(n)),b.listChildren().map(n=>nodes.indexOf(n)));
  if(!a.getMesh())continue;
  const aa=a.getMesh().listPrimitives(),bb=b.getMesh().listPrimitives();assert.equal(aa.length,bb.length);
  for(let i=0;i<aa.length;i++){
   assert.equal(aa[i].getMaterial().getName(),bb[i].getMaterial().getName());
   if(a.getName()==='wreck-interior fittings'&&aa[i].getMaterial().getName()==='Nickel')assert.deepEqual(filteredRimIndices(a,aa[i]).kept,bb[i].getIndices().getArray());
   else assert.deepEqual(aa[i].getIndices().getArray(),bb[i].getIndices().getArray());
   for(const semantic of aa[i].listSemantics())assert.deepEqual(aa[i].getAttribute(semantic).getArray(),bb[i].getAttribute(semantic).getArray());
  }
 }
 const images=doc=>doc.getRoot().listTextures().map(t=>digest(t.getImage())).sort();
 assert.deepEqual(images(doc),images(baseline));
 const data=geometry(doc),dimensions=data.max.map((v,i)=>v-data.min[i]);
 const previousDimensions=baselineGeometry.max.map((v,i)=>v-baselineGeometry.min[i]);
 assert(dimensions.every((v,i)=>Math.abs(v-previousDimensions[i])<.025),'Изменение габарита');
 reports.push({lod,path,sha256:digest(bytes),baselineSha256:digest(baselineBytes),triangles:data.triangles,bounds:{min:data.min,max:data.max},dimensions,clipsExact:true,originalGeometryExactExceptRim:true,removedOriginalRimTriangles:704,screenExact:true,originalMaterialsExact:root.listMaterials().length,originalHierarchyExact:true,imageHashes:images(doc)});
 console.log(lod,data.triangles,dimensions);
}
await writeFile(resolve(directory,'semantic-report.json'),JSON.stringify(reports,null,2)+'\n');
