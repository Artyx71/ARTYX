// Подготовка сжатого LOD 0 с проверкой геометрии, морфов и lossless-карт.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [modules, directory] = process.argv.slice(2);
if (!modules || !directory) throw new Error("Нужны node_modules glTF Transform 4.5.0 и каталог доказательств");
const cached = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await imported("@gltf-transform/extensions");
const { meshopt, getBounds } = await imported("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await imported("meshoptimizer");
const { default: sharp } = await imported("sharp");
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.encoder": MeshoptEncoder,
	"meshopt.decoder": MeshoptDecoder,
});
const plain = resolve(directory, "staging/humpback-lod0.glb");
const packed = resolve(directory, "humpback-lod0.glb");
const document = await io.read(plain);
const summary = document => {
	const root = document.getRoot();
	return {
		bounds: getBounds(root.listScenes()[0]),
		triangles: root.listMeshes().reduce((sum, mesh) => sum + mesh.listPrimitives().reduce((n, primitive) => n + primitive.getIndices().getCount() / 3, 0), 0),
		uploadVertices: root.listMeshes().reduce((sum, mesh) => sum + mesh.listPrimitives().reduce((n, primitive) => n + primitive.getAttribute("POSITION").getCount(), 0), 0),
		materials: root.listMaterials().length,
		primitives: root.listMeshes().reduce((sum, mesh) => sum + mesh.listPrimitives().length, 0),
		clips: root.listAnimations().map(clip => clip.getName()),
		meshes: root.listMeshes().map(mesh => ({
			name: mesh.getName(),
			morphs: mesh.listPrimitives()[0].listTargets().length,
			triangles: mesh.listPrimitives()[0].getIndices().getCount() / 3,
		})),
		textures: root.listTextures().map(texture => ({
			name: texture.getName(), mime: texture.getMimeType(), size: texture.getSize(), bytes: texture.getImage().byteLength,
		})),
	};
};
const before = summary(document);
await document.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
const imageChanges = [];
for (const texture of document.getRoot().listTextures()) {
	const source = texture.getImage();
	const image = await sharp(source).webp({ lossless: true, effort: 5 }).toBuffer();
	const raw = input => sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const original = await raw(source);
	const decoded = await raw(image);
	assert(original.data.equals(decoded.data));
	assert.equal(original.info.width, decoded.info.width);
	assert.equal(original.info.height, decoded.info.height);
	const useWebp = image.byteLength < source.byteLength;
	if (useWebp) texture.setImage(image).setMimeType("image/webp");
	imageChanges.push({ name: texture.getName(), pngBytes: source.byteLength, webpBytes: image.byteLength, useWebp, lossless: true });
}
document.createExtension(EXTTextureWebP).setRequired(true);
await io.write(packed, document);
const timings = [];
let decoded;
for (let i = 0; i < 6; i++) {
	const started = performance.now();
	decoded = await io.read(packed);
	timings.push(performance.now() - started);
}
const after = summary(decoded);
assert.equal(before.triangles, after.triangles);
assert.equal(before.materials, after.materials);
assert.equal(before.primitives, after.primitives);
assert.deepEqual(before.meshes, after.meshes);
assert.deepEqual(before.clips, after.clips);
const report = {
	input: plain,
	output: packed,
	plainBytes: (await readFile(plain)).byteLength,
	packedBytes: (await readFile(packed)).byteLength,
	before, after, imageChanges,
	decodeMs: { cold: timings[0], repeat: timings.slice(1) },
};
await writeFile(resolve(directory, "compression.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ triangles: after.triangles, packedBytes: report.packedBytes, decodeMs: report.decodeMs, meshes: after.meshes }, null, 2));
