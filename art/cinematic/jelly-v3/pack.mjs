import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [modules, dir, original] = process.argv.slice(2);
const require = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const load = name => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { meshopt } = await load("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await load("meshoptimizer");
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder,
});
const previous = await io.read(original);
const candidate = await io.read(join(dir, "jelly-v3-source.glb"));
const adaptation = JSON.parse(await readFile(join(dir, "adaptation.json"), "utf8"));
const obsolete = previous.getRoot().listAnimations().find(clip => clip.getName() === "pulse");
const substitute = candidate.createAnimation("pulse");
const nodes = Object.fromEntries(candidate.getRoot().listNodes().map(node => [node.getName(), node]));
const buffer = candidate.getRoot().listBuffers()[0];
const accessors = new Map();
function copyAccessor(source) {
	if (!accessors.has(source)) {
		accessors.set(source, candidate.createAccessor(source.getName())
			.setType(source.getType()).setNormalized(source.getNormalized())
			.setBuffer(buffer).setArray(source.getArray().slice()));
	}
	return accessors.get(source);
}
for (const channel of obsolete.listChannels()) {
	const source = channel.getSampler();
	const sampler = candidate.createAnimationSampler()
		.setInput(copyAccessor(source.getInput())).setOutput(copyAccessor(source.getOutput()))
		.setInterpolation(source.getInterpolation());
	const target = channel.getTargetNode().getName();
	assert.ok(nodes[target], target);
	const next = candidate.createAnimationChannel().setTargetPath(channel.getTargetPath())
		.setTargetNode(nodes[target]).setSampler(sampler);
	substitute.addChannel(next).addSampler(sampler);
}
for (const [name, material] of Object.entries(adaptation.materials)) {
	const parts = nodes[name].getMesh().listPrimitives();
	assert.equal(parts.length, 1);
	// Альфа вершины умножается на прозрачность материала в glTF и Three.js.
	parts[0].getMaterial().setAlphaMode("BLEND").setDoubleSided(true)
		.setBaseColorFactor([1, 1, 1, material.opacity]).setRoughnessFactor(material.roughness);
}

const target = join(dir, "jelly-v3-lod0.glb");
await candidate.transform(meshopt({
	encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 12, quantizeColor: 8,
}));
await io.write(target, candidate);

const root = (await io.read(target)).getRoot();
const after = root.listAnimations()[0];
const inspectChannel = c => ({
	node: c.getTargetNode().getName(), path: c.getTargetPath(),
	time: Array.from(c.getSampler().getInput().getArray()),
	values: Array.from(c.getSampler().getOutput().getArray()),
});
assert.deepEqual(after.listChannels().map(inspectChannel), obsolete.listChannels().map(inspectChannel));
const previousRoots = previous.getRoot().listScenes()[0].listChildren().map(n=>n.getName());
assert.deepEqual(root.listScenes()[0].listChildren().map(n=>n.getName()), previousRoots);
assert.deepEqual(root.listNodes().map(n=>n.getName()).sort(), previous.getRoot().listNodes().map(n=>n.getName()).sort());

const payload = await readFile(target);
const parts = root.listNodes().flatMap(node => {
	const mesh = node.getMesh();
	if (!mesh) return [];
	const [p] = mesh.listPrimitives();
	assert.equal(mesh.listPrimitives().length, 1);
	assert.equal(p.getAttribute("COLOR_0").getType(), "VEC4");
	const targets = p.listTargets();
	const names = targets.map(t=>({
		name: t.getName(), position: t.getAttribute("POSITION") != null, normal: t.getAttribute("NORMAL") != null,
	}));
	if (["oral_arms","marginal_tentacles"].includes(node.getName())) {
		assert.deepEqual(mesh.getExtras().targetNames, ["wave_cos", "wave_sin"]);
		assert.equal(names.length, 2);
		assert.ok(names.every(a=>a.position && a.normal));
	} else assert.equal(names.length, 0);
	return [{
		node: node.getName(), parent: node.getParentNode().getName(),
		triangles: p.getIndices().getCount()/3, vertices: p.getAttribute("POSITION").getCount(),
		targetNames: mesh.getExtras().targetNames ?? [],
		alphaMode: p.getMaterial().getAlphaMode(), opacity: p.getMaterial().getBaseColorFactor()[3],
	}];
});
assert.equal(parts.length, 5);
const report = {
	path: target, sha256: createHash("sha256").update(payload).digest("hex"), bytes: payload.length,
	triangles: parts.reduce((sum, p) => sum + p.triangles, 0),
	pulseMatchesBeforeExactly: true, parts, materialCount: root.listMaterials().length,
};
await writeFile(join(dir, "pack.json"), JSON.stringify(report, null, 2)+"\n");
console.log(JSON.stringify(report));
