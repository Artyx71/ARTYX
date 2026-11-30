import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from "three";

const [modules, previous, source, output] = process.argv.slice(2);
const require = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const load = name => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { dequantize, meshopt, prune } = await load("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await load("meshoptimizer");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder,
});
const [jelly, donor] = await Promise.all([io.read(previous), io.read(source)]);
await jelly.transform(dequantize());
const root = jelly.getRoot();
const oral = root.listNodes().find(node => node.getName() === "oral_arms");
const primitive = oral.getMesh().listPrimitives()[0];
const originalCount = primitive.getIndices().getCount() / 3;
const anatomy = donor.getRoot().listNodes().filter(node =>
	/^(Frilled oral arm ribbon|Soft oral arm frill lobe|Short central manubrium)/u.test(node.getName())
);
assert.equal(anatomy.length, 57);
assert.equal(primitive.listTargets().length, 2);
const positions = [], indices = [], colors = [];
const point = new Vector3();
const world = new Matrix4();
const donorRoot = donor.getRoot().listScenes()[0].listChildren()[0];
const sourceSpace = new Matrix4().fromArray(donorRoot.getWorldMatrix()).invert();
for (const node of anatomy) {
	const lobule = node.getName().startsWith("Soft oral");
	world.fromArray(node.getWorldMatrix()).premultiply(sourceSpace);
	for (const part of node.getMesh().listPrimitives()) {
		const offset = positions.length / 3;
		const coords = part.getAttribute("POSITION");
		for (let i = 0; i < coords.getCount(); i++) {
			const [x, y, z] = point.fromArray(coords.getElement(i, [])).applyMatrix4(world);
			const depth = Math.max(0, -y / .076);
			const axis = Math.atan2(z, x);
			const sway = depth ** 1.4;
			positions.push(
				x * 7.1 + .085 * sway,
				y * (y < 0 ? 14.7 : 5.2) - .018 * sway * Math.sin(axis * 3 + depth * 4),
				z * 7.1 - .068 * sway,
			);
			const pigment = .76 + .15 * Math.sin(depth * 15 + 1.7 * axis);
			colors.push(.47 * pigment, .54 * pigment, .57 * pigment, (.62 - .22 * depth) * (lobule ? .94 : 1));
		}
		for (const index of part.getIndices().getArray()) indices.push(index + offset);
	}
}
const geometry = new BufferGeometry();
geometry.setIndex(indices);
geometry.setAttribute("position", new BufferAttribute(Float32Array.from(positions), 3));
geometry.computeVertexNormals();
geometry.computeBoundingBox();
assert.ok(geometry.boundingBox.min.y < -.95 && geometry.boundingBox.max.y < .20,
	"Ротовые лопасти должны свисать от центра купола");
const buffer = root.listBuffers()[0];
const accessor = (name, type, array) => jelly.createAccessor(name).setType(type).setArray(array).setBuffer(buffer);
oral.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
primitive.setIndices(accessor("Контуры ротовых лопастей", "SCALAR", geometry.index.array));
primitive.setAttribute("POSITION", accessor("Ротовые лопасти Innerscene", "VEC3", geometry.attributes.position.array));
primitive.setAttribute("NORMAL", accessor("Нормали лопастей", "VEC3", geometry.attributes.normal.array));
primitive.setAttribute("COLOR_0", accessor("Цвет живой ткани", "VEC4", Float32Array.from(colors)));
primitive.setAttribute("TEXCOORD_0", null);
primitive.getMaterial().setAlphaMode("BLEND").setBaseColorFactor([1, 1, 1, .83]).setRoughnessFactor(.34);
for (const [index, target] of primitive.listTargets().entries()) {
	const shift = (index * Math.PI) / 2;
	const deformation = new Float32Array(positions.length);
	for (let i = 0; i < positions.length; i += 3) {
		const [x, y, z] = positions.slice(i, i + 3);
		const span = Math.max(0, -y + .01);
		const phase = .61 * Math.atan2(z, x) - 2.15 * span + shift;
		deformation[i] = span * (.14 * Math.cos(phase) + .035 * Math.sin(2.3 * span + phase));
		deformation[i + 1] = .052 * span * Math.sin(phase);
		deformation[i + 2] = .11 * span * Math.sin(phase + .85);
	}
	const bent = geometry.clone();
	const coords = bent.attributes.position.array;
	for (let i = 0; i < coords.length; i++) coords[i] += deformation[i];
	bent.computeVertexNormals();
	const normals = bent.attributes.normal.array.map((value, i) => value - geometry.attributes.normal.array[i]);
	target.setAttribute("POSITION", accessor("Волна мягкой ткани", "VEC3", deformation));
	target.setAttribute("NORMAL", accessor("Нормали мягкой ткани в движении", "VEC3", normals));
	bent.dispose();
}
geometry.dispose();
await jelly.transform(prune({ keepAttributes: true }), meshopt({
	encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 12, quantizeColor: 8,
}));
await io.write(output, jelly);
const result = await io.read(output);
const rebuilt = result.getRoot().listNodes().find(node => node.getName() === "oral_arms").getMesh().listPrimitives()[0];
assert.equal(rebuilt.listTargets().length, 2);
assert.equal(result.getRoot().listAnimations()[0].getName(), "pulse");
console.log(JSON.stringify({
	oralArmParts: anatomy.length, oralArmTrianglesBefore: originalCount,
	oralArmTrianglesAfter: rebuilt.getIndices().getCount() / 3,
	pulseChannels: result.getRoot().listAnimations()[0].listChannels().length,
}, null, 2));
