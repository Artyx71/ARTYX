import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { InstancedMesh, MathUtils, Object3D, ShaderMaterial } from "three";

import { Plume } from "./Plume";

type Props = {
	position: number;
	bridge: boolean;
	warming: boolean;
	time: { readonly value: number };
	reducedMotion: boolean;
};

// Осколки и капли делят один буфер. Время синхронизировано с водой и останавливается вместе с ней.
export function Fracture({ position, bridge, warming, time, reducedMotion }: Props) {
	const debris = useRef<InstancedMesh>(null);
	const bubbles = useRef<ShaderMaterial>(null);
	const plume = useRef(-1);
	const previous = useRef(-1);
	const start = useRef<number | null>(null);
	const transform = useMemo(() => new Object3D(), []);
	const seeds = useMemo(() => {
		let state = 391;
		return Float32Array.from({ length: 240 }, () => (state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296);
	}, []);
	const ice = position < 1.15;
	const rock = !bridge && position > 8.53 && position < 10.1;
	useFrame(({ size, viewport }) => {
		const mesh = debris.current;
		if (!mesh || !bubbles.current) return;
		const now = time.value;
		const u = bubbles.current.uniforms;
		u.tick.value = reducedMotion ? 0 : now;
		u.scale.value = viewport.dpr * size.height;
		u.gain.value = MathUtils.smoothstep(position, .73, 1.06) * (1 - MathUtils.smoothstep(position, 2.04, 2.62));
		if (!ice || warming) start.current = null;
		else start.current ??= now;
		const t = (now - (start.current ?? now)) % 41 - 4.3;
		// В каньоне положение при ударе воспроизводится в обе стороны прокрутки.
		const slide = (position - 8.69) * 7.7;
		plume.current = ice ? t - .89 : rock ? slide - 1.94 : -1;
		if (!warming && !reducedMotion && previous.current < 0 && plume.current >= 0 && plume.current < .48) {
			window.dispatchEvent(new Event(ice ? "artyx:calving" : "artyx:rockfall"));
		}
		previous.current = plume.current;
		mesh.visible = !reducedMotion && ((ice && (warming || (t > 0 && t < 3.6))) || rock);
		if (!mesh.visible) return;
		mesh.count = 0;
		const material = mesh.material as ShaderMaterial;
		material.uniforms.cold.value = ice ? 1 : 0;
		for (let i = 0; i < (ice ? 80 : 24); i++) {
			const a = seeds[3*i], b = seeds[3*i+1], c = seeds[3*i+2];
			let radius, age;
			if (rock) {
				age = i < 9 ? slide - b * .27 : (now + b * 1.8 + (i % 3) * 4) % 12;
				if (age < 0 || age > 6) continue;
				// После отрыва сопротивление воды ограничивает скорость падения.
				const fall = age - .54 * (1 - Math.exp(-age/.54));
				transform.position.set(40.9 + c + .7 * age + .38 * Math.sin(age+a*7),
					-112.4 - (2.7 + a * 2.4) * fall, -1.7 + b * 3 - age * .43);
				radius = (.021 + .146 * a ** 4) * MathUtils.smoothstep(age, 0, .35) * (1 - MathUtils.smoothstep(age, 4, 6));
				if (i < 9) {
					const bounce = Math.max(0,age-1.83);
					transform.position.set(41.2+.65*a+.89*age, -112.7 - 1.56*Math.min(age,1.83)**2
						+ 1.22*bounce - 1.45*bounce*bounce, -2.54+b-.52*age);
					radius *= i===0 ? 6.2 : 2.45;
				}
			} else if (i < 30) {
				age = t - b * .32;
				if (age <= 0) continue;
				transform.position.set(5.4 + (a - .5) * (1.71 + age), 3.8 + c*1.1 - 4.9*age*age,
					-15.67 + age * (2.15 + b));
				radius = (.036 + .35 * b ** 4) * MathUtils.smoothstep(age, 0, .25) * (1 - MathUtils.smoothstep(age, 1, 1.35));
			} else {
				age = t - .87 - .48*c;
				if (age <= 0) continue;
				transform.position.set(5.4 + (a-.5)*(1.75+age*4.3), -.15 + (2.8+3*b)*age - 4.9*age*age,
					-13.6 + age*(.8+2*c));
				radius = (.022 + .064*a) * (1 - MathUtils.smoothstep(age, .4, 1.2));
			}
			if (radius <= 0) continue;
			transform.rotation.set(a*6 + age, b*6 - age*1.7, c*6);
			transform.scale.set(radius, radius*(.75+c), radius*(.4+b*.5));
			transform.updateMatrix();
			mesh.setMatrixAt(mesh.count++, transform.matrix);
		}
		mesh.instanceMatrix.needsUpdate = true;
	});
	return <>
		<instancedMesh ref={debris} name="Fracture" args={[undefined, undefined, 80]} frustumCulled={false}>
			<icosahedronGeometry args={[1, 0]}/>
			<shaderMaterial uniforms={{ cold: { value: 1 } }} vertexShader={`
				varying float light;
				varying vec3 local;
				void main(){
					light=.48+.45*dot(normalize(mat3(instanceMatrix)*normal),normalize(vec3(-.6,.9,.42)));
					local=position;
					vec3 chip=position*vec3(.76,.64,1.23);
					chip.x+=.34*position.y+.09*sign(position.z);
					gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(chip,1.);
				}`} fragmentShader={`
				varying float light;
				varying vec3 local;
				uniform float cold;
				void main(){
					vec3 shale=vec3(.029,.069,.083)+vec3(.11,.138,.152)*light;
					float grain=.018*sin(local.x*43.+local.z*5.+sin(local.y*23.));
					vec3 frost=vec3(.21,.32,.38)+vec3(.41,.37,.354)*light+grain;
					gl_FragColor=vec4(mix(shale,frost,cold),1.);
				}`}/>
		</instancedMesh>
		<Plume ice={ice} age={plume} reduced={reducedMotion || !(ice || rock)}/>
		<points visible={position > .73 && position < 2.62} frustumCulled={false} name="Ice bubbles">
			<bufferGeometry><bufferAttribute attach="attributes-position" args={[seeds, 3]}/></bufferGeometry>
			<shaderMaterial ref={bubbles} transparent depthWrite={false}
				uniforms={{ tick: { value: 0 }, gain: { value: 0 }, scale: { value: 1 } }}
				vertexShader={`
					uniform float tick, gain, scale;
					varying float strength;
					void main(){
						float h=fract(position.y+tick*(.041+.029*position.z));
						vec3 p=vec3(-2.2+6.6*step(.69,position.x)+.82*position.x+.32*sin(h*9.+position.x*5.),
							-12.+12.*h,6.8+position.z*5.);
						vec4 q=viewMatrix*vec4(p,1.);
						strength=gain*smoothstep(0.,.16,h)*(1.-smoothstep(.85,1.,h))*.57;
						gl_Position=projectionMatrix*q;
						gl_PointSize=clamp(scale*(.014+.037*position.x)/max(.5,-q.z),1.,12.);
					}`}
				fragmentShader={`
					varying float strength;
					void main(){
						vec2 p=gl_PointCoord*2.-1.;
						float rim=1.-smoothstep(.02,.26,abs(length(p)-.68));
						float gleam=exp(-19.*dot(p+.36,p+.36));
						gl_FragColor=vec4(.71,.91,1.,strength*(.45*rim+gleam));
					}`}/>
		</points>
	</>;
}
