import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [modules,output]=process.argv.slice(2);
const require=createRequire(resolve(modules,'@gltf-transform/cli/package.json'));
const load=name=>import(pathToFileURL(require.resolve(name)));
const {NodeIO}=await load('@gltf-transform/core');const{ALL_EXTENSIONS}=await load('@gltf-transform/extensions');const{MeshoptDecoder}=await load('meshoptimizer');await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const results=[];
for(const lod of ['lod0','lod1','lod2']){
 const path=resolve(output,`humpback-${lod}-meshopt.glb`);const bytes=await readFile(path);const document=await io.read(path);const root=document.getRoot();const skin=root.listSkins()[0];const joints=skin.listJoints();
 let maxJoint=0,maxWeightError=0,unweighted=0,vertices=0;
 for(const mesh of root.listMeshes())for(const primitive of mesh.listPrimitives()){
  const ji=primitive.getAttribute('JOINTS_0'),w=primitive.getAttribute('WEIGHTS_0');vertices+=w.getCount();
  for(let i=0;i<w.getCount();i++){
   const weights=w.getElement(i,[]);const total=weights.reduce((sum,x)=>sum+x,0);maxWeightError=Math.max(maxWeightError,Math.abs(total-1));if(total<.99)unweighted++;
   for(const n of ji.getElement(i,[]))maxJoint=Math.max(maxJoint,n);
  }
 }
 assert(maxJoint<joints.length && !unweighted && maxWeightError<.003);
 const clips=root.listAnimations().map(a=>{
  let maxDifference=0;for(const channel of a.listChannels()){
   const output=channel.getSampler().getOutput();const first=output.getElement(0,[]),last=output.getElement(output.getCount()-1,[]);maxDifference=Math.max(maxDifference,...first.map((x,i)=>Math.abs(x-last[i])));
  }
  assert(maxDifference<.000001);return {name:a.getName(),channels:a.listChannels().length,maxEndpointDifference:maxDifference};
 });assert(clips.length===2);
 results.push({lod,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),vertices,joints:joints.map(j=>j.getName()),maxJointIndex:maxJoint,maxWeightNormalizationError:maxWeightError,unweighted,clips});
}
await writeFile(resolve(output,'glb-validation.json'),JSON.stringify(results,null,2)+'\n');console.log(results);
