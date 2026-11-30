// Дискретный клиренс staging GLB через действующий скелет и прежний мировой маршрут.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
import {bindWhaleSpine,poseWhaleSpine} from '../../../../src/widgets/ocean-experience/scene/creatures/whale-motion.ts';
import {strokeEffort,whaleRoutePose,whaleSteering} from '../../../../src/widgets/ocean-experience/scene/creatures/whale-route.ts';
import {iceBlocks,floorHeight,ledges} from '../../../../src/widgets/ocean-experience/scene/environment/layout.ts';
import {cameraPose} from '../../../../src/widgets/ocean-experience/scene/camera/route.ts';
const root=new URL('../../../../',import.meta.url),out=process.env.ARTYX_WHALE_EVIDENCE
 ? pathToFileURL(process.env.ARTYX_WHALE_EVIDENCE.replace(/\/$/,'')+'/') : new URL('review/HF-04/quality-whale/',root);
const lod=process.argv[2]||'lod0',localTime=process.argv[3]===undefined?undefined:Number(process.argv[3]);
const raw=readFileSync(new URL(`staging/humpback-${lod}.glb`,out));const len=raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,20+len).toString()),bin=raw.subarray(28+len);
// Blender экспортирует нулевые части морфов sparse accessors — читаем их явно.
const read=(viewIndex,type,width,count,offset=0)=>{
 const view=doc.bufferViews[viewIndex],bytes={5126:4,5125:4,5123:2,5121:1}[type],result=[];
 for(let j=0;j<count;j++)for(let k=0;k<width;k++){
  const p=(view.byteOffset||0)+offset+j*(view.byteStride||width*bytes)+k*bytes;
  result.push(type===5126?bin.readFloatLE(p):type===5125?bin.readUInt32LE(p):type===5123?bin.readUInt16LE(p):bin.readUInt8(p));
 }return result;
};
const accessor=i=>{
 const a=doc.accessors[i],width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
 const result=a.bufferView===undefined?new Array(a.count*width).fill(0):read(a.bufferView,a.componentType,width,a.count,a.byteOffset||0);
 if(a.sparse){const sp=a.sparse,idx=read(sp.indices.bufferView,sp.indices.componentType,1,sp.count,sp.indices.byteOffset||0),values=read(sp.values.bufferView,a.componentType,width,sp.count,sp.values.byteOffset||0);for(let n=0;n<sp.count;n++)for(let k=0;k<width;k++)result[idx[n]*width+k]=values[n*width+k];}
 return result;
};
const nodes=doc.nodes.map(n=>{let o;if(n.mesh!==undefined){const p=doc.meshes[n.mesh].primitives[0],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(accessor(p.attributes.POSITION),3));if(p.targets){g.morphTargetsRelative=true;g.morphAttributes.position=p.targets.map(t=>new T.Float32BufferAttribute(accessor(t.POSITION),3));}o=new T.Mesh(g,new T.MeshBasicMaterial());}else o=new T.Group();o.name=n.name||'';o.position.fromArray(n.translation||[0,0,0]);o.quaternion.fromArray(n.rotation||[0,0,0,1]);o.scale.fromArray(n.scale||[1,1,1]);return o;});
for(let i=0;i<nodes.length;i++)for(const child of doc.nodes[i].children||[])nodes[i].add(nodes[child]);
const find=name=>nodes.find(n=>n.name===name),group=nodes[doc.scenes[doc.scene||0].nodes[0]],animal={group,hull:find('humpback_body'),flukes:find('flukes'),dorsalFin:find('dorsal_fin'),flippers:[find('pectoral_0'),find('pectoral_1')],lobes:[find('fluke_blade_0'),find('fluke_blade_1')]};
bindWhaleSpine(animal);
const work=mkdtempSync('/home/artyx/.cache/artyx-hf-work/whale/clearance-'),point=new T.Vector3(),direction=new T.Vector3(),eye=new T.Vector3(),data=[];cameraPose(2,true,1.6,eye,new T.Vector3());let minFloor=Infinity;const seconds=310,step=.23;
try{
 for(let time=localTime??0;time<(localTime===undefined?seconds:localTime+.00001);time+=step){const phase=whaleRoutePose(time,group.position,direction);group.rotation.set(-.32*whaleSteering(time)+.025*strokeEffort(time)*Math.cos(phase-.5),Math.atan2(direction.z,-direction.x),-Math.asin(direction.y)-.047*Math.cos(phase-.38),'YXZ');poseWhaleSpine(animal,phase,strokeEffort(time),whaleSteering(time));group.updateMatrixWorld(true);group.traverse(part=>{if(!part.isMesh)return;const stride=localTime===undefined?Math.max(1,Math.floor(part.geometry.attributes.position.count/160)):1;for(let i=0;i<part.geometry.attributes.position.count;i+=stride){part.getVertexPosition(i,point).applyMatrix4(part.matrixWorld);minFloor=Math.min(minFloor,point.y-floorHeight(point.x,point.z));data.push(time,point.x,point.y,point.z);}});}
 execFileSync(process.execPath,['art/models/fauna/whale/decode_collision.mjs',process.env.ARTYX_GLTF_MODULES,join(work,'models')],{stdio:'inherit'});
 writeFileSync(join(work,'surface.bin'),Buffer.from(new Float32Array(data).buffer));writeFileSync(join(work,'scene.json'),JSON.stringify({iceBlocks,ledges:ledges.map(([x,z,a,w,h],i)=>({x,z,a,w,h,y:floorHeight(x,z)-.38*h,rx:.027*Math.sin(i*3.2),rz:.042*Math.cos(i)})),camera:eye.toArray(),seconds,step,sampleMode:localTime===undefined?'route':'snapshot',sampleTime:localTime??null,sampledSurfacePoints:data.length/4,minFloor}));
 execFileSync(process.env.BLENDER||'/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender',['-b','-t','2','--python-exit-code','1','-P','art/models/fauna/whale/clearance_bvh.py','--',work,lod+(localTime===undefined?'':'-local')],{stdio:'inherit'});
}finally{rmSync(work,{recursive:true,force:true});}
