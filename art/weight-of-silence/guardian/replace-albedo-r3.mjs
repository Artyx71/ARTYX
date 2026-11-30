import {createRequire}from'node:module';import{pathToFileURL}from'node:url';import{readFile,writeFile,mkdir}from'node:fs/promises';import{createHash}from'node:crypto';import assert from'node:assert/strict';
const require=createRequire(pathToFileURL(process.argv[2]+'/package.json'));
const{NodeIO}=await import(pathToFileURL(require.resolve('@gltf-transform/core')));
const{ALL_EXTENSIONS}=await import(pathToFileURL(require.resolve('@gltf-transform/extensions')));
const{MeshoptDecoder,MeshoptEncoder}=await import(pathToFileURL(require.resolve('meshoptimizer')));await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const sharp=require('sharp');
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const out='review/WS-03/guardian/sculpt-r3';await mkdir(out,{recursive:true});const image=await sharp(await readFile(`${out}/guardian-r3-basecolor.png`)).removeAlpha().webp({lossless:true,effort:6}).toBuffer();await writeFile(`${out}/guardian-r3-basecolor.webp`,image);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function structure(doc){
 const r=doc.getRoot();return{
 nodes:r.listNodes().map(n=>({name:n.getName(),matrix:n.getWorldMatrix()})),
 meshes:r.listMeshes().map(m=>({name:m.getName(),primitives:m.listPrimitives().map(p=>({mode:p.getMode(),indices:sha(new Uint8Array(p.getIndices().getArray().buffer,p.getIndices().getArray().byteOffset,p.getIndices().getArray().byteLength)),attributes:p.listSemantics().sort().map(key=>{const a=p.getAttribute(key);const data=a.getArray();return{key,type:a.getType(),component:a.getComponentType(),normalized:a.getNormalized(),count:a.getCount(),sha:sha(new Uint8Array(data.buffer,data.byteOffset,data.byteLength))}})}))})),animations:r.listAnimations().length,skins:r.listSkins().length};
}
const report=[];
for(const level of[0,1,2]){
 const source=`review/WS-03/guardian/sculpt-r2/aligned/guardian-lod${level}.glb`;const beforeBytes=await readFile(source);const doc=await io.read(source);const before=structure(doc);const material=doc.getRoot().listMaterials()[0];const texture=material.getBaseColorTexture();const oldTexture=sha(texture.getImage());const otherTextures=doc.getRoot().listTextures().filter(t=>t!==texture).map(t=>({name:t.getName(),sha256:sha(t.getImage())}));texture.setImage(image).setMimeType('image/webp');
 const output=`${out}/guardian-lod${level}.glb`;await io.write(output,doc);const after=await io.read(output);assert.deepEqual(structure(after),before,'Изменены атрибуты,индексы,UV,нормали или transforms');const afterOther=after.getRoot().listTextures().filter(t=>t!==after.getRoot().listMaterials()[0].getBaseColorTexture()).map(t=>({name:t.getName(),sha256:sha(t.getImage())}));assert.deepEqual(afterOther,otherTextures,'Изменены другие карты');
 const outputBytes=await readFile(output);report.push({level,source,sourceSha256:sha(beforeBytes),output,sha256:sha(outputBytes),bytes:outputBytes.length,geometryUvNormalTransformsExact:true,otherTexturesExact:true,baseColorBeforeSha256:oldTexture,baseColorAfterSha256:sha(image),structure:before});
}
await writeFile(`${out}/texture-replacement-report.json`,JSON.stringify(report,null,2)+'\n');console.log(report.map(({level,sha256,bytes})=>({level,sha256,bytes})));
