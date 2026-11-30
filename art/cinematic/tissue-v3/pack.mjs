import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [modules, directory, originalAsset] = process.argv.slice(2);
const require = createRequire(resolve(modules, '@gltf-transform/cli/package.json'));
const load = name => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions');
const { quantize, reorder } = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await load('meshoptimizer');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

const nodes = document => document.getRoot().listNodes().filter(node => node.getMesh());
const primary = node => node.getMesh().listPrimitives()[0];
const names = document => nodes(document).map(node => node.getName()).sort();
const customAttribute = document => {
  const node = nodes(document).find(node => node.getName() === 'krill_lod0');
  const attribute = primary(node).getAttribute('_PLEOPOD');
  return Array.from({ length: attribute.getCount() }, (_, i) => attribute.getElement(i, []).join(','))
    .sort();
};
const original = await io.read(originalAsset);
const candidate = await io.read(join(directory, 'candidate-plain.glb'));
const pleopod = customAttribute(candidate);
assert.deepEqual(pleopod, customAttribute(original));
const expected = ['anemone_lod0', 'brittle_star_lod0', 'finger_sponge_lod0', 'krill_lod0', 'vase_sponge_lod0'];
assert.deepEqual(names(candidate), expected);
await candidate.transform(
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  // Локальные центры рабочих суставов передаются шейдеру напрямую, без квантования.
  quantize({ pattern: /^(POSITION|NORMAL|TEXCOORD_0|COLOR_0)$/, quantizePosition: 16, quantizeNormal: 12, quantizeColor: 10 }),
);
candidate.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const target = join(directory, 'tissues-v3-meshopt.glb');
await io.write(target, candidate);
const decoded = await io.read(target);
assert.deepEqual(names(decoded), expected);
assert.deepEqual(customAttribute(decoded), pleopod);
const models = nodes(decoded).map(node => {
  const primitive = primary(node);
  const baseline = primary(nodes(original).find(item => item.getName() === node.getName()));
  assert.equal(primitive.getIndices().getCount(), baseline.getIndices().getCount());
  assert.deepEqual(primitive.listSemantics().sort(), baseline.listSemantics().sort());
  return {
    node: node.getName(),
    triangles: primitive.getIndices().getCount() / 3,
    uploadVertices: primitive.getAttribute('POSITION').getCount(),
    attributes: primitive.listSemantics().sort(),
    materials: 1,
  };
});
const bytes = await readFile(target);
const report = {
  bytes: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
  models,
  pleopodExactAfterPacking: true,
  textures: decoded.getRoot().listTextures().length,
};
await writeFile(join(directory, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
