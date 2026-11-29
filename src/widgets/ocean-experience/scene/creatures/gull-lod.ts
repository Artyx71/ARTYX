import {
	type Camera,
	type Material,
	MathUtils,
	Mesh,
	type Object3D,
	PerspectiveCamera,
	Vector2,
} from "three";
import { assetPath } from "../../../../shared/asset";
import { faunaPart, geometryInLocalSpace } from "../assets/fauna-loader";
import { makeGull } from "./anatomy";
import { bindOpaqueLodVisibility } from "./lod-material";

export const gullLodPaths = [
	assetPath("/models/fauna/gull-lod0.glb"),
	assetPath("/models/fauna/gull-lod2.glb"),
];

type Lod = 0 | 1 | 2;
type Gull = ReturnType<typeof makeGull>;
type Look = Pick<Mesh, "geometry" | "material">;
const span = 2.41815;
const transitionSeconds = .24;

function joints({ group, wings, hands, tail }: Gull) {
	return [
		["gull_body_mesh", group],
		["gull_wing_0_mesh", wings[0]],
		["gull_hand_0_mesh", hands[0]],
		["gull_wing_1_mesh", wings[1]],
		["gull_hand_1_mesh", hands[1]],
		["gull_tail_mesh", tail],
	] as const;
}

function cloneJoints(gull: Gull): Gull {
	const group = gull.group.clone(false);
	const tail = gull.tail.clone(false);
	const wings = gull.wings.map((wing) => wing.clone(false));
	const hands = gull.hands.map((hand) => hand.clone(false));
	for (let i = 0; i < wings.length; i++) wings[i].add(hands[i]);
	group.add(tail, ...wings);
	return { group, tail, wings, hands };
}

function addTier(gull: Gull, looks: Look[], lod: Lod) {
	const range = { value: new Vector2(0, 1) };
	// Геометрия и карты общие. У каждой птицы свой диапазон пикселей для перехода.
	const materials = new Map<Material, Material>();
	const meshes = joints(gull).map(([name, joint], i) => {
		const { geometry, material } = looks[i];
		if (Array.isArray(material)) throw new Error(`Ожидался один материал для ${name}`);
		let owned = materials.get(material);
		if (!owned) {
			owned = material.clone();
			owned.onBeforeCompile = material.onBeforeCompile;
			owned.customProgramCacheKey = material.customProgramCacheKey.bind(material);
			bindOpaqueLodVisibility(owned, range);
			materials.set(material, owned);
		}
		const mesh = new Mesh(geometry, owned);
		mesh.name = name;
		mesh.userData.lod = lod;
		mesh.visible = lod === 1;
		joint.add(mesh);
		return mesh;
	});
	return { range, meshes };
}

export function makeGulls(count: number, close: Object3D, distant: Object3D) {
	const template = makeGull(false);
	template.group.updateMatrixWorld(true);
	close.updateMatrixWorld(true);
	distant.updateMatrixWorld(true);
	const middle = joints(template).map(([name, joint]) => {
		const mesh = joint.children.find((child) => child instanceof Mesh);
		if (!(mesh instanceof Mesh)) throw new Error(`В средней чайке отсутствует часть ${name}`);
		return { geometry: mesh.geometry, material: mesh.material };
	});
	const authored = [close, distant].map((model) => joints(template).map(([name, joint]) => {
		const source = faunaPart(model, name);
		// Переносим квантованный меш из мировых координат в локальный базис прежнего сустава.
		const geometry = geometryInLocalSpace(source, joint);
		geometry.computeBoundingSphere();
		return { geometry, material: source.material };
	}));
	return Array.from({ length: count }, (_, i) => {
		const gull = cloneJoints(template);
		const lead = i === 0;
		if (lead) gull.group.name = "Herring gull";
		const tiers = [lead ? addTier(gull, authored[0], 0) : null, addTier(gull, middle, 1), addTier(gull, authored[1], 2)];
		let current: Lod = 1;
		let from: Lod | null = null;
		let elapsed = 0;
		let wasVisible = false;
		gull.group.userData.lod = current;
		return {
			...gull,
			updateLod(camera: Camera, height: number, delta: number, animate: boolean, warm: boolean) {
				if (!(camera instanceof PerspectiveCamera) || !gull.group.visible) {
					wasVisible = false;
					from = null;
					return;
				}
				const blend = animate && wasVisible;
				wasVisible = true;
				if (!blend) from = null;
				if (from !== null) {
					elapsed += delta;
					if (elapsed >= transitionSeconds) from = null;
				}
				if (from === null) {
					// Номинальный размах в CSS-пикселях устойчив к махам и поворотам крыла.
					const distance = gull.group.position.distanceTo(camera.position);
					const pixels = span * height * camera.projectionMatrix.elements[5] / (2 * distance);
					const next = lead && pixels >= (blend && current === 0 ? 88 : 94) ? 0
						: pixels < (blend && current === 2 ? 74 : 64) ? 2 : 1;
					if (next !== current) {
						if (blend) {
							from = current;
							elapsed = 0;
						}
						current = next;
						gull.group.userData.lod = current;
					}
				}
				const progress = from === null ? 1 : MathUtils.smoothstep(elapsed, 0, transitionSeconds);
				tiers.forEach((tier, lod) => {
					if (!tier) return;
					const active = lod === current;
					const outgoing = lod === from;
					// В пробном кадре выводим все буферы ведущей птицы, скрывая неактивные в шейдере.
					const visible = active || outgoing || (warm && lead);
					tier.range.value.set(outgoing ? progress : 0, active ? progress : outgoing ? 1 : 0);
					for (const mesh of tier.meshes) mesh.visible = visible;
				});
			},
		};
	});
}
