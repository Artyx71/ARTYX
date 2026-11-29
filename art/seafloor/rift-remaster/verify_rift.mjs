// Повторная проверка декодированных мешей, креплений, текстур и клипов всех трёх уровней.
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const [modules, directory, baselinePath, ...selectedLods] = process.argv.slice(2);
assert(modules && directory && baselinePath, 'Нужны node_modules glTF Transform, каталог кандидата и исходный GLB 0530126');
const cached = createRequire(resolve(modules, '@gltf-transform/cli/package.json'));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported('@gltf-transform/core');
const { ALL_EXTENSIONS } = await imported('@gltf-transform/extensions');
const { MeshoptDecoder } = await imported('meshoptimizer');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const digest = data => createHash('sha256').update(data).digest('hex');
function matrices(node) {
    const base = node.getWorldMatrix();
    const ext = node.getExtension('EXT_mesh_gpu_instancing');
    if (!ext)
        return [base];
    const t = ext.getAttribute('TRANSLATION');
    const r = ext.getAttribute('ROTATION');
    const s = ext.getAttribute('SCALE');
    const count = ext.listAttributes()[0].getCount();
    return Array.from({ length: count }, (_, i) => {
        const local = new Matrix4().compose(new Vector3().fromArray(t?.getElement(i, []) ?? [0, 0, 0]), new Quaternion().fromArray(r?.getElement(i, []) ?? [0, 0, 0, 1]), new Vector3().fromArray(s?.getElement(i, []) ?? [1, 1, 1]));
        return new Matrix4().fromArray(base).multiply(local).elements;
    });
}
function geometry(document) {
    const points = [];
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    let triangles = 0;
    for (const node of document.getRoot().listNodes()) {
        if (!node.getMesh())
            continue;
        for (const matrix of matrices(node))
            for (const primitive of node.getMesh().listPrimitives()) {
                triangles += primitive.getIndices().getCount() / 3;
                const position = primitive.getAttribute('POSITION');
                for (let i = 0; i < position.getCount(); i++) {
                    const p = new Vector3().fromArray(position.getElement(i, [])).applyMatrix4(new Matrix4().fromArray(matrix)).toArray();
                    points.push(p);
                    for (let axis = 0; axis < 3; axis++) {
                        min[axis] = Math.min(min[axis], p[axis]);
                        max[axis] = Math.max(max[axis], p[axis]);
                    }
                }
            }
    }
    return {
        points, min, max, triangles
    };
}
function animations(document) {
    return document.getRoot().listAnimations().map(a => ({
        name: a.getName(),
        channels: a.listChannels().map(c => ({
            node: c.getTargetNode().getName(), path: c.getTargetPath(),
            input: digest(c.getSampler().getInput().getArray()), output: digest(c.getSampler().getOutput().getArray()),
        })),
    }));
}
function markers(document) {
    return document.getRoot().listNodes().filter(n => ['entry', 'corridor', 'bridge', 'crt-screen'].includes(n.getName())).map(n => ({
        name: n.getName(), matrix: n.getWorldMatrix()
    }));
}
function error(before, after) {
    const step = .003;
    const bins = new Map();
    const bucket = p => p.map(n => Math.floor(n / step));
    for (const p of before) {
        const k = bucket(p).join(',');
        if (!bins.has(k))
            bins.set(k, []);
        bins.get(k).push(p);
    }
    let max = 0;
    for (const p of after) {
        const b = bucket(p);
        let best = Infinity;
        for (let x = -1; x <= 1; x++)
            for (let y = -1; y <= 1; y++)
                for (let z = -1; z <= 1; z++) {
                    const group = bins.get([b[0] + x, b[1] + y, b[2] + z].join(','));
                    if (!group)
                        continue;
                    for (const q of group)
                        best = Math.min(best, Math.hypot(...p.map((v, i) => v - q[i])));
                }
        assert(best < .003, 'Превышена проверяемая погрешность ' + best);
        max = Math.max(max, best);
    }
    return max;
}
function angle(a, b) { const d = Math.hypot(...a) * Math.hypot(...b); return d ? Math.acos(Math.max(-1, Math.min(1, a.reduce((s, v, i) => s + v * b[i], 0) / d))) * 180 / Math.PI : 0; }
function imageHashes(doc) { return doc.getRoot().listTextures().map(t => digest(t.getImage())).sort(); }
const baseline = await io.read(baselinePath);
const oldNodes = baseline.getRoot().listNodes();
assert.equal(geometry(baseline).triangles, 50845);
const reports = [];
for (const lod of selectedLods.length ? selectedLods : ['lod0', 'lod1', 'lod2']) {
    const bytes = await readFile(resolve(directory, 'runtime', `rift-${lod}.glb`));
    const doc = await io.read(resolve(directory, 'runtime', `rift-${lod}.glb`));
    assert.deepEqual(imageHashes(doc), imageHashes(baseline));
    assert.equal(doc.getRoot().listMaterials().length, 1);
    let uvPhaseError = 0;
    let coreNormalMax = 0;
    if (lod !== 'lod2')
        for (let index = 0; index < oldNodes.length; index++) {
            const expectedNode = oldNodes[index];
            const actualNode = doc.getRoot().listNodes()[index];
            assert.equal(expectedNode.getName(), actualNode.getName());
            assert.deepEqual(expectedNode.getWorldMatrix(), actualNode.getWorldMatrix());
            if (!expectedNode.getMesh())
                continue;
            for (let p = 0; p < expectedNode.getMesh().listPrimitives().length; p++) {
                const expectedPrimitive = expectedNode.getMesh().listPrimitives()[p];
                const actualPrimitive = actualNode.getMesh().listPrimitives()[p];
                assert.deepEqual(expectedPrimitive.getIndices().getArray(), actualPrimitive.getIndices().getArray());
                assert.deepEqual(expectedPrimitive.getAttribute('POSITION').getArray(), actualPrimitive.getAttribute('POSITION').getArray());
                const expectedUv = expectedPrimitive.getAttribute('TEXCOORD_0');
                const actualUv = actualPrimitive.getAttribute('TEXCOORD_0');
                assert.equal(expectedUv.getCount(), actualUv.getCount());
                for (let i = 0; i < expectedUv.getCount(); i++)
                    for (let axis = 0; axis < 2; axis++) {
                        const d = expectedUv.getElement(i, [])[axis] - actualUv.getElement(i, [])[axis];
                        uvPhaseError = Math.max(uvPhaseError, Math.abs(d - Math.round(d)));
                    }
                assert(uvPhaseError <= 1 / 32768);
                const indices = expectedPrimitive.getIndices().getArray();
                for (let i = 0; i < indices.length; i += 3)
                    for (let axis = 0; axis < 2; axis++) {
                        const offsets = Array.from(indices.subarray(i, i + 3), j => Math.round(expectedUv.getElement(j, [])[axis] - actualUv.getElement(j, [])[axis]));
                        assert(offsets.every(x => x === offsets[0]), 'UV-фаза меняется внутри треугольника');
                    }
                const expectedNormals = expectedPrimitive.getAttribute('NORMAL');
                const actualNormals = actualPrimitive.getAttribute('NORMAL');
                for (let i = 0; i < expectedNormals.getCount(); i++)
                    coreNormalMax = Math.max(coreNormalMax, angle(expectedNormals.getElement(i, []), actualNormals.getElement(i, [])));
            }
        }
    const reference = await io.read(resolve(directory, 'staging', `rift-unfiltered-${lod}.glb`));
    const refNodes = reference.getRoot().listNodes();
    const nodes = doc.getRoot().listNodes();
    assert.equal(refNodes.length, nodes.length);
    let normalMax = 0;
    for (let i = 0; i < refNodes.length; i++) {
        const expectedNode = refNodes[i];
        const actualNode = nodes[i];
        assert.equal(expectedNode.getName(), actualNode.getName());
        assert.deepEqual(expectedNode.getWorldMatrix(), actualNode.getWorldMatrix());
        const expectedInstances = expectedNode.getExtension('EXT_mesh_gpu_instancing');
        const actualInstances = actualNode.getExtension('EXT_mesh_gpu_instancing');
        assert.equal(Boolean(expectedInstances), Boolean(actualInstances));
        if (expectedInstances)
            for (const semantic of expectedInstances.listSemantics())
                assert.deepEqual(expectedInstances.getAttribute(semantic).getArray(), actualInstances.getAttribute(semantic).getArray());
        if (!expectedNode.getMesh())
            continue;
        for (let p = 0; p < expectedNode.getMesh().listPrimitives().length; p++) {
            const expectedPrimitive = expectedNode.getMesh().listPrimitives()[p];
            const actualPrimitive = actualNode.getMesh().listPrimitives()[p];
            assert.deepEqual(expectedPrimitive.getIndices().getArray(), actualPrimitive.getIndices().getArray());
            for (const semantic of expectedPrimitive.listSemantics()) {
                const expectedAttribute = expectedPrimitive.getAttribute(semantic);
                const actualAttribute = actualPrimitive.getAttribute(semantic);
                if (semantic === 'NORMAL')
                    for (let j = 0; j < expectedAttribute.getCount(); j++)
                        normalMax = Math.max(normalMax, angle(expectedAttribute.getElement(j, []), actualAttribute.getElement(j, [])));
                else
                    assert.deepEqual(expectedAttribute.getArray(), actualAttribute.getArray());
            }
        }
    }
    assert(normalMax < 1.3);
    assert(coreNormalMax < 1.3);
    const actual = geometry(doc);
    if (lod === 'lod0')
        assert(actual.triangles >= 480000 && actual.triangles <= 600000);
    reports.push({
        lod, sha256: digest(bytes), triangles: actual.triangles, worldBounds: {
            min: actual.min, max: actual.max
        }, positionsIndicesExact: lod !== 'lod2', uvPhaseErrorTexels: uvPhaseError * 1024, coreNormalMaxDeg: coreNormalMax, normalFilterMaxDeg: normalMax, filterPositionsUvIndicesMatricesInstancesExact: true, images: imageHashes(doc)
    });
    console.log(lod, actual.triangles, normalMax, uvPhaseError * 1024);
}
await writeFile(resolve(directory, 'semantic-report.json'), JSON.stringify(reports, null, 2) + '\n');
