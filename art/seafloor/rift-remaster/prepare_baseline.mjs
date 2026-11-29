// Декодирует frozen Meshopt для Blender, сохраняя исходные изображения и координаты.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [modules, source, destination] = process.argv.slice(2);
assert(modules && source && destination);
const load = createRequire(resolve(modules, '@gltf-transform/cli/package.json'));
const imp = name => import(pathToFileURL(load.resolve(name)));
const { NodeIO } = await imp('@gltf-transform/core');
const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions');
const { MeshoptDecoder } = await imp('meshoptimizer');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(source);
for (const ext of doc.getRoot().listExtensionsUsed())
    if (ext.extensionName === 'EXT_meshopt_compression')
        ext.dispose();
await io.write(destination, doc);
console.log('PASS', destination);
