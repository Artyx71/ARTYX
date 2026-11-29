// CPU-проверка реального загрузчика и привязки к существующему swimPose.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import { Texture } from "three";

registerHooks({
	resolve(specifier, context, nextResolve) {
		try { return nextResolve(specifier, context); }
		catch (error) {
			if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".")) throw error;
			return nextResolve(specifier + ".ts", context);
		}
	},
});
const runtime = "../../../../src/widgets/ocean-experience/scene/";
const { FaunaLoader } = await import(runtime + "assets/fauna-loader.ts");
const { makeWhale, swimPose } = await import(runtime + "creatures/anatomy.ts");
const { bindWhaleLod0 } = await import(runtime + "creatures/whale-lod.ts");
const directory = resolve(process.argv[2] ?? "review/HF-04/double-detail/whale");
const clock = { value: 0 };

async function parse(name) {
	const data = await readFile(resolve(directory, name));
	const loader = new FaunaLoader();
	loader.register(parser => {
		// В этой CPU-проверке текстуры представлены заглушкой, цвета проверяет Blender и браузер.
		parser.loadTextureImage = async () => new Texture({ width: 512, height: 512 });
		return { name: "CPU_TEXTURE_PLACEHOLDER" };
	});
	return loader.parseAsync(Uint8Array.from(data).buffer, "");
}
const before = makeWhale(clock);
const after = makeWhale(clock);
const original = await parse("before/humpback-lod0-runtime.glb");
const changed = await parse("humpback-lod0.glb");
const oldBinding = bindWhaleLod0(before, original.scene, clock);
const newBinding = bindWhaleLod0(after, changed.scene, clock);
const rigPose = whale => ({
	body: whale.hull.morphTargetInfluences,
	flukes: [...whale.flukes.position.toArray(), ...whale.flukes.quaternion.toArray()],
	dorsal: [...whale.dorsalFin.position.toArray(), ...whale.dorsalFin.quaternion.toArray()],
	fins: whale.flippers.map(fin => fin.quaternion.toArray()),
	lobes: whale.lobes.map(lobe => lobe.morphTargetInfluences),
});
let poses = 0;
for (let i = 0; i < 121; i++) {
	clock.value = i * .1;
	const phase = i * Math.PI / 30;
	const effort = .3 + .65 * Math.cos(i * .05) ** 2;
	const bank = .15 * Math.sin(i * .037);
	swimPose(before, phase, effort, bank);
	swimPose(after, phase, effort, bank);
	assert.deepEqual(rigPose(after), rigPose(before));
	poses++;
}
let triangles = 0;
let primitives = 0;
after.group.traverseVisible(part => {
	if (!part.isMesh) return;
	triangles += part.geometry.index.count / 3;
	primitives++;
	for (const attribute of [part.geometry.getAttribute("position"), ...part.geometry.morphAttributes.position ?? []]) {
		assert(Array.from(attribute.array).every(Number.isFinite), part.name);
	}
});
assert.equal(after.group.userData.lod, 0);
assert.equal(triangles, 273056);
assert.equal(primitives, 7);
oldBinding.dispose();
newBinding.dispose();
const report = { result: "PASS", loader: "FaunaLoader", triangles, primitives, identicalPoses: poses, textures: "CPU placeholder, image verification performed separately" };
await writeFile(resolve(directory, "runtime-contract.json"), JSON.stringify(report, null, 2) + "\n");
console.log(report);
