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
