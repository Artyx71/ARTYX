import type { MeshStandardMaterial } from "three";
import { MathUtils } from "three";

export function dissolutionAt(seconds: number) {
	return MathUtils.smoothstep(seconds, 211, 229.75);
}

// Общий срез для клавиш, опор и корпуса до того, как их перекроет экран.
export const stoneNoise = /* glsl */ `
float dissolveNoise(vec3 p) {
	vec3 cell = floor(p);
	vec3 inside = fract(p);
	inside = inside * inside * (3. - 2. * inside);
	vec4 h = vec4(0., 1., 29., 30.) + dot(cell, vec3(1., 29., 113.));
	vec4 a = fract(sin(h * 12.9898) * 43758.5453);
	vec4 b = fract(sin((h + 113.) * 12.9898) * 43758.5453);
	vec4 v = mix(a, b, inside.z);
	return mix(mix(v.x, v.y, inside.x), mix(v.z, v.w, inside.x), inside.y);
}
`;
export const dissolutionField = /* glsl */ `${stoneNoise}
float dissolveField(vec3 point) {
	vec3 offset = point - vec3(213., -172.29, -326.55);
	bool keyboard = abs(offset.x) < .175 && offset.z > .021 && offset.z < .243
		&& offset.y > -.1076 && offset.y < -.088;
	if (keyboard) offset.y = -.099;
	float outer = length(offset * vec3(1., 1.6, 1.));
	float broken = dissolveNoise(offset * 3.2) * .17 + dissolveNoise(offset * 21.) * .05;
	if (keyboard) broken -= .15 + .12 * smoothstep(.02, .24, offset.z);
	return clamp(.89 - .30 * pow(outer, .65) + broken, .06, .975);
}`;

export function applyDissolution(material: MeshStandardMaterial, progress: { value: number }) {
	material.onBeforeCompile = shader => {
		shader.uniforms.worldDissolve = progress;
		shader.vertexShader = "varying vec3 vDissolvePoint;\n" + shader.vertexShader;
		shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `
			vDissolvePoint = (modelMatrix * vec4(transformed, 1.)).xyz;
			#include <project_vertex>
		`);
		shader.fragmentShader = "varying vec3 vDissolvePoint;\nuniform float worldDissolve;\n" + dissolutionField + "\n" + shader.fragmentShader;
		shader.fragmentShader = shader.fragmentShader.replace("#include <alphatest_fragment>", `
			#include <alphatest_fragment>
			float dissolutionRim = 0.;
			if (worldDissolve > .001) {
				float survival = dissolveField(vDissolvePoint) - worldDissolve;
				if (survival < 0.) discard;
				dissolutionRim = (1. - smoothstep(.001, .037, survival)) * min(1., worldDissolve * 6.);
			}
		`);
		shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
			outgoingLight += vec3(.039, .083, .108) * dissolutionRim;
			#include <opaque_fragment>
		`);
	};
}
