import { assetPath } from "../../../../shared/asset";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
	BufferAttribute, BufferGeometry, Camera, DynamicDrawUsage, FileLoader, Frustum,
	InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { floorHeight, ledges } from "./layout";
import { cinematicMaterial, cinematicVolumeUniforms, type CinematicWater } from "./cinematic-water";

function distantGeometry(source: BufferGeometry, data: ArrayBuffer) {
	// Загруженный GLB уже инициализировал декодер. Геометрия делит атрибуты с ближним планом.
	const header = new DataView(data);
	const count = header.getUint32(4, true);
	if (header.getUint32(0, true) !== source.attributes.position.count || !count || count % 3 || count > (source.index?.count ?? 0)) {
		throw Error("Дальний индекс шельфа не соответствует исходному скану");
	}
	const indices = new Uint16Array(count);
	MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer), count, 2, new Uint8Array(data, 8));
	const terrain = new BufferGeometry();
	for (const [name, attribute] of Object.entries(source.attributes)) terrain.setAttribute(name, attribute);
	terrain.setIndex(new BufferAttribute(indices, 1));
	return terrain;
}

export function CoastalShelf({ water }: { water: CinematicWater }) {
	const data = useLoader(FileLoader, assetPath("/models/afterlight-shelf/ledge.idx"), loader => loader.setResponseType("arraybuffer"));
	const asset = useLoader(MeshoptModelLoader, assetPath("/models/coastal-shelf.glb"));
	const shelf = useMemo(() => {
		const scan = asset.scene.getObjectByName("Glacial_shelf") ?? asset.scene.children[0];
		if (!(scan instanceof Mesh) || !(scan.material instanceof MeshStandardMaterial)) {
			throw Error("Скан прибрежной породы не содержит ожидаемую поверхность");
		}
		asset.scene.updateMatrixWorld(true);
		const material = scan.material.clone();
		material.color.setRGB(.32, .53, .56);
		material.roughness = .85;
		material.normalScale.setScalar(.8);
		material.onBeforeCompile = (shader) => {
			shader.uniforms.cinematicWater = water;
			Object.assign(shader.uniforms, cinematicVolumeUniforms(water));
			shader.fragmentShader = cinematicMaterial(shader.fragmentShader, "(cameraPosition-vViewPosition*mat3(viewMatrix))", "y");
		};
		material.customProgramCacheKey = () => "shelf-cinematic";
		const mesh = new InstancedMesh(scan.geometry, material, ledges.length);
		if (!(data instanceof ArrayBuffer)) throw Error("Неверный формат индексов шельфа");
		const far = new InstancedMesh(distantGeometry(scan.geometry, data), material, ledges.length);
		const batches = [mesh, far];
		for (const batch of batches) {
			batch.instanceMatrix.setUsage(DynamicDrawUsage);
			batch.frustumCulled = false;
			batch.userData.benthosOccluder = true;
			batch.receiveShadow = true;
		}
		scan.geometry.computeBoundingBox();
		const transform = new Object3D();
		const placements = ledges.map(([x,z,angle,span,rise], i) => {
			transform.position.set(x, floorHeight(x,z)-.38*rise, z);
			transform.scale.set(span, rise, span);
			transform.rotation.set(.027*Math.sin(i*3.2), angle, .042*Math.cos(i));
			transform.updateMatrix();
			// Матрица исходного узла восстанавливает размер квантованного скана.
			const matrix = transform.matrix.clone().multiply(scan.matrixWorld);
			return {
				matrix,
				// Крупные и вытянутые уступы сохраняют полную сетку на большей дистанции.
				cutoff: 4.1 * Math.max(1, span, .18 * rise),
				bounds: scan.geometry.boundingBox!.clone().applyMatrix4(matrix),
			};
		});
		mesh.name = "Coastal shelf";
		far.name = "Coastal shelf LOD 1";
		const frustum = new Frustum();
		const view = new Matrix4(), previous = new Matrix4();
		function update(camera: Camera) {
			camera.updateMatrixWorld();
			view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
			if (previous.equals(view)) return;
			previous.copy(view);
			frustum.setFromProjectionMatrix(view);
			mesh.count = far.count = 0;
			for (const { matrix, bounds, cutoff } of placements) {
				if (!frustum.intersectsBox(bounds)) continue;
				const batch = bounds.distanceToPoint(camera.position) > cutoff ? far : mesh;
				batch.setMatrixAt(batch.count++, matrix);
			}
			for (const batch of batches) {
				batch.visible = batch.count > 0;
				if (batch.visible) batch.instanceMatrix.needsUpdate = true;
			}
		}
		return { mesh, far, update };
	}, [asset, data, water]);
	useEffect(() => () => {
		shelf.mesh.material.dispose();
		shelf.mesh.dispose();
		shelf.far.dispose();
		shelf.far.geometry.dispose();
	}, [shelf]);
	useFrame(({camera}) => shelf.update(camera));
	return <><primitive object={shelf.mesh} /><primitive object={shelf.far} /></>;
}
