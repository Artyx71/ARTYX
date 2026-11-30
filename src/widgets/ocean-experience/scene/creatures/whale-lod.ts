import { type Material, Matrix4, Mesh, MeshStandardMaterial, type Object3D, SkinnedMesh } from "three";
import { geometryInLocalSpace } from "../assets/fauna-loader";
import { type makeWhale, setWhaleFlukeMorph, whaleSkin } from "./anatomy";
import { bindWhaleSpine } from "./whale-motion";
import { cinematicMaterial, cinematicVolumeUniforms, type CinematicWater } from "../environment/cinematic-water";

function cinematicSkin(clock: { value: number }, authored: MeshStandardMaterial, water: CinematicWater) {
	const material = whaleSkin(clock, authored, true);
	const skin = material.onBeforeCompile;
	material.onBeforeCompile = function (shader, renderer) {
		skin.call(this, shader, renderer);
		shader.uniforms.cinematicWater = water;
		Object.assign(shader.uniforms, cinematicVolumeUniforms(water));
		shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
			if(cinematicWater.x>0.) {
				// Широкая доля света, рассеянного в коже, проявляет челюсть и надглазничный валик.
				vec3 incoming=normalize(mat3(viewMatrix)*vec3(-.48,.80,.36));
				float diffuseEdge=smoothstep(-.32,.59,dot(normal,incoming));
				float distanceToJaw=skinPoint.x+3.2;
				float face=exp(-.49*distanceToJaw*distanceToJaw);
				float skyVisibility=.32+.68*cinemaSunVisibility(oceanPoint);
				outgoingLight+=diffuseColor.rgb*vec3(.36,.39,.42)*face*diffuseEdge*skyVisibility*cinematicWater.x;
			}
			#include <opaque_fragment>
		`);
		shader.fragmentShader = cinematicMaterial(shader.fragmentShader, "oceanPoint", "x");
	};
	material.customProgramCacheKey = () => "whale-skin-cinematic-v2";
	return material;
}

export function bindWhaleLod0(
	whale: ReturnType<typeof makeWhale>, model: Object3D, clock: { value: number }, water: CinematicWater,
) {
	whale.group.updateMatrixWorld(true);
	model.updateMatrixWorld(true);
	const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
	const replaced = new Set<Material>();
	const targets: [string, Mesh][] = [
		["humpback_body", whale.hull],
		["dorsal_fin", whale.dorsalFin],
		["pectoral_0_mesh", whale.flippers[0].children[0] as Mesh],
		["pectoral_1_mesh", whale.flippers[1].children[0] as Mesh],
		["fluke_blade_0", whale.lobes[0]],
		["fluke_blade_1", whale.lobes[1]],
		["head_details", whale.headDetails],
	];
	for (const [name, target] of targets) {
		const source = model.getObjectByName(name);
		if (!(source instanceof Mesh) || !(source.material instanceof MeshStandardMaterial))
			throw new Error(`В LOD 0 горбача отсутствует часть ${name}`);
		target.geometry.dispose();
		for (const material of Array.isArray(target.material) ? target.material : [target.material]) replaced.add(material);
		const geometry = geometryInLocalSpace(source, target);
		if (source instanceof SkinnedMesh) {
			// Квантизация skinned GLB хранит восстановление метров в inverse bind matrices.
			const rest = new Matrix4().copy(source.bindMatrixInverse)
				.multiply(source.skeleton.bones[0].matrixWorld)
				.multiply(source.skeleton.boneInverses[0])
				.multiply(source.bindMatrix);
			const local = new Matrix4().copy(target.matrixWorld).invert().multiply(source.matrixWorld);
			geometry.applyMatrix4(local.clone().multiply(rest).multiply(local.invert()));
		}
		if (whale.lobes.includes(target)) setWhaleFlukeMorph(geometry);
		geometry.computeBoundingSphere();
		const material = materials.get(source.material) ?? cinematicSkin(clock, source.material, water);
		materials.set(source.material, material);
		target.geometry = geometry;
		target.material = material;
		target.updateMorphTargets();
	}
	for (const material of replaced) material.dispose();
	for (const crease of whale.mouthCreases) crease.visible = false;
	const disposeSpine = bindWhaleSpine(whale);
	whale.group.userData.lod = 0;
	return {
		dispose() {
			disposeSpine();
			for (const [, target] of targets)
				target.geometry.dispose();
			for (const crease of whale.mouthCreases) {
				crease.geometry.dispose();
				for (const material of Array.isArray(crease.material) ? crease.material : [crease.material]) material.dispose();
			}
			for (const material of materials.values()) material.dispose();
		},
	};
}
