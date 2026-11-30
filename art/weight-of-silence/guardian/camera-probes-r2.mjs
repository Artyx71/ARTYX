import { registerHooks } from "node:module";
import { writeFileSync } from "node:fs";
import { Vector3 } from "three";

registerHooks({
	resolve(specifier, context, next) {
		try {
			return next(specifier, context);
		} catch (error) {
			if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) return next(specifier + ".ts", context);
			throw error;
		}
	},
});
const { expeditionCameraPose } = await import("../../../.cache/ws03-verify-64974de/src/widgets/ocean-experience/scene/camera/expedition.ts");
const shots = [];
const probes = [];
const eye = new Vector3();
const target = new Vector3();
for (const [layout, width, height] of [["wide", 1280, 720], ["portrait", 390, 844]]) {
	for (let tick = 0; tick <= 2100; tick++) {
		const second = 35 + tick / 40;
		const fov = expeditionCameraPose(second, width / height, eye, target);
		probes.push({ layout, second, eye: eye.toArray(), target: target.toArray(), fov });
	}
	for (const second of [25, 38, 45, 59, 77, 80, 86]) {
		const fov = expeditionCameraPose(second, width / height, eye, target);
		shots.push({ layout, width, height, second, eye: eye.toArray(), target: target.toArray(), fov });
	}
}
writeFileSync(process.argv[2] ?? "review/WS-03/guardian/sculpt-r2/camera-probes.json", JSON.stringify({ shots, probes }));
