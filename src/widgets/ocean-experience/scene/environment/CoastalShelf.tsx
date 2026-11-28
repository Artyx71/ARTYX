import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { InstancedMesh, Mesh, MeshStandardMaterial, Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { floorHeight, ledges } from "./layout";

export function CoastalShelf() {
	const asset = useLoader(GLTFLoader, "/models/coastal-shelf.glb");
	const shelf = useMemo(() => {
		const scan = asset.scene.getObjectByName("Glacial_shelf") ?? asset.scene.children[0];
		if (!(scan instanceof Mesh) || !(scan.material instanceof MeshStandardMaterial)) {
			throw Error("Скан прибрежной породы не содержит ожидаемую поверхность");
		}
		const material = scan.material.clone();
		material.color.setRGB(.32, .53, .56);
		material.roughness = .85;
		material.normalScale.setScalar(.8);
		const mesh = new InstancedMesh(scan.geometry, material, ledges.length);
		const transform = new Object3D();
		ledges.forEach(([x,z,angle,span,rise], i) => {
			transform.position.set(x, floorHeight(x,z)-.38*rise, z);
			transform.scale.set(span, rise, span);
			transform.rotation.set(.027*Math.sin(i*3.2), angle, .042*Math.cos(i));
			transform.updateMatrix();
			mesh.setMatrixAt(i,transform.matrix);
		});
		mesh.name = "Coastal shelf";
		mesh.receiveShadow = true;
		mesh.computeBoundingSphere();
		return mesh;
	}, [asset]);
	useEffect(() => () => {
		shelf.material.dispose();
		shelf.dispose();
	}, [shelf]);
	return <primitive object={shelf} />;
}
