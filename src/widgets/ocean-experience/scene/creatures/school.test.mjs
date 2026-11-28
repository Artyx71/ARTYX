import { test } from "node:test";
import assert from "node:assert/strict";
import { makeSchool, advanceSchool } from "./school.ts";

test("Одинаковое зерно воспроизводит исходную стаю", () => {
	assert.deepEqual(makeSchool(32), makeSchool(32));
	assert.notDeepEqual(makeSchool(32, 2), makeSchool(32, 3));
});
test("Рядом с тапом рыбы расходятся и возвращаются к группе", () => {
	const normal = makeSchool(80),
		touched = makeSchool(80);
	const run = (from, to, point) => {
		for (let frame = from; frame < to; frame++) {
			advanceSchool(normal, frame / 30, 1 / 30, null);
			advanceSchool(touched, frame / 30, 1 / 30, point);
		}
	};
	const distances = () => normal.map((f, i) => f.p.distanceTo(touched[i].p));
	run(0, 60, null);
	run(60, 80, normal[0].p.clone());
	const afterTap = distances();
	assert.ok(Math.max(...afterTap) > 1);
	assert.ok(afterTap.filter((d) => d > 0.1).length < 40);
	run(80, 170, null);
	assert.ok(Math.max(...distances()) < 0.25);
});

test("Луч камеры вызывает локальную реакцию ближних рыб, после ухода курсора строй восстанавливается", async () => {
	const { Ray, Vector3 } = await import("three");
	const { nearestToRay } = await import("./school.ts");
	const base = makeSchool(156),
		affected = makeSchool(156);
	const origin = new Vector3(0, 0, 17);
	const run = (start, end, ray) => {
		for (let i = start; i < end; i++) {
			advanceSchool(base, i / 30, 1 / 30, null);
			advanceSchool(affected, i / 30, 1 / 30, ray);
		}
	};
	run(0, 45, null);
	const target = base.find((f) => f.near),
		ray = new Ray(origin, target.p.clone().sub(origin).normalize());
	assert.equal(nearestToRay(base, ray), target);
	assert.equal(nearestToRay(base, new Ray(origin, new Vector3(0, 1, 0))), null);
	run(45, 56, ray);
	const distance = () => affected.map((f, i) => f.p.distanceTo(base[i].p));
	assert.ok(distance().some((d, i) => affected[i].near && d > 0.3));
	assert.ok(distance().filter((d) => d > 0.18).length < base.length / 3);
	run(56, 146, null);
	assert.ok(Math.max(...distance()) < 0.25);
});
