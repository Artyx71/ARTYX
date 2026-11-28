import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {makeFish,makeGull,makeWhale} from './anatomy.ts';
import {makeJelly} from './jelly.ts';

// В Node.js Blob уже доступен; экспортеру нужен событийный интерфейс FileReader.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}
};
const dir=fileURLToPath(new URL('../../../../../art/models/fauna/',import.meta.url));
await mkdir(dir,{recursive:true});
const whale=makeWhale();
whale.hull.name='humpback_body';
whale.flukes.name='flukes';
whale.flippers.forEach((part,i)=>{part.name='pectoral_'+i;});
const t=Array.from({length:65},(_,i)=>i*Math.PI*2/(64*1.05));
const tracks=[
  new T.NumberKeyframeTrack('humpback_body.morphTargetInfluences',t,t.map(v=>Math.sin(v*1.05))),
  new T.VectorKeyframeTrack('flukes.position',t,t.flatMap(v=>[6.36,.24+.66*Math.sin(v*1.05),0])),
  new T.QuaternionKeyframeTrack('flukes.quaternion',t,t.flatMap(v=>new T.Quaternion().setFromEuler(new T.Euler(0,0,.246*Math.sin(v*1.05))).toArray())),
  ...whale.flippers.map((part,i)=>new T.QuaternionKeyframeTrack(part.name+'.quaternion',t,t.flatMap(v=>new T.Quaternion().setFromEuler(new T.Euler((i===0?1:-1)*.13*Math.cos(v*1.05-.7),0,0)).toArray())))
];
const fish=new T.Mesh(makeFish(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));
for(const [name,model,clips] of [['humpback',whale.group,[new T.AnimationClip('swim',-1,tracks)]],['gull',makeGull().group,[]],['silver-fish',fish,[]],['jellyfish',makeJelly().group,[]]]){
  model.name=name;
  const buffer=await new GLTFExporter().parseAsync(model,{binary:true,animations:clips});
  await writeFile(dir+name+'.glb',new Uint8Array(buffer));
}
