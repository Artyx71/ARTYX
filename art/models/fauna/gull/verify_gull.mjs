// Независимая проверка бюджетов, геометрии и численных локальных/мировых суставов.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,writeFileSync} from 'node:fs';
import * as T from 'three';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {makeGull} from './inputs/gull-legacy.ts';
const option=process.argv.indexOf('--evidence');
const out=option>=0?pathToFileURL(resolve(process.argv[option+1])+'/'):new URL('../../../../review/HF-04/quality-gull/',import.meta.url),report={};
const read=name=>{const raw=readFileSync(new URL('staging/'+name+'.glb',out)),len=raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,20+len).toString());return{raw,doc,bin:raw.subarray(28+len)};};
const pose=(g,phase)=>{const beat=phase===0?0:phase===1?Math.PI/2:3*Math.PI/2,burst=phase?1:0;for(let i=0;i<2;i++){const side=i===0?-1:1;g.wings[i].rotation.x=side*(-.15+.52*burst*Math.sin(beat));g.hands[i].rotation.x=side*(.14+.34*burst*Math.sin(beat-.86));g.hands[i].rotation.y=side*(.015+.17*burst*(.5+.5*Math.cos(beat)));}g.tail.rotation.z=.055*Math.sin(.5)+.06*burst*Math.cos(beat-.7);g.group.updateMatrixWorld(true);};
for(const [name,budget,min]of[['gull-lod0',100000,80000],['gull-lod1',5880,5880],['gull-lod2',1200,1000]])test('Бюджет и суставы '+name,()=>{
 const {raw,doc,bin}=read(name),tris=doc.meshes.reduce((n,m)=>n+m.primitives.reduce((s,p)=>s+doc.accessors[p.indices].count/3,0),0);assert.ok(tris>=min&&tris<=budget);assert.equal(doc.meshes.length,name==='gull-lod0'?8:6);assert.equal((doc.animations||[]).length,0);
 const nodes=doc.nodes.map(n=>{const o=new T.Group();o.name=n.name;o.position.fromArray(n.translation||[0,0,0]);o.quaternion.fromArray(n.rotation||[0,0,0,1]);o.scale.fromArray(n.scale||[1,1,1]);if(n.matrix)new T.Matrix4().fromArray(n.matrix).decompose(o.position,o.quaternion,o.scale);assert.ok(o.quaternion.angleTo(new T.Quaternion())<1e-6);assert.deepEqual(o.scale.toArray(),[1,1,1]);return o;});for(let i=0;i<nodes.length;i++)for(const j of doc.nodes[i].children||[])nodes[i].add(nodes[j]);const find=n=>nodes.find(o=>o.name===n),group=nodes[doc.scenes[doc.scene||0].nodes[0]],g={group,wings:[find('gull_wing_0'),find('gull_wing_1')],hands:[find('gull_hand_0'),find('gull_hand_1')],tail:find('gull_tail')},legacy=makeGull();
 for(const n of ['gull_body_mesh','gull_tail_mesh','gull_wing_0_mesh','gull_wing_1_mesh','gull_hand_0_mesh','gull_hand_1_mesh'])assert.ok(find(n).position.length()<1e-6);
 group.updateMatrixWorld(true);const neutral=nodes.map(o=>({name:o.name,matrixWorld:o.matrixWorld.toArray(),worldPosition:new T.Vector3().setFromMatrixPosition(o.matrixWorld).toArray()}));
 const phases=[];for(let phase=0;phase<3;phase++){pose(g,phase);pose(legacy,phase);let max=0;for(const [a,b] of [[...g.wings,...g.hands,g.tail],[...legacy.wings,...legacy.hands,legacy.tail]].reduce((a,list,i,arr)=>i?a:list.map((x,j)=>[x,arr[1][j]]),[]))for(let j=0;j<16;j++)max=Math.max(max,Math.abs(a.matrixWorld.elements[j]-b.matrixWorld.elements[j]));assert.ok(max<1e-7,String(max));phases.push({phase,maxWorldMatrixDelta:max});}
 let primary=0,tail=0;for(const n of doc.nodes){if(n.extras?.features){const f=JSON.parse(n.extras.features);primary+=f.filter(x=>x.kind==='primary').length;tail+=f.filter(x=>x.kind==='rectrix').length;}}
 if(name!=='gull-lod1'){assert.equal(primary,20);assert.equal(tail,11);}
 for(const m of doc.meshes)for(const p of m.primitives){assert.ok(p.attributes.NORMAL!==undefined);assert.ok(p.attributes.TEXCOORD_0!==undefined);const a=doc.accessors[p.attributes.POSITION],v=doc.bufferViews[a.bufferView];for(let j=0;j<a.count;j++)for(let k=0;k<3;k++)assert.ok(Number.isFinite(bin.readFloatLE((v.byteOffset||0)+(a.byteOffset||0)+j*(v.byteStride||12)+k*4)));}
 report[name]={neutralWorld:neutral,tris,bytes:raw.length,meshes:doc.meshes.length,materials:doc.materials.length,textures:(doc.textures||[]).length,primaryCount:primary,tailFeathers:tail,phases,nodes:doc.nodes.map((n,i)=>({name:n.name,parent:doc.nodes.find(p=>(p.children||[]).includes(i))?.name,translation:n.translation||[0,0,0],rotation:n.rotation||[0,0,0,1],scale:n.scale||[1,1,1]}))};writeFileSync(new URL('contract-report.json',out),JSON.stringify(report,null,2));
});
test('LOD1 повторяет геометрические буферы исходного distant без перемоделирования',()=>{
 const {doc,bin}=read('gull-lod1'),g=makeGull(false),map={'gull_body_mesh':g.group.children.find(o=>o.isMesh),'gull_tail_mesh':g.tail.children[0]};for(let i=0;i<2;i++){map['gull_wing_'+i+'_mesh']=g.wings[i].children.find(o=>o.isMesh);map['gull_hand_'+i+'_mesh']=g.hands[i].children[0];}
 const values=i=>{const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],size={5126:4,5125:4,5123:2,5121:1}[a.componentType],out=[];for(let n=0;n<a.count;n++)for(let c=0;c<width;c++){const p=(v.byteOffset||0)+(a.byteOffset||0)+n*(v.byteStride||size*width)+c*size;out.push(a.componentType===5126?bin.readFloatLE(p):a.componentType===5125?bin.readUInt32LE(p):a.componentType===5123?bin.readUInt16LE(p):bin.readUInt8(p));}return out;};
 for(const node of doc.nodes){if(node.mesh===undefined)continue;const source=map[node.name].geometry,p=doc.meshes[node.mesh].primitives[0];for(const [gltf,name] of [['POSITION','position'],['NORMAL','normal'],['TEXCOORD_0','uv']])assert.deepEqual(values(p.attributes[gltf]),Array.from(source.attributes[name].array));assert.deepEqual(values(p.indices),Array.from(source.index.array));}
});
