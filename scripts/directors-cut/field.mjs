import {readFile, writeFile} from "node:fs/promises";
import {MeshoptSimplifier, MeshoptEncoder} from "meshoptimizer";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {Vector3} from "three";
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready]);
for(const [file,budget] of [["silver-fish-field",380],["silver-fish-lod0",6800],["polar-cod-lod0",5800]]) {
 const path="public/models/cinematic/"+file+".glb";
 const data=await readFile(path);
 const end=20+data.readUint32LE(12);
 const json=JSON.parse(data.subarray(20,end));
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),"");
 let mesh;
 scene.traverse(m=>{if(m.isMesh)mesh=m});
 const pos=mesh.geometry.attributes.position, v=new Vector3(), points=new Float32Array(pos.count*3);
 for(let i=0;i<pos.count;i++)v.fromBufferAttribute(pos,i).toArray(points,i*3);
 const [lod,error]=MeshoptSimplifier.simplify(Uint32Array.from(mesh.geometry.index.array),points,3,budget*3,.009,["Permissive"]);
 const acc=json.accessors[json.meshes[0].primitives[0].indices];
 const view=json.bufferViews[acc.bufferView], ext=view.extensions.EXT_meshopt_compression;
 if (acc.count!==ext.count || ext.mode!=="TRIANGLES" || ext.byteStride!==2)throw Error(file);
 const encoded=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(lod.buffer,lod.byteOffset,lod.byteLength),lod.length,4);
 // Остальные атрибуты, схема упаковки и координаты текстуры не меняются.
 const start=ext.byteOffset||0;
 const tail=start+Math.ceil(ext.byteLength/4)*4;
 const bin=Buffer.concat([data.subarray(end+8,end+8+start),encoded,Buffer.alloc((4-encoded.length%4)%4),data.subarray(end+8+tail)]);
 for(const b of json.bufferViews)for(const e of [b,b.extensions?.EXT_meshopt_compression]){
  if(e?.buffer===0 && e.byteOffset>=tail)e.byteOffset+=bin.length-(data.length-end-8);
 }
 acc.count=ext.count=lod.length;
 view.byteLength=lod.length*2;
 ext.byteLength=encoded.length;
 json.buffers[0].byteLength=bin.length;
 const str=Buffer.from(JSON.stringify(json));
 const block=Buffer.concat([str,Buffer.alloc((4-str.length%4)%4,32)]);
 data.writeUInt32LE(28+block.length+bin.length,8);
 data.writeUInt32LE(block.length,12);
 data.writeUInt32LE(bin.length,end);
 await writeFile(path,Buffer.concat([data.subarray(0,20),block,data.subarray(end,end+8),bin]));
 console.log(file,mesh.geometry.index.count/3,lod.length/3,error);
}
