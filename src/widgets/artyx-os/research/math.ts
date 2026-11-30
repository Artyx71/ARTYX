import { makeSchool } from "../../ocean-experience/scene/creatures/school";
import { cinematicSun } from "../../ocean-experience/scene/environment/cinematic-water";
import { waves } from "../../ocean-experience/scene/water/waves";

type ChannelValues = readonly [number, number, number];
type WaveComponent = { kx: number; kz: number; speed: number; amplitude: number; steepness: number; phase: number };
export const initialSeed = 7108;
export const waveComponents: WaveComponent[] = Array.from(
	waves.matchAll(/train\(p,t,vec2\(([-.\d]+),([-.\d]+)\),([-.\d]+),([-.\d]+),([-.\d]+),([-.\d]+)\)/gu),
	([, x, z, speed, amplitude, steepness, phase]) => ({
		kx: Number(x), kz: Number(z), speed: Number(speed), amplitude: Number(amplitude),
		steepness: Number(steepness), phase: Number(phase),
	}),
);

function seedPhase(seed: number, index: number) {
	const sequence = Math.imul((seed ^ initialSeed) >>> 0, 1664525 + 2 * index) >>> 0;
	return sequence / 4294967296 * Math.PI * 2;
}

export function heightAt(x: number, z: number, time: number, amplitude = 1, speed = 1, seed = initialSeed) {
	let height = 0;
	for (const [index, wave] of waveComponents.entries()) {
		const phase = wave.kx * x + wave.kz * z - wave.speed * time * speed + wave.phase + seedPhase(seed, index);
		height += wave.amplitude * (Math.sin(phase) - wave.steepness * Math.cos(2 * phase));
	}
	return height * amplitude;
}

const extinction = cinematicSun.match(/cinemaLightExtinction\(float deep\) \{\s*return mix\(vec3\(([^)]+)\),vec3\(([^)]+)\),deep\)/u);
if (!extinction || !waveComponents.length) throw new Error("Не найдены параметры волн или поглощения ARTYX");
const channels = (text: string): ChannelValues => {
	const [red, green, blue] = text.split(",").map(Number);
	return [red, green, blue];
};
const shallow = channels(extinction[1]);
const deep = channels(extinction[2]);

export function directExtinction(profile: number, clarity: number): ChannelValues {
	const fraction = Math.max(0, Math.min(1, profile));
	const density = Math.max(0, clarity);
	const mix = (index: number) => (shallow[index] + (deep[index] - shallow[index]) * fraction) * density;
	return [mix(0), mix(1), mix(2)];
}

export function transmittance(distance: number, coefficients: ChannelValues): ChannelValues {
	const meters = Math.max(0, distance);
	const at = (index: number) => Math.exp(-meters * Math.max(0, coefficients[index]));
	return [at(0), at(1), at(2)];
}

type Boid = { x: number; y: number; vx: number; vy: number; ax: number; ay: number };
type Stimulus = { x: number; y: number } | null;
export type SwarmParameters = { radius: number; separation: number; alignment: number; cohesion: number };
export const initialSwarm: SwarmParameters = { radius: 2.4, separation: 1.25, alignment: .85, cohesion: .38 };
export const swarmArea = { width: 14, height: 9 };

export function seedSwarm(count: number, seed: number): Boid[] {
	return makeSchool(count, seed).map((fish, index) => {
		const heading = fish.noise + index * .31;
		return { x: fish.p.x, y: fish.p.z * .66, vx: 1.6 * Math.cos(heading), vy: 1.6 * Math.sin(heading), ax: 0, ay: 0 };
	});
}

export function stepSwarm(fish: Boid[], dt: number, controls: SwarmParameters, stimulus: Stimulus) {
	const range2 = controls.radius * controls.radius;
	for (const [index, current] of fish.entries()) {
		let neighbors = 0, separationX = 0, separationY = 0, directionX = 0, directionY = 0, centerX = 0, centerY = 0;
		for (const [otherIndex, other] of fish.entries()) {
			if (index === otherIndex) continue;
			const x = current.x - other.x;
			const y = current.y - other.y;
			const square = x * x + y * y;
			if (square >= range2) continue;
			separationX += square < .00001 ? (index > otherIndex ? .6 : -.6) : x / (.18 + square);
			separationY += y / (.18 + square);
			directionX += other.vx;
			directionY += other.vy;
			centerX += other.x;
			centerY += other.y;
			neighbors++;
		}
		const average = neighbors ? 1 / neighbors : 0;
		let forceX = separationX * controls.separation;
		let forceY = separationY * controls.separation;
		if (neighbors) {
			forceX += (directionX * average - current.vx) * controls.alignment +
				(centerX * average - current.x) * controls.cohesion;
			forceY += (directionY * average - current.vy) * controls.alignment +
				(centerY * average - current.y) * controls.cohesion;
		}
		if (stimulus) {
			const x = current.x - stimulus.x;
			const y = current.y - stimulus.y;
			const distance = Math.hypot(x, y);
			if (distance < 3.2) {
				const escape = 17 * (1 - distance / 3.2) / Math.max(distance, .18);
				forceX += x * escape;
				forceY += y * escape;
			}
		}
		forceX -= Math.sign(current.x) * Math.max(0, Math.abs(current.x) - (swarmArea.width - 3)) * 4;
		forceY -= Math.sign(current.y) * Math.max(0, Math.abs(current.y) - (swarmArea.height - 2)) * 4;
		const accelerationLimit = Math.min(1, 18 / Math.max(1e-8, Math.hypot(forceX, forceY)));
		current.ax = forceX * accelerationLimit;
		current.ay = forceY * accelerationLimit;
	}
	for (const current of fish) {
		current.vx += current.ax * dt;
		current.vy += current.ay * dt;
		const speedLimit = Math.min(1, 4.6 / Math.max(1e-8, Math.hypot(current.vx, current.vy)));
		current.vx *= speedLimit;
		current.vy *= speedLimit;
		current.x += current.vx * dt;
		current.y += current.vy * dt;
		if (Math.abs(current.x) > swarmArea.width) {
			current.x = Math.sign(current.x) * swarmArea.width;
			current.vx *= -.65;
		}
		if (Math.abs(current.y) > swarmArea.height) {
			current.y = Math.sign(current.y) * swarmArea.height;
			current.vy *= -.65;
		}
	}
}
