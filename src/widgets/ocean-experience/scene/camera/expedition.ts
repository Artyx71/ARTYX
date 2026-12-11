import { MathUtils, Vector3 } from "three";
import { cameraPose } from "./route";
import { expeditionLayout } from "../weight-of-silence/layout";
import { expeditionDuration, expeditionStart, expeditionViewportRate } from "../../model/expedition";

type Triple = readonly [number, number, number];
type Key = { second: number; eye: Triple; target: Triple; fov: number };
type Frame = { second: number; values: number[]; velocity: number[] };

const hand = expeditionLayout.guardian.hand;
const face = expeditionLayout.guardian.face;
const screen = expeditionLayout.workspace.screen;
const keys: readonly Key[] = [
	{ second: 0, eye: expeditionLayout.rift, target: [42.9, -117.9, -16.2], fov: 49 },
	{ second: 6, eye: [51.5, -136, 7], target: [49, -154, -25], fov: 50 },
	// На 17–22 с проходим между западным выступом и нижней складкой базальта.
	{ second: 15, eye: [50.8, -163, -20], target: [50, -183, -57], fov: 51 },
	{ second: 19, eye: [50.5, -175, -30], target: [49, -193, -66], fov: 51.4 },
	{ second: 22, eye: [50.6, -185, -31], target: [48, -203, -75], fov: 51.7 },
	{ second: 25, eye: [53, -194, -40], target: [48, -212, -83], fov: 52 },
	{ second: 35, eye: [58, -218, -59], target: [51, -229, -89], fov: 52 },
	{ second: 45, eye: [58, -229, -78], target: hand, fov: 49 },
	{ second: 51.5, eye: [64, -225, -68], target: [47, -226.5, -102], fov: 69 },
	{ second: 58, eye: [54, -220, -85], target: [48, -214, -101], fov: 48 },
	{ second: 70, eye: [48, -208.5, -87], target: face, fov: 46 },
	{ second: 80, eye: [47, -208, -89], target: face, fov: 43 },
	{ second: 86, eye: [53, -209, -95], target: [53, -209, -112], fov: 46 },
	{ second: 90, eye: [64, -210, -104], target: [84, -218, -139], fov: 50 },
	{ second: 110, eye: [94, -220, -155], target: [125, -221, -204], fov: 53 },
	{ second: 130, eye: [131, -216, -214], target: [158, -204, -254], fov: 54 },
	{ second: 145, eye: [155, -201, -251], target: [181, -187, -289], fov: 52 },
	{ second: 160, eye: [173, -180, -276], target: [187, -171, -298], fov: 49 },
	{ second: 170, eye: [180, -174, -285], target: [207, -172.9, -320], fov: 49 },
	{ second: 180, eye: [192, -172.2, -303], target: [213, -173, -326], fov: 48 },
	{ second: 195, eye: [207, -172.1, -318], target: [213, -172.65, -326.4], fov: 43 },
	{ second: 204.8, eye: [212.59, -171.30, -324.68], target: [212.74, -172.33, -326.41], fov: 36 },
	{ second: 206.5, eye: [212.84, -171.64, -325.04], target: [212.87, -172.33, -326.41], fov: 36.5 },
	{ second: 210, eye: [213, -172.11, -325.27], target: screen, fov: 38 },
	{ second: 218, eye: [213, -172.29, -325.55], target: screen, fov: 34 },
	{ second: 230, eye: [213, -172.29, -326.2], target: screen, fov: 32 },
];

let cachedAspect = 0;
let cachedFrames: Frame[] = [];

// Ограничение касательных сохраняет монотонный проход каждой координаты между ключами.
function tangent(before: number, after: number, beforeSpan: number, afterSpan: number) {
	if (before * after <= 0) return 0;
	const firstWeight = 2 * afterSpan + beforeSpan;
	const secondWeight = afterSpan + 2 * beforeSpan;
	return (firstWeight + secondWeight) / (firstWeight / before + secondWeight / after);
}

