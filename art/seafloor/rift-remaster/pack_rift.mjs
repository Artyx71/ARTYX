// Упаковка слоистой геологии с точным сохранением основания и трёх JPEG.
import assert from 'node:assert/strict';
import { compactUvIslands } from './uv_islands.mjs';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
const [modules, output, baselinePath, ...selectedLods] = process.argv.slice(2);
assert(modules && output && baselinePath, 'Нужны node_modules glTF Transform 4.5.0 и каталог результата');
const cached = createRequire(resolve(modules, '@gltf-transform/cli/package.json'));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await imported('@gltf-transform/extensions');
const { meshopt, getBounds, copyToDocument, unpartition, prune, dedup } = await imported('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await imported('meshoptimizer');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder
});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function summarize(doc) {
    const root = doc.getRoot();
    const nodes = root.listNodes();
    const instanceCount = node => {
        const ext = node.getExtension('EXT_mesh_gpu_instancing');
        return ext ? ext.listAttributes()[0].getCount() : 1;
    };
    return {
        triangles: nodes.filter(n => n.getMesh()).reduce((sum, node) => sum + instanceCount(node) * node.getMesh().listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0), 0),
        vertices: root.listMeshes().reduce((sum, m) => sum + m.listPrimitives().reduce((n, p) => n + p.getAttribute('POSITION').getCount(), 0), 0),
        primitives: root.listMeshes().reduce((sum, m) => sum + m.listPrimitives().length, 0),
        materials: root.listMaterials().length,
        instances: nodes.filter(n => n.getExtension('EXT_mesh_gpu_instancing')).map(n => ({
            name: n.getName(), count: instanceCount(n)
        })),
        clips: root.listAnimations().map(a => ({
            name: a.getName(), samplers: a.listSamplers().map(s => ({
                input: digest(s.getInput().getArray()), output: digest(s.getOutput().getArray())
            }))
        })),
        markers: nodes.filter(n => ['entry', 'corridor', 'bridge', 'crt-screen'].includes(n.getName())).map(n => ({
            name: n.getName(), world: n.getWorldMatrix()
        })),
        bounds: getBounds(root.listScenes()[0]),
        images: root.listTextures().map(t => ({
            name: t.getName(), sha256: digest(t.getImage()), size: t.getSize(), mime: t.getMimeType()
        })),
    };
}
const reports = [];
await mkdir(resolve(output, 'runtime'), { recursive: true });
for (const lod of selectedLods.length ? selectedLods : ['lod0', 'lod1', 'lod2']) {
    const baseline = await io.read(resolve(baselinePath));
    if (lod === 'lod2') {
        const reduced = await io.read(resolve(output, 'staging/rift-foundation-lod2.glb'));
        const source = reduced.getRoot().listNodes().find(n => n.getMesh());
        assert(source);
        const target = baseline.getRoot().listNodes().find(n => n.getMesh());
        const mapping = copyToDocument(baseline, reduced, [source.getMesh()]);
        target.setMesh(mapping.get(source.getMesh()));
        target.setMatrix(source.getWorldMatrix());
        for (const primitive of target.getMesh().listPrimitives())
            primitive.setMaterial(baseline.getRoot().listMaterials()[0]);
        await baseline.transform(prune({
            keepAttributes: true, keepLeaves: true
        }));
    }
    const before = summarize(baseline);
    let foundationUvError = 0;
    const uvReports = [];
    for (const mesh of baseline.getRoot().listMeshes())
        for (const p of mesh.listPrimitives()) {
            const report = compactUvIslands(p);
            foundationUvError = Math.max(foundationUvError, report.maxPhaseError);
            uvReports.push(report);
        }
    const material = baseline.getRoot().listMaterials()[0];
    const detail = await io.read(resolve(output, 'staging', `rift-details-${lod}.glb`));
    for (const mesh of detail.getRoot().listMeshes())
        for (const primitive of mesh.listPrimitives())
            assert(primitive.getAttribute('TEXCOORD_0'), 'У породы отсутствует UV');
    const authoredUvReports = [];
    for (const node of detail.getRoot().listNodes()) {
        if (!node.getName().includes(' UV ') || !node.getMesh()) continue;
        for (const primitive of node.getMesh().listPrimitives()) {
            authoredUvReports.push({node: node.getName(), ...compactUvIslands(primitive)});
        }
    }
    await detail.transform(meshopt({
        encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16
    }));
    for (const extension of detail.getRoot().listExtensionsUsed()) {
        const target = baseline.createExtension(extension.constructor);
        if (extension.isRequired())
            target.setRequired(true);
    }
    const children = detail.getRoot().getDefaultScene().listChildren();
    const map = copyToDocument(baseline, detail, children);
    for (const node of children)
        baseline.getRoot().getDefaultScene().addChild(map.get(node));
    for (const mesh of baseline.getRoot().listMeshes())
        for (const primitive of mesh.listPrimitives())
            primitive.setMaterial(material);
    await baseline.transform(dedup({propertyTypes:['Accessor']}), unpartition());
    await writeFile(resolve(output, 'staging', `rift-unfiltered-${lod}.glb`), Buffer.from(await io.writeBinary(baseline)));
    baseline.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    const bytes = Buffer.from(await io.writeBinary(baseline));
    const destination = resolve(output, 'runtime', `rift-${lod}.glb`);
    await writeFile(destination, bytes);
    const result = await io.read(destination);
    const after = summarize(result);
    assert.deepEqual(before.images, after.images);
    assert.deepEqual(before.clips, after.clips);
    const old = await io.read(resolve(baselinePath));
    let normalMaxDeg = 0;
    let normalTotalDeg = 0;
    let normalVertices = 0;
    for (let index = 0; lod !== 'lod2' && index < old.getRoot().listNodes().length; index++) {
        const expectedNode = old.getRoot().listNodes()[index];
        const actualNode = result.getRoot().listNodes()[index];
        assert.equal(expectedNode.getName(), actualNode.getName());
        assert.deepEqual(expectedNode.getWorldMatrix(), actualNode.getWorldMatrix());
        if (!expectedNode.getMesh())
            continue;
        for (let p = 0; p < expectedNode.getMesh().listPrimitives().length; p++) {
            const expectedPrimitive = expectedNode.getMesh().listPrimitives()[p];
            const actualPrimitive = actualNode.getMesh().listPrimitives()[p];
            assert.deepEqual(expectedPrimitive.getIndices().getArray(), actualPrimitive.getIndices().getArray());
            for (const semantic of expectedPrimitive.listSemantics()) {
                const expectedValues = expectedPrimitive.getAttribute(semantic).getArray();
                const actualValues = actualPrimitive.getAttribute(semantic).getArray();
                if (semantic === 'TEXCOORD_0') {
                    assert.equal(expectedValues.length, actualValues.length);
                    for (let i = 0; i < expectedValues.length; i++) {
                        const delta = expectedValues[i] - actualValues[i];
                        assert(Math.abs(delta - Math.round(delta)) <= 1 / 32768);
                    }
                }
                else if (semantic === 'NORMAL') {
                    const expectedNormals = expectedPrimitive.getAttribute(semantic);
                    const actualNormals = actualPrimitive.getAttribute(semantic);
                    assert.equal(expectedNormals.getCount(), actualNormals.getCount());
                    for (let i = 0; i < expectedNormals.getCount(); i++) {
                        const x = expectedNormals.getElement(i, []);
                        const y = actualNormals.getElement(i, []);
                        const denom = Math.hypot(...x) * Math.hypot(...y);
                        const deg = Math.acos(Math.max(-1, Math.min(1, x.reduce((sum, v, k) => sum + v * y[k], 0) / denom))) * 180 / Math.PI;
                        normalMaxDeg = Math.max(normalMaxDeg, deg);
                        normalTotalDeg += deg;
                        normalVertices++;
                    }
                    assert(normalMaxDeg < 1.3);
                }
                else
                    assert.deepEqual(expectedValues, actualValues);
            }
        }
    }
    reports.push({
        lod, baselineSha256: digest(await readFile(baselinePath)), after, bytes: bytes.length, gzipBytes: gzipSync(bytes).length, sha256: digest(bytes), foundationPositionIndexExact: lod !== 'lod2', archiveFoundationReduced: lod === 'lod2', coreNormalMaxDeg: normalMaxDeg, coreNormalMeanDeg: normalVertices ? normalTotalDeg / normalVertices : null, normalEncoding: "Meshopt OCTAHEDRAL8", uvReports, authoredUvReports, foundationUvError, foundationUvErrorTexels: foundationUvError * 1024
    });
    console.log(lod, after.triangles, bytes.length, gzipSync(bytes).length, after.primitives, after.instances.length);
}
await writeFile(resolve(output, 'runtime-report.json'), JSON.stringify(reports, null, 2) + '\n');
