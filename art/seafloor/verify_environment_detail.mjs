// Контроль размеров, материалов и полного разрешения окружения после Meshopt.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [modules, evidence] = process.argv.slice(2);
const cached = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS } = await imported("@gltf-transform/extensions");
const { getBounds } = await imported("@gltf-transform/functions");
const { MeshoptDecoder } = await imported("meshoptimizer");
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });

function summary(document) {
	const root = document.getRoot();
	const primitives = root.listMeshes().flatMap(mesh => mesh.listPrimitives());
	return {
		bounds: getBounds(root.listScenes()[0]),
		triangles: primitives.reduce((total, primitive) => total + primitive.getIndices().getCount() / 3, 0),
		primitives: primitives.length,
		materials: root.listMaterials().map(material => material.getName()),
		nodes: root.listNodes().map(node => node.getName()),
		animations: root.listAnimations().length,
		skins: root.listSkins().length,
		textures: root.listTextures().map(texture => ({
			name: texture.getName(), size: texture.getSize(), bytes: texture.getImage().length,
		})),
	};
}

const report = {};
for (const [name, target] of [["amber-buoy", 160000], ["iceberg", 300000], ["coastal-shelf", 400000]]) {
	const before = await io.read(resolve(evidence, "before", name + ".glb"));
	const started = performance.now();
	const after = await io.read(resolve(evidence, name + ".glb"));
	const decodeMs = performance.now() - started;
	const a = summary(before);
	const b = summary(after);
	assert(b.triangles > a.triangles && b.triangles <= target, name);
	assert.equal(b.animations, 0);
	assert.equal(b.skins, 0);
	assert.equal(a.primitives, b.primitives);
	assert.deepEqual(a.materials, b.materials);
	const boundsDelta = Math.max(
		...a.bounds.min.map((value, axis) => Math.abs(value - b.bounds.min[axis])),
		...a.bounds.max.map((value, axis) => Math.abs(value - b.bounds.max[axis])),
	);
	for (const document of [before, after]) {
		for (const mesh of document.getRoot().listMeshes()) {
			for (const primitive of mesh.listPrimitives()) {
				assert([...primitive.getAttribute("POSITION").getArray()].every(Number.isFinite));
			}
		}
	}
	report[name] = { before: a, after: b, target, boundsDelta, decodeMs,
		bytes: (await readFile(resolve(evidence, name + ".glb"))).length };
}
await writeFile(resolve(evidence, "asset-contracts.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(Object.fromEntries(Object.entries(report).map(([name, result]) => [name, {
	triangles: result.after.triangles, boundsDelta: result.boundsDelta, bytes: result.bytes, decodeMs: result.decodeMs,
}])), null, 2));
