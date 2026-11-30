import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Box3, Matrix4, Vector3 } from "three";

const [modules, folder] = process.argv.slice(2);
const require = createRequire(pathToFileURL(modules + "/package.json"));
const { NodeIO } = await import(pathToFileURL(require.resolve("@gltf-transform/core")));
const { ALL_EXTENSIONS } = await import(pathToFileURL(require.resolve("@gltf-transform/extensions")));
const { MeshoptDecoder } = await import(pathToFileURL(require.resolve("meshoptimizer")));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const rows = [];
const expected = new Map([
	["ANCHOR_base", [0, 0, 0]],
	["ANCHOR_hand", [3, 14, 15]],
	["ANCHOR_face", [0, 31, 4]],
]);
for (const level of [0, 1, 2]) {
	const path = `${folder}/guardian-lod${level}.glb`;
	const bytes = await readFile(path);
	const doc = await io.read(path);
	const root = doc.getRoot();
	const bounds = new Box3();
	let triangles = 0;
	let vertices = 0;
	let primitives = 0;
	const anchors = [];
	for (const node of root.listNodes()) {
		const transform = new Matrix4().fromArray(node.getWorldMatrix());
		if (expected.has(node.getName())) {
			const point = new Vector3().setFromMatrixPosition(transform).toArray();
			assert.deepEqual(point, expected.get(node.getName()));
			anchors.push({ name: node.getName(), point });
		}
		const mesh = node.getMesh();
		if (!mesh) continue;
		for (const primitive of mesh.listPrimitives()) {
			const positions = primitive.getAttribute("POSITION");
			triangles += primitive.getIndices().getCount() / 3;
			vertices += positions.getCount();
			primitives++;
			for (let index = 0; index < positions.getCount(); index++) {
				const point = new Vector3().fromArray(positions.getElement(index, [])).applyMatrix4(transform);
				bounds.expandByPoint(point);
			}
		}
	}
	assert.equal(anchors.length, 3);
	assert.equal(root.listAnimations().length, 0);
	assert.equal(root.listSkins().length, 0);
	assert.equal(primitives, 1);
	rows.push({
		level, path, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
		triangles, vertices, primitives, materials: root.listMaterials().length,
		boundsLocalThree: { min: bounds.min.toArray(), max: bounds.max.toArray() }, anchors,
		textures: root.listTextures().map(texture => ({ name: texture.getName(), mimeType: texture.getMimeType(), size: texture.getSize() })),
	});
}
await writeFile(`${folder}/packed-report.json`, JSON.stringify(rows, null, 2) + "\n");
console.log(rows);
