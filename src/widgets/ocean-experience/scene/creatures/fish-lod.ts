import { DynamicDrawUsage, type Frustum, InstancedBufferAttribute, InstancedMesh, type Matrix4, Mesh, MeshStandardMaterial, type Object3D, Sphere } from "three";
import { geometryInLocalSpace } from "../assets/fauna-loader";
import { cinematicPreview } from "../assets/cinematic-preview";
import { fishMaterial } from "./fish";

export function makeFishBatch(model: Object3D, swim: { value: number }, cod: boolean, capacity: number, lod = 0) {
	const parts: Mesh[] = [];
	model.updateMatrixWorld(true);
	model.traverse((part) => { if (part instanceof Mesh) parts.push(part); });
	const [source] = parts;
	if (!source || parts.length !== 1 || !(source.material instanceof MeshStandardMaterial))
		throw new Error("Модель рыбы должна содержать один меш и один материал");
	const geometry = geometryInLocalSpace(source);
	geometry.computeBoundingSphere();
	const baseBounds = geometry.boundingSphere!;
	// Вершинная волна хвоста выходит за границу нейтральной модели.
	baseBounds.radius += .13;
	const bounds = new Sphere();
	const phases = new InstancedBufferAttribute(new Float32Array(capacity), 1);
	phases.setUsage(DynamicDrawUsage);
	geometry.setAttribute("faunaIndex", phases);

	const material = fishMaterial(swim, cod, { authored: source.material, stableIndex: true, variant: cinematicPreview });
	const mesh = new InstancedMesh(geometry, material, capacity);
	mesh.name = `${cod ? "Polar cod" : "Atlantic herring"} LOD ${lod}`;
	mesh.userData.lod = lod;
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.count = 0;
	mesh.frustumCulled = false;
	mesh.receiveShadow = true;

	return {
		mesh,
		clear() {
			mesh.count = 0;
		},
		place(matrix: Matrix4, instance: number, frustum: Frustum) {
			bounds.copy(baseBounds).applyMatrix4(matrix);
			if (!frustum.intersectsSphere(bounds)) return;
			const slot = mesh.count++;
			mesh.setMatrixAt(slot, matrix);
			phases.setX(slot, instance);
		},
		flush() {
			mesh.visible = mesh.count > 0;
			if (mesh.visible) {
				mesh.instanceMatrix.needsUpdate = true;
				phases.needsUpdate = true;
			}
		},
		dispose() {
			mesh.dispose();
			geometry.dispose();
			material.dispose();
		},
	};
}
