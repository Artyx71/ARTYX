import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";

const [modules, folder] = process.argv.slice(2);
if (!modules || !folder) throw new Error("Нужны каталог glTF Transform и каталог экспортов");
const require = createRequire(pathToFileURL(modules + "/package.json"));
const { NodeIO } = await import(pathToFileURL(require.resolve("@gltf-transform/core")));
const { ALL_EXTENSIONS } = await import(pathToFileURL(require.resolve("@gltf-transform/extensions")));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const report = [];
for (const level of [0, 1, 2]) {
	const input = `${folder}/guardian-lod${level}-plain.glb`;
	const output = `${folder}/guardian-lod${level}-tangent.glb`;
	const document = await io.read(input);
	let corrected = 0;
	for (const mesh of document.getRoot().listMeshes()) {
		for (const primitive of mesh.listPrimitives()) {
			const tangents = primitive.getAttribute("TANGENT");
			const normals = primitive.getAttribute("NORMAL");
			if (!tangents || !normals) throw new Error("В скульпте отсутствует касательный базис");
			for (let index = 0; index < tangents.getCount(); index++) {
				const tangent = tangents.getElement(index, []);
				const length = Math.hypot(...tangent.slice(0, 3));
				if (length > .99 && length < 1.01) continue;
				const normal = normals.getElement(index, []);
				const axis = Math.abs(normal[0]) < .8 ? [1, 0, 0] : [0, 1, 0];
				const dot = normal.reduce((sum, item, i) => sum + item * axis[i], 0);
				const vector = axis.map((item, i) => item - normal[i] * dot);
				const norm = Math.hypot(...vector);
				tangents.setElement(index, [...vector.map(item => item / norm), tangent[3] < 0 ? -1 : 1]);
				corrected++;
			}
		}
	}
	await io.write(output, document);
	report.push({ level, input, output, correctedTangents: corrected });
}
await writeFile(`${folder}/tangent-report.json`, JSON.stringify(report, null, 2) + "\n");
console.log(report);
