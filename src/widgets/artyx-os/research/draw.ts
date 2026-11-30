import { directExtinction, heightAt, initialSeed, type seedSwarm, swarmArea, transmittance } from "./math";

type Surface = { context: CanvasRenderingContext2D; width: number; height: number };
type Point = { x: number; y: number };

function background({ context, width, height }: Surface) {
	const tone = context.createLinearGradient(0, 0, 0, height);
	tone.addColorStop(0, "#0b151f");
	tone.addColorStop(1, "#080d13");
	context.fillStyle = tone;
	context.fillRect(0, 0, width, height);
}

export function drawWaves(surface: Surface, time: number, amplitude: number, speed: number, seed: number) {
	background(surface);
	const { context, width, height } = surface;
	const project = (x: number, z: number) => ({
		x: width * .5 + (x - z) * width / 64,
		y: height * .54 + (x + z) * height / 107 - heightAt(x, z, time, amplitude, speed, seed) * height * .16,
	});
	context.lineWidth = 1;
	const strips = 20;
	for (const orientation of [0, 1]) {
		for (let line = 0; line <= strips; line++) {
			const fixed = -13 + line * 26 / strips;
			context.beginPath();
			for (let column = 0; column <= 42; column++) {
				const variable = -13 + column * 26 / 42;
				const point = orientation === 0 ? project(fixed, variable) : project(variable, fixed);
				if (column) context.lineTo(point.x, point.y);
				else context.moveTo(point.x, point.y);
			}
			context.strokeStyle = line % 5 === 0 ? "rgba(151,213,225,.74)" : "rgba(113,169,195,.39)";
			context.stroke();
		}
	}
}

export function drawOptics(surface: Surface, time: number, distance: number, profile: number, clarity: number, seed: number) {
	background(surface);
	const { context, width, height } = surface;
	const left = 37, top = 18, right = width - 48, bottom = height - 33;
	const colors = ["#f88b8a", "#a9e3b2", "#89b9fa"];
	const coefficients = directExtinction(profile, clarity);
	const x = (path: number) => left + path / 150 * (right - left);
	const y = (fraction: number) => bottom - fraction * (bottom - top);
	context.strokeStyle = "rgba(155,191,211,.23)";
	context.fillStyle = "#9caebe";
	context.font = "11px ui-monospace, monospace";
	context.lineWidth = 1;
	for (const value of [0, .25, .5, .75, 1]) {
		context.beginPath();
		context.moveTo(left, y(value));
		context.lineTo(right, y(value));
		context.stroke();
		context.fillText(String(value), 8, y(value) + 4);
	}
	for (const value of [0, 30, 60, 90, 120, 150]) context.fillText(String(value), x(value) - 8, bottom + 19);
	for (const [channel, color] of colors.entries()) {
		context.strokeStyle = color;
		context.lineWidth = 1.65;
		context.beginPath();
		for (let path = 0; path <= 150; path += 2) {
			const light = Math.exp(-coefficients[channel] * path);
			if (path) context.lineTo(x(path), y(light));
			else context.moveTo(x(path), y(light));
		}
		context.stroke();
	}
	const marker = x(distance);
	context.strokeStyle = "#eff8ff";
	context.lineWidth = 1;
	context.beginPath();
	context.moveTo(marker, top);
	context.lineTo(marker, bottom);
	context.stroke();
	const sampled = transmittance(distance, coefficients);
	for (const [channel, color] of colors.entries()) {
		context.fillStyle = color;
		context.beginPath();
		context.arc(marker, y(sampled[channel]), 3.4, 0, Math.PI * 2);
		context.fill();
	}
	const targetColor = sampled.map(value => Math.round(255 * Math.sqrt(value)));
	const targetX = width - 23;
	const targetY = (top + bottom) * .5;
	context.fillStyle = `rgb(${targetColor.join(",")})`;
	context.strokeStyle = "#8e9ba8";
	context.lineWidth = 1;
	context.beginPath();
	context.arc(targetX, targetY, 12, 0, Math.PI * 2);
	context.fill();
	context.stroke();
	const offset = (Math.imul(seed ^ initialSeed, 1664525) >>> 0) / 4294967296;
	const pulseDistance = ((time / 4 + offset) % 1) * distance;
	context.fillStyle = "#f4fcff";
	context.beginPath();
	context.arc(x(pulseDistance), bottom + 5, 3.8, 0, Math.PI * 2);
	context.fill();
}

export function drawSwarm(surface: Surface, fish: ReturnType<typeof seedSwarm>, stimulus: Point | null) {
	background(surface);
	const { context, width, height } = surface;
	const x = (position: number) => width * (.5 + position * .455 / swarmArea.width);
	const y = (position: number) => height * (.5 + position * .455 / swarmArea.height);
	context.strokeStyle = "rgba(129,175,195,.2)";
	context.lineWidth = 1;
	context.strokeRect(width * .045, height * .045, width * .91, height * .91);
	for (const boid of fish) {
		const direction = Math.atan2(boid.vy, boid.vx);
		context.save();
		context.translate(x(boid.x), y(boid.y));
		context.rotate(direction);
		context.fillStyle = "rgba(158,220,232,.86)";
		context.beginPath();
		context.moveTo(6, 0);
		context.lineTo(-4.2, 2.8);
		context.lineTo(-2.2, 0);
		context.lineTo(-4.2, -2.8);
		context.closePath();
		context.fill();
		context.restore();
	}
	if (stimulus) {
		context.strokeStyle = "rgba(192,225,230,.65)";
		context.beginPath();
		context.ellipse(x(stimulus.x), y(stimulus.y), 3.2 * width * .455 / swarmArea.width,
			3.2 * height * .455 / swarmArea.height, 0, 0, Math.PI * 2);
		context.stroke();
	}
}
