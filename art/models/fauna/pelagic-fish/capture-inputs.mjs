import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fishGeometry } from '../../../../src/widgets/ocean-experience/scene/creatures/fish.ts';
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),'90691c71072fa127a73951dcfec036729e661fa0');
const dir=resolve('art/models/fauna/pelagic-fish/inputs');
const manifest={inputSHA:'90691c71072fa127a73951dcfec036729e661fa0',technicalBase:'5469860',species:{}};
for(const [species,name] of [['herring','silver-fish'],['cod','polar-cod']]){
 const item={};
 for(const detailed of [true,false]){
  const g=fishGeometry(species,detailed);g.computeBoundingBox();const lod=detailed?1:2;
  const json={species,name,lod,position:[...g.attributes.position.array],color:[...g.attributes.color.array],scaleMask:[...g.attributes.scaleMask.array],index:[...g.index.array],bounds:{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()}};
  const text=JSON.stringify(json);writeFileSync(dir+'/'+name+'-lod'+lod+'.json',text);item['lod'+lod]={tris:g.index.count/3,vertices:g.attributes.position.count,bounds:json.bounds,sha256:createHash('sha256').update(text).digest('hex')};
 }
 const from=resolve('review/HF-04/benthos-krill/archive-final/'+name+'.glb');copyFileSync(from,dir+'/'+name+'-before.glb');item.archive={source:from,sha256:createHash('sha256').update(readFileSync(from)).digest('hex')};manifest.species[name]=item;
}
writeFileSync(dir+'/manifest.json',JSON.stringify(manifest,null,2));
