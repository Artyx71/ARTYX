import { useEffect, useMemo } from "react";
import { CanvasTexture, DoubleSide, MeshStandardMaterial, ShaderMaterial, SRGBColorSpace } from "three";
import { applyDissolution } from "./dissolve-field";
import { expeditionLayout } from "./layout";

const deskShadows = /* glsl */ `
	if (abs(vDissolvePoint.y + 172.398) < .003) {
		vec2 p = vDissolvePoint.xz - vec2(213., -326.4);
		vec2 book = abs(p - vec2(.357, -.168)) - vec2(.082, .111);
		vec2 paper = abs(p - vec2(-.318, .105)) - vec2(.139, .104);
		vec2 laptop = abs(p - vec2(.004, -.026)) - vec2(.174, .119);
		vec2 pen = p - vec2(-.296, .264);
		pen.y -= .12 * clamp(pen.x, -.079, .079);
		pen.x = max(0., abs(pen.x) - .079);
		float shadow = .66 * (1. - smoothstep(-.007, .023, max(book.x, book.y)));
		shadow += .56 * (1. - smoothstep(-.003, .011, max(paper.x, paper.y)));
		shadow += .70 * (1. - smoothstep(-.006, .018, max(laptop.x, laptop.y)))
			* (1. - smoothstep(.49, .72, worldDissolve));
		shadow += .78 * (1. - smoothstep(.001, .008, length(pen)));
		shadow += .80 * (1. - smoothstep(.021, .049, length(p - vec2(.355, .162))));
		shadow += .32 * (1. - smoothstep(.01, .064, length((p - vec2(.402, .18)) * vec2(.62, 1.))));
		outgoingLight *= 1. - min(.88, shadow) * (1. - smoothstep(.64, .83, worldDissolve));
	}
`;

const pageEdges = /* glsl */ `
	vec3 paper = vDissolvePoint - vec3(213., -172.398, -326.4);
	float level = fract(paper.y / .026);
	float grain = paper.y * 2500. + .45 * sin(84. * paper.x + 37. * paper.z);
	float leaf = .5 + .5 * sin(grain + 1.3 * sin(grain * .39));
	outgoingLight *= .89 + .11 * (leaf - .5) * (1. - smoothstep(1., 3., fwidth(grain)));
	if (paper.x > .2) {
		outgoingLight *= .68 + .32 * smoothstep(.05, .26, min(level, 1. - level));
		float ribbon = abs(paper.x - .388 + .05 * paper.y);
		if (paper.y < .026 && paper.z > -.065) {
			outgoingLight *= mix(vec3(.44, .08, .045), vec3(1.), smoothstep(.003, .004, ribbon));
		}
	}
`;

export function shadeDesk(material: MeshStandardMaterial) {
	const code = material.name === "wooden_table_02" ? deskShadows :
		material.name === "Торцы бумажных страниц" ? pageEdges : null;
	if (!code) return;
	const previous = material.onBeforeCompile;
	material.customProgramCacheKey = () => material.name;
	material.onBeforeCompile = (shader, renderer) => {
		previous.call(material, shader, renderer);
		shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", code + "\n#include <opaque_fragment>");
	};
}

// Лист из полевого блокнота выступает из-под разворота с исходными формулами.
function fieldSketch(anisotropy: number) {
	const canvas = document.createElement("canvas");
	canvas.width = 512;
	canvas.height = 384;
	const pen = canvas.getContext("2d")!;
	pen.fillStyle = "#decba6";
	pen.fillRect(0, 0, 512, 384);
	pen.strokeStyle = "#7a77652b";
	for (let x = 14; x < 512; x += 22) {
		pen.stroke(new Path2D(`M${x} 0v384 M0 ${x}h512`));
	}
	pen.lineJoin = pen.lineCap = "round";
	pen.strokeStyle = "#383730";
	pen.lineWidth = 5;
	const figure = new Path2D(`M264 320l30 -94 19 -38 12 -77 Q327 92 377 84
		L365 78 Q333 78 342 46 Q348 23 369 32 Q387 38 383 66 L392 83
		Q427 79 430 109 L440 188 461 322 M325 125l-8 66 -31 17 -9 16
		M410 112l5 37 -17 23 -39 20 -8 19 10 -3 13 -15
		M312 220q5 -54 45 -21 M368 215q34 -57 45 4l9 80 13 14 -35 2 -12 -80
		M322 219l-24 76 -19 13 33 1 36 -85 26 15 13 -17 M252 323l200 -2`);
	pen.stroke(figure);
	pen.save();
	pen.clip(figure);
	pen.lineWidth = 2;
	for (let x = 210; x < 620; x += 7) pen.stroke(new Path2D(`M${x} 24l-144 310`));
	pen.restore();
	pen.lineWidth = 4;
	pen.stroke(new Path2D("M26 50q19 -7 45 0t45 0t45 0t45 0 M34 104l30 36 15 81 28 54 12 41 M213 104l-32 58 -11 71 29 55 35 13"));
	pen.strokeStyle = "#954631";
	pen.setLineDash([9, 8]);
	pen.stroke(new Path2D("M112 40Q195 109 118 160T166 282L226 304"));
	pen.setLineDash([]);
	for (const [x, y] of [[112, 40], [118, 160], [166, 282]]) {
		pen.beginPath();
		pen.arc(x, y, 9, 0, Math.PI * 2);
		pen.stroke();
	}
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.anisotropy = anisotropy;
	return texture;
}

