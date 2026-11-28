import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { makeGull, makeWhale, swimPose } from "./anatomy.ts";
import { strokeEffort, strokePhase } from "./whale-route.ts";
import { fishGeometry } from "./fish.ts";
import { makeJelly, pulseJelly } from "./jelly.ts";

// В Node.js Blob уже доступен; экспортеру нужен событийный интерфейс FileReader.
globalThis.FileReader = class {
	async readAsArrayBuffer(blob) {
		this.result = await blob.arrayBuffer();
		this.onloadend();
	}
};
const dir = fileURLToPath(new URL("../../../../../art/models/fauna/", import.meta.url));
await mkdir(dir, { recursive: true });
const whale = makeWhale();
whale.hull.name = "humpback_body";
whale.flukes.name = "flukes";
whale.dorsalFin.name = "dorsal_fin";
whale.flippers.forEach((part, i) => {
	part.name = "pectoral_" + i;
});
whale.lobes.forEach((part, i) => {
	part.name = "fluke_blade_" + i;
});
const times = Array.from({ length: 217 }, (_, i) => (i * 15.45) / 216);
const samples = times.map((t) => {
	swimPose(whale, strokePhase(t), strokeEffort(t));
	return {
		body: [...whale.hull.morphTargetInfluences],
		tail: whale.flukes.position.toArray(),
		pitch: whale.flukes.quaternion.toArray(),
		dorsal: whale.dorsalFin.position.toArray(),
		dorsalPitch: whale.dorsalFin.quaternion.toArray(),
		fin: whale.flippers.map((p) => p.quaternion.toArray()),
		lobe: whale.lobes.map((p) => p.morphTargetInfluences[0]),
	};
});
const tracks = [
	new T.VectorKeyframeTrack(
		"dorsal_fin.position",
		times,
		samples.flatMap((s) => s.dorsal),
	),
	new T.QuaternionKeyframeTrack(
		"dorsal_fin.quaternion",
		times,
		samples.flatMap((s) => s.dorsalPitch),
	),
	new T.NumberKeyframeTrack(
		"humpback_body.morphTargetInfluences",
		times,
		samples.flatMap((s) => s.body),
	),
	new T.VectorKeyframeTrack(
		"flukes.position",
		times,
		samples.flatMap((s) => s.tail),
	),
	new T.QuaternionKeyframeTrack(
		"flukes.quaternion",
		times,
		samples.flatMap((s) => s.pitch),
	),
	...whale.flippers.map(
		(p, i) =>
			new T.QuaternionKeyframeTrack(
				p.name + ".quaternion",
				times,
				samples.flatMap((s) => s.fin[i]),
			),
	),
	...whale.lobes.map(
		(p, i) =>
			new T.NumberKeyframeTrack(
				p.name + ".morphTargetInfluences",
				times,
				samples.map((s) => s.lobe[i]),
			),
	),
];
const fish = (species) => {
	const geometry = fishGeometry(species);
	geometry.deleteAttribute("scaleMask");
	return new T.Mesh(
		geometry,
		new T.MeshStandardMaterial({
			vertexColors: true,
			side: T.DoubleSide,
			transparent: true,
			roughness: species === "cod" ? 0.62 : 0.37,
		}),
	);
};
const jelly = makeJelly(),
	jt = Array.from({ length: 49 }, (_, i) => (i * Math.PI * 2) / (48 * 0.9));
const js = jt.map((t) => {
	pulseJelly(jelly, t * 0.9);
	return [
		jelly.bell.scale.toArray(),
		jelly.strips.scale.toArray(),
		Array.from(jelly.oral.morphTargetInfluences),
	];
});
const jellyTracks = [
	new T.VectorKeyframeTrack(
		"mesoglea.scale",
		jt,
		js.flatMap((v) => v[0]),
	),
	new T.VectorKeyframeTrack(
		"trailing_tissues.scale",
		jt,
		js.flatMap((v) => v[1]),
	),
	...["oral_arms", "marginal_tentacles"].map(
		(n) =>
			new T.NumberKeyframeTrack(
				n + ".morphTargetInfluences",
				jt,
				js.flatMap((v) => v[2]),
			),
	),
];
for (const [name, model, clips] of [
	["humpback", whale.group, [new T.AnimationClip("swim", -1, tracks)]],
	["gull", makeGull().group, []],
	["silver-fish", fish("herring"), []],
	["polar-cod", fish("cod"), []],
	["jellyfish", jelly.group, [new T.AnimationClip("pulse", -1, jellyTracks)]],
]) {
	model.name = name;
	const buffer = await new GLTFExporter().parseAsync(model, { binary: true, animations: clips });
	await writeFile(dir + name + ".glb", new Uint8Array(buffer));
}
