// Сжатие локальных кандидатов с проверкой текстур, анимации и экземпляров.
import assert from 'node:assert/strict';
import {removeOriginalRim,filteredRimIndices} from './rim_contract.mjs';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
const [modules, output, baselinePath,...selectedLods] = process.argv.slice(2);
assert(modules && output && baselinePath, 'Нужны node_modules glTF Transform 4.5.0 и каталог результата');
const cached=createRequire(resolve(modules,'@gltf-transform/cli/package.json'));
const imported=name=>import(pathToFileURL(cached.resolve(name)));
const {NodeIO}=await imported('@gltf-transform/core');
const {ALL_EXTENSIONS}=await imported('@gltf-transform/extensions');
const {meshopt,getBounds,copyToDocument,unpartition,dedup}=await imported('@gltf-transform/functions');
const {MeshoptEncoder,MeshoptDecoder}=await imported('meshoptimizer');
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function restoreExternalImages(packed, images) {
	if (!images.size) return packed;
	const length = packed.readUInt32LE(12);
	const doc = JSON.parse(packed.toString("utf8", 20, 20 + length));
	const payload = packed.subarray(28 + length);
	const removed = new Set();
 const matched = new Set();
	const ranges = [];
	for (const image of doc.images) {
		const view = doc.bufferViews[image.bufferView];
		assert.equal(view.buffer, 0);
		const from = view.byteOffset ?? 0;
		const until = from + view.byteLength;
		const asset = images.get(digest(payload.subarray(from, until)));
		if (!asset) continue;
		image.uri = asset.uri;
		matched.add(digest(payload.subarray(from, until)));
  if(!removed.has(image.bufferView))ranges.push([from, Math.ceil(until / 4) * 4]);
  removed.add(image.bufferView);
		delete image.bufferView;
	}
	assert.equal(matched.size, images.size);
	ranges.sort(([a], [b]) => a - b);
	const remap = new Map();
	doc.bufferViews = doc.bufferViews.filter((_, index) => {
		if (removed.has(index)) return false;
		remap.set(index, remap.size);
		return true;
	});

	// У Meshopt физическое смещение находится также в самом расширении bufferView.
	function update(value) {
		if (!value || typeof value !== "object") return;
		if ("bufferView" in value) {
			assert(remap.has(value.bufferView));
			value.bufferView = remap.get(value.bufferView);
		}
		if (value.buffer === 0 && "byteOffset" in value) {
			value.byteOffset -= ranges.reduce((size, [from, until]) =>
				size + (until <= value.byteOffset ? until - from : 0), 0);
		}
		for (const child of Object.values(value)) update(child);
	}
	update(doc);
	const chunks = [];
	let offset = 0;
	for (const [from, until] of ranges) {
		assert(from >= offset);
		chunks.push(payload.subarray(offset, from));
		offset = until;
	}
	chunks.push(payload.subarray(offset));
	const binary = Buffer.concat(chunks);
	doc.buffers[0].byteLength = binary.length;
	const json = Buffer.from(JSON.stringify(doc));
	const padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
	const header = Buffer.from(packed.subarray(0, 20));
	header.writeUInt32LE(28 + padded.length + binary.length, 8);
	header.writeUInt32LE(padded.length, 12);
	const binHeader = Buffer.alloc(8);
	binHeader.writeUInt32LE(binary.length);
	binHeader.write("BIN\0", 4);
	return Buffer.concat([header, padded, binHeader, binary]);
}


