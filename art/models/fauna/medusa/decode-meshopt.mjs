// Сверяет именованные узлы, morph targets и мировые позы после декодирования Meshopt.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const [modules,stageArg,evidenceArg]=process.argv.slice(2),stage=resolve(stageArg),out=resolve(evidenceArg);
const require=createRequire(resolve(modules,'@gltf-transform/cli/package.json'));
const {NodeIO}=await import(pathToFileURL(require.resolve('@gltf-transform/core')));
const {ALL_EXTENSIONS}=await import(pathToFileURL(require.resolve('@gltf-transform/extensions')));
const {MeshoptDecoder}=await import(pathToFileURL(require.resolve('meshoptimizer')));await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
function stroke(phase){
 const ease=input=>{const t=Math.min(1,Math.max(0,input));return t*t*t*(t*(6*t-15)+10);};
 const cycle=phase/(2*Math.PI),t=cycle-Math.floor(cycle);
 return ease(t/.23)*(1-ease((t-.23)/.47));
}
const pair=[];
for(const compressed of [false,true]){
 const file=resolve(compressed?out:stage,compressed?'jelly-lod0-meshopt.glb':'jelly-lod0.glb');const start=performance.now(),doc=await io.read(file),decodeMs=performance.now()-start,root=doc.getRoot();
 const nodes=root.listNodes(),named=Object.fromEntries(nodes.map(n=>[n.getName(),n]));
 for(const name of ['jellyfish','mesoglea','trailing_tissues','gelatinous_umbrella','radial_canals','reproductive_organs','oral_arms','marginal_tentacles'])assert(named[name]);
 assert.equal(root.listAnimations().length,1);assert.equal(root.listAnimations()[0].getName(),'pulse');assert.equal(root.listAnimations()[0].listChannels().length,4);
 const frames=[];let tris=0;
 for(const phase of [0,.9,Math.PI/2,Math.PI,4.6,5.3]){
  const width=1-.108*stroke(phase),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const name of ['gelatinous_umbrella','radial_canals','reproductive_organs','oral_arms','marginal_tentacles']){
   const node=named[name],p=node.getMesh().listPrimitives()[0],position=p.getAttribute('POSITION'),targets=p.listTargets(),matrix=node.getWorldMatrix(),moving=['oral_arms','marginal_tentacles'].includes(name);
   assert.equal(targets.length,moving?2:0);if(moving)targets.forEach(t=>assert(t.getAttribute('POSITION')&&t.getAttribute('NORMAL')));
   if(phase===0)tris+=p.getIndices().getCount()/3;
   for(let i=0;i<position.getCount();i++){
    const v=position.getElement(i,[]);
    const angle=phase-(name==='oral_arms'?.48:1.02);
    for(let k=0;k<targets.length;k++){const d=targets[k].getAttribute('POSITION').getElement(i,[]),w=k===0?Math.cos(angle):Math.sin(angle);for(let j=0;j<3;j++)v[j]+=d[j]*w;}
    for(let k=0;k<3;k++){let n=matrix[k]*v[0]+matrix[4+k]*v[1]+matrix[8+k]*v[2]+matrix[12+k];n*=k===1?1+(moving ? .027*stroke(phase-.43) : .132*stroke(phase)):width;min[k]=Math.min(min[k],n);max[k]=Math.max(max[k],n);}
   }
  }
  frames.push({phase,min,max});
 }
 pair.push({file,compressed,bytes:readFileSync(file).length,sha256:createHash('sha256').update(readFileSync(file)).digest('hex'),decodeMs,triangles:tris,frames,nodes:nodes.map(n=>({name:n.getName(),parent:n.getParentNode()?.getName(),scale:n.getScale(),translation:n.getTranslation()}))});
}
assert.equal(pair[0].triangles,pair[1].triangles);
let maximumError=0;
pair[0].frames.forEach((f,i)=>{for(const bound of ['min','max'])f[bound].forEach((v,k)=>{maximumError=Math.max(maximumError,Math.abs(v-pair[1].frames[i][bound][k]));});});assert(maximumError<.0003,maximumError);
writeFileSync(resolve(out,'meshopt-decoded-report.json'),JSON.stringify({result:'PASS',maximumWorldPoseBoundsError:maximumError,pair},null,2));console.log('PASS: именованная иерархия, каналы pulse, POSITION/NORMAL morph и мировые позы после Meshopt');
