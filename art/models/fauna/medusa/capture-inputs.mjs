// Фиксирует собственную runtime-геометрию и точный контракт пульсации на входном SHA.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import * as T from 'three';
import { makeJelly, pulseJelly } from '../../../../src/widgets/ocean-experience/scene/creatures/jelly.ts';
const sha='25873faee6f11a73b5ad097cdda2fb61aede47a0';
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha);
const dir='art/models/fauna/medusa/inputs/';
for(const detailed of [true,false]){
 const j=makeJelly(detailed),parts=[];let organ=0;
 j.group.traverse(o=>{if(!o.geometry)return;const g=o.geometry;const name=o.name||(o.isLineSegments?'radial_canals':'organ_'+organ++);
 const pos=[...g.attributes.position.array],box=new T.Box3().setFromBufferAttribute(g.attributes.position);
 parts.push({name,type:o.isLineSegments?'LINES':'TRIANGLES',positions:pos,index:g.index?[...g.index.array]:null,colors:g.attributes.color?[...g.attributes.color.array]:null,colorSize:g.attributes.color?.itemSize||0,morph:(g.morphAttributes.position??[]).map(a=>[...a.array]),parent:o.parent.name,bounds:{min:box.min.toArray(),max:box.max.toArray()},material:{opacity:o.material.opacity,roughness:o.material.roughness??.5,metalness:o.material.metalness??0,color:o.material.color.toArray()},renderOrder:o.renderOrder});});
 const phases=[.9,5.3].map(a=>{pulseJelly(j,a);return{phase:a,bell:j.bell.scale.toArray(),strips:j.strips.scale.toArray(),weights:[...j.oral.morphTargetInfluences]};});
 writeFileSync(dir+(detailed?'before':'lod1')+'.json',JSON.stringify({inputSHA:sha,parts,phases}));
}
