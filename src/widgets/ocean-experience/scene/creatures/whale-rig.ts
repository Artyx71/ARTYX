import { AnimationClip, AnimationMixer, AnimationUtils, Group, MathUtils, MeshStandardMaterial, SkinnedMesh } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { cinematicMaterial, cinematicVolumeUniforms, type CinematicWater } from "../environment/cinematic-water";

export function riggedWhale(asset: GLTF, water: CinematicWater) {
	const group = new Group();
	group.name = "Humpback whale";
	const rig = clone(asset.scene);
	const skin = rig.getObjectByName("Humpback_Skin");
	if (!(skin instanceof SkinnedMesh) || !(skin.material instanceof MeshStandardMaterial))
		throw new Error("В студийной модели горбача отсутствует скелет или материал кожи");
	const material = skin.material.clone();
	material.onBeforeCompile = shader => {
		shader.uniforms.cinematicWater = water;
		Object.assign(shader.uniforms, cinematicVolumeUniforms(water));
		shader.vertexShader = "varying vec3 whaleWorld; varying vec3 restSkin;\n" + shader.vertexShader.replace(
			"#include <project_vertex>",
			"#include <project_vertex>\nrestSkin=position; whaleWorld=(modelMatrix*vec4(transformed,1.)).xyz;",
		);
		const skinShader = shader.fragmentShader
			.replace("#include <map_fragment>", `#include <map_fragment>
				// Карта пигмента отделяет меланизированную спину от светлой горловой ткани.
				float paleSkin=smoothstep(.085,.38,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
				// Следы касания и мелкие обрастания остаются на коже при деформации скелета.
				vec2 point=restSkin.xy*7.;
				float grazing=smoothstep(.07,.14,abs(restSkin.z));
				float local=exp(-dot(point-vec2(-1.26,.17),point-vec2(-1.26,.17))*.91);
				float stroke=point.y-.32-.39*(point.x+1.26)-.053*sin(5.*point.x);
				float lines=abs(fract(stroke*12.)-.5);
				float scar=(1.-smoothstep(.035,.18+fwidth(stroke)*3.,lines))*(1.-smoothstep(.06,.21,abs(stroke)));
				float fleck=fract(sin(dot(floor(point*18.),vec2(33.18,54.29)))*3487.18);
				float spot=length(fract(point*18.)-.5);
				float shell=smoothstep(.885,.945,fleck)*(1.-smoothstep(.13,.41,spot));
				float close=1.-smoothstep(12.,18.,length(vViewPosition));
				diffuseColor.rgb+=vec3(.17,.18,.17)*close*grazing*
					(.44*scar*local+shell*(1.-smoothstep(-6.1,-3.9,point.x)));
			`)
			.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
				// Разный размер блика на спине и складках сохраняет микрорельеф карты.
				roughnessFactor=clamp(roughnessFactor+mix(-.035,.075,paleSkin),.43,.92);
			`)
			.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
				reflectedLight.directSpecular*=mix(1.04,.79,paleSkin);
				reflectedLight.indirectSpecular*=mix(1.,.86,paleSkin);
			`);
		shader.fragmentShader = cinematicMaterial("varying vec3 whaleWorld; varying vec3 restSkin;\n" + skinShader, "whaleWorld", "x");
	};
	material.customProgramCacheKey = () => "humpback-studio-water-skin-v4";
	skin.material = material;
	skin.castShadow = true;
	skin.frustumCulled = false;
	group.add(rig);
	group.userData.lod = 0;
	const mixer = new AnimationMixer(rig);
	function action(name: string, additive = false) {
		const clip = AnimationClip.findByName(asset.animations, `Humpback_${name}`);
		if (!clip) throw new Error(`В студийной модели горбача отсутствует клип ${name}`);
		const playback = mixer.clipAction(additive ? AnimationUtils.makeClipAdditive(clip.clone()) : clip).play();
		playback.paused = true;
		return playback;
	}
	const cruise = action("Cruise");
	const glide = action("Glide");
	const left = action("TurnLeft", true);
	const right = action("TurnRight", true);
	const ascend = action("Ascend", true);
	const descend = action("Descend", true);
	const trim = action("FinAdjustment", true);
	for (const layer of [left, right, ascend, descend]) layer.time = layer.getClip().duration;
	const gain = MathUtils.smoothstep;
	return {
		group,
		pose(phase: number, effort: number, steering: number, rise: number) {
			// Один цикл GLB следует за прежней мировой фазой гребка, со свободным ходом при низком усилии.
			const stride = MathUtils.euclideanModulo(phase / (2 * Math.PI), 1);
			cruise.time = stride * cruise.getClip().duration;
			glide.time = stride * glide.getClip().duration;
			cruise.setEffectiveWeight(effort);
			glide.setEffectiveWeight(1 - effort);
			// Локальные манёвры дополняют мировой наклон корпуса из траектории.
			left.setEffectiveWeight(gain(steering, .08, .84) * .62);
			right.setEffectiveWeight(gain(-steering, .08, .84) * .62);
			ascend.setEffectiveWeight(gain(rise, .08, .68) * .63);
			descend.setEffectiveWeight(gain(-rise, .08, .68) * .63);
			trim.time = MathUtils.euclideanModulo(stride - .14, 1) * trim.getClip().duration;
			trim.setEffectiveWeight(.22 + .26 * (1 - effort) + .15 * Math.abs(steering));
			mixer.update(0);
		},
		dispose() {
			mixer.stopAllAction();
			mixer.uncacheRoot(rig);
			skin.skeleton.dispose();
			material.dispose();
		},
	};
}
