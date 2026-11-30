import { Mesh, type Object3D } from "three";
import { assetPath } from "../../../../shared/asset";

export const gullLodPaths = [assetPath("/models/fauna/gull-lod0.glb")];

function joint(group: Object3D, name: string) {
	const object = group.getObjectByName(name);
	if (!object) throw new Error(`В модели чайки отсутствует шарнир ${name}`);
	return object;
}

export function makeGulls(count: number, close: Object3D) {
	return Array.from({ length: count }, (_, i) => {
		// Клонируем шарниры и трансформации GLB, сохраняя общие буферы и PBR-материалы.
		const group = close.clone(true);
		group.name = i === 0 ? "Herring gull" : "Distant gull";
		group.userData.lod = 0;
		group.traverse((part) => {
			if (part instanceof Mesh) part.userData.lod = 0;
		});
		const wings = [joint(group, "gull_wing_0"), joint(group, "gull_wing_1")];
		const elbows = [joint(wings[0], "gull_elbow_0"), joint(wings[1], "gull_elbow_1")];
		const hands = [joint(elbows[0], "gull_hand_0"), joint(elbows[1], "gull_hand_1")];
		const tail = joint(group, "gull_tail");
		return { group, wings, elbows, hands, tail };
	});
}
