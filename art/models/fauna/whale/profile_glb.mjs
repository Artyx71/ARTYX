// Измерение реального SDK-разбора plain/Meshopt и структурного контракта; это не browser warmup.
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
const modules=process.argv[2];if(!modules)throw new Error('Нужен путь node_modules glTF Transform 4.5.0');
const imp=p=>import(pathToFileURL(modules+'/'+p).href);
const {NodeIO}=await imp('@gltf-transform/core/dist/index.js'),{ALL_EXTENSIONS}=await imp('@gltf-transform/extensions/dist/index.js'),{getBounds}=await imp('@gltf-transform/functions/dist/index.js'),{MeshoptDecoder}=await imp('meshoptimizer/meshopt_decoder.mjs');
await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const root=new URL('../../../../',import.meta.url),out=new URL('review/HF-04/quality-whale/',root),report={};
for(const name of ['staging/humpback-lod0.glb','humpback-lod0-meshopt.glb','staging/humpback-lod2.glb','humpback-lod2-meshopt.glb','staging/humpback-lod2-pbr-comparison.glb','staging/humpback-lod1.glb']){
 const file=new URL(name,out),timings=[];let doc;
 for(let i=0;i<6;i++){const start=performance.now();doc=await io.read(file.pathname);timings.push(performance.now()-start);}
 const r=doc.getRoot();report[name]={bytes:statSync(file).size,firstReadMs:timings[0],repeatReadMs:timings.slice(1),bounds:getBounds(r.listScenes()[0]),triangles:r.listMeshes().reduce((n,m)=>n+m.listPrimitives().reduce((s,p)=>s+p.getIndices().getCount()/3,0),0),uploadVertices:r.listMeshes().reduce((n,m)=>n+m.listPrimitives().reduce((s,p)=>s+p.getAttribute('POSITION').getCount(),0),0),materials:r.listMaterials().length,textures:r.listTextures().map(t=>({name:t.getName(),mime:t.getMimeType(),size:t.getSize(),bytes:t.getImage()?.byteLength})),meshes:r.listMeshes().map(m=>({name:m.getName(),primitives:m.listPrimitives().length,morphs:m.listPrimitives()[0].listTargets().length})),nodes:r.listNodes().map(n=>({name:n.getName(),translation:n.getTranslation(),rotation:n.getRotation(),scale:n.getScale(),mesh:n.getMesh()?.getName()}))};
 console.log(name,report[name].bytes,report[name].triangles,report[name].textures.length);
}
writeFileSync(new URL('glb-profile.json',out),JSON.stringify(report,null,2));
