import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Box3, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { placementMatrix } from './transform.mjs';

const [toolsDirectory, output] = process.argv.slice(2);
const loader = createRequire(resolve(toolsDirectory, 'package.json'));
const { NodeIO } = await import(pathToFileURL(loader.resolve('@gltf-transform/core')));
const { ALL_EXTENSIONS } = await import(pathToFileURL(loader.resolve('@gltf-transform/extensions')));
await MeshoptDecoder.ready;
const contract = await readFile('src/widgets/ocean-experience/scene/weight-of-silence/descent-placements.json');
const settings = JSON.parse(contract);
const contractSha256 = createHash('sha256').update(contract).digest('hex');
const data = await readFile(`public${settings.asset}`);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const asset = await io.readBinary(new Uint8Array(data));
const geometry = {};
const poses = [];
for (const placement of settings.placements) {
    const node = asset.getRoot().listNodes().find(candidate => candidate.getName() === placement.node);
    const primitives = node.getMesh().listPrimitives();
    if (primitives.length !== 1) throw new Error(`Количество примитивов ${placement.node} изменилось`);
    const primitive = primitives[0];
    if (!geometry[placement.node]) {
        const source = primitive.getAttribute('POSITION');
        const element = [];
        const point = new Vector3();
        const bounds = new Box3();
        const positions = [];
        for (let index = 0; index < source.getCount(); index++) {
            source.getElement(index, element);
            bounds.expandByPoint(point.fromArray(element));
            positions.push(...element);
        }
        geometry[placement.node] = { bounds, positions, indices: Array.from(primitive.getIndices().getArray()) };
    }
    const { bounds } = geometry[placement.node];
    poses.push({ ...placement, matrix: placementMatrix(bounds, placement).toArray() });
}
const sha256 = createHash('sha256').update(data).digest('hex');
await writeFile(output, JSON.stringify({ sha256, contractSha256, geometry, poses }));