function summarize(doc){
 const root=doc.getRoot();
 const nodes=root.listNodes();
 const instanceCount=node=>{
  const ext=node.getExtension('EXT_mesh_gpu_instancing');
  return ext ? ext.listAttributes()[0].getCount() : 1;
 };
 return {
  triangles:nodes.filter(n=>n.getMesh()).reduce((sum,node)=>sum+instanceCount(node)*node.getMesh().listPrimitives().reduce((n,p)=>n+p.getIndices().getCount()/3,0),0),
  vertices:root.listMeshes().reduce((sum,m)=>sum+m.listPrimitives().reduce((n,p)=>n+p.getAttribute('POSITION').getCount(),0),0),
  primitives:root.listMeshes().reduce((sum,m)=>sum+m.listPrimitives().length,0),
  materials:root.listMaterials().length,
  instances:nodes.filter(n=>n.getExtension('EXT_mesh_gpu_instancing')).map(n=>({name:n.getName(),count:instanceCount(n)})),
  clips:root.listAnimations().map(a=>({name:a.getName(),samplers:a.listSamplers().map(s=>({input:digest(s.getInput().getArray()),output:digest(s.getOutput().getArray())}))})),
  markers:nodes.filter(n=>['entry','corridor','bridge','crt-screen'].includes(n.getName())).map(n=>({name:n.getName(),world:n.getWorldMatrix()})),
  bounds:getBounds(root.listScenes()[0]),
  images:root.listTextures().map(t=>({name:t.getName(),sha256:digest(t.getImage()),size:t.getSize(),mime:t.getMimeType()})),
 };
}
const reports=[];
await mkdir(resolve(output,'runtime'),{recursive:true});
for(const lod of selectedLods.length?selectedLods:['lod0','lod1','lod2']){
 const baseline=await io.read(resolve(baselinePath));
 const baseSummary=summarize(baseline);
 const rimRemoval=removeOriginalRim(baseline);
 const shared=new Map(baseline.getRoot().listTextures().filter(t=>t.getURI()).map(t=>[digest(t.getImage()),{uri:t.getURI(),bytes:t.getImage()}]));
 const details=await io.read(resolve(output,'staging',`interior-details-${lod}.glb`));
 for(const mesh of details.getRoot().listMeshes())for(const primitive of mesh.listPrimitives()){
  const material=primitive.getMaterial();
  if(!['getBaseColorTexture','getMetallicRoughnessTexture','getNormalTexture','getOcclusionTexture','getEmissiveTexture'].some(method=>material[method]()))primitive.setAttribute('TEXCOORD_0',null);
 }
 await details.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:15,quantizeNormal:12,quantizeTexcoord:16,quantizeGeneric:16}));
 const children=details.getRoot().getDefaultScene().listChildren();
 for(const extension of details.getRoot().listExtensionsUsed()){
  const added=baseline.createExtension(extension.constructor);if(extension.isRequired())added.setRequired(true);
 }
 const mapping=copyToDocument(baseline,details,children);
 for(const node of children)baseline.getRoot().getDefaultScene().addChild(mapping.get(node));
 await baseline.transform(dedup({propertyTypes:['Material','Texture']}),unpartition());
 let encoded=restoreExternalImages(Buffer.from(await io.writeBinary(baseline)),shared);
 const destination=resolve(output,'runtime',`wreck-interior-${lod}.glb`);
 await writeFile(destination,encoded);
 for(const image of shared.values()){
  const path=resolve(output,'runtime',image.uri);await mkdir(resolve(path,'..'),{recursive:true});await writeFile(path,image.bytes);
 }
 const result=await io.read(destination),after=summarize(result);
 assert.deepEqual(baseSummary.clips,after.clips);
 const original=await io.read(resolve(baselinePath));
 // Все исходные примитивы, включая выпуклое стекло CRT, сохраняют точные массивы.
 for(const [index,oldNode] of original.getRoot().listNodes().entries()){
  const newNode=result.getRoot().listNodes()[index];assert(newNode,'Потерян исходный узел');
  assert.equal(oldNode.getName(),newNode.getName());
  assert.deepEqual(oldNode.getWorldMatrix(),newNode.getWorldMatrix());
  if(!oldNode.getMesh())continue;
  for(let i=0;i<oldNode.getMesh().listPrimitives().length;i++){
   const a=oldNode.getMesh().listPrimitives()[i],b=newNode.getMesh().listPrimitives()[i];
   if(oldNode.getName()==='wreck-interior fittings'&&a.getMaterial().getName()==='Nickel')assert.deepEqual(filteredRimIndices(oldNode,a).kept,b.getIndices().getArray());
   else assert.deepEqual(a.getIndices().getArray(),b.getIndices().getArray());
   for(const semantic of a.listSemantics())assert.deepEqual(a.getAttribute(semantic).getArray(),b.getAttribute(semantic).getArray());
  }
 }
 reports.push({lod,baseline:{path:baselinePath,sha256:digest(await readFile(baselinePath))},after,bytes:encoded.length,gzipBytes:gzipSync(encoded).length,sha256:digest(encoded),originalGeometryExactExceptRim:true,removedOriginalRimTriangles:rimRemoval.removedTriangles});
 console.log(lod,after.triangles,encoded.length,gzipSync(encoded).length);
}
await writeFile(resolve(output,'runtime-report.json'),JSON.stringify(reports,null,2)+'\n');
