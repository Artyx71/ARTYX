// Проверяет ориентацию, замкнутость и отсутствие изменений формы/UV при развороте оболочек.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
const [modules, directory, lod = 'lod0', previous] = process.argv.slice(2);
assert(modules && directory);
const requireCached = createRequire(resolve(modules, '@gltf-transform/cli/package.json'));
const importModule = name => import(pathToFileURL(requireCached.resolve(name)));
const { NodeIO } = await importModule('@gltf-transform/core');
const { ALL_EXTENSIONS } = await importModule('@gltf-transform/extensions');
const { MeshoptDecoder } = await importModule('meshoptimizer');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(resolve(directory, 'staging', `rift-details-${lod}.glb`));
const rows = [];
function orientedSurface(primitive, reverse = false) {
    const positions = primitive.getAttribute('POSITION');
    const uvCoordinates = primitive.getAttribute('TEXCOORD_0');
    const indices = primitive.getIndices().getArray();
    const rows = [];
    for (let i = 0; i < indices.length; i += 3) {
        let corners = Array.from(indices.subarray(i, i + 3), index => JSON.stringify([positions.getElement(index, []), uvCoordinates.getElement(index, [])]));
        if (reverse)
            corners = [corners[0], corners[2], corners[1]];
        rows.push([JSON.stringify(corners), JSON.stringify([corners[1], corners[2], corners[0]]), JSON.stringify([corners[2], corners[0], corners[1]])].sort()[0]);
    }
    return rows.sort();
}
for (const mesh of doc.getRoot().listMeshes())
    for (const primitive of mesh.listPrimitives()) {
        const position = primitive.getAttribute('POSITION');
        const normals = primitive.getAttribute('NORMAL');
        const indices = primitive.getIndices().getArray();
        const edges = new Map();
        const directions = new Map();
        let volume = 0;
        let minNormalFacing = 1;
        for (let i = 0; i < indices.length; i += 3) {
            const points = Array.from(indices.subarray(i, i + 3), index => position.getElement(index, []));
            const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
            const bc = cross(points[1], points[2]);
            volume += points[0].reduce((s, v, k) => s + v * bc[k], 0) / 6;
            const normal = cross(points[1].map((v, k) => v - points[0][k]), points[2].map((v, k) => v - points[0][k]));
            const vertexNormals = Array.from(indices.subarray(i, i + 3), index => normals.getElement(index, []));
            const avg = [0, 1, 2].map(k => vertexNormals.reduce((s, v) => s + v[k], 0));
            if (Math.hypot(...normal) > 1e-10)
                minNormalFacing = Math.min(minNormalFacing, normal.reduce((s, v, k) => s + v * avg[k], 0) / (Math.hypot(...normal) * Math.hypot(...avg)));
            for (let j = 0; j < 3; j++) {
                const a = JSON.stringify(points[j]);
                const b = JSON.stringify(points[(j + 1) % 3]);
                const key = [a, b].sort().join('|');
                edges.set(key, (edges.get(key) ?? 0) + 1);
                directions.set(key, (directions.get(key) ?? 0) + (a < b ? 1 : -1));
            }
        }
        assert(volume > 0, mesh.getName() + ' отрицательный объём');
        assert([...edges.values()].every(count => count === 2), mesh.getName() + ' незамкнутая оболочка');
        assert([...directions.values()].every(sum => sum === 0), mesh.getName() + ' несогласованное направление соседних граней');
        assert(minNormalFacing > 0, mesh.getName() + ' нормаль направлена внутрь: ' + minNormalFacing);
        rows.push({
            mesh: mesh.getName(), triangles: indices.length / 3, signedVolume: volume, allEdgesIncidentFaces: 2, orientedEdgesConsistent: true, minNormalFacing
        });
    }
assert([16, 24].includes(rows.length));
let exactSurfaceReversed = null;
let instancesExact = null;
if (previous) {
    const before = await io.read(previous);
    const oldNodes = before.getRoot().listNodes();
    const nodes = doc.getRoot().listNodes();
    assert.equal(oldNodes.length, nodes.length);
    for (let i = 0; i < oldNodes.length; i++) {
        const expectedNode = oldNodes[i];
        const actualNode = nodes[i];
        assert.equal(expectedNode.getName(), actualNode.getName());
        assert.deepEqual(expectedNode.getWorldMatrix(), actualNode.getWorldMatrix());
        const expectedInstances = expectedNode.getExtension('EXT_mesh_gpu_instancing');
        const actualInstances = actualNode.getExtension('EXT_mesh_gpu_instancing');
        assert.equal(Boolean(expectedInstances), Boolean(actualInstances));
        if (expectedInstances)
            for (const semantic of expectedInstances.listSemantics())
                assert.deepEqual(expectedInstances.getAttribute(semantic).getArray(), actualInstances.getAttribute(semantic).getArray());
        if (expectedNode.getMesh())
            for (let p = 0; p < expectedNode.getMesh().listPrimitives().length; p++)
                assert.deepEqual(orientedSurface(expectedNode.getMesh().listPrimitives()[p], true), orientedSurface(actualNode.getMesh().listPrimitives()[p]));
    }
    exactSurfaceReversed = true;
    instancesExact = true;
}
await writeFile(resolve(directory, `shells-${lod}.json`), JSON.stringify({
    lod, exactSurfaceReversed, instancesExact, prototypes: rows
}, null, 2) + '\n');
console.log('PASS', lod, rows.length, 'оболочек', exactSurfaceReversed);
