import { assetPath } from "../../../../shared/asset";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Camera, DynamicDrawUsage, Frustum, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D } from "three";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { floorHeight, ledges } from "./layout";
import { cinematicMaterial, cinematicVolumeUniforms, type CinematicWater } from "./cinematic-water";

export function CoastalShelf({ water }: { water: CinematicWater }) {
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
		mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		mesh.frustumCulled = false;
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
				bounds: scan.geometry.boundingBox!.clone().applyMatrix4(matrix),
			};
		});
		mesh.name = "Coastal shelf";
		mesh.userData.benthosOccluder = true;
		mesh.receiveShadow = true;
		const frustum = new Frustum();
		const view = new Matrix4(), previous = new Matrix4();
		function update(camera: Camera) {
			camera.updateMatrixWorld();
			view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
			if (previous.equals(view)) return;
			previous.copy(view);
			frustum.setFromProjectionMatrix(view);
			mesh.count = 0;
			for (const {matrix, bounds} of placements) {
				if (frustum.intersectsBox(bounds)) mesh.setMatrixAt(mesh.count++, matrix);
			}
			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = true;
		}
		return {mesh, update};
	}, [asset, water]);
	useEffect(() => () => {
		shelf.mesh.material.dispose();
		shelf.mesh.dispose();
	}, [shelf]);
	useFrame(({camera}) => shelf.update(camera));
	return <primitive object={shelf.mesh} />;
}
