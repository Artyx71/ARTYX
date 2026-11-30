import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Color, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { riftDetailsPath } from "../environment/Rift";
import layout from "./descent-placements.json";

export function DescentRock() {
	const scans = useLoader(MeshoptModelLoader, riftDetailsPath);
	const { rock, materials } = useMemo(() => {
		const rock = new Group();
		rock.name = "Expedition descent scans";
		const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
		const tint = new Color(.46, .52, .53);
		for (const place of layout.placements) {
			const scan = scans.scene.getObjectByName(place.node.replaceAll(" ", "_"));
			if (!(scan instanceof Mesh) || !(scan.material instanceof MeshStandardMaterial)) {
				throw new Error(`Отсутствует скальный скан ${place.node}`);
			}
			let material = materials.get(scan.material);
			if (!material) {
				material = scan.material.clone();
				material.color.multiply(tint);
				material.normalScale.setScalar(.85);
				materials.set(scan.material, material);
			}
			const { geometry } = scan;
			geometry.computeBoundingBox();
			const bounds = geometry.boundingBox!;
			const center = bounds.getCenter(new Vector3());
			const halfSize = bounds.getSize(new Vector3()).multiplyScalar(.5);
			const scale = new Vector3().fromArray(place.halfExtents).divide(halfSize);
			const [rx, ry, rz] = place.rotation;
			const rotation = new Quaternion().setFromEuler(new Euler(rx, ry, rz));
			const mesh = new Mesh(geometry, material);
			mesh.name = place.id;
			mesh.matrixAutoUpdate = false;
			// Центр и размеры берутся из декодированных вершин, трансформация исходного узла исключена.
			mesh.matrix.compose(new Vector3().fromArray(place.position), rotation, scale)
				.multiply(new Matrix4().makeTranslation(-center.x, -center.y, -center.z));
			rock.add(mesh);
		}
		return { rock, materials };
	}, [scans]);

	useEffect(() => () => {
		for (const material of materials.values()) material.dispose();
	}, [materials]);
	return <primitive object={rock} />;
}
