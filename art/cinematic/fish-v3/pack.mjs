import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

const [modules, folder = "review/CR-03/fish-v3"] = process.argv.slice(2);
assert(modules, "Укажите node_modules glTF Transform CLI");
const require = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const load = name => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await load("@gltf-transform/extensions");
const { meshopt } = await load("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await load("meshoptimizer");
const { default: sharp } = await load("sharp");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder,
});

const reports = [];
for (const name of ["clupea_harengus-near", "clupea_harengus-field", "boreogadus_saida-near"]) {
	const source = join(folder, name + ".glb");
	const target = join(folder, name + "-meshopt.glb");
	const doc = await io.read(source);
	const root = doc.getRoot();
	assert.equal(root.listMeshes().length, 1);
	assert.equal(root.listMeshes()[0].listPrimitives().length, 1);
	assert.equal(root.listTextures().length, 3);
	assert.equal(root.listMaterials()[0].getAlphaMode(), "MASK");

	await doc.transform(meshopt({
		encoder: MeshoptEncoder, level: "high", quantizePosition: 15, quantizeNormal: 12,
	}));
	for (const texture of root.listTextures()) {
		const original = texture.getImage();
		const encoded = await sharp(original).webp({ lossless: true, effort: 5 }).toBuffer();
		const rgba = image => sharp(image).ensureAlpha().raw().toBuffer();
		const [a, b] = await Promise.all([rgba(original), rgba(encoded)]);
		// RGB полностью прозрачных пикселей участвует в фильтрации границы плавника.
		if (a.equals(b) && encoded.length < original.length)
			texture.setImage(encoded).setMimeType("image/webp");
	}
	if (root.listTextures().some(texture => texture.getMimeType() === "image/webp"))
		doc.createExtension(EXTTextureWebP).setRequired(true);

	await io.write(target, doc);
	const result = (await io.read(target)).getRoot();
	const primitive = result.listMeshes()[0].listPrimitives()[0];
	const material = primitive.getMaterial();
	assert(material.getBaseColorTexture() && material.getNormalTexture() && material.getMetallicRoughnessTexture());
	assert.equal(material.getAlphaMode(), "MASK");
	const bytes = await readFile(target);
	reports.push({
		name, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
		triangles: primitive.getIndices().getCount() / 3,
		vertices: primitive.getAttribute("POSITION").getCount(), maps: result.listTextures().map(t => t.getSize()),
	});
}
await writeFile(join(folder, "packed.json"), JSON.stringify(reports, null, 2) + "\n");
console.log(reports);
