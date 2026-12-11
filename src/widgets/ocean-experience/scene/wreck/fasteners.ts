import { Frustum, InstancedMesh, MathUtils, Matrix4, Sphere, Vector3, type Camera, type Object3D } from "three";

// Статический набор HF05 содержит 739 сквозных болтов с шайбами, по 492 треугольника.
// Сохраняем исходную матрицу каждого болта, в GPU уходит плотный префикс ближних.
export function nearbyFasteners(root: Object3D) {
	const mesh = root.getObjectByName("HF05_fastener_instances");
	if (!(mesh instanceof InstancedMesh)) return;
	const count = mesh.count;
	const matrices = mesh.instanceMatrix.array.slice();
	const transform = new Matrix4();
	const scale = new Vector3();
	const clip = new Matrix4();
	const previousClip = new Matrix4().multiplyScalar(0);
	const viewport = new Frustum();
	const head = new Sphere();
	head.radius = .12;
	const wasCasting = mesh.castShadow;
	// На статической карте теней иначе останется отпечаток позы прогрева.
	mesh.castShadow = false;
	mesh.computeBoundingSphere();
	return {
		update(camera: Camera) {
			camera.updateMatrixWorld();
			mesh.updateWorldMatrix(true, false);
			clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
			if (previousClip.equals(clip)) return;
			previousClip.copy(clip);
			viewport.setFromProjectionMatrix(clip);
			let next = 0;
			for (let i = 0; i < count; i++) {
				transform.fromArray(matrices, i * 16);
				head.center.setFromMatrixPosition(transform);
				if (!viewport.intersectsSphere(head)) continue;
				head.center.applyMatrix4(mesh.matrixWorld);
				const distance = head.center.distanceToSquared(camera.position);
				if (distance >= 144) continue;
				// На удалении силуэт плавно сжимается до точки, центр крепления неподвижен.
				const size = 1 - MathUtils.smoothstep(distance, 49, 144);
				transform.scale(scale.setScalar(size));
				mesh.setMatrixAt(next++, transform);
			}
			mesh.count = next;
			if (next > 0) mesh.instanceMatrix.needsUpdate = true;
		},
		restore() {
			mesh.castShadow = wasCasting;
			mesh.count = count;
			mesh.instanceMatrix.array.set(matrices);
			mesh.instanceMatrix.needsUpdate = true;
		},
	};
}
