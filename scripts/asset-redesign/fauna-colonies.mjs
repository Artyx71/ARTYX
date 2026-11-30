import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [modules, previous, source, output] = process.argv.slice(2);
const require = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const load = name => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { dedup, dequantize, mergeDocuments, meshopt, prune } = await load("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await load("meshoptimizer");
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder,
});
const [colonies, donor] = await Promise.all([io.read(previous), io.read(source)]);
await colonies.transform(dequantize());
const [target] = colonies.getRoot().listScenes();
const [incoming] = donor.getRoot().listScenes();
const mapping = mergeDocuments(colonies, donor);
for (const tier of ["lod0", "field"]) {
	const current = target.listChildren().find(n => n.getName() === `coral_632_${tier}`);
	const replacement = incoming.listChildren().find(n => n.getName() === `paragorgia_${tier}`);
	assert.ok(current && replacement, `Не найдены обе формы коралла ${tier}`);
	target.addChild(mapping.get(replacement).setName(current.getName()));
	current.dispose();
}
mapping.get(incoming).dispose();
const [buffer, ...extras] = colonies.getRoot().listBuffers();
for (const accessor of colonies.getRoot().listAccessors()) accessor.setBuffer(buffer);
for (const extra of extras) extra.dispose();
await colonies.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(output, colonies);
const result = await io.read(output);
assert.equal(result.getRoot().listScenes().length, 1);
console.log(JSON.stringify(result.getRoot().listNodes().map(node => ({
	name: node.getName(), triangles: node.getMesh().listPrimitives()[0].getIndices().getCount() / 3,
})), null, 2));
