import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { importTs } from "./import-ts.mjs";
import { cameraPose } from "../src/widgets/ocean-experience/scene/camera/route.ts";
import { returnCamera } from "../src/widgets/ocean-experience/scene/buoy/pose.ts";

const { beaconAttack, beaconTime, beaconTurn, returnDuration, surfaceCut, veilOpacity } =
	await importTs("../src/widgets/ocean-experience/model/epilogue.ts", import.meta.url);

test("Эпилог меняет место под затемнением, затем даёт увидеть сигнал на море", () => {
	assert.equal(veilOpacity(surfaceCut), 1);
	assert.equal(veilOpacity(beaconTime), 0);
	assert.ok(Math.abs(beaconTurn(beaconTime + beaconAttack) - .17) < .00001);
	assert.equal(beaconTurn(returnDuration), 1);
});

test("Конечная камера эпилога совпадает с начальной камерой следующего погружения", () => {
	for (const aspect of [390 / 844, 1, 1280 / 720]) {
		const eye = new Vector3(), target = new Vector3(), surface = new Vector3(), forward = new Vector3();
		const fov = returnCamera(1, aspect, eye, target);
		const start = cameraPose(0, true, aspect, surface, forward);
		assert.equal(fov, start);
		assert.ok(eye.distanceTo(surface) < .001);
		assert.ok(target.sub(eye).normalize().distanceTo(forward.sub(surface).normalize()) < .001);
	}
});
