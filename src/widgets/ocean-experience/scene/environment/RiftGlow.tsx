import { useEffect, useMemo } from "react";
import {
	AdditiveBlending, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute,
	InstancedBufferGeometry, MeshStandardMaterial, UniformsLib, UniformsUtils,
} from "three";

import { useClockUniform } from "./optics";

type Clock = {value:number};

// Одно поле течения задаёт складки светящегося планктона и освещённую полосу на породе.
const flow = `
float glowX(float z,float t){
	return 42.15-.115*(z+5.)+1.32*sin(.31*z-.49+t*.065)+.44*sin(.57*z-.075*t);
}
float glowY(float z,float t){
	return -115.57+.052*z+.47*sin(.38*z+t*.10+.55*sin(.16*z-.082*t));
}
float glowEnds(float z){return smoothstep(-28.,-19.,z)*(1.-smoothstep(-.5,5.8,z));}
`;

export function lightRock(material: MeshStandardMaterial, time: Clock) {
	const previous = material.onBeforeCompile;
	material.onBeforeCompile = function(shader, renderer) {
		previous.call(this,shader,renderer);
		shader.uniforms.glowTime = time;
		shader.vertexShader = 'varying vec3 glowWorld;\n'+shader.vertexShader.replace('#include <project_vertex>', `
			vec4 rockPoint=vec4(transformed,1.);
			#ifdef USE_INSTANCING
			rockPoint=instanceMatrix*rockPoint;
			#endif
			glowWorld=(modelMatrix*rockPoint).xyz;
			#include <project_vertex>`);
		shader.fragmentShader = 'varying vec3 glowWorld; uniform float glowTime;\n'+flow+shader.fragmentShader.replace('#include <opaque_fragment>', `
			float glowAlong=glowWorld.z;
			vec2 glowDelta=glowWorld.xy-vec2(glowX(glowAlong,glowTime),glowY(glowAlong,glowTime)+.34);
			float glowIrradiance=exp(-.22*glowDelta.x*glowDelta.x-.21*glowDelta.y*glowDelta.y)*glowEnds(glowAlong);
			vec3 glowIncident=normalize(mat3(viewMatrix)*vec3(-glowDelta.x,.9-glowDelta.y,.16));
			float glowFacing=.26+.74*max(0.,dot(normal,glowIncident));
			float glowPockets=.77+.23*sin(1.2*glowAlong+.48*glowTime+sin(.47*glowAlong));
			outgoingLight+=vec3(.17,1.57,.86)*diffuseColor.rgb*glowFacing*glowPockets*glowIrradiance;
			#include <opaque_fragment>`);
	};
	material.customProgramCacheKey=()=>`rift-glow-${material.name}`;
}

const attenuation = `
float trans=1.;
#ifdef FOG_EXP2
trans=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#endif
`;

function krillGeometry() {
	const geometry = new InstancedBufferGeometry();
	const xyz:number[]=[], shade:number[]=[], faces:number[]=[];
	const palette = ['#226c73','#699aa1','#b4c8b6','#9cbcc0','#638c8d','#305553'].map(c=>new Color(c));
	const rings = [[-.20,.009,.010],[-.13,.020,.028],[-.01,.036,.049],[.072,.039,.046],[.13,.028,.030],[.16,.006,.007]];
	for(const [z,rx,ry] of rings){
		for(let k=0;k<6;k++){
			const a=k*Math.PI/3;
			xyz.push(Math.sin(a)*rx,Math.cos(a)*ry,z);
			shade.push(...palette[k].toArray());
		}
	}
	for(let j=1;j<rings.length;j++) for(let k=0;k<6;k++){
		const a=(j-1)*6+k,b=(j-1)*6+(k+1)%6;faces.push(a,b,a+6,b,b+6,a+6);
	}
	function fin(a:number[],b:number[],c:number[]){
		const i=xyz.length/3;xyz.push(...a,...b,...c);faces.push(i,i+1,i+2);
		for(let j=0;j<3;j++)shade.push(...palette[j===2?3:0].toArray());
	}
	fin([0,.006,-.17],[0,0,-.215],[0,.05,-.27]);
	fin([0,-.005,-.17],[0,-.045,-.26],[0,0,-.211]);
	fin([0,.039,.035],[0,.061,-.056],[0,.026,-.105]);
	geometry.setIndex(faces);geometry.setAttribute('position',new Float32BufferAttribute(xyz,3));
	geometry.setAttribute('color',new Float32BufferAttribute(shade,3));geometry.computeVertexNormals();
	const offsets:number[]=[];
	let seed=115049;const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
	for(let i=0;i<48;i++)offsets.push(random(),random(),random(),random());
	geometry.setAttribute('shoal',new InstancedBufferAttribute(new Float32Array(offsets),4));
	geometry.instanceCount=offsets.length/4;
	return geometry;
}

