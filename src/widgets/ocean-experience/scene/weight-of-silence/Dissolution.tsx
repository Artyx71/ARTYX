import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from "three";
import { dissolutionAt, dissolutionField } from "./dissolve-field";
import { expeditionLayout } from "./layout";

type Props = { elapsed: { readonly current: number }; balanced: boolean; reducedMotion: boolean };

function makeParticles(count: number) {
	let state = 0x2a824b5d;
	const random = () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 4294967296;
	};
	const positions = new Float32Array(count * 3);
	const drift = new Float32Array(count * 3);
	for (let index = 0; index < count; index++) {
		const i = index * 3;
		const radius = .22 + 2.3 * random() ** 2;
		const angle = random() * Math.PI * 2;
		positions[i] = Math.cos(angle) * radius;
		positions[i + 1] = -.56 + random() * 1.13;
		positions[i + 2] = Math.sin(angle) * radius;
		// Часть прежнего бюджета привязана к плоскости клавиш и кромке столешницы.
		if (index % 3 === 0) {
			positions[i] = (random() - .5) * .34;
			positions[i + 1] = -.092;
			positions[i + 2] = .025 + random() * .21;
		} else if (index % 3 === 1) {
			positions[i] = random() - .5;
			positions[i + 1] = -.108;
			positions[i + 2] = .45 + random() * .05;
		}
		drift[i] = Math.cos(angle) * (.2 + random() * .8);
		drift[i + 1] = .25 + random() * .6;
		drift[i + 2] = Math.sin(angle) * (.2 + random() * .7);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setAttribute("drift", new Float32BufferAttribute(drift, 3));
	const material = new ShaderMaterial({
		transparent: true, depthWrite: false,
		uniforms: { threshold: { value: 0 } },
		vertexShader: dissolutionField + /* glsl */ `
			uniform float threshold;
			attribute vec3 drift;
			varying float vGlow;
			void main() {
				vec3 world = (modelMatrix * vec4(position, 1.)).xyz;
				float stepSinceEdge = threshold - dissolveField(world);
				float life = smoothstep(-.037, .017, stepSinceEdge) * (1. - smoothstep(.055, .123, stepSinceEdge));
				float end = 1. - smoothstep(.83, .99, threshold);
				float travel = mix(1.2, 5., smoothstep(.42, 1.3, length(position)));
				vec4 view = viewMatrix * vec4(world + drift * max(0., stepSinceEdge) * travel, 1.);
				vGlow = life * end * (.4 + .6 * drift.y);
				gl_PointSize = clamp((1.1 + drift.y * 1.5) / max(.8, -view.z), 1., 3.3) * min(1., life * 3.);
				gl_Position = projectionMatrix * view;
			}`,
		fragmentShader: /* glsl */ `
			varying float vGlow;
			void main() {
				float light = (1. - smoothstep(.07, .5, length(gl_PointCoord - .5))) * vGlow;
				if (light < .015) discard;
				gl_FragColor = vec4(.32, .53, .58, light * .56);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}`,
	});
	const dust = new Points(geometry, material);
	dust.name = "Workspace dissolution particles";
	dust.visible = false;
	dust.position.fromArray(expeditionLayout.workspace.screen);
	dust.frustumCulled = false;
	return dust;
}

export function Dissolution({ elapsed, balanced, reducedMotion }: Props) {
	const dust = useMemo(() => makeParticles(balanced ? 240 : 570), [balanced]);
	useEffect(() => () => { dust.geometry.dispose(); dust.material.dispose(); }, [dust]);
	useFrame(() => {
		const threshold = dissolutionAt(elapsed.current);
		dust.material.uniforms.threshold.value = threshold;
		dust.visible = !reducedMotion && threshold > .01 && threshold < .99;
	});
	return <primitive object={dust} />;
}
