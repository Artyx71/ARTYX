import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const [toolsDirectory, output] = process.argv.slice(2);
const loader = createRequire(resolve(toolsDirectory, 'package.json'));
const { NodeIO } = await import(pathToFileURL(loader.resolve('@gltf-transform/core')));
const { ALL_EXTENSIONS } = await import(pathToFileURL(loader.resolve('@gltf-transform/extensions')));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

async function decode(path) {
    const bytes = await readFile(path);
    const document = await io.readBinary(new Uint8Array(bytes));
    const geometry = {};
    const poses = [];
    const reusable = new Map();
    document.getRoot().getDefaultScene().traverse(node => {
        const mesh = node.getMesh();
        if (!mesh) return;
        let ids = reusable.get(mesh);
        if (!ids) {
            ids = mesh.listPrimitives().map((primitive, index) => {
                const key = `${reusable.size}/${mesh.getName()}/${index}`;
                const position = primitive.getAttribute('POSITION');
                const positions = [];
                const point = [];
                for (let i = 0; i < position.getCount(); i++) {
                    position.getElement(i, point);
                    positions.push(...point);
                }
                const indices = primitive.getIndices()?.getArray() ?? Array.from({ length: position.getCount() }, (_, i) => i);
                geometry[key] = { positions, indices: Array.from(indices) };
                return key;
            });
            reusable.set(mesh, ids);
        }
        const world = new Matrix4().fromArray(node.getWorldMatrix());
        const ext = node.getExtension('EXT_mesh_gpu_instancing');
        const transforms = ext?.listAttributes()[0]?.getCount() ?? 1;
        for (let i = 0; i < transforms; i++) {
            const element = attribute => ext?.getAttribute(attribute)?.getElement(i, []);
            const translation = new Vector3().fromArray(element('TRANSLATION') ?? [0, 0, 0]);
            const rotation = new Quaternion().fromArray(element('ROTATION') ?? [0, 0, 0, 1]);
            const scale = new Vector3().fromArray(element('SCALE') ?? [1, 1, 1]);
            const instance = new Matrix4().compose(translation, rotation, scale);
            const matrix = world.clone().multiply(instance).toArray();
            for (const id of ids) poses.push({ id: node.getName(), node: id, matrix });
        }
    });
    return { path, sha256: createHash('sha256').update(bytes).digest('hex'), geometry, poses };
}
const assets = {
    monoliths: 'public/models/weight-of-silence/monoliths.glb',
    guardian: 'public/models/weight-of-silence/guardian.glb',
    riftFoundation: 'public/models/asset-redesign/rift-foundation.glb',
    riftScans: 'public/models/asset-redesign/rift-wall-scans.glb',
};
const result = Object.fromEntries(await Promise.all(Object.entries(assets).map(async ([name, path]) => [name, await decode(path)])));
await writeFile(output, JSON.stringify(result));
