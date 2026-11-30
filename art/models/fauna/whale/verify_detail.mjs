// Проверка декодированных мировых координат и сохранённых каналов деформации.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Matrix4, Vector3 } from "three";

const [modules, directory] = process.argv.slice(2);
if (!modules || !directory) throw new Error("Нужны node_modules glTF Transform 4.5.0 и каталог доказательств");
const cached = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS } = await imported("@gltf-transform/extensions");
const { MeshoptDecoder } = await imported("meshoptimizer");
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const plain = await io.read(resolve(directory, "staging/humpback-lod0.glb"));
const packed = await io.read(resolve(directory, "humpback-lod0.glb"));
const parameters = JSON.parse(await readFile(new URL("parameters.json", import.meta.url), "utf8"));
const point = new Vector3();
const displacement = new Vector3();
const local = [];
const cellSize = .002;
const bucket = (x, y, z) => [x, y, z].join(",");

function worldPoints(node) {
	const primitive = node.getMesh().listPrimitives()[0];
	const positions = primitive.getAttribute("POSITION");
	const matrix = new Matrix4().fromArray(node.getWorldMatrix());
	const skin = node.getSkin();
	if (skin) {
		const inverse = [];
		skin.getInverseBindMatrices().getElement(0, inverse);
		matrix.copy(new Matrix4().fromArray(skin.listJoints()[0].getWorldMatrix()).multiply(new Matrix4().fromArray(inverse)));
	}
	const output = [];
	for (let i = 0; i < positions.getCount(); i++) {
		positions.getElement(i, local);
		point.fromArray(local).applyMatrix4(matrix);
		output.push(point.toArray());
	}
	return output;
}

const nodes = document => new Map(document.getRoot().listNodes().map(node => [node.getName(), node]));
const plainNodes = nodes(plain);
const packedNodes = nodes(packed);
const reports = [];
let maxMorphError = 0;
for (const [name, node] of plainNodes) {
	const decoded = packedNodes.get(name);
	assert(decoded, name);
	if (!node.getMesh()) continue;
	const originalPoints = worldPoints(node);
	const decodedPoints = worldPoints(decoded);
	const grid = new Map();
	for (const p of originalPoints) {
		const key = bucket(...p.map(v => Math.floor(v / cellSize)));
		if (!grid.has(key)) grid.set(key, []);
		grid.get(key).push(p);
	}
	let maximum = 0;
	for (const [x, y, z] of decodedPoints) {
		const ix = Math.floor(x / cellSize), iy = Math.floor(y / cellSize), iz = Math.floor(z / cellSize);
		let closest = Infinity;
		for (let dx = -1; dx <= 1; dx++) {
			for (let dy = -1; dy <= 1; dy++) {
				for (let dz = -1; dz <= 1; dz++) {
					for (const p of grid.get(bucket(ix + dx, iy + dy, iz + dz)) ?? []) {
						closest = Math.min(closest, Math.hypot(x - p[0], y - p[1], z - p[2]));
					}
				}
			}
		}
		assert(closest < .0015, `${name} ${closest}`);
		maximum = Math.max(maximum, closest);
	}
	const primitive = node.getMesh().listPrimitives()[0];
	const targets = primitive.listTargets();
	const expected = name === "humpback_body" ? ["WaveSin", "WaveCos"] : name.startsWith("fluke_blade") ? ["Flex"] : [];
	assert.deepEqual(node.getMesh().getExtras().targetNames ?? [], expected);
	assert.equal(targets.length, expected.length);
	for (let target = 0; target < targets.length; target++) {
		const attribute = targets[target].getAttribute("POSITION");
		for (let vertex = 0; vertex < originalPoints.length; vertex++) {
			const p = originalPoints[vertex];
			const wave = phase => {
				const u = Math.max(0, (p[0] + 1.95) / 8.31);
				return 1.29 * u ** 1.65 * Math.sin(phase - 1.38 * u);
			};
			const expectedY = name === "humpback_body" ? wave(target === 0 ? Math.PI / 2 : 0) : .35 * (Math.abs(p[2]) / 3.15) ** 1.6;
			attribute.getElement(vertex, local);
			displacement.fromArray(local);
			const error = Math.hypot(displacement.x, displacement.y - expectedY, displacement.z);
			assert(error < .000002, `${name} морф ${error}`);
			maxMorphError = Math.max(maxMorphError, error);
		}
	}
	reports.push({ name, vertices: decodedPoints.length, targets: expected, maxMeshoptPositionErrorM: maximum });
}
for (const [name, expected] of Object.entries(parameters.anchors)) {
	assert(packedNodes.has(name));
	assert(plainNodes.has(name));
	const actual = new Matrix4().fromArray(plainNodes.get(name).getWorldMatrix());
	point.setFromMatrixPosition(actual);
	assert(point.distanceTo(new Vector3(...expected)) < .000001);
}
const report = { result: "PASS", reports, maxMorphErrorM: maxMorphError, anchors: parameters.anchors };
await writeFile(resolve(directory, "decoded-contract.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
