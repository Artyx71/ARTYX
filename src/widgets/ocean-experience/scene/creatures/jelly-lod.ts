import {
	type Camera, Color, Group, LineSegments, type Material, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
	type Object3D, PerspectiveCamera,
} from "three";
import { assetPath } from "../../../../shared/asset";
import { makeJelly, pulseJelly } from "./jelly";

export const jellyLodPaths = [
	assetPath("/models/fauna/medusa-lod0.glb"),
	assetPath("/models/fauna/medusa-lod2.glb"),
];

type Lod = 0 | 1 | 2;
type OpticalSetting = "shallow" | "water" | "rift";
type Frame = {
	phase: number;
	camera: Camera;
	height: number;
	delta: number;
	animate: boolean;
	stretch?: number;
	trailingTilt?: number;
};

function translucency(source: Material, opacity: { value: number }, shallow: boolean) {
	const owned = source.clone();
	const program = source.customProgramCacheKey();
	owned.depthWrite = false;
	owned.forceSinglePass = true;
	owned.customProgramCacheKey = () => `${program}:jelly-lod${shallow ? "-shallows" : ""}`;
	owned.onBeforeCompile = (shader, renderer) => {
		source.onBeforeCompile.call(owned, shader, renderer);
		shader.uniforms.jellyOpacity = opacity;
		shader.fragmentShader = "uniform float jellyOpacity;\n" + shader.fragmentShader.replace(
			"#include <opaque_fragment>",
			`${shallow ? `
				float jellyRim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.);
				vec3 skylight = normalize(mat3(viewMatrix) * vec3(-.48, .77, -.41));
				outgoingLight += vec3(.15, .29, .35) * (.24 + .76 * max(0., dot(normal, skylight)))
					* (.26 + jellyRim);
			` : ""}
			diffuseColor.a *= jellyOpacity;
			#include <opaque_fragment>`,
		);
	};
	return owned;
}

function makeTier(source: Object3D, setting: OpticalSetting, lod: Lod) {
	const group = source.clone(true);
	group.userData.lod = lod;
	const bell = group.getObjectByName("mesoglea");
	const strips = group.getObjectByName("trailing_tissues");
	const oral = group.getObjectByName("oral_arms");
	const veil = group.getObjectByName("marginal_tentacles");
	if (!bell || !strips || !(oral instanceof Mesh) || !(veil instanceof Mesh))
		throw new Error("В LOD медузы отсутствуют купол, ротовые лопасти или щупальца");
	const opacity = { value: 1 };
	const materials: Material[] = [];
	group.traverse((part) => {
		if (!(part instanceof Mesh || part instanceof LineSegments)) return;
		if (Array.isArray(part.material)) throw new Error(`У части медузы несколько материалов ${part.name}`);
		part.material = translucency(part.material, opacity,
			lod !== 1 && setting === "shallow" && part.name === "gelatinous_umbrella");
		materials.push(part.material);
		part.renderOrder = part.name === "gelatinous_umbrella" ? 2 : part === oral || part === veil ? 1 : 0;
	});
	if (setting === "rift") {
		if (!(oral.material instanceof MeshStandardMaterial) ||
			!(veil.material instanceof MeshStandardMaterial || veil.material instanceof MeshBasicMaterial))
			throw new Error("У щупалец медузы отсутствуют материалы");
		oral.material.opacity *= .66;
		oral.material.color.multiply(new Color(.53, .77, .82));
		veil.material.color.multiply(new Color(.58, .82, .85));
	}
	return { group, bell, strips, oral, veil, opacity, materials };
}

export function jellyLodFactory(close: Object3D, far: Object3D, setting: OpticalSetting) {
	const legacy = makeJelly(false, setting === "shallow").group;
	return {
		create(hero: boolean) {
			const group = new Group();
			const levels = [hero ? makeTier(close, setting, 0) : null, makeTier(legacy, setting, 1), makeTier(far, setting, 2)];
			for (const level of levels) if (level) group.add(level.group);
			let current: Lod = 1;
			let from: Lod | null = null;
			let elapsed = 0;
			let wasVisible = false;
			group.userData.lod = current;
			for (const level of levels)
				if (level) level.group.visible = level.group.userData.lod === current;

			return {
				group,
				update({ phase, camera, height, delta, animate, stretch = 1, trailingTilt }: Frame) {
					if (!(camera instanceof PerspectiveCamera) || !group.visible) {
						wasVisible = false;
						from = null;
						return;
					}
					const smooth = animate && wasVisible;
					wasVisible = true;
					if (!smooth) from = null;
					else if (from !== null) {
						elapsed += delta;
						if (elapsed >= .22) from = null;
					}
					if (from === null) {
						const distance = group.position.distanceTo(camera.position);
						const pixels = 2 * group.scale.x * height * camera.projectionMatrix.elements[5] / (2 * distance);
						const next = hero && pixels >= (smooth && current === 0 ? 66 : 75) ? 0
							: pixels < (smooth && current === 2 ? 38 : 31) ? 2 : 1;
						if (next !== current) {
							if (smooth) { from = current; elapsed = 0; }
							current = next;
							group.userData.lod = current;
						}
					}
					const progress = from === null ? 1 : MathUtils.smoothstep(elapsed, 0, .22);
					for (const level of levels) {
						if (!level) continue;
						const lod = level.group.userData.lod;
						level.group.visible = lod === current || lod === from;
						if (!level.group.visible) continue;
						level.opacity.value = lod === from ? 1 - progress : progress;
						pulseJelly(level, phase);
						level.strips.scale.y *= stretch;
						if (trailingTilt !== undefined) level.strips.rotation.z = trailingTilt;
					}
				},
				dispose() {
					group.removeFromParent();
					for (const level of levels)
						for (const material of level?.materials ?? []) material.dispose();
				},
			};
		},
		dispose() {
			legacy.traverse((part) => {
				if (!(part instanceof Mesh || part instanceof LineSegments)) return;
				part.geometry.dispose();
				for (const material of Array.isArray(part.material) ? part.material : [part.material]) material.dispose();
			});
		},
	};
}
