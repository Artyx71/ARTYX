import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const [modules,output,...lods]=process.argv.slice(2);
const require=createRequire(resolve(modules,'@gltf-transform/cli/package.json'));
const load=name=>import(pathToFileURL(require.resolve(name)));
const {NodeIO}=await load('@gltf-transform/core');
const {ALL_EXTENSIONS}=await load('@gltf-transform/extensions');
const {meshopt,textureCompress,dedup,dequantize}=await load('@gltf-transform/functions');
const {MeshoptEncoder,MeshoptDecoder}=await load('meshoptimizer');
const sharp=(await load('sharp')).default;
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const report=[];
for(const lod of lods.length ? lods : ['lod0','lod1','lod2']){
 const input=join(output,`humpback-${lod}-animated.glb`);
 const document=await io.read(input);
 const before=document.getRoot();
 const animations=before.listAnimations().map(a=>({name:a.getName(),channels:a.listChannels().length}));
 const triangles=before.listMeshes().reduce((sum,m)=>sum+m.listPrimitives().reduce((n,p)=>n+p.getIndices().getCount()/3,0),0);
 await document.transform(dedup(),textureCompress({encoder:sharp,targetFormat:'webp',resize:lod==='lod2'?[1024,1024]:[2048,2048],quality:94}),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeNormal:12,quantizeWeight:10}));
 const target=join(output,`humpback-${lod}-meshopt.glb`);
 await io.write(target,document);
 const decoded=await io.read(target),root=decoded.getRoot();
 assert.deepEqual(root.listAnimations().map(a=>a.getName()),animations.map(a=>a.name));
 assert(root.listSkins().length===1);
 const weights=root.listMeshes()[0].listPrimitives()[0].getAttribute('WEIGHTS_0');
 let error=0;for(let i=0;i<weights.getCount();i++){const w=weights.getElement(i,[]);error=Math.max(error,Math.abs(w.reduce((a,b)=>a+b,0)-1));}
 const data=await readFile(target);
 const r={lod,triangles,bytes:data.length,animations,bones:root.listSkins()[0].listJoints().length,maxWeightNormalizationError:error,textures:root.listTextures().map(t=>({name:t.getName(),mimeType:t.getMimeType(),size:t.getSize()}))};
 report.push(r);console.log(r);
 if(lod==='lod0'){
  await decoded.transform(dequantize());
  for(const extension of decoded.getRoot().listExtensionsUsed())if(extension.extensionName==='EXT_meshopt_compression')extension.dispose();
  await io.write(join(output,'humpback-lod0-decoded.glb'),decoded);
 }
}
await writeFile(join(output,'packed-report.json'),JSON.stringify(report,null,2)+'\n');
