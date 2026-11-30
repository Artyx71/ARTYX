import { useMemo } from "react";
import { AdditiveBlending, DoubleSide } from "three";
import { useClockUniform } from "./optics";
import type { CinematicWater } from "./cinematic-water";

export const legacyShaftFadeEnd = .7;

// Два просвета между льдинами проецируют наклонные полосы на взвесь, лёд и грунт.
export const underIceLight = `
float iceOpening(vec3 p,float t) {
  vec2 foot=p.xz+vec2(.41,.24)*p.y;
  float wander=.48*sin(t*.073+foot.y*.21)+.22*cos(t*.12-foot.x*.33);
  float strip=foot.x+.24*foot.y+16.8+wander;
  float bank=exp(-.016*(foot.y+15.)*(foot.y+15.));
  float split=.44+.56*pow(.5+.5*cos(strip*1.09+.59*sin(foot.y*.48+t*.17)),2.);
  float left=exp(-.077*strip*strip)*bank*split;
  float side=foot.x-.17*foot.y+2.8-.6*wander;
  float right=exp(-.048*side*side-.0044*(foot.y+29.)*(foot.y+29.));
  return left+right*(.26+.34*pow(.5+.5*sin(side*.87+foot.y*.32-t*.115),2.));
}
`;

const vertex = `varying vec3 site;
void main() {vec4 p=modelMatrix*vec4(position,1.);site=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const fragment = `${underIceLight}
uniform float time;
uniform vec2 cinematicWater;
varying vec3 site;
void main() {
  float depth=-cameraPosition.y;
  float reach=smoothstep(19.,29.,depth)*(1.-smoothstep(48.,55.,depth));
  vec3 toCamera=cameraPosition-site;
  float cameraDistance=length(toCamera);
  float fade=smoothstep(-54.,-29.,site.y)*(1.-smoothstep(38.,73.,cameraDistance));
  float blend=iceOpening(site,time)*reach*fade;
  // Направление падения света задаёт проекция просветов на поверхность.
  const vec3 lightRay=normalize(vec3(.41,-1.,.24));
  float viewCosine=dot(lightRay,toCamera)/max(.001,cameraDistance);
  float scattering=mix(.65,1.20,smoothstep(-.20,.82,viewCosine));
  float legacy=1.-smoothstep(.02,${legacyShaftFadeEnd},cinematicWater.y);
  gl_FragColor=vec4(mix(vec3(.11,.51,.62),vec3(.37,.78,.77),blend),.19*blend*scattering*legacy);
}`;

export function UnderIceShafts({time, cinematicWater}:{time:{value:number};cinematicWater:CinematicWater}) {
	const uniforms=useMemo(()=>({time,cinematicWater}),[time,cinematicWater]);
	const bindClock=useClockUniform(time);
	return <group name="Daylight between ice faces">
		{[-29,-22,-15,-9,-3,3,8,13].map(z=>
			<mesh key={z} position={[0,-37,z]} renderOrder={-1}>
				<planeGeometry args={[75,63]}/>
				<shaderMaterial ref={bindClock} uniforms={uniforms} vertexShader={vertex}
					fragmentShader={fragment} transparent depthWrite={false} side={DoubleSide}
					forceSinglePass blending={AdditiveBlending}/>
			</mesh>
		)}
	</group>;
}
