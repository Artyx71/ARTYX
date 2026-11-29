// Реальный SDK-разбор plain/Meshopt без загрузки изображений на GPU.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {statSync,writeFileSync} from 'node:fs';
const modules=process.argv[2],imp=p=>import(pathToFileURL(modules+'/'+p).href);
const {NodeIO}=await imp('@gltf-transform/core/dist/index.js'),{ALL_EXTENSIONS}=await imp('@gltf-transform/extensions/dist/index.js'),{getBounds}=await imp('@gltf-transform/functions/dist/index.js'),{MeshoptDecoder}=await imp('meshoptimizer/meshopt_decoder.mjs');await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder}),out=process.argv[3]?pathToFileURL(resolve(process.argv[3])+'/'):new URL('../../../../review/HF-04/quality-gull/',import.meta.url),result={};
for(const name of ['staging/gull-lod0.glb','staging/gull-lod1.glb','staging/gull-lod2.glb','gull-lod0-meshopt.glb','gull-lod2-meshopt.glb']){
 const p=new URL(name,out);let doc;const times=[];for(let i=0;i<6;i++){const t=performance.now();doc=await io.read(p.pathname);times.push(performance.now()-t);}
 const r=doc.getRoot();result[name]={bytes:statSync(p).size,firstReadMs:times[0],repeatReadMs:times.slice(1),bounds:getBounds(r.listScenes()[0]),tris:r.listMeshes().reduce((n,m)=>n+m.listPrimitives().reduce((s,p)=>s+p.getIndices().getCount()/3,0),0),uploadVertices:r.listMeshes().reduce((n,m)=>n+m.listPrimitives().reduce((s,p)=>s+p.getAttribute('POSITION').getCount(),0),0),materials:r.listMaterials().length,textures:r.listTextures().map(t=>({name:t.getName(),size:t.getSize(),mime:t.getMimeType(),bytes:t.getImage()?.byteLength})),nodes:r.listNodes().map(n=>({name:n.getName(),translation:n.getTranslation(),rotation:n.getRotation(),scale:n.getScale()}))};
 console.log(name,result[name].bytes,result[name].tris,result[name].materials,result[name].textures.length);
}
writeFileSync(new URL('glb-profile.json',out),JSON.stringify(result,null,2));
