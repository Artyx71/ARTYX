// Исключает заменённые детали из статических мешей с сохранением клипов и привязок.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Matrix4, Vector3 } from "three";

const [modules, part, input, output] = process.argv.slice(2);
assert(modules && ["exterior", "interior", "hull", "bridge-lamp"].includes(part) && input && output,
	"Нужны node_modules glTF Transform, тип узла exterior/interior/hull/bridge-lamp, исходный GLB и файл результата");
const config = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(config.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS } = await imported("@gltf-transform/extensions");
const { MeshoptDecoder } = await imported("meshoptimizer");
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });

const old = await readFile(input);
const jsonSize = old.readUInt32LE(12);
const gltf = JSON.parse(old.toString("utf8", 20, 20 + jsonSize));
const sections = [old.subarray(28 + jsonSize)];
const decoded = await io.read(input);
const nodeName = part === "interior" || part === "bridge-lamp" ? "wreck-interior fittings" : "HF05 exterior static base";
const node = decoded.getRoot().listNodes().find(item => item.getName() === nodeName);
const mesh = gltf.meshes[gltf.nodes.find(item => item.name === node.getName()).mesh];
const matrix = new Matrix4().fromArray(node.getWorldMatrix());
const stations = [[-14, .07, 1.4], [-13, 1.35, 1.08], [-11, 2.65, .72], [-8, 3.62, .32],
	[-5, 3.9, .1], [1, 4, 0], [7, 3.9, 0], [10.5, 3.25, .15], [12, 2.4, .36]];
const oldRings = stations.flatMap(([x, beam, sheer]) => [
	[x, sheer, beam],
	[x, -.58 + sheer * .72, beam * .975],
	[x, -2.3 + sheer * .75, beam * .80],
	[x, -3.22 + sheer * .8, beam * .37],
]);
const shellVertex = vertex => oldRings.some(([x, y, z]) =>
	Math.abs(x - vertex.x) < .002 && Math.abs(y - vertex.y) < .002 && Math.abs(z - Math.abs(vertex.z)) < .002);
const inVolume = (vertex, min, max) => vertex.x >= min[0] && vertex.x <= max[0] &&
	vertex.y >= min[1] && vertex.y <= max[1] && vertex.z >= min[2] && vertex.z <= max[2];
const volume = part === "hull" ? [
	{ name: "oldHull", materials: ["Hull", "Marine paint", "Red lead"], test: shellVertex },
] : part === "bridge-lamp" ? [
	{ name: "oldPilotLamp", materials: ["Pilot lamp", "Brass", "Gunmetal"], min: [-2.382, 2.145, -2.843], max: [-2.058, 2.585, -2.517] },
] : part === "exterior" ? [
	{ name: "radar", materials: ["Porcelain", "Gunmetal"], min: [-.31, 3.61, -.94], max: [2.02, 3.84, -.65] },
	{ name: "drum", materials: ["Plate", "Gunmetal", "Rubber"], min: [3.64, .028, 2.15], max: [5.25, 1.43, 3.45] },
] : [
	{ name: "oilskin", materials: ["Oilskin", "Reflective tape", "Fender", "Rubber"], min: [-1.191, 1.343, .83], max: [-.879, 2.183, 1.49] },
];
const removed = Object.fromEntries(volume.map(({ name }) => [name, 0]));
const emptyPrimitives = new Set();
let offset = sections[0].length;
node.getMesh().listPrimitives().forEach((primitive, index) => {
	const candidates = volume.filter(({ materials }) => materials.includes(primitive.getMaterial().getName()));
	if (!candidates.length) return;
	const indices = primitive.getIndices().getArray();
	const position = primitive.getAttribute("POSITION");
	const vertex = new Vector3();
	const mask = new Uint8Array(position.getCount());
	const coordinates = [];
	for (let id = 0; id < mask.length; id++) {
		vertex.fromArray(position.getElement(id, coordinates)).applyMatrix4(matrix);
		mask[id] = candidates.reduce((bits, { min, max, test }, bit) =>
			(test ? test(vertex) : inVolume(vertex, min, max)) ? bits | (1 << bit) : bits, 0);
	}
	const remaining = [];
	for (let i = 0; i < indices.length; i += 3) {
		const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
		const matched = mask[a] & mask[b] & mask[c];
		if (matched) removed[candidates[Math.log2(matched)].name]++;
		else remaining.push(a, b, c);
	}
	if (remaining.length === indices.length) return;
	if (!remaining.length) {
		emptyPrimitives.add(index);
		return;
	}
	const data = indices.constructor.from(remaining);
	const added = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
	const view = gltf.bufferViews.length;
	gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: added.length, target: 34963 });
	const accessor = gltf.accessors[mesh.primitives[index].indices];
	Object.assign(accessor, { bufferView: view, byteOffset: 0, count: data.length });
	delete accessor.min;
	delete accessor.max;
	const padding = Buffer.alloc((4 - added.length % 4) % 4);
	sections.push(added, padding);
	offset += added.length + padding.length;
});
assert(Object.values(removed).every(count => count > 0), JSON.stringify(removed));
if (part === "hull") {
	assert.equal(removed.oldHull, 124, "Палуба и соседняя геометрия должны остаться в экспорте");
	const replaced = gltf.nodes.flatMap((item, index) => item.mesh !== undefined &&
		/^(HF05 welded shell relief|HF05 reusable weld bead)/.test(gltf.meshes[item.mesh].name) ? [index] : []);
	assert.equal(replaced.length, 3, "Нужны исходный рельеф борта и два семейства сварных швов");
	for (const scene of gltf.scenes) scene.nodes = scene.nodes.filter(index => !replaced.includes(index));
}
mesh.primitives = mesh.primitives.filter((_, index) => !emptyPrimitives.has(index));
gltf.buffers[0].byteLength = offset;
const json = Buffer.from(JSON.stringify(gltf));
const padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
const header = Buffer.from(old.subarray(0, 20));
header.writeUInt32LE(28 + padded.length + offset, 8);
header.writeUInt32LE(padded.length, 12);
const chunk = Buffer.from(old.subarray(20 + jsonSize, 28 + jsonSize));
chunk.writeUInt32LE(offset);
await writeFile(output, Buffer.concat([header, padded, chunk, ...sections]));
console.log(JSON.stringify({ removed, bytes: 28 + padded.length + offset }));
