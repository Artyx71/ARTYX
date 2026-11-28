import { CatmullRomCurve3, Vector3 } from "three";

// Обе стороны петли проходят в одном дверном проёме. Внутри рыбы разворачиваются перед пультом.
const course = new CatmullRomCurve3([
	[-5.1, 1.3, 6.1], [-1.5, 1.45, 5.2], [-.32, 1.42, 3.55],
	[-.30, 1.43, 2.55], [-.57, 1.31, 1.25], [-.44, 1.25, .42],
	[.28, 1.38, .16], [.50, 1.61, 1.27], [.25, 1.62, 2.60],
	[.30, 1.62, 3.51], [2.1, 1.7, 4.8], [5.8, 1.55, 6.1],
	[4.2, 1.45, 7.8], [-4.6, 1.27, 8.0], [-6.1, 1.25, 7.3],
].map(p => new Vector3(...p)), true);
const length = course.getLength();

export function hatchFishPose(seconds: number, i: number, point: Vector3, tangent: Vector3) {
	const arc = ((seconds * .76 + .33 * Math.sin(seconds * .11) + i * 1.13) / length) % 1;
	course.getPointAt(arc, point);
	course.getTangentAt(arc, tangent);
	point.y += .065 * Math.sin(i * 2.1 + seconds * .83);
	point.x += .055 * Math.cos(i * 1.37 + seconds * .61);
}
