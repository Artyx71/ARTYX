import { Bone, Float32BufferAttribute, MathUtils, Skeleton, SkinnedMesh, Uint16BufferAttribute } from "three";
import type { makeWhale } from "./anatomy";

export const whaleSpineStations = [-1.95, -.3, 1.35, 3, 4.65, 6.36, 7.28] as const;
type Whale = ReturnType<typeof makeWhale>;
const rigs = new WeakMap<Whale, { bones: Bone[]; skeleton: Skeleton }>();

// Позвоночник сгибается в сагиттальной плоскости. Голова опирается на неподвижный первый сегмент.
export function bindWhaleSpine(whale: Whale) {
	const original = whale.hull;
	const geometry = original.geometry;
	const position = geometry.getAttribute("position");
	const joints = new Uint16Array(position.count * 4);
	const weights = new Float32Array(position.count * 4);
	for (let vertex = 0; vertex < position.count; vertex++) {
		const x = position.getX(vertex);
		let station = 0;
		while (station < whaleSpineStations.length - 2 && x > whaleSpineStations[station + 1]) station++;
		const blend = MathUtils.clamp((x - whaleSpineStations[station]) / (whaleSpineStations[station + 1] - whaleSpineStations[station]), 0, 1);
		joints[vertex * 4] = station;
		joints[vertex * 4 + 1] = station + 1;
		weights[vertex * 4] = 1 - blend;
		weights[vertex * 4 + 1] = blend;
	}
	geometry.setAttribute("skinIndex", new Uint16BufferAttribute(joints, 4));
	geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
	// Кости и веса создаются один раз при привязке геометрии.
	const bones = whaleSpineStations.map((station, index) => {
		const bone = new Bone();
		bone.name = `humpback_spine_${index}`;
		bone.position.x = index ? station - whaleSpineStations[index - 1] : station;
		return bone;
	});
	for (let i = 1; i < bones.length; i++) bones[i - 1].add(bones[i]);
	const hull = new SkinnedMesh(geometry, original.material);
	hull.name = original.name;
	hull.receiveShadow = original.receiveShadow;
	hull.castShadow = original.castShadow;
	geometry.computeBoundingSphere();
	hull.boundingSphere = geometry.boundingSphere!.clone();
	hull.boundingSphere.radius += 3;
	hull.add(bones[0]);
	original.removeFromParent();
	whale.group.add(hull);
	whale.hull = hull;
	const skeleton = new Skeleton(bones);
	whale.group.updateMatrixWorld(true);
	hull.bind(skeleton);
	// Плавник и хвост прикреплены к тем же сегментам, что деформируют поверхность корпуса.
	bones[2].add(whale.dorsalFin);
	whale.dorsalFin.name = "dorsal_fin";
	whale.dorsalFin.position.set(2.16 - whaleSpineStations[2], 0, 0);
	bones[5].add(whale.flukes);
	whale.flukes.position.set(0, .24, 0);
	whale.flippers.forEach((fin, index) => { fin.name = `pectoral_${index}`; });
	rigs.set(whale, { bones, skeleton });
	// В dev повторный запуск эффекта использует тот же риг, а Three заново создаёт текстуру костей.
	return () => skeleton.dispose();
}

export function poseWhaleSpine(whale: Whale, phase: number, effort = 1, steering = 0) {
	const rig = rigs.get(whale);
	if (!rig) return;
	const strength = MathUtils.clamp(effort, 0, 1);
	const turn = MathUtils.clamp(steering, -1, 1);
	const stroke = phase + .12 * Math.sin(phase + .34);
	// Угол касательной нарастает к хвостовому стеблю, его максимум запаздывает относительно грудного отдела.
	let previousPitch = 0;
	let previousYaw = 0;
	rig.bones.forEach((bone, index) => {
		const u = index / (rig.bones.length - 1);
		const lag = stroke - 1.25 * u;
		const pitch = strength * (.33 * u * Math.sin(lag) - .15 * u * u * Math.cos(lag));
		const yaw = -.11 * turn * u * u;
		bone.rotation.set(0, yaw - previousYaw, pitch - previousPitch, "ZYX");
		previousPitch = pitch;
		previousYaw = yaw;
	});
	// Восстановление формы лопасти задерживается относительно движения стебля.
	whale.flukes.rotation.set(0, 0, -.09 * strength * Math.sin(stroke - 1.85));
	whale.lobes.forEach(lobe => { lobe.morphTargetInfluences![0] = .7 * strength * Math.sin(stroke - 2.3); });
	whale.dorsalFin.rotation.set(0, 0, 0);
	whale.flippers.forEach((fin, index) => {
		const side = index ? 1 : -1;
		fin.rotation.set(
			side * (.11 + .10 * (1 - strength)) + .24 * turn,
			side * (.035 + .045 * strength * Math.cos(stroke - .8)) + .10 * turn,
			.025 * strength * Math.sin(stroke - .6) + side * .15 * turn,
			"YXZ",
		);
	});
	whale.group.updateMatrixWorld(true);
}
