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

test("Позвоночник удерживает голову и непрерывно переносит хвост вместе с кожей", async () => {
	const { bindWhaleSpine, poseWhaleSpine } = await import("./whale-motion.ts");
	const { SkinnedMesh } = await import("three");
	const whale = makeWhale();
	const dispose = bindWhaleSpine(whale);
	assert.ok(whale.hull instanceof SkinnedMesh);
	assert.equal(whale.hull.skeleton.bones.length, 7);
	const indices = whale.hull.geometry.getAttribute("skinIndex");
	const weights = whale.hull.geometry.getAttribute("skinWeight");
	for (let i = 0; i < weights.count; i++) {
		assert.ok(Math.abs(weights.getX(i) + weights.getY(i) - 1) < 1e-6);
		assert.ok(indices.getX(i) < 7 && indices.getY(i) < 7);
	}
	const root = new Vector3(-5, .2, 0);
	const transformed = new Vector3();
	const previousTail = new Vector3();
	const tail = new Vector3();
	let maxStep = 0;
	for (let frame = 0; frame <= 360; frame++) {
		poseWhaleSpine(whale, frame * Math.PI / 180, 1, .35);
		whale.hull.skeleton.update();
		transformed.copy(root).applyMatrix4(whale.hull.skeleton.boneInverses[0]).applyMatrix4(whale.hull.skeleton.bones[0].matrixWorld);
		assert.ok(transformed.distanceTo(root) < 1e-6);
		whale.flukes.getWorldPosition(tail);
		if (frame) maxStep = Math.max(maxStep, tail.distanceTo(previousTail));
		previousTail.copy(tail);
		assert.ok(Math.abs(tail.y) < 2);
		assert.equal(whale.flukes.parent.name, "humpback_spine_5");
	}
	assert.ok(maxStep < .05);
	dispose();
});

test("Скелет снижает амплитуду на свободном ходу и связывает крен с рулением", async () => {
	const { bindWhaleSpine, poseWhaleSpine } = await import("./whale-motion.ts");
	const { whaleSteering } = await import("./whale-route.ts");
	const whale = makeWhale();
	const dispose = bindWhaleSpine(whale);
	const amplitudes = [];
	for (const effort of [1, .11]) {
		const samples = [];
		for (let frame = 0; frame < 180; frame++) {
			poseWhaleSpine(whale, frame * Math.PI / 90, effort);
			samples.push(whale.flukes.getWorldPosition(new Vector3()).y);
		}
		amplitudes.push(Math.max(...samples) - Math.min(...samples));
	}
	assert.ok(amplitudes[0] > 1.5);
	assert.ok(amplitudes[1] < amplitudes[0] * .15);
	poseWhaleSpine(whale, 1, .8, 1);
	const right = whale.flippers[0].rotation.x;
	poseWhaleSpine(whale, 1, .8, -1);
	assert.ok(Math.abs(right - whale.flippers[0].rotation.x) > .4);
	let previous = whaleSteering(0);
	for (let frame = 1; frame < 7200; frame++) {
		const steering = whaleSteering(frame / 60);
		assert.ok(Number.isFinite(steering) && Math.abs(steering) <= 1);
		assert.ok(Math.abs(steering - previous) < .08);
		previous = steering;
	}
	dispose();
});