function prepareFrames(aspect: number) {
	const narrow = 1 - MathUtils.smoothstep(aspect, 0.65, 1.45);
	const finalDistance = Math.max(0.35, 0.176 / (Math.tan(MathUtils.degToRad(16)) * aspect));
	const frames = keys.map(key => {
		const eye = [...key.eye];
		const target = [...key.target];
		const opening = 1 - MathUtils.smoothstep(key.second, 0, 25);
		eye[2] += 4.2 * narrow * opening;
		target[0] += 6 * narrow * opening;
		const monoliths = MathUtils.smoothstep(key.second, 18, 24) * (1 - MathUtils.smoothstep(key.second, 32, 41));
		target[0] -= 6.5 * narrow * monoliths;
		if (key.second === 51.5) eye[2] += 4 * narrow;
		if (key.second === 195) eye[2] += 1.5 * narrow;
		if (key.second === 204.8 || key.second === 206.5) {
			eye[1] += .22 * narrow;
			eye[2] += .36 * narrow;
		}
		if (key.second === 210) eye[2] += .50 * narrow;
		if (key.second === 218) eye[2] += .62 * narrow;
		if (key.second === 230) eye[2] = screen[2] + finalDistance;
		const fov = key.fov + 12 * narrow * (1 - MathUtils.smoothstep(key.second, 180, 218));
		return { second: key.second, values: [...eye, ...target, fov], velocity: Array<number>(7).fill(0) };
	});

	const startEye = new Vector3();
	const startTarget = new Vector3();
	const previousEye = new Vector3();
	const previousTarget = new Vector3();
	const step = 0.00001;
	const startFov = cameraPose(expeditionStart, false, aspect, startEye, startTarget);
	const previousFov = cameraPose(expeditionStart - step, false, aspect, previousEye, previousTarget);
	frames[0].values = [...startEye.toArray(), ...startTarget.toArray(), startFov];
	const previous = [...previousEye.toArray(), ...previousTarget.toArray(), previousFov];
	frames[0].velocity = frames[0].values.map((value, index) => (value - previous[index]) * expeditionViewportRate / step);

	for (let index = 1; index < frames.length - 1; index++) {
		const before = frames[index - 1];
		const frame = frames[index];
		const after = frames[index + 1];
		const beforeSpan = frame.second - before.second;
		const afterSpan = after.second - frame.second;
		frame.velocity = frame.values.map((value, component) => tangent(
			(value - before.values[component]) / beforeSpan,
			(after.values[component] - value) / afterSpan,
			beforeSpan,
			afterSpan,
		));
	}
	cachedAspect = aspect;
	cachedFrames = frames;
}

function interpolate(before: Frame, after: Frame, second: number, component: number) {
	const span = after.second - before.second;
	const u = (second - before.second) / span;
	const square = u * u;
	const cube = square * u;
	return (2 * cube - 3 * square + 1) * before.values[component] +
		(cube - 2 * square + u) * span * before.velocity[component] +
		(-2 * cube + 3 * square) * after.values[component] +
		(cube - square) * span * after.velocity[component];
}

export function expeditionCameraPose(
	seconds: number,
	aspect: number,
	eye: Vector3,
	target: Vector3,
): number {
	const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
	if (ratio !== cachedAspect) prepareFrames(ratio);
	const second = MathUtils.clamp(Number.isFinite(seconds) ? seconds : 0, 0, expeditionDuration);
	let index = 0;
	while (index < cachedFrames.length - 2 && second > cachedFrames[index + 1].second) index++;
	const before = cachedFrames[index];
	const after = cachedFrames[index + 1];
	eye.set(
		interpolate(before, after, second, 0),
		interpolate(before, after, second, 1),
		interpolate(before, after, second, 2),
	);
	target.set(
		interpolate(before, after, second, 3),
		interpolate(before, after, second, 4),
		interpolate(before, after, second, 5),
	);
	return interpolate(before, after, second, 6);
}