const vaporVertex = /* glsl */ `
	varying vec2 air;
	void main() {
		air = uv;
		vec4 center = modelViewMatrix * vec4(0., 0., 0., 1.);
		center.x += position.x;
		center.xyz += modelViewMatrix[1].xyz * (position.y + .09);
		gl_Position = projectionMatrix * center;
	}
`;

const vaporFragment = /* glsl */ `
	varying vec2 air;
	uniform float seconds;
	uniform float progress;
	void main() {
		float h = air.y;
		float phase = h * 9. - seconds * 1.65;
		float center = .5 + h * (.11 + .16 * sin(phase + sin(seconds * .51)));
		float w = .032 + .092 * h;
		float plume = (air.x - center + .06 * sin(phase * 1.41)) / w;
		float curl = (air.x - center - .094 * cos(phase + h * 8.)) / (w * 1.45);
		float alpha = .19 * exp(-plume * plume) + .1 * exp(-curl * curl);
		alpha *= smoothstep(.01, .15, h) * (1. - smoothstep(.21, 1., h));
		alpha *= (1. - smoothstep(.52, .69, progress)) * (.82 + .18 * cos(phase));
		gl_FragColor = vec4(.93, .86, .73, alpha);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

type Props = {
	clock: { readonly value: number };
	progress: { value: number };
	reducedMotion: boolean;
	anisotropy: number;
};

export function DeskDetails({ clock, progress, reducedMotion, anisotropy }: Props) {
	const { page, coffee, vapor, sketch } = useMemo(() => {
		const sketch = fieldSketch(anisotropy);
		const page = new MeshStandardMaterial({
			map: sketch, color: "#b1a999", roughness: .93, side: DoubleSide,
		});
		const coffee = new MeshStandardMaterial({ color: "#321709", roughness: .18 });
		const seconds = reducedMotion ? { value: 0 } : clock;
		const vapor = new ShaderMaterial({
			uniforms: { progress, seconds }, vertexShader: vaporVertex, fragmentShader: vaporFragment,
			transparent: true, depthWrite: false,
		});
		applyDissolution(coffee, progress);
		applyDissolution(page, progress);
		const dissolve = page.onBeforeCompile;
		page.customProgramCacheKey = () => "field-sketch";
		page.onBeforeCompile = (shader, renderer) => {
			dissolve.call(page, shader, renderer);
			shader.uniforms.pageTime = seconds;
			shader.vertexShader = "uniform float pageTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
				#include <begin_vertex>
				float corner = smoothstep(1.38, 2., uv.x + uv.y);
				transformed.z += corner * corner * (.007 + .003 * sin(pageTime * 1.4) + .001 * sin(pageTime * 2.64));
			`);
		};
		return { page, coffee, vapor, sketch };
	}, [anisotropy, clock, progress, reducedMotion]);
	useEffect(() => () => {
		page.dispose();
		coffee.dispose();
		vapor.dispose();
		sketch.dispose();
	}, [page, coffee, vapor, sketch]);

	return <group position={expeditionLayout.workspace.origin}>
		<mesh position={[-.304, .7509, -.06]} rotation={[-Math.PI / 2, 0, -.085]} material={page}>
			<planeGeometry args={[.188, .141, 16, 12]} />
		</mesh>
		<mesh position={[.35, .8205, .16]} rotation={[-Math.PI / 2, 0, 0]} material={coffee}>
			<circleGeometry args={[.03, 40]} />
		</mesh>
		{!reducedMotion && <mesh position={[.35, .821, .16]} material={vapor}>
			<planeGeometry args={[.111, .18]} />
		</mesh>}
	</group>;
}
