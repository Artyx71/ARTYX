// Единственное разрешённое исключение исходной геометрии: обод штурвала.
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
export const rimCenter=[1.35,1.20,-1.214],majorRadius=.335,minorRadius=.029,maskTolerance=.00025;
export function filteredRimIndices(node,primitive){
 const position=primitive.getAttribute('POSITION'),indices=primitive.getIndices().getArray();
 const matrix=new Matrix4().fromArray(node.getWorldMatrix()),point=new Vector3();
 const onRim=index=>{
  point.fromArray(position.getElement(index,[])).applyMatrix4(matrix);
  const radial=Math.hypot(point.x-rimCenter[0],point.y-rimCenter[1]);
  return Math.abs(Math.hypot(radial-majorRadius,point.z-rimCenter[2])-minorRadius)<maskTolerance;
 };
 const kept=[],removed=[];
 for(let i=0;i<indices.length;i+=3){
  const triangle=[indices[i],indices[i+1],indices[i+2]];
  (triangle.every(onRim)?removed:kept).push(...triangle);
 }
 assert.equal(removed.length/3,704,'Маска должна удалить только 704 исходных треугольника обода');
 return {kept:new indices.constructor(kept),removedTriangles:704,originalTriangles:indices.length/3};
}
export function removeOriginalRim(document){
 const node=document.getRoot().listNodes().find(n=>n.getName()==='wreck-interior fittings');assert(node);
 const primitive=node.getMesh().listPrimitives().find(p=>p.getMaterial().getName()==='Nickel');assert(primitive);
 const result=filteredRimIndices(node,primitive);
 // Новый accessor не меняет никаких исходных позиций, нормалей, UV или других индексов.
 const previous=primitive.getIndices();
 primitive.setIndices(previous.clone().setArray(result.kept));
 previous.dispose();
 return result;
}
