// Декодирование Meshopt и сверка геометрии/узлов с несжатым кандидатом.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { writeFileSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
const cached = createRequire(path.resolve(process.argv[2], '@gltf-transform/cli/package.json'));
const { NodeIO } = await import(pathToFileURL(cached.resolve('@gltf-transform/core')));
const { ALL_EXTENSIONS } = await import(pathToFileURL(cached.resolve('@gltf-transform/extensions')));
const { MeshoptDecoder } = await import(pathToFileURL(cached.resolve('meshoptimizer')));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const root = 'review/HF-04/quality-benthos-krill/attempt2';
const report = [];
for (const lod of [0,1,2]) {
 const entries = [];
 for (const variant of ['staging', 'meshopt']) {
  const file = `${root}/${variant}/benthos-krill-lod${lod}.glb`;
  const start = performance.now();
  const doc = (await io.read(file)).getRoot();
  const ms = performance.now()-start;
  let triangles=0;
  const meshes={};
  for(const node of doc.listNodes().filter(n=>n.getMesh())) {
   const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
   let count=0;
   const m=node.getWorldMatrix();
   for(const p of node.getMesh().listPrimitives()) {
    count+=p.getIndices().getCount()/3;
    const pos=p.getAttribute('POSITION');
    for(let i=0;i<pos.getCount();i++) {
     const p=pos.getElement(i,[]);
     for(let k=0;k<3;k++) {
      const v=m[k]*p[0]+m[4+k]*p[1]+m[8+k]*p[2]+m[12+k];
      min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);
     }
    }
   }
   triangles+=count;
   meshes[node.getName()]={count,min,max};
  }
  entries.push({variant,bytes:statSync(file).size,readAndDecodeMs:ms,triangles,meshes});
 }
 assert.equal(entries[0].triangles,entries[1].triangles);
 assert.deepEqual(Object.keys(entries[0].meshes).sort(),Object.keys(entries[1].meshes).sort());
 let maxBoundDelta=0;
 for(const [name,a] of Object.entries(entries[0].meshes)) {
  const b=entries[1].meshes[name]; assert.equal(a.count,b.count);
  for(const bound of ['min','max']) for(let k=0;k<3;k++) maxBoundDelta=Math.max(maxBoundDelta,Math.abs(a[bound][k]-b[bound][k]));
 }
 assert.ok(maxBoundDelta<.001, String(maxBoundDelta));
 report.push({lod,maxBoundDelta,entries});
}
writeFileSync(`${root}/meshopt/decode-report.json`,JSON.stringify(report,null,2)+'\n');
console.log('PASS: Meshopt decode, имена, треугольники и габариты всех 3 bundles; отклонение < 1 мм.');
