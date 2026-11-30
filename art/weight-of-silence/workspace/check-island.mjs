import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { Matrix4, Ray, Vector3 } from "three";

const [modules, file, contactsFile, output] = process.argv.slice(2);
assert.ok(modules && file && contactsFile && output, "Нужны glTF Transform, GLB островка, опоры и путь отчёта");
const require = createRequire(pathToFileURL(modules + "/package.json"));
const { NodeIO } = await import(pathToFileURL(require.resolve("@gltf-transform/core")));
const { ALL_EXTENSIONS } = await import(pathToFileURL(require.resolve("@gltf-transform/extensions")));
const { MeshoptDecoder } = await import(pathToFileURL(require.resolve("meshoptimizer")));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const { contacts } = JSON.parse(await readFile(contactsFile, "utf8"));
const bytes = await readFile(file);
const decoded = await io.read(file);
const origin = new Vector3(213, -174, -326);
const triangles = [];

for (const node of decoded.getRoot().listNodes()) {
	const mesh = node.getMesh();
	if (!mesh) continue;
	const world = new Matrix4().fromArray(node.getWorldMatrix());
	for (const primitive of mesh.listPrimitives()) {
		const points = primitive.getAttribute("POSITION");
		const vertices = Array.from({ length: points.getCount() }, (_, index) =>
			new Vector3().fromArray(points.getElement(index, [])).applyMatrix4(world).add(origin));
		const indices = primitive.getIndices().getArray();
		for (let index = 0; index < indices.length; index += 3) {
			triangles.push([vertices[indices[index]], vertices[indices[index + 1]], vertices[indices[index + 2]]]);
		}
	}
}

const hit = new Vector3();
const ray = new Ray(new Vector3(), new Vector3(0, -1, 0));
const result = {};
for (const [part, contact] of Object.entries(contacts)) {
	const gaps = contact.pointsWorld.map(([x, y, z]) => {
		ray.origin.set(x, y + .25, z);
		let surface = -Infinity;
		for (const [a, b, c] of triangles) {
			if (ray.intersectTriangle(a, b, c, false, hit)) surface = Math.max(surface, hit.y);
		}
		const gap = y - surface;
		assert.ok(gap > -.003 && gap < .012, `Опора ${part}: зазор ${gap}`);
		return gap;
	});
	result[part] = { samples: gaps.length, gapMeters: [Math.min(...gaps), Math.max(...gaps)] };
}

const report = { file, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
	triangles: triangles.length, contacts: result };
await writeFile(output, JSON.stringify(report, null, 2) + "\n");
console.log(report);
