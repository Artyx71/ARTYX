import { useMemo } from "react";
import { AdditiveBlending, BackSide } from "three";

const vertex = `
varying vec3 localExit;
void main(){
  localExit=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment = `
uniform float time;
uniform mat4 modelMatrix;
varying vec3 localExit;
void main(){
  vec3 eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
  vec3 ray=normalize(localExit-eye);
  vec3 inv=sign(ray)/max(abs(ray),vec3(.0001));
  vec3 lo=(-vec3(.5)-eye)*inv,hi=(vec3(.5)-eye)*inv;
  vec3 entry=min(lo,hi);
  float start=max(0.,max(entry.x,max(entry.y,entry.z)));
  float span=max(0.,distance(localExit,eye)-start);
  float light=0.;
  for(int i=0;i<14;i++){
    vec3 p=eye+ray*(start+span*(float(i)+.5)/14.);
    vec2 foot=p.xz+vec2(-.82,.26)*p.y;
    float aperture=sin(foot.x*23.+sin(foot.y*16.)+time*.063)+.60*cos(foot.y*36.-foot.x*9.+time*.041);
    float column=smoothstep(.24,1.52,aperture);
    float rim=1.-smoothstep(.27,.5,max(abs(p.x),abs(p.z)));
    light+=column*rim*smoothstep(-.48,.42,p.y);
  }
  gl_FragColor=vec4(.14,.51,.62,min(.65,light*span*.19));
}`;

export function WindowWater({time}:{time:{value:number}}) {
	const uniforms=useMemo(()=>({time}),[time]);
	return <mesh position={[7.8,1.9,-13.5]} scale={[30,21,18]}>
		<boxGeometry args={[1,1,1]}/>
		<shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment}
			side={BackSide} transparent depthWrite={false} blending={AdditiveBlending}
			ref={m=>{if(m)m.uniforms.time=time;}} />
	</mesh>;
}
