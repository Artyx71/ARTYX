import {
	BufferAttribute,
	type BufferGeometry,
	type Camera,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	PerspectiveCamera,
} from "three";
import { type makeWhale, setWhaleBodyMorphs, setWhaleFlukeMorph, whaleSkin } from "./anatomy";

type Lod = 0 | 1 | 2;
type Whale = ReturnType<typeof makeWhale>;
type Look = Pick<Mesh, "geometry" | "material">;

function copyInJointSpace(source: Mesh, target: Mesh) {
	const geometry = source.geometry.clone() as BufferGeometry;
	// После декодирования Meshopt координаты и нормали могут храниться целыми числами.
	for (const name of ["position", "normal", "tangent"]) {
		const attribute = geometry.getAttribute(name);
		if (!attribute) continue;
		const values = new Float32Array(attribute.count * attribute.itemSize);
		for (let i = 0; i < attribute.count; i++) {
			for (let component = 0; component < attribute.itemSize; component++) {
				values[i * attribute.itemSize + component] = attribute.getComponent(i, component);
			}
		}
		geometry.setAttribute(name, new BufferAttribute(values, attribute.itemSize));
	}
	const jointSpace = target.matrixWorld.clone().invert().multiply(source.matrixWorld);
	geometry.morphAttributes = {};
	geometry.applyMatrix4(jointSpace);
	return geometry;
}

export function bindWhaleLods(whale: Whale, close: Object3D, distant: Object3D, clock: { value: number }) {
	whale.group.updateMatrixWorld(true);
	close.updateMatrixWorld(true);
	distant.updateMatrixWorld(true);
	const opticalMaterials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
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
		const tiers: [Look | null, Look, Look | null] = [null, {
			geometry: target.geometry, material: target.material,
		}, null];
		for (const lod of [0, 2] as const) {
			const source = (lod === 0 ? close : distant).getObjectByName(name);
			if (!(source instanceof Mesh)) {
				if (name === "head_details") continue;
				throw new Error(`Горбач LOD ${lod}: отсутствует часть ${name}`);
			}
			const geometry = copyInJointSpace(source, target);
			if (target === whale.hull) setWhaleBodyMorphs(geometry);
			if (whale.lobes.includes(target)) setWhaleFlukeMorph(geometry);
			geometry.computeBoundingSphere();
			let material = source.material;
			if (lod === 0 && material instanceof MeshStandardMaterial) {
				const sourceMaterial = material;
				material = opticalMaterials.get(sourceMaterial) ?? whaleSkin(clock, sourceMaterial);
				opticalMaterials.set(sourceMaterial, material);
			}
			tiers[lod] = { geometry, material };
		}
		return { target, tiers };
	});

	let current: Lod = 1;
	whale.group.userData.lod = current;
	function activate(lod: Lod) {
		if (lod === current) return;
		current = lod;
		whale.group.userData.lod = lod;
		for (const crease of whale.mouthCreases) crease.visible = lod === 1;
		for (const { target, tiers } of parts) {
			const look = tiers[lod];
			target.visible = look !== null;
			if (!look) continue;
			target.geometry = look.geometry;
			target.material = look.material;
			target.updateMorphTargets();
		}
	}

	return {
		select(camera: Camera, closeWater: boolean) {
			if (!(camera instanceof PerspectiveCamera)) return;
			const distance = whale.group.position.distanceTo(camera.position);
			// На портрете ширина кадра определяет, сколько пикселей займёт проход поперёк камеры.
			const projectedWidth = 14.5 / (2 * distance * Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect));
			if (closeWater && projectedWidth >= (current === 0 ? .73 : .82)) activate(0);
			else activate(projectedWidth < (current === 2 ? .48 : .39) ? 2 : 1);
		},
		dispose() {
			activate(1);
			for (const { tiers } of parts) {
				tiers[0]?.geometry.dispose();
				tiers[2]?.geometry.dispose();
			}
			for (const material of opticalMaterials.values()) material.dispose();
		},
	};
}
