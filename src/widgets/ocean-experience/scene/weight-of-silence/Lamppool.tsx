import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, MathUtils, Vector2, Vector3 } from "three";
import { expeditionLayout } from "./layout";
import { stoneNoise, dissolutionAt } from "./dissolve-field";

// Туман находится в мировом пространстве. Камера входит между слоями,
// поэтому ближний слой гаснет по расстоянию до глаза.
export function Lamppool({second, time}: {
	second:{readonly current:number}; time:{readonly value:number};
}) {
	const u=useMemo(()=>({weather:{value:new Vector2()}, lamp:{value:new Vector3(...expeditionLayout.workspace.lamp)}}),[]);
	useFrame(({camera})=>{
		u.weather.value.x=MathUtils.smoothstep(camera.position.y,-174.12,-173.88)
			*(1-MathUtils.smoothstep(second.current,195,206))*(1-dissolutionAt(second.current));
		u.weather.value.y=time.value;
	});
	return <group name="Light through cold mist">
		<mesh position={expeditionLayout.workspace.lamp} renderOrder={4} frustumCulled={false}>
			<planeGeometry args={[2,2]}/>
			<shaderMaterial transparent depthWrite={false} blending={AdditiveBlending}
				uniforms={u} vertexShader={`
					varying vec2 drift;
					void main(){
						drift=position.xy;
						vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
						p.xy+=drift*max(.35,-p.z*.074);
						p.z+=.13;
						gl_Position=projectionMatrix*p;
					}`}
				fragmentShader={`
					uniform vec2 weather;
					varying vec2 drift;
					void main(){
						float r=dot(drift,drift);
						float glow=exp(-r*4.6)*.19+exp(-r*61.)*.57+exp(-r*1750.)*1.6;
						gl_FragColor=vec4(vec3(1.,.61,.26),glow*weather.x);
					}`} />
		</mesh>
		{[0,1,2].map((i)=><mesh key={i} position={[211-i*4,-173.1,-337+i*11]} rotation={[0,-.36-i*.23,0]} renderOrder={2}>
			<planeGeometry args={[100,3.8]}/>
			<shaderMaterial transparent depthWrite={false} uniforms={u}
				vertexShader={`
					varying vec3 world;
					void main(){
						world=(modelMatrix*vec4(position,1.)).xyz;
						gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
					}`}
				fragmentShader={stoneNoise+`
					uniform vec2 weather;
					uniform vec3 lamp;
					varying vec3 world;
					void main(){
						float h=world.y+174.;
						vec3 p=vec3(world.x*.21-weather.y*.044,world.y*1.12,world.z*.37);
						float n=dissolveNoise(p)*.71+dissolveNoise(2.93*p+.27)*.29;
						float base=.10+.22*dissolveNoise(p*.72);
						float density=smoothstep(base-.38,base+.28,h)*(1.-smoothstep(.0,.31+2.03*n,h));
						density*=smoothstep(.14,.57,n);
						float d=length(world-cameraPosition);
						float amber=exp(-.30*length(lamp-world));
						gl_FragColor=vec4(vec3(.18,.242,.277)+vec3(.49,.22,.076)*amber,
							weather.x*density*(.081+.48*n*n)*smoothstep(3.,11.,d));
					}`} />
		</mesh>)}
	</group>;
}
