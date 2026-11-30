import { writeFileSync } from "node:fs";
import { Euler, Quaternion, Vector3 } from "three";
import { cameraPose } from "../../../src/widgets/ocean-experience/scene/camera/route.ts";
import { whaleRoutePose, whaleSteering, strokeEffort } from "../../../src/widgets/ocean-experience/scene/creatures/whale-route.ts";
import { iceBlocks } from "../../../src/widgets/ocean-experience/scene/environment/layout.ts";

const output = process.argv[2];
if (!output) throw new Error("Нужен путь для проб маршрута");
const eye = new Vector3();
const target = new Vector3();
const cameras = [];
for (const [label, aspect] of [["wide", 1280 / 720], ["portrait", 390 / 844]]) {
	for (const bridge of [true, false]) {
		for (let step = 0; step <= (bridge ? 8 : 9) * 50; step++) {
			const chapter = step / 50;
			cameraPose(chapter, bridge, aspect, eye, target);
			cameras.push({ label, bridge, chapter, point: eye.toArray() });
		}
	}
}
cameraPose(2, true, 1280 / 720, eye, target);
const point = new Vector3();
const tangent = new Vector3();
const rotation = new Euler(0, 0, 0, "YXZ");
const orientation = new Quaternion();
const whale = [];
for (let step = 0; step < Math.ceil(310 / .23); step++) {
	const time = step * .23;
	const phase = whaleRoutePose(time, point, tangent);
	rotation.set(
		-.32 * whaleSteering(time) + .025 * strokeEffort(time) * Math.cos(phase - .5),
		Math.atan2(tangent.z, -tangent.x),
		-Math.asin(tangent.y) - .047 * Math.cos(phase - .38),
	);
	orientation.setFromEuler(rotation);
	const stride = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
	whale.push({ time, point: point.toArray(), orientation: orientation.toArray(), stride });
}
writeFileSync(output, JSON.stringify({ iceBlocks, cameras, whale, whaleEye: eye.toArray() }) + "\n");
