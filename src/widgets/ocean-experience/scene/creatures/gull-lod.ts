import { AnimationClip, AnimationMixer, AnimationUtils, Group, MathUtils, Mesh, SkinnedMesh, type Object3D } from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { assetPath } from "../../../../shared/asset";
import { cinematicPreview } from "../assets/cinematic-preview";
import { animateGull } from "./gull-motion";

export const gullLodPaths = (cinematicPreview
	? ["/models/asset-redesign/gull-flight.glb", "/models/asset-redesign/gull-field.glb"]
	: ["/models/fauna/gull-lod0.glb"]).map(assetPath);

function joint(group: Object3D, name: string) {
	const object = group.getObjectByName(name);
	if (!object) throw new Error(`В модели чайки отсутствует шарнир ${name}`);
	return object;
}

function jointedGull(source: Object3D) {
	const group = source.clone(true);
	const wings = [joint(group, "gull_wing_0"), joint(group, "gull_wing_1")];
	const elbows = [joint(wings[0], "gull_elbow_0"), joint(wings[1], "gull_elbow_1")];
	const hands = [joint(elbows[0], "gull_hand_0"), joint(elbows[1], "gull_hand_1")];
	const joints = { wings, elbows, hands, tail: joint(group, "gull_tail") };
	return { group, animate: (time: number, index: number, lift: number, bank: number) =>
		animateGull(joints, time, index, lift, bank), dispose() {} };
}

function riggedGull(asset: GLTF) {
	const rig = clone(asset.scene);
	const group = new Group();
	group.add(rig);
	const skinned = new Set<SkinnedMesh>();
	rig.traverse(node => {
		if (node instanceof SkinnedMesh) {
			node.frustumCulled = false;
			skinned.add(node);
		}
	});
	if (!skinned.size) throw new Error("В студийной чайке отсутствует скиннинг");
	const mixer = new AnimationMixer(rig);
	function layer(suffix: string, additive = false) {
		const clip = AnimationClip.findByName(asset.animations, `Gull_${suffix}`);
		if (!clip) throw new Error(`В студийной чайке отсутствует клип ${suffix}`);
		const action = mixer.clipAction(additive ? AnimationUtils.makeClipAdditive(clip.clone()) : clip).play();
		action.paused = true;
		return action;
	}
	const slow = layer("FlapSlow"), fast = layer("FlapFast"), glide = layer("Glide");
	const left = layer("BankLeft", true), right = layer("BankRight", true), trim = layer("Trim", true);
	return {
		group,
		animate(time: number, index: number, lift: number, bank: number) {
			const arc = MathUtils.euclideanModulo(time * (2.22 + .08 * index) + index * .31, 1);
			const effort = Math.sin(time * (.403 + .047 * index) + 2.21 * index)
				+ .25 * Math.sin(time * .18 - index) - .27 * lift - (index === 1 ? .44 : 0);
			const flap = MathUtils.smoothstep(effort, -.15, .54);
			const burst = MathUtils.smoothstep(effort, .48, .92);
			slow.time = arc * slow.getClip().duration;
			fast.time = arc * fast.getClip().duration;
			glide.time = MathUtils.euclideanModulo(time * .42 + index * .17, 1) * glide.getClip().duration;
			slow.setEffectiveWeight(flap * (1 - burst));
			fast.setEffectiveWeight(flap * burst);
			glide.setEffectiveWeight(1 - flap);
			left.time = left.getClip().duration * .5;
			right.time = right.getClip().duration * .5;
			left.setEffectiveWeight(MathUtils.smoothstep(bank, .035, .55) * .67);
			right.setEffectiveWeight(MathUtils.smoothstep(-bank, .035, .55) * .67);
			trim.time = MathUtils.euclideanModulo(time * .72 + index * .31, 1) * trim.getClip().duration;
			trim.setEffectiveWeight(.24 + .26 * (1 - flap));
			mixer.update(0);
		},
		dispose() {
			mixer.stopAllAction();
			mixer.uncacheRoot(rig);
			for (const mesh of skinned) mesh.skeleton.dispose();
		},
	};
}

export function makeGulls(count: number, close: GLTF, field?: GLTF) {
	return Array.from({ length: count }, (_, i) => {
		const background = cinematicPreview && i > 0 && field;
		const bird = cinematicPreview ? riggedGull(background || close) : jointedGull(close.scene);
		bird.group.name = i === 0 ? "Herring gull" : "Distant gull";
		if (cinematicPreview) bird.group.scale.setScalar(.74);
		const lod = background ? 1 : 0;
		bird.group.userData.lod = lod;
		bird.group.traverse(part => { if (part instanceof Mesh) part.userData.lod = lod; });
		return bird;
	});
}
