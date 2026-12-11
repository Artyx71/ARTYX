import { CatmullRomCurve3, Euler, Vector3, MathUtils } from "three";

type Triple = [number, number, number];
export type Shot = { eye: Triple; target: Triple; fov: number; depth: number };

const surface: Shot[] = [
	{ eye: [0, 2, 18], target: [0, 3, -18], fov: 48, depth: 0 },
	{ eye: [.35, -.05, 14.4], target: [.5, -2.55, -20], fov: 48, depth: 1 },
	{ eye: [0, -8.3, 14.1], target: [2.12, -10.05, -6.2], fov: 46, depth: 30 },
	{ eye: [-.85, -22.25, 13.1], target: [1.1, -20.1, -5.6], fov: 50, depth: 80 },
	{ eye: [2, -33, 24], target: [.2, -32.5, -7.2], fov: 49, depth: 170 },
	{ eye: [14, -50.7, 21.4], target: [1.7, -47.2, -5.3], fov: 48, depth: 275 },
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
const bridgeEnd = aboard([-1.3, 1.54, 0.28], [-0.15, 1.53, -2.54], 57, 320);
const portraitConsole = aboard([-.94, 1.49, .19], [-.87, 1.34, -2.61], 57, 320);
const outside: Shot[] = [
	hatch,
	{ eye: [4.8,-47.7,2.6], target: [8,-47.45,-3.35], fov: 54, depth: 49 },
	{ eye: [14.4,-48.1,3.8], target: [4.7,-46.7,-5.2], fov: 53, depth: 50 },
	{ eye: [20.9,-57.2,6.85], target: [5.6,-47.6,-9], fov: 53, depth: 59 },
	{ eye: [31.1,-75.3,12.4], target: [9.4,-56.2,-14.4], fov: 53, depth: 76 },
	{ eye: [39.6,-96.4,13.6], target: [28,-91.9,-8.7], fov: 51, depth: 96 },
	{ eye: [46.5,-114.8,11], target: [46.1,-117.9,-16.2], fov: 49, depth: 115 },
];
const outsideEyes = new CatmullRomCurve3(outside.map(s => new Vector3(...s.eye)));
const outsideTargets = new CatmullRomCurve3(outside.map(s => new Vector3(...s.target)));
// Нижний ракурс появляется из промоины перед бортом; в проходе у поручня камера поднимается до высоты люка.
const firstHull: Shot = { eye: [18.3,-53.0,28.4], target: [1.5,-46.2,-6.8], fov: 47, depth: 242 };
const alongRail: Shot = { eye: [7.6,-45.65,12.1], target: [.9,-47.07,-2.3], fov: 48, depth: 290 };
// На широком экране раскрываем корпус с нижнего кормового ракурса и продолжаем сближение к поручню.
const wreckFraming = new Map<Shot, Shot>([
	[firstHull, { ...firstHull, eye: [18.2,-52.7,12.5], target: [.8,-46.5,-6.4], fov: 43 }],
	[surface[5], { ...surface[5], eye: [15.8,-51.1,11.8], target: [1.4,-46.9,-5.9], fov: 46 }],
]);
const besideConsole = aboard([-.23,1.57,1.12], [-.4,1.43,-2.42], 57, 320);
const routes = {
	bridge: [...surface, hatch, corridor, bridgeEnd],
	exterior: [...surface, hatch, outside[2], outside[4], outside[6]],
};

// При первом появлении корпуса замедляем смену направления по прежней полилинии.
function revealProgress(position: number) {
	const key = 4.62;
	const width = .08;
	const delta = position - key;
	const distance = Math.abs(delta);
	if (distance >= width) return position;
	const u = distance / width;
	return key + Math.sign(delta) * width * u * u * (2 - u);
}

export function cameraPose(
	position: number,
	bridge: boolean,
	aspect: number,
	eye: Vector3,
	target: Vector3,
	matchedReveal = false,
) {
	const path = bridge ? routes.bridge : routes.exterior;
	const p = revealProgress(MathUtils.clamp(position, 0, path.length - 1));
	const narrow = 1 - MathUtils.smoothstep(aspect, 0.65, 1.45);
	if (!bridge && p >= 6) {
		const t = (p - 6) / 3;
		outsideEyes.getPoint(t, eye);
		outsideTargets.getPoint(t, target);
		const reveal = MathUtils.smoothstep(p, 8.3, 9);
		// У финального уступа взгляд раскрывает левую скальную стену, в портрете оставляя просвет справа.
		eye.z += 4.2 * narrow * reveal;
		target.x += MathUtils.lerp(-3.2, 2.8, narrow) * reveal;
		const j = Math.min(5, Math.floor(t * 6));
		return MathUtils.lerp(outside[j].fov, outside[j + 1].fov, t * 6 - j) + 12 * narrow;
	}
	let a=path[Math.floor(p)], b=path[Math.min(path.length-1,Math.ceil(p))];
	let u=p-Math.floor(p);
	if (p>4 && p<5) {
		if (u<.62) { b=firstHull; u/=.62; }
		else { a=firstHull; u=(u-.62)/.38; }
	} else if (p>5 && p<6) {
		if (u<.52) { b=alongRail; u/=.52; }
		else { a=alongRail; u=(u-.52)/.48; }
	} else if (bridge && p>7 && p<8) {
		if (u<.64) { b=besideConsole; u/=.64; }
		else { a=besideConsole; u=(u-.64)/.36; }
	}
	const reframe = matchedReveal ? 0 : 1 - narrow;
	const alternateA = wreckFraming.get(a) ?? a;
	const alternateB = wreckFraming.get(b) ?? b;
	const axis = (start: number, end: number, reframedStart: number, reframedEnd: number) =>
		MathUtils.lerp(MathUtils.lerp(start, end, u), MathUtils.lerp(reframedStart, reframedEnd, u), reframe);
	eye.set(
		axis(a.eye[0], b.eye[0], alternateA.eye[0], alternateB.eye[0]),
		axis(a.eye[1], b.eye[1], alternateA.eye[1], alternateB.eye[1]),
		axis(a.eye[2], b.eye[2], alternateA.eye[2], alternateB.eye[2]),
	);
	target.set(
		axis(a.target[0], b.target[0], alternateA.target[0], alternateB.target[0]),
		axis(a.target[1], b.target[1], alternateA.target[1], alternateB.target[1]),
		axis(a.target[2], b.target[2], alternateA.target[2], alternateB.target[2]),
	);
	// В портрете оптическая ось проходит через центр стекла. Подписи остаются на самой трубке.
	if (bridge && p > 7) {
		const aim = narrow * MathUtils.smoothstep(p, 7, 7.87);
		for (let i = 0; i < 3; i++) {
			eye.setComponent(i, MathUtils.lerp(eye.getComponent(i), portraitConsole.eye[i], aim));
			target.setComponent(i, MathUtils.lerp(target.getComponent(i), portraitConsole.target[i], aim));
		}
	}
	eye.z += 16 * narrow * MathUtils.smoothstep(p, 1, 2) * (1 - MathUtils.smoothstep(p, 3, 4));
	target.x += 8 * narrow * (1 - MathUtils.smoothstep(p, 0.9, 2.17));
	// На узком экране поворачиваем взгляд к ближней медузе и возвращаем его к силуэту борта.
	target.x -= 7.5 * narrow * MathUtils.smoothstep(p, 3.35, 4) * (1 - MathUtils.smoothstep(p, 4, 4.6));
	const closeup = bridge ? MathUtils.smoothstep(p, 7, 7.87) * MathUtils.smoothstep(aspect, .47, .58)
		* (1 - MathUtils.smoothstep(aspect, .61, .8)) : 0;
	return (
		axis(a.fov, b.fov, alternateA.fov, alternateB.fov) +
		narrow * (12 - (bridge ? 5 * MathUtils.smoothstep(p, 6, 7) : 0)) - 10 * closeup
	);
}
