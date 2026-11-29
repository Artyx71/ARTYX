// Проверяет декодированные Meshopt, текстуры и пользовательские атрибуты без runtime-регистрации.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const modules=process.argv[2],staging=resolve(process.argv[3]),evidence=resolve(process.argv[4]);
const cached=createRequire(resolve(modules,'@gltf-transform/cli/package.json'));
const {NodeIO}=await import(pathToFileURL(cached.resolve('@gltf-transform/core')));
const {ALL_EXTENSIONS}=await import(pathToFileURL(cached.resolve('@gltf-transform/extensions')));
const {MeshoptDecoder}=await import(pathToFileURL(cached.resolve('meshoptimizer')));
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const report=[];
for(const name of ['silver-fish','polar-cod']){
 const pair=[];
 for(const compressed of [false,true]){
  const file=compressed?resolve(evidence,name+'-lod0-meshopt.glb'):resolve(staging,name+'-lod0.glb');
  const start=performance.now(),doc=await io.read(file),decodeMs=performance.now()-start;
  const root=doc.getRoot();assert.equal(root.listMeshes().length,1);assert.equal(root.listMaterials().length,1);assert.equal(root.listAnimations().length,0);
  const primitive=root.listMeshes()[0].listPrimitives()[0];assert(primitive.getAttribute('TANGENT'));
  const mark=primitive.getAttribute('_SCALEMASK');assert(mark);assert(mark.getArray() instanceof Float32Array);
  const values=[...new Set(mark.getArray())].sort();assert.deepEqual(values,[0,name==='silver-fish'?1:2]);
  const position=primitive.getAttribute('POSITION'),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  const node=root.listNodes().find(n=>n.getMesh()),matrix=node.getWorldMatrix();
  for(let i=0;i<position.getCount();i++){const v=position.getElement(i,[]);for(let k=0;k<3;k++){const n=matrix[k]*v[0]+matrix[4+k]*v[1]+matrix[8+k]*v[2]+matrix[12+k];min[k]=Math.min(min[k],n);max[k]=Math.max(max[k],n);}}
  const textures=root.listTextures().map(t=>({size:t.getSize(),bytes:t.getImage().length,sha256:createHash('sha256').update(t.getImage()).digest('hex')}));
  textures.forEach(t=>assert.deepEqual(t.size,[512,512]));
  pair.push({file,compressed,bytes:readFileSync(file).length,decodeMs,triangles:primitive.getIndices().getCount()/3,maskValues:values,nodeTransform:{translation:node.getTranslation(),scale:node.getScale()},bounds:{min,max},textures});
 }
 assert.equal(pair[0].triangles,pair[1].triangles);
 assert.deepEqual(pair[0].textures.map(t=>t.sha256).sort(),pair[1].textures.map(t=>t.sha256).sort());
 for(const bound of ['min','max'])pair[0].bounds[bound].forEach((v,i)=>assert(Math.abs(v-pair[1].bounds[bound][i])<.0001));
 report.push(...pair);
}
writeFileSync(resolve(evidence,'meshopt-decoded-report.json'),JSON.stringify(report,null,2));
console.log('PASS: plain/meshopt textures, FLOAT mask, bounds, tangents and topology; decode timings are one local sample');
