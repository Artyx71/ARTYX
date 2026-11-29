import { Mesh, MeshStandardMaterial, type Object3D } from "three";
import { geometryInLocalSpace } from "../assets/fauna-loader";
import { type makeWhale, setWhaleBodyMorphs, setWhaleFlukeMorph, whaleSkin } from "./anatomy";

export function bindWhaleLod0(whale: ReturnType<typeof makeWhale>, model: Object3D, clock: { value: number }) {
	whale.group.updateMatrixWorld(true);
	model.updateMatrixWorld(true);
	const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
	const targets: [string, Mesh][] = [
		["humpback_body", whale.hull],
		["dorsal_fin", whale.dorsalFin],
		["pectoral_0_mesh", whale.flippers[0].children[0] as Mesh],
		["pectoral_1_mesh", whale.flippers[1].children[0] as Mesh],
		["fluke_blade_0", whale.lobes[0]],
		["fluke_blade_1", whale.lobes[1]],
		["head_details", whale.headDetails],
	];
	const parts = targets.map(([name, target]) => {
		const source = model.getObjectByName(name);
		if (!(source instanceof Mesh) || !(source.material instanceof MeshStandardMaterial))
			throw new Error(`В LOD 0 горбача отсутствует часть ${name}`);
		const original = { target, geometry: target.geometry, material: target.material };
		const geometry = geometryInLocalSpace(source, target);
		if (target === whale.hull) setWhaleBodyMorphs(geometry);
		if (whale.lobes.includes(target)) setWhaleFlukeMorph(geometry);
		geometry.computeBoundingSphere();
		const material = materials.get(source.material) ?? whaleSkin(clock, source.material);
		materials.set(source.material, material);
		target.geometry = geometry;
		target.material = material;
		target.updateMorphTargets();
		return original;
	});
	for (const crease of whale.mouthCreases) crease.visible = false;
	whale.group.userData.lod = 0;
	return {
		dispose() {
			for (const { target, geometry, material } of parts) {
				target.geometry.dispose();
				target.geometry = geometry;
				target.material = material;
			}
			for (const material of materials.values()) material.dispose();
		},
	};
}
