import { CatmullRomCurve3, MathUtils, Vector3 } from "three";

// Горбач пересекает свет, обходит левый язык льда и ныряет к переднему остеклению судна.
const course = new CatmullRomCurve3(
	[
		[8.3, -10.15, -4.9],
		[1.5, -9.42, -1.8],
		[-5.8, -9.75, -3.2],
		[-8.5, -11.7, -8.2],
		[-10.4, -17.3, -16.8],
		[-13.6, -18.2, -27],
		[-11.4, -18.8, -37.8],
		[-4.1, -19.7, -45.4],
		[3.6, -23.5, -46.2],
		[4.1, -31.9, -42.9],
		[0.2, -38.1, -35.7],
		[1.9, -44.7, -24.8],
		[8.8, -46.4, -21.4],
		[15.2, -43.1, -17.4],
		[16.8, -32.8, -13.1],
		[15.3, -23.3, -8.7],
		[13.4, -15.4, -5.7],
	].map((p) => new Vector3(...p)),
	true,
);
const length = course.getLength();
const behind = new Vector3();
const steeringPoint = new Vector3();
const steeringBefore = new Vector3();
const steeringAfter = new Vector3();

// Опережающее руление связано с кривизной прежнего маршрута.
export function whaleSteering(seconds: number) {
	whaleRoutePose(seconds - .4, steeringPoint, steeringBefore);
	whaleRoutePose(seconds + .4, steeringPoint, steeringAfter);
	return MathUtils.clamp((steeringBefore.z * steeringAfter.x - steeringBefore.x * steeringAfter.z) * 7, -1, 1);
}

// Два сильных гребка сменяются несколькими секундами свободного хода.
export function strokeEffort(seconds: number) {
	const drift = Math.cos(((seconds - 10.2) * Math.PI * 2) / 15.45);
	return 1 - 0.89 * MathUtils.smoothstep(drift, 0.13, 0.86);
}
export function strokePhase(seconds: number) {
	return (seconds * 6 * Math.PI) / 15.45 + 0.08 * Math.sin((seconds * 2 * Math.PI) / 15.45);
}

export function whaleRoutePose(seconds: number, point: Vector3, tangent: Vector3) {
	const effort = strokeEffort(seconds),
		phase = strokePhase(seconds);
	const glide = ((seconds - 10.2) * Math.PI * 2) / 15.45;
	const distance =
		seconds * 1.02 + .38 * Math.sin(seconds * .071) + 0.12 * effort * Math.sin(phase - 1.15) - 0.23 * Math.sin(glide);
	const fraction = (((distance % length) + length) % length) / length;
	course.getPointAt(fraction, point);
	// Направление определяется продольным отрезком корпуса, чтобы нос и хвост проходили поворот по дуге.
	course.getPointAt((fraction + 2.3 / length) % 1, tangent);
	course.getPointAt((fraction - 2.3 / length + 1) % 1, behind);
	tangent.sub(behind).normalize();
	point.y += 0.095 * effort * Math.sin(phase - 0.74);
	return phase;
}
