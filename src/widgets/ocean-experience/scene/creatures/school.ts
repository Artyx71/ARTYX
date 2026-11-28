import { Vector3 } from "three";

export const schoolDepth = -4;
export const schoolHeight = -21;
export const schoolSeed = 7108;

export function makeSchool(count: number, seed = schoolSeed) {
	let state = seed;
	const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
	return Array.from({ length: count }, () => {
		const t = rand() * Math.PI * 2,
			radius = 7.9 + rand() * 2.4;
		const home = new Vector3(
			Math.cos(t) * radius,
			2.45 * Math.sin(t) + 1.62 * Math.sin(t * 2 + 0.3) + 1.7 * (rand() + rand() - 1),
			4.9 * Math.sin(t) + (rand() - 0.5) * 3.2,
		);
		return {
			home,
			p: home.clone(),
			v: new Vector3(),
			size: 0.36 + 0.45 * rand(),
			phase: t,
			noise: rand() * 6.28,
		};
	});
}

const target = new Vector3(),
	force = new Vector3(),
	off = new Vector3();
type School = ReturnType<typeof makeSchool>;

export function advanceSchool(fish: School, time: number, dt: number, threat: Vector3 | null) {
	for (let i = 0; i < fish.length; i++) {
		const f = fish[i],
			angle = f.phase + time * 0.145;
		target.set(
			Math.cos(angle) * (9.1 + 0.99 * Math.sin(f.noise)),
			2.4 * Math.sin(angle) + 1.62 * Math.sin(angle * 2 + 0.3) + 1.2 * Math.cos(f.noise),
			4.9 * Math.sin(angle) + 1.5 * Math.cos(f.noise),
		);
		force.copy(target).sub(f.p).multiplyScalar(4.4).addScaledVector(f.v, -3.35);
		// Ближайшие по расстоянию соседи ограничивают скучивание и согласуют повороты.
		for (let j = 0; j < fish.length; j++) {
			if (j === i) continue;
			const n = fish[j],
				dist = f.p.distanceToSquared(n.p);
			if (dist > 0.98 || dist < 0.00001) continue;
			off.copy(f.p).sub(n.p);
			if (dist < 0.18) force.addScaledVector(off, 0.55 / (dist + 0.012));
			else force.addScaledVector(off, -0.07);
			force.addScaledVector(n.v, 0.1);
			force.addScaledVector(f.v, -0.1);
		}
		if (threat) {
			off.copy(f.p).sub(threat);
			const dist = Math.hypot(off.x, off.y, off.z * 0.35);
			if (dist < 3.15) {
				if (Math.abs(off.y) < 0.08) off.y = f.noise > 3 ? 0.18 : -0.18;
				off.z *= 0.28;
				force.addScaledVector(off.normalize(), 22 * (1 - dist / 3.15));
			}
		}
		f.v.addScaledVector(force.clampLength(0, 18), dt).clampLength(0, 4.6);
		f.p.addScaledVector(f.v, dt);
	}
}
