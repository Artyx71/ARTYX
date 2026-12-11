import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry, Mesh, PerspectiveCamera, Vector3 } from "three";
import { importTs } from "./import-ts.mjs";
import { cameraPose } from "../src/widgets/ocean-experience/scene/camera/route.ts";

const { companionWhale } = await importTs("../src/widgets/ocean-experience/scene/creatures/companion.ts", import.meta.url);

test("При повторном погружении центр дальнего кита остаётся в кадре весь оборот", () => {
	const source = new Mesh(new BoxGeometry());
	const whale = companionWhale(source);
	const point = new Vector3();
	try {
		for (const aspect of [320 / 720, 390 / 844, 1280 / 720]) {
			const camera = new PerspectiveCamera(46, aspect, .1, 200);
			camera.fov = cameraPose(2, true, aspect, camera.position, point);
			camera.lookAt(point);
			camera.updateMatrixWorld();
			camera.updateProjectionMatrix();
			for (let frame = 0; frame < 640; frame++) {
				whale.update(frame / 10, 2);
				point.copy(whale.mesh.position).project(camera);
				assert.ok(whale.mesh.visible && Math.abs(point.x) < .8 && Math.abs(point.y) < .8 && Math.abs(point.z) < 1,
					`Кит за границей безопасной области на ${frame / 10} с при формате ${aspect}`);
			}
		}
	} finally {
		whale.dispose();
		source.geometry.dispose();
		source.material.dispose();
	}
});
