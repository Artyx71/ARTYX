// Удаляет только замещённые части старых уступов и оставляет дальние семейства.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";
import { Box3, Matrix4, Vector3 } from "three";

const [modules, input, output] = process.argv.slice(2);
assert(modules && input && output, "Нужны node_modules glTF Transform, исходный и выходной GLB");
const load = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(load.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await imported("@gltf-transform/extensions");
const { prune } = await imported("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await imported("meshoptimizer");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder,
});
const doc = await io.read(input);
const nodes = doc.getRoot().listNodes();
const core = nodes.find(node => node.getName() === "Fractured basalt shelves");
assert(core, "Не найден статический меш основания");
const [primitive] = core.getMesh().listPrimitives();
const position = primitive.getAttribute("POSITION");
const index = primitive.getIndices();
const indices = index.getArray();
const matrix = new Matrix4().fromArray(core.getWorldMatrix());
const coordinates = [];
const point = new Vector3();
const keys = new Map();
const parent = [];
const positions = [];

function root(i) {
	while (parent[i] !== i) {
		parent[i] = parent[parent[i]];
		i = parent[i];
	}
	return i;
}

for (let i = 0; i < position.getCount(); i++) {
	point.fromArray(position.getElement(i, coordinates)).applyMatrix4(matrix);
	positions[i] = point.toArray();
	const key = positions[i].map(v => Math.round(v * 10000)).join("/");
	parent[i] = keys.get(key) ?? i;
	keys.set(key, parent[i]);
}
for (let i = 0; i < indices.length; i += 3) {
	const a = root(indices[i]);
	parent[root(indices[i + 1])] = a;
	parent[root(indices[i + 2])] = a;
}

const components = new Map();
for (let i = 0; i < indices.length; i += 3) {
	const id = root(indices[i]);
	if (!components.has(id)) components.set(id, { triangles: 0, box: new Box3() });
	const entry = components.get(id);
	entry.triangles++;
	for (let j = 0; j < 3; j++) entry.box.expandByPoint(point.fromArray(positions[indices[i + j]]));
}
const wedges = new Set();
let caps = 0;
let scree = 0;
for (const [id, { triangles, box }] of components) {
	// Мелкие обломки над прежней кровлей потеряли опору после замены плит.
	if (triangles <= 54 && box.min.x > 35.2 && box.max.x < 46.4 &&
		box.min.y > -117.35 && box.max.y < -107 && box.min.z > -18 && box.max.z < 13) {
		wedges.add(id);
		scree++;
		continue;
	}
	const onWestCrown = box.min.x > 32 && box.max.x < 48 &&
		box.min.y > -140 && box.max.y < -110 && box.min.z > -17 && box.max.z < 11;
	if (!onWestCrown) continue;
	if (triangles === 512) {
		wedges.add(id);
	} else if (triangles >= 63 && triangles <= 102 && box.max.x >= 39.5 && box.max.z > -6) {
		wedges.add(id);
		caps++;
	}
}
assert.equal(wedges.size - caps - scree, 6, "Изменилась связность исходного основания");
assert(caps > 0, "Не найдены плоские кровли старой бровки");
const keptIndices = [];
for (let i = 0; i < indices.length; i += 3) {
	if (!wedges.has(root(indices[i]))) keptIndices.push(indices[i], indices[i + 1], indices[i + 2]);
}
index.setArray(indices.constructor.from(keptIndices));

const removals = {};
for (const node of nodes) {
	const instance = node.getExtension("EXT_mesh_gpu_instancing");
	if (!instance) continue;
	const stratum = node.getName().includes("stratum");
	const talus = node.getName().includes("talus");
	if (!stratum && !talus) continue;
	const translation = instance.getAttribute("TRANSLATION");
	if (!translation) continue;
	matrix.fromArray(node.getWorldMatrix());
	const keep = [];
	for (let i = 0; i < translation.getCount(); i++) {
		const { x, y, z } = point.fromArray(translation.getElement(i, coordinates)).applyMatrix4(matrix);
		const replaced = stratum
			? x > 38 && x < 46.6 && y > -136 && y < -111 && z > -29 && z < 13
			: x > 36 && x < 46 && y > -126 && y < -107 && z > -24 && z < 13;
		if (!replaced) keep.push(i);
	}
	const count = translation.getCount() - keep.length;
	if (!count) continue;
	removals[node.getName()] = count;
	if (!keep.length) {
		node.dispose();
		continue;
	}
	for (const semantic of instance.listSemantics()) {
		const accessor = instance.getAttribute(semantic);
		const source = accessor.getArray();
		const size = accessor.getElementSize();
		const data = new source.constructor(keep.length * size);
		for (let i = 0; i < keep.length; i++) data.set(source.subarray(keep[i]*size, (keep[i]+1)*size), i*size);
		instance.setAttribute(semantic, accessor.clone().setArray(data));
	}
}

await doc.transform(prune({keepAttributes: true, keepLeaves: true}));
doc.createExtension(EXTMeshoptCompression).setRequired(true)
	.setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.FILTER});
await io.write(output, doc);
const report = {
	staticTrianglesRemoved: (indices.length - keptIndices.length) / 3,
	staticComponentsRemoved: wedges.size,
	instancesRemoved: removals,
};
await writeFile(output + ".json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
