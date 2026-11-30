import {readFile,writeFile} from 'node:fs/promises';
import {PerspectiveCamera,Vector3} from 'three';
const assembly=JSON.parse(await readFile('review/WS-05/workspace/build/assembly-report.json'));
const data=JSON.parse(await readFile(process.argv[2] ?? 'review/WS-05/workspace/camera-probes.json'));
const rows=[];
for(const shot of data.shots){
 const camera=new PerspectiveCamera(shot.fov,shot.width/shot.height,.015,200);
 camera.position.fromArray(shot.eye);camera.lookAt(new Vector3().fromArray(shot.target));camera.updateMatrixWorld();
 const corners=assembly.screen.cornersWorldThree.map(p=>new Vector3().fromArray(p).project(camera).toArray());
 const pixels=corners.map(([x,y,z])=>[(x+1)*shot.width/2,(1-y)*shot.height/2,z]);
 rows.push({...shot,cornersNdc:corners,cornersPixels:pixels,boundsPixels:{min:[Math.min(...pixels.map(p=>p[0])),Math.min(...pixels.map(p=>p[1]))],max:[Math.max(...pixels.map(p=>p[0])),Math.max(...pixels.map(p=>p[1]))]},allVisible:corners.every(([x,y,z])=>Math.abs(x)<=1.025&&Math.abs(y)<=1.025&&Math.abs(z)<=1)});
}
await writeFile(process.argv[3] ?? 'review/WS-05/workspace/projection-report.json',JSON.stringify(rows,null,2)+'\n');
console.log(rows.map(r=>({layout:r.layout,second:r.second,bounds:r.boundsPixels,visible:r.allVisible})));
