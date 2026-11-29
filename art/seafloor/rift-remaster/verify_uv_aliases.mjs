// UV-alias сохраняет каноническую форму, нормали, индексы и все размещения экземпляров.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [modules, directory, previous, lod = 'lod0'] = process.argv.slice(2);
assert(modules && directory && previous);
const requireCached = createRequire(resolve(modules, '@gltf-transform/cli/package.json'));
const importModule = name => import(pathToFileURL(requireCached.resolve(name)));
const { NodeIO } = await importModule('@gltf-transform/core');
const { ALL_EXTENSIONS } = await importModule('@gltf-transform/extensions');
const { MeshoptDecoder } = await importModule('meshoptimizer');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const before = await io.read(previous);
const after = await io.read(resolve(directory, 'staging', `rift-details-${lod}.glb`));
const source = JSON.parse(await readFile(resolve(directory, 'staging', `${lod}-source.json`), 'utf8'));
const aliases = new Map(source.uvAliases.map(alias => [alias.node, alias]));
const oldNodes = new Map(before.getRoot().listNodes().map(node => [node.getName(), node]));
const beforeInstances = new Map();
const afterInstances = new Map();
function placements(node) {
    const extension = node.getExtension('EXT_mesh_gpu_instancing');
    assert(extension);
    return Array.from({ length: extension.listAttributes()[0].getCount() }, (_, index) =>
        JSON.stringify(['TRANSLATION', 'ROTATION', 'SCALE'].map(semantic => extension.getAttribute(semantic).getElement(index, []))));
}
function orientedTriangles(primitive) {
    const positions = primitive.getAttribute('POSITION');
    const normals = primitive.getAttribute('NORMAL');
    const indices = primitive.getIndices().getArray();
    const rows = [];
    for (let offset = 0; offset < indices.length; offset += 3) {
        const corners = Array.from(indices.subarray(offset, offset + 3), index =>
            JSON.stringify([positions.getElement(index, []), normals.getElement(index, [])]));
        const cycles = [corners, [corners[1], corners[2], corners[0]], [corners[2], corners[0], corners[1]]];
        rows.push(cycles.map(cycle => JSON.stringify(cycle)).sort()[0]);
    }
    return rows.sort();
}
for (const node of before.getRoot().listNodes().filter(node => node.getMesh())) {
    beforeInstances.set(node.getName(), placements(node).sort());
}
const rows = [];
for (const node of after.getRoot().listNodes().filter(node => node.getMesh())) {
    const alias = aliases.get(node.getName());
    const canonicalName = alias?.canonicalNode ?? node.getName();
    const expectedNode = oldNodes.get(canonicalName);
    assert(expectedNode, canonicalName);
    assert.deepEqual(node.getWorldMatrix(), expectedNode.getWorldMatrix());
    for (let index = 0; index < node.getMesh().listPrimitives().length; index++) {
        const actual = node.getMesh().listPrimitives()[index];
        const expected = expectedNode.getMesh().listPrimitives()[index];
        assert.deepEqual(orientedTriangles(actual), orientedTriangles(expected), 'Поверхность и нормали ' + node.getName());
        if (!alias) assert.deepEqual(actual.getAttribute('TEXCOORD_0').getArray(), expected.getAttribute('TEXCOORD_0').getArray());
    }
    afterInstances.set(canonicalName, [...(afterInstances.get(canonicalName) ?? []), ...placements(node)]);
    rows.push({ node: node.getName(), canonicalName, orientedSurfaceAndNormalsExact: true, talusUvExact: !alias, variant: alias?.variant ?? null });
}
for (const [name, expected] of beforeInstances) assert.deepEqual(afterInstances.get(name).sort(), expected, 'Размещения ' + name);
await writeFile(resolve(directory, `uv-alias-contract-${lod}.json`), JSON.stringify({ lod, rows, allInstancesExact: true }, null, 2) + '\n');
console.log('PASS', lod, rows.length, 'UV-вариантов/семейств, форма и размещения точны');
