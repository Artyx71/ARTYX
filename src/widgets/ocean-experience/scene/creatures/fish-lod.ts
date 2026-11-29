import {
	type BufferGeometry,
	type Camera,
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedMesh,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	PerspectiveCamera,
	Vector3,
} from "three";
import { geometryInLocalSpace } from "../assets/fauna-loader";
import { fishGeometry, fishMaterial } from "./fish";

function batch(geometry: BufferGeometry, material: MeshStandardMaterial, capacity: number, source: InstancedMesh) {
	const phase = new InstancedBufferAttribute(new Float32Array(capacity), 1);
	phase.setUsage(DynamicDrawUsage);
	geometry.setAttribute("faunaIndex", phase);
	const mesh = new InstancedMesh(geometry, material, capacity);
	mesh.position.copy(source.position);
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;
	mesh.receiveShadow = true;
	mesh.visible = false;
	return { mesh, phase };
}

export function bindFishLods(
	source: InstancedMesh,
	authored: Object3D,
	swim: { value: number },
	cod: boolean,
	capacity: number,
) {
	const meshes: Mesh[] = [];
	authored.updateMatrixWorld(true);
	authored.traverse((part) => { if (part instanceof Mesh) meshes.push(part); });
	const [model] = meshes;
	if (!model || meshes.length !== 1 || !(model.material instanceof MeshStandardMaterial)) {
		throw new Error("LOD рыбы должен содержать один индексированный меш и один материал.");
	}
	const close = batch(
		geometryInLocalSpace(model),
		fishMaterial(swim, cod, { authored: model.material, stableIndex: true }),
		capacity,
		source,
	);
	const distant = batch(
		fishGeometry(cod ? "cod" : "herring", false), fishMaterial(swim, cod, { stableIndex: true }),
		source.count, source,
	);
	const name = cod ? "Polar cod" : "Atlantic herring";
	close.mesh.name = `${name} LOD 0`;
	close.mesh.userData.lod = 0;
	distant.mesh.name = `${name} LOD 2`;
	distant.mesh.userData.lod = 2;

	const matrices = Array.from({ length: source.count }, () => new Matrix4());
	const coverage = new Float32Array(source.count);
	let selected = new Uint8Array(source.count).fill(1);
	let next = new Uint8Array(source.count);
	const candidates: number[] = [];
	const point = new Vector3(), scale = new Vector3();
	const collapsed = new Matrix4().makeScale(0, 0, 0);

	return {
		meshes: [close.mesh, distant.mesh],
		update(camera: Camera, frameHeight: number) {
			close.mesh.count = 0;
			close.mesh.visible = false;
			distant.mesh.count = 0;
			distant.mesh.visible = false;
			if (!source.visible || !(camera instanceof PerspectiveCamera)) return;
			source.updateWorldMatrix(true, false);
			const focal = frameHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
			const closePixels = camera.aspect < .9 ? 23 : 35;
			candidates.length = 0;
			for (let i = 0; i < source.count; i++) {
				const matrix = matrices[i];
				source.getMatrixAt(i, matrix);
				point.setFromMatrixPosition(matrix).applyMatrix4(source.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
				const depth = -point.z;
				coverage[i] = depth > 0 ? focal * 1.14 * scale.setFromMatrixScale(matrix).x / depth : 0;
				const limit = closePixels + (selected[i] === 0 ? -4 : 4);
				if (coverage[i] > limit && Math.abs(point.x * focal / depth) < frameHeight * camera.aspect * .57
					&& Math.abs(point.y * focal / depth) < frameHeight * .57) candidates.push(i);
			}
			candidates.sort((a, b) => coverage[b] - coverage[a]);
			next.fill(1);
			for (let slot = 0; slot < Math.min(candidates.length, capacity); slot++) next[candidates[slot]] = 0;
			for (let i = 0; i < source.count; i++) {
				// Сельдь уходит из прохода быстрее. Дальний силуэт используется до того, как стая исчезнет из кадра.
				const farThreshold = (cod ? 11 : 18) + (selected[i] === 2 ? 4 : 0);
				const variant = next[i] === 0 ? close : coverage[i] < farThreshold ? distant : null;
				if (!variant) continue;
				if (variant === distant) next[i] = 2;
				const slot = variant.mesh.count++;
				variant.mesh.setMatrixAt(slot, matrices[i]);
				// Индекс исходной стаи удерживает прежнюю фазу хвоста при переупаковке инстансов.
				variant.phase.setX(slot, i);
				source.setMatrixAt(i, collapsed);
			}
			[selected, next] = [next, selected];
			for (const variant of [close, distant]) {
				if (!variant.mesh.count) continue;
				variant.mesh.visible = true;
				variant.mesh.instanceMatrix.needsUpdate = true;
				variant.phase.needsUpdate = true;
			}
		},
		dispose() {
			for (const variant of [close, distant]) variant.mesh.dispose();
		},
	};
}
