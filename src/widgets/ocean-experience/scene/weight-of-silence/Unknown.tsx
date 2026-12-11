import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
	AdditiveBlending, PlaneGeometry, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh,
	MathUtils, Object3D, ShaderMaterial, UniformsLib, UniformsUtils,
} from "three";
import { followGuide } from "./passages";

type UnknownProps = { clock:{readonly value:number}; reducedMotion:boolean; elapsed: { readonly current: number }; balanced: boolean };

// Колонии видны на разных дистанциях и проявляются из одного объёма воды.
const remnants = [
	{ position: [127, -217, -226], scale: [23, 8, 8], phase: .37, strength: .82, glow: 2.8, window: [83, 91, 114, 122] },
	{ position: [165, -225, -255], scale: [26, 10, 9], phase: .68, strength: .90, glow: 2.5, window: [100, 114, 125, 136] },
	{ position: [155, -209, -271], scale: [9, 3.8, 4], phase: .91, strength: .47, glow: 1, window: [105, 117, 129, 137] },
] as const;
const guideWindow = [129, 138, 164, 166] as const;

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
	float rim = pow(1. - contour, 1.8);
	float line = .5 + .5*sin(axial*107. + sin(vTissue.z*28.) + seed*14.);
	float ridge = pow(line, 9.)*smoothstep(.07,.33,light);
	vec3 teal = mix(vec3(.022,.52,.70),vec3(.05,.94,.76),vEmission.z);
	float vessel = abs(vTissue.y + .034*sin(16.*axial+seed*3.) + .18*vTissue.z);
	float nerve = exp(-48.*vessel)*(.35+.65*pow(.5+.5*cos(axial*86.),5.));
	vec3 heart = vec3(.34,.87,.79)*nerve*vEmission.z;
	vec3 color = tissue + heart + teal*(light*.74 + rim*.65 + ridge*.86)*veil*glow;
	gl_FragColor = vec4(color, min(.96,density*2.35 + (rim*.74+nerve*vEmission.z)*vEmission.x));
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
	// Мягкое рассеяние рядом с каждым источником на его глубине.
	const haloGeometry = new PlaneGeometry(1,1);
	haloGeometry.setAttribute("bioluminescence", emission);
	const haloMaterial = new ShaderMaterial({
		blending:AdditiveBlending, depthWrite:false, transparent:true,
		vertexShader:`
			attribute vec4 bioluminescence;
			varying vec4 light;
			varying vec2 coord;
			void main(){
				light=bioluminescence;
				coord=position.xy*2.;
				vec4 center=modelViewMatrix*instanceMatrix[3];
				center.xy+=coord*length(instanceMatrix[0].xyz)*vec2(1.25,.78);
				gl_Position=projectionMatrix*center;
			}
		`,
		fragmentShader:`
			varying vec4 light;
			varying vec2 coord;
			void main(){
				float spread=dot(coord,coord);
				float falloff=exp(-spread*6.)+.4*exp(-spread*28.);
				gl_FragColor=vec4(mix(vec3(.015,.32,.50),vec3(.015,.55,.49),light.z), falloff*light.x*.44);
			}`
	});
	const halo=new InstancedMesh(haloGeometry, haloMaterial, capacity);
	halo.instanceMatrix=mesh.instanceMatrix;
	halo.frustumCulled=false;
	halo.visible=false;
	halo.renderOrder=-2;
	// Тонкие шлейфы идут следом за тем же объёмом.
	const threads=new BufferGeometry();
	const strands:number[]=[], indices:number[]=[];
	for(let i=0;i<11;i++){
		const start=strands.length/3;
		for(let k=0;k<=42;k++){
			for(let side=0;side<2;side++) strands.push(k/42,i,side-.5);
			const a=start+2*k;
			if(k>0)indices.push(a-2,a-1,a,a,a-1,a+1);
		}
	}
	threads.setAttribute("position",new Float32BufferAttribute(strands,3));
	threads.setAttribute("bioluminescence", emission);
	threads.setIndex(indices);
	const strandMaterial=new ShaderMaterial({
		blending:AdditiveBlending, depthWrite:false, transparent:true, side:2,
		uniforms:{tick:material.uniforms.expeditionSecond},
		vertexShader:`
			attribute vec4 bioluminescence;
			uniform float tick;
			varying vec4 light;
			void main(){
				float id=position.y;
				float u=position.x;
				float seed=id*2.339;
				float t=u*(.44+.35*fract(seed));
				float sway=t*6.8+tick*.38+bioluminescence.y*6.;
				vec3 q=vec3(-.21-t, .11*sin(seed)+.18*sin(sway+id*.14)*u-.13*u, .12*cos(seed)+.18*u*cos(sway));
				q.y+=position.z*.009*(1.-u*.73);
				q.y+=.04*sin(8.*u+seed+tick*.55);
				float spark=pow(.5+.5*cos(u*63.+id*13.-tick*.87),9.);
				light=vec4(.15,.83,.94,bioluminescence.x*(.18+spark*.8)*(1.-u)*smoothstep(0.,.17,u));
				gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(q,1.);
			}
		`,
		fragmentShader:`varying vec4 light;void main(){gl_FragColor=light;}`
	});
	const trail=new InstancedMesh(threads,strandMaterial,capacity);
	trail.instanceMatrix=mesh.instanceMatrix;
	trail.frustumCulled=false;
	trail.visible=false;

	function update(elapsed: number, drift: number, x: number, y: number) {
		let shown = 0;
		if (elapsed < 83 || elapsed >= 166) {
			mesh.visible = halo.visible = trail.visible = false;
			mesh.count = 0;
			return;
		}
		for (const form of distant) {
			const fade = windowFade(elapsed, form.window);
			if (fade < .004) continue;
			const approach = Math.abs((175 + (elapsed-118)*8.86 - form.position[0])*.57 + (-275 + (elapsed-118)*6.15 - form.position[2])*.82);
			const veer = MathUtils.smoothstep(elapsed, 101, 109) * (1 - MathUtils.smoothstep(elapsed, 117, 129))
				* (1.34 - .73 * MathUtils.smoothstep(approach, 22, 107));
			const motion = elapsed * .116 + form.phase * 9;
			instance.position.set(form.position[0] - 8 * veer + Math.sin(motion) * 2.8,
				form.position[1] - 7 * veer + Math.sin(motion * .67 + 1.2) * 1.8,
				form.position[2] + Math.cos(motion * .81) * 3);
			instance.rotation.set(.28 + form.phase * .88, -.39 + form.phase * .61 + .09 * Math.cos(motion),
				-.34 + .71 * veer + form.phase * .85);
			instance.scale.fromArray(form.scale);
			instance.updateMatrix();
			mesh.setMatrixAt(shown, instance.matrix);
			emission.setXYZW(shown, fade * form.strength * pulse(elapsed + drift, form.phase), form.phase, 0, form.glow);
			shown++;
		}

		const fade = windowFade(elapsed, guideWindow);
		if (fade >= .004) {
			const near = MathUtils.smoothstep(elapsed, 136, 146) * (1 - MathUtils.smoothstep(elapsed, 154, 162));
			const breath = Math.sin(drift * 1.16);
			followGuide(elapsed, instance.position);
			instance.position.x += near * (x * .91 + .19 * breath);
			instance.position.y += near * (y * .54 + .23 * Math.cos(drift * .74));
			instance.rotation.set(.16 * breath, .69 - near * (1.21 - x*.18),
				.19 + .51 * MathUtils.smoothstep(elapsed, 148, 166) + .09 * breath);
			instance.scale.set(5.1, 2.92 + breath * .14, 3.2);
			instance.updateMatrix();
			mesh.setMatrixAt(shown, instance.matrix);
			emission.setXYZW(shown, fade * (1.05 + .14 * breath) * pulse(elapsed + drift, .23), .23, 1, 1.5);
			shown++;
		}

		material.uniforms.expeditionSecond.value = elapsed + drift;
		halo.count=trail.count=mesh.count = shown;
		halo.visible=trail.visible=mesh.visible = shown > 0;
		if (shown) {
			emission.needsUpdate = true;
			mesh.instanceMatrix.needsUpdate = true;
		}
	}

	function dispose() {
		halo.dispose();haloMaterial.dispose();haloGeometry.dispose();
		trail.dispose();strandMaterial.dispose();threads.dispose();
		mesh.dispose();
		material.dispose();
		geometry.dispose();
	}

	return { mesh, trail, halo, update, dispose };
}

export function Unknown({ elapsed, balanced, clock, reducedMotion }: UnknownProps) {
	const form = useMemo(() => createUnknown(balanced), [balanced]);
	useEffect(() => form.dispose, [form]);
	const interest = useMemo(() => ({x:0, y:0}), []);
	useFrame(({pointer},delta) => {
		interest.x = MathUtils.damp(interest.x, reducedMotion ? 0 : pointer.x, 3, Math.min(delta,.1));
		interest.y = MathUtils.damp(interest.y, reducedMotion ? 0 : pointer.y, 3, Math.min(delta,.1));
		form.update(elapsed.current, reducedMotion ? 0 : clock.value, interest.x, interest.y);
	});
	return <group name="Expedition void forms"><primitive object={form.halo}/><primitive object={form.trail}/><primitive object={form.mesh} /></group>;
}
