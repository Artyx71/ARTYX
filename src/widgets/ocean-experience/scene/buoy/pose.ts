import { MathUtils, Vector3 } from "three";

export const buoyAnchor = { x: -11.1, z: 15.2 };

export function buoyCamera(turn: number, aspect: number, eye: Vector3, target: Vector3) {
	const portrait = 1 - MathUtils.smoothstep(aspect, .65, 1.45);
	const pan = MathUtils.smootherstep(turn, .12, 1);
	const surfaceYaw = Math.atan2(8 * portrait, 36);
	const yaw = MathUtils.lerp(-1.16 - .10 * portrait, surfaceYaw, pan);
	eye.set(0, MathUtils.lerp(1.68, 2, pan), 18);
	target.set(
		eye.x + Math.sin(yaw) * 36,
		eye.y + MathUtils.lerp(.78, Math.cos(surfaceYaw), pan),
		eye.z - Math.cos(yaw) * 36,
	);
	return MathUtils.lerp(43 + 11 * portrait, 48 + 12 * portrait, pan);
}

// Тот же профиль четырёх поездов волн, что в шейдере поверхности.
const trains = [
	[.27,.55,1.08,.32,.145,1.2],[-.49,.32,.91,.17,.10,.45],
	[.65,1.07,1.69,.105,.14,2.1],[-1.22,.81,1.86,.043,.11,.8],
];

export function sampleBuoyWave(t: number, out: Vector3) {
	out.set(0, 0, 0);
	for (const [kx,kz,speed,height,steep,offset] of trains) {
		const a=kx*buoyAnchor.x+kz*buoyAnchor.z-speed*t+offset;
		const slope=height*(Math.cos(a)+2*steep*Math.sin(2*a));
		out.y+=height*(Math.sin(a)-steep*Math.cos(2*a));
		out.x+=kx*slope;
		out.z+=kz*slope;
	}
}

// Сначала в кадре остаётся клеймо. Отходим по дуге, затем продолжаем исходный поворот к леднику.
export function returnCamera(turn: number, aspect: number, eye: Vector3, target: Vector3) {
	const pull = MathUtils.smootherstep(turn, .08, .72);
	const wide = buoyCamera(MathUtils.smoothstep(turn, .23, 1), aspect, eye, target);
	const yaw = Math.atan2(target.x - eye.x, eye.z - target.z);
	const pitch = (target.y - eye.y) / 36;
	eye.x = MathUtils.lerp(-7.3, eye.x, pull);
	eye.y = MathUtils.lerp(1.37, eye.y, pull);
	eye.z = MathUtils.lerp(16.93, eye.z, pull);
	const heading = MathUtils.lerp(-1.144, yaw, pull);
	target.set(eye.x + 36 * Math.sin(heading), eye.y + 36 * MathUtils.lerp(-.087, pitch, pull), eye.z - 36 * Math.cos(heading));
	return MathUtils.lerp(aspect < .7 ? 57 : 39, wide, pull);
}
