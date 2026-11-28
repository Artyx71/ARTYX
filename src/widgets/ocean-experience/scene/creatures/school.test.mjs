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

test("Проход горбача разворачивает ближний край и передаёт сигнал соседям за радиусом прямой реакции", async () => {
	const { Vector3 } = await import("three");
	const { whaleRoutePose } = await import("./whale-route.ts");
	const school = makeSchool(156), point = new Vector3(), heading = new Vector3();
	let direct = 0, relayed = 0, calm = 0;
	for (let step = 0; step < 50 * 30; step++) {
		const time = step / 30;
		whaleRoutePose(time, point, heading);
		point.addScaledVector(heading, 4.6);
		point.y += 21;
		point.z += 4;
		advanceSchool(school, time, 1 / 30, null, point);
		for (const fish of school) {
			const distance = fish.p.distanceTo(point);
			if (time < 28 && distance < 10.8) direct = Math.max(direct, fish.alarm);
			if (time < 28 && distance > 11.2) relayed = Math.max(relayed, fish.alarm);
			if (time > 47) calm = Math.max(calm, fish.alarm);
		}
	}
	assert.ok(direct > .13);
	assert.ok(relayed > .035);
	assert.ok(calm < .012);
});

test("Рыбы у судна проходят в открытую дверь и возвращаются вдоль поручня", async () => {
	const { Vector3 } = await import("three");
	const { hatchFishPose } = await import("./hatch-course.ts");
	const point = new Vector3(), tangent = new Vector3();
	let entered = false, exited = false, nearConsole = false;
	for (let i = 0; i < 5; i++) {
		for (let step = 0; step < 55 * 20; step++) {
			hatchFishPose(step / 20, i, point, tangent);
			if (Math.abs(point.z - 3.08) < .035) {
				assert.ok(Math.abs(point.x) < .51);
				assert.ok(point.y > .56 && point.y < 2.05);
				entered ||= tangent.z < -.5;
				exited ||= tangent.z > .5;
			}
			nearConsole ||= point.z < .55;
		}
	}
	assert.ok(entered && exited && nearConsole);
});
