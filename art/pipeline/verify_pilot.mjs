// Проверка исходного и декодированного GLB без изменения runtime проекта.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
const modules = process.argv[2];
const root = process.argv[3] || 'review/HF-02/staging';
const output = process.argv[4] || 'review/HF-02/asset/semantic-report.json';
const cached = createRequire(path.resolve(modules, '@gltf-transform/cli/package.json'));
const { NodeIO } = await import(pathToFileURL(cached.resolve('@gltf-transform/core')));
const { ALL_EXTENSIONS } = await import(pathToFileURL(cached.resolve('@gltf-transform/extensions')));
const { MeshoptDecoder } = await import(pathToFileURL(cached.resolve('meshoptimizer')));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const reports = [];
for (let lod=0;lod<3;lod++) {
  for (const variant of ['', '-meshopt']) {
    const file = path.join(root,`pilot-lod${lod}${variant}.glb`);
    const bytes = readFileSync(file);
    const doc = await io.read(file);
    const scene = doc.getRoot();
    const nodes = scene.listNodes();
    const panel = nodes.find(n=>n.getName()==='HF02_Panel');
    const marker = nodes.find(n=>n.getName()==='ATTACH_center');
    assert(panel && marker);
    assert.equal(marker.getParentNode(),panel);
    assert.deepEqual(panel.getTranslation(),[0,0,0]);
    assert.deepEqual(panel.getRotation(),[0,0,0,1]);
    assert.deepEqual(panel.getScale(),[1,1,1]);
    marker.getWorldTranslation().forEach((v,i)=>assert(Math.abs(v-[0,0.065,0][i])<1e-6));
    assert.equal(scene.listAnimations().length,0);
    assert.equal(scene.listMeshes().length,1);
    assert.equal(scene.listMaterials().length,1);
    let triangles=0,vertices=0;
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for (const n of nodes.filter(n=>n.getMesh())) {
      const matrix=n.getWorldMatrix();
      assert.equal(n.getParentNode(),panel);
      for (const p of n.getMesh().listPrimitives()) {
        assert(p.getAttribute('TEXCOORD_0') && p.getAttribute('NORMAL') && p.getAttribute('TANGENT'));
        assert.equal(p.listTargets().length,0);
        const pos=p.getAttribute('POSITION');
        vertices+=pos.getCount();
        triangles+=(p.getIndices()?.getCount()||pos.getCount())/3;
        for(let i=0;i<pos.getCount();i++) {
          const v=pos.getElement(i,[]);
          for(let k=0;k<3;k++) {
            const value=matrix[k]*v[0]+matrix[4+k]*v[1]+matrix[8+k]*v[2]+matrix[12+k];
            min[k]=Math.min(min[k],value);max[k]=Math.max(max[k],value);
          }
        }
      }
    }
    const expectedMin=[-0.6,-0.03,-0.4],expectedMax=[0.6,0.058,0.4];
    min.forEach((v,i)=>assert(Math.abs(v-expectedMin[i])<0.00015));
    max.forEach((v,i)=>assert(Math.abs(v-expectedMax[i])<0.00015));
    const mat=scene.listMaterials()[0];
    assert(mat.getBaseColorTexture() && mat.getNormalTexture() && mat.getMetallicRoughnessTexture());
    const textures=scene.listTextures().map(t=>({name:t.getName(),size:t.getSize(),bytes:t.getImage().byteLength,sha256:createHash('sha256').update(t.getImage()).digest('hex')}));
    for(const t of textures) assert.deepEqual(t.size,[256,256]);
    reports.push({file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),triangles,uploadVertices:vertices,bounds:{min,max},marker:marker.getWorldTranslation(),nodes:nodes.map(n=>({name:n.getName(),translation:n.getTranslation(),rotation:n.getRotation(),scale:n.getScale(),parent:n.getParentNode()?.getName()})),textures,extensions:scene.listExtensionsUsed().map(e=>e.extensionName)});
  }
}
for (let i=0;i<6;i+=2) {
 assert.equal(reports[i].triangles,reports[i+1].triangles);
 assert.deepEqual(reports[i].textures.map(t=>t.sha256),reports[i+1].textures.map(t=>t.sha256));
 if(i>0) assert(reports[i].triangles<reports[i-2].triangles);
}
writeFileSync(output,JSON.stringify(reports,null,2)+'\n');
console.log('PASS: 6 GLB, LOD, UV/tangent, PBR maps, dimensions, hierarchy, origin, marker, decoded Meshopt');
