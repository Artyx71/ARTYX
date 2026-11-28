import { Euler, Vector3, MathUtils } from "three";

type Triple = [number, number, number];
export type Shot = { eye: Triple; target: Triple; fov: number; depth: number };

const surface: Shot[] = [
	{ eye: [0, 2, 18], target: [0, 3, -18], fov: 48, depth: 0 },
	{ eye: [0, 0, 16], target: [0, 0.035, -20], fov: 48, depth: 1 },
	{ eye: [0, -10, 15], target: [0, -10, -8], fov: 47, depth: 30 },
	{ eye: [0, -21, 13], target: [0, -21, -5], fov: 50, depth: 80 },
	{ eye: [2, -33, 24], target: [0, -40.8, -8], fov: 50, depth: 170 },
	{ eye: [13, -43, 25], target: [0, -48, -5], fov: 48, depth: 275 },
];

function aboard(eye: Triple, target: Triple, fov: number, depth: number): Shot {
	const origin = new Vector3(0, -49, -6);
	const rotation = new Euler(0.16, 0, -0.1);
	const world = (point: Triple) =>
		new Vector3(...point).applyEuler(rotation).add(origin).toArray() as Triple;
	return { eye: world(eye), target: world(target), fov, depth };
}

const hatch = aboard([0, 1.65, 6.7], [0, 1.4, 1.8], 53, 320);
const corridor = aboard([0, 1.55, 2.72], [0, 1.4, -1.8], 58, 320);
const bridgeEnd = aboard([0, 1.6, -0.1], [-0.45, 1.32, -2.6], 60, 320);
const exterior = aboard([18, 6, 20], [0, 2, 0], 48, 340);
const routes = {
	bridge: [...surface, hatch, corridor, bridgeEnd],
	exterior: [...surface, hatch, exterior],
};

export function cameraPose(
	position: number,
	bridge: boolean,
	aspect: number,
	eye: Vector3,
	target: Vector3,
) {
	const path = bridge ? routes.bridge : routes.exterior;
	const p = MathUtils.clamp(position, 0, path.length - 1);
	const a = path[Math.floor(p)],
		b = path[Math.min(path.length - 1, Math.ceil(p))];
	const u = p - Math.floor(p);
	eye.set(
		MathUtils.lerp(a.eye[0], b.eye[0], u),
		MathUtils.lerp(a.eye[1], b.eye[1], u),
		MathUtils.lerp(a.eye[2], b.eye[2], u),
	);
	target.set(
		MathUtils.lerp(a.target[0], b.target[0], u),
		MathUtils.lerp(a.target[1], b.target[1], u),
		MathUtils.lerp(a.target[2], b.target[2], u),
	);
	const narrow = 1 - MathUtils.smoothstep(aspect, 0.65, 1.45);
	eye.z += 13 * narrow * MathUtils.smoothstep(p, 1, 2) * (1 - MathUtils.smoothstep(p, 3, 4));
	target.x += 8 * narrow * (1 - MathUtils.smoothstep(p, 0.9, 1.8));
	return (
		MathUtils.lerp(a.fov, b.fov, u) +
		narrow * (12 - (bridge ? 5 * MathUtils.smoothstep(p, 6, 7) : 0))
	);
}
