import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { importTs } from "./import-ts.mjs";

const { directExtinction, transmittance, waveComponents, heightAt, initialSeed, initialSwarm, seedSwarm, stepSwarm, swarmArea } =
	await importTs("../src/widgets/artyx-os/research/math.ts", import.meta.url);

test("Высота при исходном seed повторяет четыре компоненты шейдера", () => {
	assert.equal(waveComponents.length, 4);
	const expected = .32 * (Math.sin(1.2) - .145 * Math.cos(2.4)) +
		.17 * (Math.sin(.45) - .1 * Math.cos(.9)) +
		.105 * (Math.sin(2.1) - .14 * Math.cos(4.2)) + .043 * (Math.sin(.8) - .11 * Math.cos(1.6));
	assert.equal(heightAt(0, 0, 0, 1, 1, initialSeed), expected);
	assert.notEqual(heightAt(0, 0, 0, 1, 1, 120), expected);
	assert.equal(heightAt(3, -1, 7, .5, 2, 120), heightAt(3, -1, 14, 1, 1, 120) / 2);
});

test("Пропускание начинается с единицы и убывает в каждом канале", () => {
	for (const profile of [0, .45, 1]) {
		for (const density of [.3, 1, 2.5]) {
			const coefficients = directExtinction(profile, density);
			let previous = transmittance(0, coefficients);
			assert.deepEqual(previous, [1, 1, 1]);
			for (let meters = 1; meters <= 150; meters++) {
				const values = transmittance(meters, coefficients);
				values.forEach((value, index) => assert.ok(value >= 0 && value <= 1 && value < previous[index]));
				previous = values;
			}
		}
	}
	assert.deepEqual(transmittance(150, directExtinction(1, 0)), [1, 1, 1]);
});

test("Косяк воспроизводим при сбросе seed и остаётся в пределах области и скорости", () => {
	const fish = seedSwarm(64, initialSeed);
	const reset = seedSwarm(64, initialSeed);
	const otherCount = seedSwarm(128, initialSeed);
	assert.equal(otherCount.length, 128);
	assert.deepEqual(otherCount, seedSwarm(128, initialSeed));
	assert.deepEqual(reset, fish);
	assert.notDeepEqual(seedSwarm(64, 15), fish);
	for (let step = 0; step < 300; step++) {
		const stimulus = { x: 4 * Math.sin(step / 30), y: 1 };
		stepSwarm(fish, 1 / 60, initialSwarm, stimulus);
		stepSwarm(reset, 1 / 60, initialSwarm, stimulus);
	}
	assert.deepEqual(fish, reset);
	for (const { x, y, vx, vy, ax, ay } of fish) {
		assert.ok(Math.abs(x) <= swarmArea.width && Math.abs(y) <= swarmArea.height);
		assert.ok(Math.hypot(vx, vy) <= 4.6 + 1e-8 && Math.hypot(ax, ay) <= 18 + 1e-8);
	}
});

test("Совпадающие позиции расходятся, одиночная особь сохраняет скорость", () => {
	const boid = { x: 0, y: 0, vx: 1, vy: 0, ax: 0, ay: 0 };
	const alone = [{ ...boid }];
	stepSwarm(alone, 1 / 60, initialSwarm, null);
	assert.deepEqual(alone, [{ ...boid, x: 1 / 60 }]);
	const pair = [{ ...boid }, { ...boid }];
	stepSwarm(pair, 1 / 60, initialSwarm, null);
	assert.ok(pair[0].x < pair[1].x);
	assert.ok(pair[0].ax < 0 && pair[1].ax > 0);
});

test("Встроенный исходник косяка совпадает с реализацией", async () => {
	const root = new URL("../src/widgets/artyx-os/", import.meta.url);
	const source = JSON.parse(await readFile(new URL("data/research-source.json", root), "utf8"));
	assert.equal(source.code, await readFile(new URL(source.path, root), "utf8"));
});
