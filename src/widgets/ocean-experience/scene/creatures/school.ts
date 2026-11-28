import { Ray, Vector3 } from "three";

export const schoolDepth = -4;
export const schoolHeight = -21;
export const foregroundDepth = 11.6;
export const foregroundCount = (count: number) => Math.round(count * 0.085);
export const schoolSeed = 7108;

export function makeSchool(count: number, seed = schoolSeed) {
	let state = seed;
	const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
	return Array.from({ length: count }, (_, i) => {
		const near = i >= count - foregroundCount(count);
		const band = rand();
		const t = near ? (i % 2 ? 1.09 : 3.63) + (rand() - .5) * .78
			: band < .57 ? 1.84 + (rand() + rand() - 1) * 1.34 : rand() * Math.PI * 2,
			radius = 7.9 + rand() * 2.4;
		const home = new Vector3(
			Math.cos(t) * radius,
			2.45 * Math.sin(t) + 1.62 * Math.sin(t * 2 + 0.3) + 1.7 * (rand() + rand() - 1),
			4.9 * Math.sin(t) + (rand() - 0.5) * 3.2,
		);
		if (near)
			home.set(
				4.5 * Math.cos(t),
				0.75 * Math.sin(2 * t) + (rand() - 0.5) * 1.2,
				foregroundDepth + 1.1 * Math.sin(t) + (rand() - 0.5) * 1.5,
			);
		return {
			near,
			home,
			p: home.clone(),
			v: new Vector3(),
			size: near ? 0.39 + 0.17 * rand() : 0.31 + 0.35 * rand(),
			phase: t,
			noise: rand() * 6.28,
			alarm: 0,
			nextAlarm: 0,
		};
	});
}

const target = new Vector3(),
	force = new Vector3(),
	off = new Vector3(),
	nearest = new Vector3();
type School = ReturnType<typeof makeSchool>;
const stimulusRadius = (near: boolean) => (near ? 1.35 : 2.8);
export function nearestToRay(fish: School, ray: Ray) {
	let best = Infinity,
		selected: School[number] | null = null;
	for (const f of fish) {
		const distance = ray.distanceSqToPoint(f.p);
		if (distance < stimulusRadius(f.near) ** 2 && distance < best) {
			best = distance;
			selected = f;
		}
	}
	return selected;
}

export function advanceSchool(
	fish: School,
	time: number,
	dt: number,
	threat: Ray | Vector3 | null,
	predator: Vector3 | null = null,
) {
	const course = time * .145 + .52 * Math.sin(time * .064);
	const spread = 1 + .17 * Math.sin(time * .104 + .41);
	const bend = 1.21 * Math.sin(time * .087);
	for (let i = 0; i < fish.length; i++) {
		const f = fish[i],
			angle = f.phase + course + .11 * Math.sin(time * .102 + f.noise);
		target.set(
			Math.cos(angle) * (9.1 + .99 * Math.sin(f.noise)) * spread,
			2.4 * Math.sin(angle) + 1.62 * Math.sin(angle * 2 + 0.3) + 1.2 * Math.cos(f.noise),
			4.9 * Math.sin(angle) / spread + 1.5 * Math.cos(f.noise) + bend * Math.cos(angle),
		);
		if (f.near)
			target.set(
				4.5 * Math.cos(angle) + 0.3 * Math.sin(f.noise),
				0.75 * Math.sin(2 * angle) + 0.67 * Math.cos(f.noise),
				foregroundDepth + 1.1 * Math.sin(angle) + 0.73 * Math.sin(f.noise),
			);
		force.copy(target).sub(f.p).multiplyScalar(4.4).addScaledVector(f.v, -3.35);
		let neighbours = 0;
		let strongest = 0;
		// Ближайшие по расстоянию соседи ограничивают скучивание и согласуют повороты.
		for (let j = 0; j < fish.length; j++) {
			if (j === i) continue;
			const n = fish[j],
				dist = f.p.distanceToSquared(n.p);
			if (dist > 5.76 || dist < .00001) continue;
			strongest = Math.max(strongest, n.alarm * (1 - dist / 23.04));
			neighbours++;
			if (dist > .98) continue;
			off.copy(f.p).sub(n.p);
			if (dist < 0.18) force.addScaledVector(off, 0.55 / (dist + 0.012));
			else force.addScaledVector(off, -0.07);
			force.addScaledVector(n.v, 0.1);
			force.addScaledVector(f.v, -0.1);
		}
		// Сигнал распространяется по соседям с задержкой шага симуляции и затихает на краях.
		const distance = predator ? f.p.distanceTo(predator) : Infinity;
		const direct = predator ? Math.max(0, 1 - distance / 10.8) : 0;
		const response = Math.max(direct, neighbours ? strongest * .79 : 0);
		f.nextAlarm = f.alarm + (response - f.alarm) * Math.min(1, dt * (response > f.alarm ? 9 : 1.9));
		if (predator && f.alarm > .001) {
			off.copy(f.p).sub(predator).normalize();
			force.addScaledVector(off, 31 * f.alarm);
			// Наружное плечо поворота опускается под проходящим животным.
			force.y -= 7 * f.alarm;
		}
		if (threat) {
			const stimulus =
				threat instanceof Ray ? threat.closestPointToPoint(f.p, nearest) : threat;
			off.copy(f.p).sub(stimulus);
			const dist = off.length(),
				radius = stimulusRadius(f.near);
			if (dist < radius) {
				if (Math.abs(off.y) < 0.075) off.y = f.noise > 3 ? 0.15 : -0.15;
				force.addScaledVector(off.normalize(), 22 * (1 - dist / radius));
			}
		}
		f.v.addScaledVector(force.clampLength(0, 18), dt).clampLength(0, 4.6);
		f.p.addScaledVector(f.v, dt);
	}
	for (const f of fish) f.alarm = f.nextAlarm;
}
