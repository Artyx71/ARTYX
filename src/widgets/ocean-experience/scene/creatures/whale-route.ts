import { CatmullRomCurve3, MathUtils, Vector3 } from "three";

// Передняя дуга пересекает поле зрения, обратная проходит глубже вдоль открытой воды.
const course = new CatmullRomCurve3(
	[
		[8.3, -10.15, -4.9],
		[1.5, -9.42, -1.8],
		[-5.8, -9.75, -3.2],
		[-8.05, -10.9, -7.25],
		[-6.7, -13.35, -10.9],
		[-2.75, -14.3, -9.85],
		[3.2, -13.45, -7.55],
		[7.5, -11.95, -6.85],
	].map((p) => new Vector3(...p)),
	true,
);
const length = course.getLength();
const behind = new Vector3();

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
		seconds * 0.82 + 0.12 * effort * Math.sin(phase - 1.15) - 0.23 * Math.sin(glide);
	const fraction = (((distance % length) + length) % length) / length;
	course.getPointAt(fraction, point);
	// Направление определяется продольным отрезком корпуса, чтобы нос и хвост проходили поворот по дуге.
	course.getPointAt((fraction + 2.3 / length) % 1, tangent);
	course.getPointAt((fraction - 2.3 / length + 1) % 1, behind);
	tangent.sub(behind).normalize();
	point.y += 0.095 * effort * Math.sin(phase - 0.74);
	return phase;
}
