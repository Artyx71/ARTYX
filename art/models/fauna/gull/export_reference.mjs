// Исходные геометрические буферы текущего генератора; имена согласованы до экспорта.
import {writeFileSync,mkdirSync} from 'node:fs';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {makeGull} from './inputs/gull-legacy.ts';
const out=new URL('../../../../review/HF-04/quality-gull/staging/',import.meta.url);mkdirSync(out,{recursive:true});
globalThis.FileReader=class{async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}};
for(const [detailed,name] of [[true,'baseline-close'],[false,'gull-lod1']]){
 const g=makeGull(detailed);g.group.name=name==='gull-lod1'?'Gull_LOD1':'Gull_BASELINE';
 g.wings.forEach((wing,i)=>{wing.name='gull_wing_'+i;wing.children.find(o=>o.isMesh).name='gull_wing_'+i+'_mesh';g.hands[i].name='gull_hand_'+i;g.hands[i].children[0].name='gull_hand_'+i+'_mesh';});g.tail.name='gull_tail';g.tail.children[0].name='gull_tail_mesh';g.group.children.find(o=>o.isMesh).name='gull_body_mesh';
 const raw=await new GLTFExporter().parseAsync(g.group,{binary:true,trs:true});writeFileSync(new URL(name+'.glb',out),new Uint8Array(raw));
}
