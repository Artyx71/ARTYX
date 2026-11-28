import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { whaleRoutePose, strokeEffort } from "./whale-route.ts";
import { makeWhale, swimPose } from "./anatomy.ts";

test("Положение горбача непрерывно на всём замкнутом проходе", () => {
	const previous = new Vector3(),
		current = new Vector3(),
		direction = new Vector3();
	whaleRoutePose(0, previous, direction);
	for (let frame = 1; frame <= 60 * 120; frame++) {
		whaleRoutePose(frame / 60, current, direction);
		assert.ok(current.distanceTo(previous) < 0.023);
		assert.ok(current.y < -8);
		assert.ok(Math.abs(direction.length() - 1) < 1e-6);
		previous.copy(current);
	}
});
test("Волна от корпуса доходит до хвоста с задержкой, полный гребок замыкается", () => {
	const whale = makeWhale();
	swimPose(whale, 0);
	const start = whale.flukes.position.y;
	swimPose(whale, Math.PI);
	assert.ok(Math.abs(whale.flukes.position.y - start) > 2);
	assert.ok(Math.abs(whale.lobes[0].morphTargetInfluences[0]) > 0.6);
	swimPose(whale, Math.PI * 2);
	assert.ok(Math.abs(whale.flukes.position.y - start) < 1e-9);
});

test("На свободном ходу амплитуда хвоста снижается, корпус продолжает поступательное движение", () => {
	const whale = makeWhale(),
		tip = [],
		point = new Vector3(),
		tangent = new Vector3(),
		start = new Vector3();
	for (const [begin, end] of [
		[0.3, 4.5],
		[9.7, 11.15],
	]) {
		const samples = [];
		whaleRoutePose(begin, start, tangent);
		for (let t = begin; t < end; t += 1 / 60) {
			const phase = whaleRoutePose(t, point, tangent);
			swimPose(whale, phase, strokeEffort(t));
			samples.push(whale.flukes.position.y);
		}
		tip.push(Math.max(...samples) - Math.min(...samples));
		assert.ok(point.distanceTo(start) > (end - begin) * 0.6);
	}
	assert.ok(tip[0] > 2);
	assert.ok(tip[1] < 0.35);
});

test("Горбач сохраняет плавный разворот и остаётся в пределах повторного прохода S2", async () => {
	const { PerspectiveCamera, Object3D } = await import("three");
	const { cameraPose } = await import("../camera/route.ts");
	const body = new Object3D(),
		direction = new Vector3(),
		previous = new Vector3(),
		look = new Vector3(),
		projected = new Vector3();
	const marks = [
		[-6.4, 0, 0],
		[6.45, 0, 0],
		[-2.6, -1, 4.3],
		[-2.6, -1, -4.3],
		[6.45, 0, 3.1],
		[6.45, 0, -3.1],
	];
	for (const aspect of [1.6, 390 / 844]) {
		const camera = new PerspectiveCamera(44, aspect, 0.045, 510);
		camera.fov = cameraPose(2, true, aspect, camera.position, look);
		camera.lookAt(look);
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
		let outside = 0;
		for (let i = 0; i < 1200; i++) {
			const time = i * 0.1,
				phase = whaleRoutePose(time, body.position, direction);
			if (i) assert.ok(previous.angleTo(direction) < 0.059);
			previous.copy(direction);
			body.rotation.set(
				0.06 + 0.12 * Math.sin(time * 0.23) + 0.045 * Math.cos(phase - 0.5),
				Math.atan2(direction.z, -direction.x),
				-Math.asin(direction.y) - 0.047 * Math.cos(phase - 0.38),
				"YXZ",
			);
			body.updateMatrixWorld();
			assert.ok(camera.position.distanceTo(body.position) > 12);
			let left = Infinity,
				right = -Infinity;
			for (const m of marks) {
				projected.fromArray(m).applyMatrix4(body.matrixWorld).project(camera);
				left = Math.min(left, projected.x);
				right = Math.max(right, projected.x);
			}
			outside = left > 1 || right < -1 ? outside + 0.1 : 0;
			assert.ok(outside < 3);
		}
	}
});
