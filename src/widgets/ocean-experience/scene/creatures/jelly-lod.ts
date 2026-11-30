import { Color, Mesh, MeshStandardMaterial, type Material, type Object3D } from "three";
import { assetPath } from "../../../../shared/asset";
import { pulseJelly } from "./jelly";
import { cinematicPreview } from "../assets/cinematic-preview";

export const jellyLodPaths = [assetPath(cinematicPreview ? "/models/asset-redesign/jelly-orals.glb" : "/models/fauna/medusa-lod0.glb")];

type OpticalSetting = "shallow" | "water" | "rift";
type Frame = {
	phase: number;
	stretch?: number;
	trailingTilt?: number;
};

function translucency(source: Material, umbrella: boolean, shallow: boolean) {
	const owned = source.clone();
	owned.depthWrite = false;
	owned.forceSinglePass = true;
	owned.onBeforeCompile = source.onBeforeCompile;
	owned.customProgramCacheKey = source.customProgramCacheKey;
	if (umbrella && (shallow || cinematicPreview)) {
		owned.customProgramCacheKey = () => `${source.customProgramCacheKey()}:jelly-umbrella-${shallow}`;
		owned.onBeforeCompile = (shader, renderer) => {
			source.onBeforeCompile.call(owned, shader, renderer);
			shader.fragmentShader = shader.fragmentShader.replace(
				"#include <opaque_fragment>",
				`
				float jellyRim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.);
				vec3 skylight = normalize(mat3(viewMatrix) * vec3(-.48, .77, -.41));
				${cinematicPreview ? "diffuseColor.a *= .68 + .62 * jellyRim;" : ""}
				outgoingLight += vec3(.15, .29, .35) * (.24 + .76 * max(0., dot(normal, skylight)))
					* (${cinematicPreview ? ".16" : ".26"} + jellyRim) * ${shallow ? "1." : ".23"};
				#include <opaque_fragment>`,
			);
		};
	}
	return owned;
}

function jellyParts(group: Object3D) {
	const bell = group.getObjectByName("mesoglea");
	const strips = group.getObjectByName("trailing_tissues");
	const oral = group.getObjectByName("oral_arms");
	const veil = group.getObjectByName("marginal_tentacles");
	if (!bell || !strips || !(oral instanceof Mesh) || !(veil instanceof Mesh))
		throw new Error("В LOD 0 медузы отсутствуют купол, ротовые лопасти или щупальца");
	return { bell, strips, oral, veil };
}

export function jellyLodFactory(close: Object3D, setting: OpticalSetting) {
	const template = close.clone(true);
	template.userData.lod = 0;
	const { oral, veil } = jellyParts(template);
	const materials: Material[] = [];
	template.traverse((part) => {
		if (!(part instanceof Mesh)) return;
		if (Array.isArray(part.material)) throw new Error(`У части медузы несколько материалов ${part.name}`);
		const umbrella = part.name === "gelatinous_umbrella";
		part.material = translucency(part.material, umbrella, setting === "shallow");
		materials.push(part.material);
		part.renderOrder = umbrella ? 2 : part === oral || part === veil ? 1 : 0;
	});
	if (setting === "rift") {
		if (!(oral.material instanceof MeshStandardMaterial) || !(veil.material instanceof MeshStandardMaterial))
			throw new Error("У щупалец медузы отсутствуют материалы");
		oral.material.opacity *= .66;
		oral.material.color.multiply(new Color(.53, .77, .82));
		veil.material.color.multiply(new Color(.58, .82, .85));
	}
	return {
		create() {
			const group = template.clone(true);
			const jelly = jellyParts(group);
			return {
				group,
				update({ phase, stretch = 1, trailingTilt }: Frame) {
					if (!group.visible) return;
					pulseJelly(jelly, phase);
					jelly.strips.scale.y *= stretch;
					if (trailingTilt !== undefined) jelly.strips.rotation.z = trailingTilt;
				},
			};
		},
		dispose() {
			for (const material of materials) material.dispose();
		},
	};
}
