// Локальный декодер проверяет текущие Meshopt-модели окружения перед BVH-проверкой.
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {mkdir} from "node:fs/promises";
const [modules, output] = process.argv.slice(2);
if (!modules || !output) throw new Error("Нужны каталог glTF Transform и каталог декодированных моделей");
const cached = createRequire(resolve(modules,"@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const {NodeIO} = await imported("@gltf-transform/core");
const {ALL_EXTENSIONS} = await imported("@gltf-transform/extensions");
const {dequantize} = await imported("@gltf-transform/functions");
const {MeshoptDecoder} = await imported("meshoptimizer");
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({"meshopt.decoder":MeshoptDecoder});
await mkdir(output,{recursive:true});
for (const name of ["iceberg","wreck-exterior","wreck-interior","coastal-shelf"]) {
	const document = await io.read(resolve("public/models",name+".glb"));
	await document.transform(dequantize());
	for (const extension of document.getRoot().listExtensionsUsed()) {
		if (extension.extensionName === "EXT_meshopt_compression") extension.dispose();
	}
	await io.write(resolve(output,name+".glb"),document);
}
