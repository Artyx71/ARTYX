import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";
import { Matrix4, Vector3 } from "three";

const [modules, file, output] = process.argv.slice(2);
const require = createRequire(pathToFileURL(modules + "/package.json"));
const { NodeIO } = await import(pathToFileURL(require.resolve("@gltf-transform/core")));
const { ALL_EXTENSIONS } = await import(pathToFileURL(require.resolve("@gltf-transform/extensions")));
const { MeshoptDecoder } = await import(pathToFileURL(require.resolve("meshoptimizer")));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const document = await io.read(file);
const contacts = {};
for (const node of document.getRoot().listNodes()) {
	const name = node.getName();
	if (!/^Static_(wooden_table|painted_wooden_chair)/.test(name)) continue;
	const pointsWorld = [];
	const matrix = new Matrix4().fromArray(node.getWorldMatrix());
	for (const primitive of node.getMesh().listPrimitives()) {
		const points = primitive.getAttribute("POSITION");
		for (let i = 0; i < points.getCount(); i++) {
			const v = new Vector3().fromArray(points.getElement(i, [])).applyMatrix4(matrix);
			if (v.y < .004) pointsWorld.push([213 + v.x, -173.148 + v.y, -326.4 + v.z]);
		}
	}
	if (!pointsWorld.length) throw Error("Нет точек опоры " + name);
	contacts[name] = { pointsWorld };
}
if (Object.keys(contacts).length !== 2) throw Error("Нужны стол и стул");
await writeFile(output, JSON.stringify({ contacts }));
