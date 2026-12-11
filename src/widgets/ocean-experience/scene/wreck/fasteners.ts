import { Frustum, InstancedMesh, MathUtils, Matrix4, Sphere, Vector3, type Camera, type Object3D } from "three";

// Убираем дальние шайбы и хомуты до отправки на GPU. Обода штурвала и приборов
// остаются целыми, а исходные матрицы всех креплений сохраняются для обратного хода.
export function nearbyFasteners(root: Object3D) {
	const transform = new Matrix4();
	const scale = new Vector3();
	const clip = new Matrix4();
	const previousClip = new Matrix4().multiplyScalar(0);
	const viewport = new Frustum();
	const batches: Array<{
		mesh: InstancedMesh; matrices: Float32Array; bounds: Sphere[]; wasCasting: boolean;
	}> = [];
	root.updateWorldMatrix(true,true);
	root.traverse(mesh => {
		if (!(mesh instanceof InstancedMesh) || !mesh.name.startsWith("HF05_")) return;
		mesh.geometry.computeBoundingSphere();
		const sphere = mesh.geometry.boundingSphere;
		if (!sphere) return;
		const bounds = Array.from({length:mesh.count}, (_, i) => {
			mesh.getMatrixAt(i,transform);
			return sphere.clone().applyMatrix4(transform).applyMatrix4(mesh.matrixWorld);
		});
		if (bounds.some(ball => ball.radius > .09)) return;
		batches.push({ mesh, matrices: new Float32Array(mesh.instanceMatrix.array), bounds, wasCasting: mesh.castShadow });
		// В статической карте нельзя оставлять отпечаток позы прогрева.
		mesh.castShadow = false;
		mesh.computeBoundingSphere();
	});
	return {
		update(camera: Camera) {
			for (let parent: Object3D | null = root; parent; parent = parent.parent) {
				if (!parent.visible) return;
			}
			camera.updateMatrixWorld();
			clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
			if (previousClip.equals(clip)) return;
			previousClip.copy(clip);
			viewport.setFromProjectionMatrix(clip);
			for (const {mesh, matrices, bounds} of batches) {
				let next = 0;
				for (let i = 0; i < bounds.length; i++) {
					const head = bounds[i];
					if (!viewport.intersectsSphere(head)) continue;
					const distance = head.center.distanceToSquared(camera.position);
					// Последние 35% дальности плавно сводим силуэт к центру крепления.
					const far = Math.min(16, 280 * head.radius);
					if (distance >= far * far) continue;
					const size = 1 - MathUtils.smoothstep(distance, .42 * far * far, far * far);
					transform.fromArray(matrices, i * 16);
					transform.scale(scale.setScalar(size));
					mesh.setMatrixAt(next++, transform);
				}
				mesh.count = next;
				mesh.visible = next > 0;
				if (next > 0) mesh.instanceMatrix.needsUpdate = true;
			}
		},
		restore() {
			for (const {mesh, matrices, bounds, wasCasting} of batches) {
				mesh.castShadow = wasCasting;
				mesh.count = bounds.length;
				mesh.visible = true;
				mesh.instanceMatrix.array.set(matrices);
				mesh.instanceMatrix.needsUpdate = true;
			}
		},
	};
}
