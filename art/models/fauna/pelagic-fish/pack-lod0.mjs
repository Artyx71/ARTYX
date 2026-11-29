import assert from "node:assert/strict";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [modules, evidence] = process.argv.slice(2);
assert(modules && evidence, "Укажите node_modules GLTF-Transform CLI 4.5.0 и каталог проверенных экспортов");
const cached = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await imported("@gltf-transform/extensions");
const { MeshoptEncoder, MeshoptDecoder } = await imported("meshoptimizer");
const { default: sharp } = await imported("sharp");
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder,
});

const pixels = image => sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const target = join(evidence, "runtime");
await mkdir(target, { recursive: true });
const records = [];
for (const species of ["silver-fish", "polar-cod"]) {
	const source = join(evidence, species + "-lod0-meshopt.glb");
	const output = join(target, species + "-lod0.glb");
	const document = await io.read(source);
	const textures = document.getRoot().listTextures();
	assert.equal(textures.length, 3);
	const maps = [];
	for (const texture of textures) {
		const original = texture.getImage();
		assert.equal(texture.getMimeType(), "image/png");
		const compressed = await sharp(original).webp({ lossless: true, effort: 5 }).toBuffer();
		const [before, after] = await Promise.all([pixels(original), pixels(compressed)]);
		assert.deepEqual([after.info.width, after.info.height], [before.info.width, before.info.height]);
		assert(after.data.equals(before.data));
		if (compressed.byteLength < original.byteLength) texture.setImage(compressed).setMimeType("image/webp");
		maps.push({ name: texture.getName(), source: original.byteLength, final: texture.getImage().byteLength });
	}
	if (textures.some(texture => texture.getMimeType() === "image/webp"))
		document.createExtension(EXTTextureWebP).setRequired(true);
	await io.write(output, document);
	const decoded = await io.read(output);
	const before = document.getRoot().listMeshes()[0].listPrimitives()[0];
	const after = decoded.getRoot().listMeshes()[0].listPrimitives()[0];
	assert.deepEqual(after.getIndices().getArray(), before.getIndices().getArray());
	assert.deepEqual(after.listSemantics(), before.listSemantics());
	for (const key of before.listSemantics())
		assert.deepEqual(after.getAttribute(key).getArray(), before.getAttribute(key).getArray());
	records.push({ species, triangles: after.getIndices().getCount() / 3,
		sourceBytes: (await stat(source)).size, finalBytes: (await stat(output)).size, maps });
}
await writeFile(join(evidence, "runtime-compression.json"), JSON.stringify(records, null, 2) + "\n");
console.log(JSON.stringify(records, null, 2));
