import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [input, shape, output] = process.argv.slice(2);
const cli = process.env.ARTYX_GLTF_TRANSFORM_CLI;
if (!input || !shape || !output || !cli)
	throw new Error("Укажите исходный GLB, каталог сечений, выходной GLB и ARTYX_GLTF_TRANSFORM_CLI");
const locate = createRequire(resolve(cli));
const dependency = (name) => import(pathToFileURL(locate.resolve(name)));
const { NodeIO } = await dependency("@gltf-transform/core");
const { ALL_EXTENSIONS } = await dependency("@gltf-transform/extensions");
const { meshopt, prune, tangents, unweld, weld } = await dependency("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await dependency("meshoptimizer");
const { generateTangents } = await dependency("mikktspace");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.decoder": MeshoptDecoder,
	"meshopt.encoder": MeshoptEncoder,
});
const document = await io.read(input);
const root = document.getRoot();
const node = root.listScenes()[0].listChildren()[0];
const primitive = node.getMesh().listPrimitives()[0];
node.setTranslation([0, 0, 0]).setScale([1, 1, 1]).setRotation([0, 0, 0, 1]);
node.setExtras({
	sonar: "Schild, Sutherland, Elosegui and Duncan, Arctic Data Center, doi:10.18739/A22V2CB5M, CC BY 4.0",
	aerial: "Carlson, Treier, Sejr, Meire and Markager, Zenodo, doi:10.5281/zenodo.4309942, CC BY 4.0",
});
primitive.setAttribute("TANGENT", null);
const buffer = root.listBuffers()[0];
for (const [file, semantic, type, format] of [
	["position", "POSITION", "VEC3", Float32Array],
	["normal", "NORMAL", "VEC3", Float32Array],
	["uv", "TEXCOORD_0", "VEC2", Float32Array],
	["color", "COLOR_0", "VEC4", Float32Array],
	["indices", null, "SCALAR", Uint32Array],
]) {
	const bytes = await readFile(resolve(shape, file + ".bin"));
	const samples = new format(bytes.buffer, bytes.byteOffset, bytes.length / format.BYTES_PER_ELEMENT);
	const accessor = document.createAccessor().setBuffer(buffer).setType(type).setArray(samples);
	if (semantic) primitive.setAttribute(semantic, accessor);
	else primitive.setIndices(accessor);
}
await document.transform(
	unweld(), tangents({ generateTangents }), weld(),
	prune(),
	meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 12 }),
);
await io.write(output, document);
