import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";

const evidence = resolve(process.argv[2] ?? "review/CR-03/ice-v3");
const cli = process.env.ARTYX_GLTF_TRANSFORM_CLI;
if (!cli) throw new Error("Укажите путь к package.json установленного @gltf-transform/cli в ARTYX_GLTF_TRANSFORM_CLI");
const cached = createRequire(resolve(cli));
const imported = (name) => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await imported("@gltf-transform/extensions");
const { MeshoptDecoder, MeshoptEncoder } = await imported("meshoptimizer");
const { meshopt, dedup, prune, tangents, unweld, weld } = await imported("@gltf-transform/functions");
const { generateTangents } = await imported("mikktspace");
const { default: sharp } = await imported("sharp");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.decoder": MeshoptDecoder,
	"meshopt.encoder": MeshoptEncoder,
});
const document = await io.read(resolve(evidence, "iceberg-v3.glb"));
await document.transform(
	unweld(), tangents({ generateTangents }), weld(), dedup(), prune(),
	meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16 }),
);
let webp = false;
const images = [];
for (const texture of document.getRoot().listTextures()) {
	const input = texture.getImage();
	const compressed = await sharp(input).webp({ lossless: true, effort: 5 }).toBuffer();
	const originalPixels = await sharp(input).ensureAlpha().raw().toBuffer();
	const decodedPixels = await sharp(compressed).ensureAlpha().raw().toBuffer();
	if (!originalPixels.equals(decodedPixels)) throw new Error("Карты изменились при lossless-сжатии");
	if (compressed.length < input.length) {
		texture.setImage(compressed).setMimeType("image/webp");
		webp = true;
	}
	images.push({ name: texture.getName(), rawBytes: input.length, packedBytes: texture.getImage().length, mimeType: texture.getMimeType() });
}
if (webp) document.createExtension(EXTTextureWebP).setRequired(true);
const file = resolve(evidence, "iceberg-v3-meshopt.glb");
await io.write(file, document);
const bytes = await readFile(file);
const meshes = document.getRoot().listMeshes();
const primitives = meshes.flatMap((mesh) => mesh.listPrimitives());
const report = {
	file, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), images,
	triangles: primitives.reduce((sum, primitive) => sum + primitive.getIndices().getCount() / 3, 0),
	uploadVertices: primitives.reduce((sum, primitive) => sum + primitive.getAttribute("POSITION").getCount(), 0),
	primitives: primitives.length,
	materials: document.getRoot().listMaterials().map((material) => material.getName()),
	extensionsRequired: document.getRoot().listExtensionsRequired().map((ext) => ext.extensionName),
};
await writeFile(resolve(evidence, "glb-report.json"), JSON.stringify(report, null, 2) + "\n");
console.log(report);
