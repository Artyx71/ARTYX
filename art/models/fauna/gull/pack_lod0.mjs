// Сжатие сохраняет иерархию суставов, число треугольников и пиксели карт.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [modules, evidence] = process.argv.slice(2);
const cached = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await imported("@gltf-transform/extensions");
const { meshopt } = await imported("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await imported("meshoptimizer");
const { default: sharp } = await imported("sharp");
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.encoder": MeshoptEncoder,
	"meshopt.decoder": MeshoptDecoder,
});
const plain = resolve(evidence, "staging/gull-lod0.glb");
const packed = resolve(evidence, "gull-lod0.glb");
const document = await io.read(plain);
const count = doc => doc.getRoot().listMeshes().reduce((total, mesh) => total + mesh.listPrimitives()
	.reduce((sum, primitive) => sum + primitive.getIndices().getCount() / 3, 0), 0);
const joints = doc => doc.getRoot().listNodes().filter(node => !node.getMesh()).map(node => ({
	name: node.getName(), translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale(),
}));
const triangles = count(document);
const bind = joints(document);
await document.transform(meshopt({encoder: MeshoptEncoder, level: "medium"}));
for (const texture of document.getRoot().listTextures()) {
	const source = texture.getImage();
	const webp = await sharp(source).webp({lossless: true, effort: 5}).toBuffer();
	assert((await sharp(source).ensureAlpha().raw().toBuffer()).equals(await sharp(webp).ensureAlpha().raw().toBuffer()));
	if (webp.length < source.length) texture.setImage(webp).setMimeType("image/webp");
}
document.createExtension(EXTTextureWebP).setRequired(true);
await io.write(packed, document);
const started = performance.now();
const decoded = await io.read(packed);
const decodeMs = performance.now() - started;
assert.equal(count(decoded), triangles);
assert.deepEqual(joints(decoded), bind);
const report = {triangles, plainBytes: (await readFile(plain)).length, packedBytes: (await readFile(packed)).length, decodeMs,
	materials: decoded.getRoot().listMaterials().length, primitives: decoded.getRoot().listMeshes().length, joints: bind};
await writeFile(resolve(evidence, "compression.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
