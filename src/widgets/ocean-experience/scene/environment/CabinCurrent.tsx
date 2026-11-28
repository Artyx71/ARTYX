import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, DoubleSide, ShaderMaterial } from "three";
import { SHIP_ORIGIN, SHIP_ROTATION } from "../wreck/Wreck";

const moteVertex = `
uniform float time;
uniform float pixelRatio;
varying vec3 tint;
varying float visibility;
void main(){
	float seed=position.x;
	float cycle=fract(position.z + time*(.027+.013*seed));
	vec3 p=vec3((seed-.5)*8.8, .12+position.y*3.0, -3.4+cycle*8.4);
	p.x+=.18*sin(time*.48+position.y*28.)+.13*sin(p.z*1.6+seed*5.);
	p.y+=.08*sin(time*.57+seed*32.)-.21*cycle;
	float windowLight=exp(-.47*abs(p.z+2.4))*(.45+.55*position.y);
	float doorLight=exp(-.85*length(p-vec3(.91,2.23,3.12)));
	tint=mix(vec3(.43,.69,.74),vec3(1.,.63,.27),min(1.,doorLight*2.6));
	vec4 eye=modelViewMatrix*vec4(p,1.);
	visibility=(.15+.70*windowLight+.88*doorLight)*smoothstep(0.,.09,cycle)*(1.-smoothstep(.90,1.,cycle))*smoothstep(.22,.9,-eye.z);
	gl_PointSize=clamp(pixelRatio*(1.65+2.3*position.y)/max(.75,-eye.z*.39),1.,4.8*pixelRatio);
	gl_Position=projectionMatrix*eye;
}`;
const moteFragment = `
varying vec3 tint;
varying float visibility;
void main(){
	float softness=1.-smoothstep(.07,.5,length(gl_PointCoord-.5));
	gl_FragColor=vec4(tint,visibility*softness);
}`;
const shaftVertex = `
varying vec2 sheet;
void main(){
	sheet=uv;
	float travel=1.-uv.y;
	vec3 local=vec3(position.x*(1.+travel*.5)-.64*travel, -1.42*travel, 2.25*travel);
	gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
}`;
const shaftFragment = `
uniform float time;
varying vec2 sheet;
void main(){
	float envelope=pow(max(0.,sin(sheet.x*3.14159)),2.)*pow(sheet.y,1.8);
	float ripple=.52+.30*sin(sheet.x*13.+time*.55+sheet.y*2.)+.14*sin(sheet.x*19.-time*.38);
	gl_FragColor=vec4(.26,.62,.71,.16*envelope*ripple);
}`;

export default function CabinCurrent({
	balanced,
	time,
}: {
	balanced: boolean;
	time: { value: number };
}) {
	const motes = useRef<ShaderMaterial>(null),
		shafts = useRef<ShaderMaterial>(null);
	const motesUniforms = useMemo(() => ({ time: { value: 0 }, pixelRatio: { value: 1 } }), []);
	const shaftUniforms = useMemo(() => ({ time: { value: 0 } }), []);
	const positions = useMemo(() => {
		const data = new Float32Array((balanced ? 320 : 620) * 3);
		let seed = 11471;
		for (let i = 0; i < data.length; i++) {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			data[i] = seed / 4294967296;
		}
		return data;
	}, [balanced]);
	useFrame(({ gl }) => {
		if (motes.current) {
			motes.current.uniforms.time.value = time.value;
			motes.current.uniforms.pixelRatio.value = gl.getPixelRatio();
		}
		if (shafts.current) shafts.current.uniforms.time.value = time.value;
	});
	return (
		<group position={SHIP_ORIGIN} rotation={SHIP_ROTATION}>
			<points frustumCulled={false}>
				<bufferGeometry>
					<bufferAttribute attach="attributes-position" args={[positions, 3]} />
				</bufferGeometry>
				<shaderMaterial
					ref={motes}
					uniforms={motesUniforms}
					vertexShader={moteVertex}
					fragmentShader={moteFragment}
					blending={AdditiveBlending}
					transparent
					depthWrite={false}
				/>
			</points>
			<mesh position={[0.77, 2.39, -2.91]} frustumCulled={false}>
				<planeGeometry args={[1.55, 1]} />
				<shaderMaterial
					ref={shafts}
					uniforms={shaftUniforms}
					vertexShader={shaftVertex}
					fragmentShader={shaftFragment}
					side={DoubleSide}
					blending={AdditiveBlending}
					transparent
					depthWrite={false}
				/>
			</mesh>
		</group>
	);
}
