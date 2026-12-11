import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MathUtils, ShaderMaterial } from "three";

// Небольшие хлопья льда и тяжёлый осадок расходятся в разных средах.
export function Plume({ice, age, reduced}:{ice:boolean; age:{current:number}; reduced:boolean}) {
	const shader = useRef<ShaderMaterial>(null);
	const seeds = useMemo(() => {
		let seed = 26768;
		return Float32Array.from({ length: 720 }, () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
	}, []);
	useFrame(({gl}) => {
		if (!shader.current) return;
		const u = shader.current.uniforms;
		u.pixels.value = gl.domElement.height;
		u.ice.value = Number(ice);
		u.age.value = MathUtils.clamp(age.current,-1,8);
	});
	return <points name="Impact plume" frustumCulled={false} visible={!reduced}>
		<bufferGeometry><bufferAttribute attach="attributes-position" args={[seeds,3]}/></bufferGeometry>
		<shaderMaterial ref={shader} transparent depthWrite={false}
			uniforms={{age:{value:-1}, ice:{value:0}, pixels:{value:1}}}
			vertexShader={`
			uniform float ice, age, pixels;
			varying float strength;
			void main(){
				float t=max(0.,age-position.y*.54);
				float a=position.x*6.2831853;
				float r=(.18+.82*position.z)*sqrt(t);
				vec3 q=vec3(cos(a),0.,sin(a))*r;
				vec3 dust=vec3(43.1,-118.,-3.1)+q*1.35+vec3(t*.55,r*.92-t*.28,-t*.47);
				vec3 frost=vec3(5.4,.15,-13.1)+q*2.9+vec3(-t*1.17,r*2.5,-t*.32);
				vec4 p=viewMatrix*vec4(mix(dust,frost,ice),1.);
				gl_Position=projectionMatrix*p;
				gl_PointSize=clamp(pixels*(.17+.59*position.z+.32*t)/max(-p.z,1.),2.,86.);
				strength=smoothstep(.0,.44,t)*(1.-smoothstep(.68,4.6,t))*(.041+.18*position.x);
			}`}
			fragmentShader={`
			uniform float ice;
			varying float strength;
			void main(){
				vec2 d=gl_PointCoord*2.-1.;
				gl_FragColor=vec4(mix(vec3(.26,.34,.32),vec3(.69,.83,.88),ice),strength*exp(-dot(d,d)*5.));
			}`} />
	</points>;
}
