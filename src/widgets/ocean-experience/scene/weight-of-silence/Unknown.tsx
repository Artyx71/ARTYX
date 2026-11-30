import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
	BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh,
	MathUtils, Object3D, ShaderMaterial, UniformsLib, UniformsUtils,
} from "three";
import { expeditionLayout } from "./layout";

type UnknownProps = { elapsed: { readonly current: number }; balanced: boolean };

// Колонии видны на разных дистанциях и проявляются из одного объёма воды.
const remnants = [
	{ position: [127, -217, -226], scale: [11, 5, 5], phase: .37, strength: .82, glow: 2.8, window: [92, 97, 109, 118] },
	{ position: [165, -225, -255], scale: [15, 5, 6], phase: .68, strength: .90, glow: 2.5, window: [100, 114, 125, 136] },
	{ position: [155, -209, -271], scale: [9, 3.8, 4], phase: .91, strength: .47, glow: 1, window: [105, 117, 129, 137] },
] as const;
const guideWindow = [129, 138, 156, 164] as const;

function tissueGeometry(balanced: boolean) {
	const rings = balanced ? 17 : 25;
	const segments = balanced ? 11 : 16;
	const positions = [-.52, -.025, 0];
	const faces: number[] = [];
	for (let ring = 1; ring < rings; ring++) {
		const u = ring / rings;
		const x = u - .5;
		const envelope = Math.pow(Math.sin(Math.PI * u), .68);
		const swell = .69 + .18 * Math.sin(u * 15 + .85) + .13 * Math.sin(u * 29 - .6);
		const rise = .13 * Math.sin(Math.PI * u * 1.21 - .22) - .035 * u;
		const curl = .072 * Math.sin(u * 6.3 + .24) * envelope;
		for (let side = 0; side < segments; side++) {
			const angle = side / segments * Math.PI * 2;
			const flute = 1 + .21 * Math.cos(angle * 3 - u * 6) + .12 * Math.sin(angle * 5 + u * 9);
			const fold = angle + u * 1.5;
			const radius = envelope * swell * flute;
			positions.push(x + .018 * envelope * Math.cos(angle - 7 * u),
				rise + Math.cos(fold) * radius * .28,
				curl + Math.sin(fold) * radius * (.26 + .18 * u));
		}
	}
	const tip = positions.length / 3;
	positions.push(.52, -.06, 0);
	for (let side = 0; side < segments; side++) {
		const next = (side + 1) % segments;
		faces.push(0, 1 + next, 1 + side);
		for (let ring = 0; ring < rings - 2; ring++) {
			const a = 1 + ring * segments + side;
			const b = 1 + ring * segments + next;
			faces.push(a, b, a + segments, b, b + segments, a + segments);
		}
		const end = 1 + (rings - 2) * segments;
		faces.push(tip, end + side, end + next);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setIndex(faces);
	geometry.computeVertexNormals();
	return geometry;
}

const vertexShader = `
attribute vec4 bioluminescence;
uniform float expeditionSecond;
varying vec4 vEmission;
varying vec3 vTissue;
varying vec3 vTissueNormal;
varying vec3 vEye;
#include <common>
#include <fog_pars_vertex>
void main() {
	#include <beginnormal_vertex>
	#include <defaultnormal_vertex>
	vec3 tissue = position;
	float ripple = sin(position.x * 5.7 - expeditionSecond * .31 + bioluminescence.y * 6.28);
	tissue.y += ripple * (.023 + .025 * bioluminescence.z);
	tissue.z += .02 * sin(position.x * 9. - expeditionSecond * .22 + bioluminescence.y * 3.);
	vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(tissue, 1.);
	vTissue = tissue;
	vTissueNormal = normalize(transformedNormal);
	vEye = -mvPosition.xyz;
	vEmission = bioluminescence;
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`;

const fragmentShader = `
varying vec4 vEmission;
varying vec3 vTissue;
varying vec3 vTissueNormal;
varying vec3 vEye;
#include <common>
#include <fog_pars_fragment>
float pocket(float point, float center, float width) {
	float scaled = (point - center) / width;
	return exp(-scaled * scaled);
}
void main() {
	float contour = pow(max(0., dot(normalize(vTissueNormal), normalize(vEye))), .44);
	float seed = vEmission.y;
	float axial = vTissue.x + .22 * vTissue.y + sin(vTissue.z * 14. + seed * 5.) * .021;
	float broad = pocket(axial, -.24 + .12 * seed, .105);
	float tight = pocket(axial, .105 + .11 * seed, .082);
	float tail = pocket(axial, .36 + .023 * seed, .048);
	float folds = .51 + .49 * sin(vTissue.z * 27. + axial * 18. + cos(vTissue.y * 21.) * .9);
	float light = (broad * .76 + tight * .96 + tail * .36) * (.44 + .56 * folds);
	float veil = .53 + .47 * smoothstep(.02, .44, abs(vTissue.x + .064));
	vec3 tissue = vec3(.0039, .019, .027);
	vec3 lumen = mix(vec3(.034, .131, .155), vec3(.054, .186, .207), vEmission.z);
	float density = min(.86, vEmission.x * contour * (.24 + 1.32 * light));
	// При сближении дополнительное свечение плавно возвращается к базовому уровню.
	float glow = 1. + (vEmission.w - 1.) * smoothstep(2500., 11025., dot(vEye, vEye));
	gl_FragColor = vec4(tissue + lumen * light * veil * glow, density);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`;

function windowFade(elapsed: number, window: readonly [number, number, number, number]) {
	return MathUtils.smoothstep(elapsed, window[0], window[1]) * (1 - MathUtils.smoothstep(elapsed, window[2], window[3]));
}

function pulse(elapsed: number, phase: number) {
	const period = 16 + 8 * phase;
	const crest = .5 + .5 * Math.cos((elapsed / period + phase) * Math.PI * 2);
	return .73 + .27 * Math.pow(crest, 5);
}

export function createUnknown(balanced: boolean) {
	const geometry = tissueGeometry(balanced);
	const distant = balanced ? remnants.slice(0, 2) : remnants;
	const capacity = distant.length + 1;
	const emission = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
	geometry.setAttribute("bioluminescence", emission);
	const material = new ShaderMaterial({
		uniforms: { ...UniformsUtils.clone(UniformsLib.fog), expeditionSecond: { value: 0 } },
		vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true,
	});
	const mesh = new InstancedMesh(geometry, material, capacity);
	mesh.name = "Expedition distant optical forms";
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;
	mesh.visible = false;
	mesh.count = 0;
	const instance = new Object3D();

	function update(elapsed: number) {
		let shown = 0;
		if (elapsed < 92 || elapsed >= 164) {
			mesh.visible = false;
			mesh.count = 0;
			return;
		}
		for (const form of distant) {
			const fade = windowFade(elapsed, form.window);
			if (fade < .004) continue;
			const motion = elapsed * .116 + form.phase * 9;
			instance.position.set(form.position[0] + Math.sin(motion) * 2.8,
				form.position[1] + Math.sin(motion * .67 + 1.2) * 1.8,
				form.position[2] + Math.cos(motion * .81) * 3);
			instance.rotation.set(.28 + form.phase * .88, -.39 + form.phase * .61 + .09 * Math.cos(motion),
				-.34 + form.phase * .85);
			instance.scale.fromArray(form.scale);
			instance.updateMatrix();
			mesh.setMatrixAt(shown, instance.matrix);
			emission.setXYZW(shown, fade * form.strength * pulse(elapsed, form.phase), form.phase, 0, form.glow);
			shown++;
		}

		const fade = windowFade(elapsed, guideWindow);
		if (fade >= .004) {
			const course = MathUtils.clamp((elapsed - 129) / 35, 0, 1);
			const bow = Math.sin(Math.PI * course);
			const level = expeditionLayout.surface.level;
			instance.position.set(174 + 31 * course + 1.7 * bow,
				MathUtils.lerp(level - 34, level - 5, Math.pow(course, .70)) + 1.75 * bow,
				-269 - 45 * course - 3.2 * bow);
			instance.rotation.set(-.31 + .28 * bow, -.25 + .41 * course,
				.11 + .16 * Math.sin(elapsed * .17));
			instance.scale.set(21 - 5 * course, 9.2, 8);
			instance.updateMatrix();
			mesh.setMatrixAt(shown, instance.matrix);
			emission.setXYZW(shown, fade * .88 * pulse(elapsed, .23), .23, 1, 1);
			shown++;
		}

		material.uniforms.expeditionSecond.value = elapsed;
		mesh.count = shown;
		mesh.visible = shown > 0;
		if (shown) {
			emission.needsUpdate = true;
			mesh.instanceMatrix.needsUpdate = true;
		}
	}

	function dispose() {
		mesh.dispose();
		material.dispose();
		geometry.dispose();
	}

	return { mesh, update, dispose };
}

export function Unknown({ elapsed, balanced }: UnknownProps) {
	const form = useMemo(() => createUnknown(balanced), [balanced]);
	useEffect(() => form.dispose, [form]);
	useFrame(() => form.update(elapsed.current));
	return <group name="Expedition void forms"><primitive object={form.mesh} /></group>;
}