export function RiftGlow({time}:{time:Clock}) {
	const bindClock=useClockUniform(time);
	const school=useMemo(krillGeometry,[]);
	useEffect(()=>()=>school.dispose(),[school]);
	const uniforms=useMemo(()=>({...UniformsUtils.clone(UniformsLib.fog),time}),[time]);
	return <group name="Сияние боковой стены">
		<mesh frustumCulled={false} renderOrder={0}>
			<planeGeometry args={[1,1,92,10]} />
			<shaderMaterial ref={bindClock} side={DoubleSide} forceSinglePass transparent depthWrite={false} blending={AdditiveBlending} fog uniforms={uniforms}
				vertexShader={`#include <fog_pars_vertex>
					uniform float time; varying vec2 fold; ${flow}
					void main(){
						float z=mix(-28.,5.8,uv.x);float h=uv.y;
						float filament=.42*sin(z*.61+sin(.27*z+time*.09)-time*.11);
						float x=glowX(z,time)+h*h*(.41+filament)+.13*sin(z*.83-h*2.+time*.14);
						float y=glowY(z,time)+(h-.19)*(2.7+.7*sin(.37*z+time*.07)+.47*sin(.93*z-.11*time));
						fold=vec2(z,h);vec4 mvPosition=viewMatrix*vec4(x,y,z,1.);
						#include <fog_vertex>
						gl_Position=projectionMatrix*mvPosition;
					}`}
				fragmentShader={`#include <fog_pars_fragment>
					uniform float time; varying vec2 fold; ${flow}
					void main(){
						float z=fold.x,h=fold.y;
						float knots=.5+.5*sin(.58*z+.8*sin(.31*z-time*.11)+time*.14);
						float wave=z+.25*h*h+.17*sin(z*.79-time*.15+2.*h);
						float veins=.5+.5*sin(10.1*wave+.7*sin(19.*wave+.1*time));
						float hem=.32+.13*sin(z*.57+time*.11)+.07*sin(z*1.16-time*.09);
						float base=exp(-38.*(h-hem)*(h-hem));
						float fringe=exp(-8.*(h-hem-.16)*(h-hem-.16))*(.19+.81*veins*veins);
						float edge=smoothstep(.0,.24,h)*(1.-smoothstep(.56,1.,h));
						${attenuation}
						float strength=glowEnds(z)*(.42+.58*knots)*edge*trans;
						vec3 light=mix(vec3(.045,.36,.33),vec3(.10,.65,.46),base);
						gl_FragColor=vec4(light,strength*(.40*base+.40*fringe));
					}`}/>
		</mesh>
		<mesh geometry={school} frustumCulled={false}>
			<shaderMaterial ref={bindClock} side={DoubleSide} vertexColors fog uniforms={uniforms}
				vertexShader={`#include <fog_pars_vertex>
					uniform float time; attribute vec4 shoal; varying vec3 scales; ${flow}
					void main(){
						float phase=6.283*step(.64,shoal.w)*.47+shoal.x*1.03+time*.092+.27*sin(time*.047+shoal.y);
						float z=-8.3+8.6*sin(phase)+(shoal.y-.5)*3.3;
						float sway=1.32*cos(.31*z-.49+time*.065)*.31+.44*cos(.57*z-.075*time)*.57-.115;
						float x=glowX(z,time)+.84+1.35*cos(phase)+(shoal.z-.5)*1.7;
						float y=glowY(z,time)+.42+(shoal.w-.5)*2.6+.16*sin(phase*2.+shoal.y*5.);
						float dz=8.6*cos(phase),dx=sway*dz-1.35*sin(phase);
						vec3 forward=normalize(vec3(dx,.15*cos(phase+shoal.z)*dz,dz));
						vec3 across=normalize(cross(vec3(0,1,0),forward));vec3 up=cross(forward,across);
						vec3 fish=position*(.72+shoal.z*.68);
						fish.x+=.056*smoothstep(.0,.24,-position.z)*sin(time*(7.+2.*shoal.w)+shoal.y*73.+position.z*15.);
						vec3 p=vec3(x,y,z)+across*fish.x+up*fish.y+forward*fish.z;
						vec3 n=normalize(mat3(across,up,forward)*normal);
						float reflected=pow(max(0.,dot(n,normalize(normalize(cameraPosition-p)+vec3(-.77,.36,-.12)))),10.);
						float band=exp(-.48*pow(x-glowX(z,time),2.)-.5*pow(y-glowY(z,time),2.));
						scales=color*(.22+.43*band)+vec3(.24,.68,.50)*(band*reflected);
						vec4 mvPosition=viewMatrix*vec4(p,1.);
						#include <fog_vertex>
						gl_Position=projectionMatrix*mvPosition;
					}`}
				fragmentShader={`#include <fog_pars_fragment>
					varying vec3 scales;
					void main(){gl_FragColor=vec4(scales,1.);
						#include <tonemapping_fragment>
						#include <colorspace_fragment>
						#include <fog_fragment>
					}`}/>
		</mesh>
	</group>;
}
