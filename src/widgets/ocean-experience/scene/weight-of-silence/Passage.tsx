import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { DoubleSide, MathUtils, Mesh, ShaderMaterial } from "three";

// Продольная сетка замыкается вокруг оси хода. Хвост остаётся за пределами обзора.
const vertex = /* glsl */ `
uniform float travel;
uniform float time;
varying vec3 skin;
void main(){
	float u=uv.x;
	float a=uv.y*6.2831853;
	float x=(u-.5)*208.;
	float swell=pow(max(0.,sin(3.14159265*pow(u,1.9))),.36);
	float sweep=sin(6.*u-time*.21-travel*.1);
	float flutes=.012*sin(17.*a+5.*u)+.007*cos(a*31.-8.*u);
	float keel=pow(max(0.,cos(a)),28.)*exp(-pow(abs(u-.55)*18.,2.));
	float fin=pow(max(0.,sin(a-.9)),18.)*exp(-pow(abs(u-.68)*13.,2.));
	vec3 p=vec3(x,cos(a)*swell*(20.+flutes*42.)+10.*keel-26.*fin,
		sin(a)*swell*(15.+flutes*35.)+13.*fin);
	float pleat=sin(u*107.+2.7*sin(a*5.)-time*.74);
	float gill=exp(-pow(abs(u-.77)*12.,2.))*pow(max(0.,sin(a)),3.);
	p.z+=gill*(1.46*pleat+1.6)+fin*sin(11.*u+time*.43)*4.;
	p.y-=fin*4.8*sin(9.*u+time*.36)+gill*pleat*1.12;
	p.x-=fin*30.+keel*8.;
	p.y+=sweep*3.4-3.*cos(u*5.)+4.*sin(4.*u+.7);
	p.z+=pow(1.-u,2.)*sweep*22.;
	skin=vec3(u,a,p.y);
	gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const fragment = /* glsl */ `
uniform float fade;
varying vec3 skin;
void main(){
	float rib=sin(skin.y*45.+sin(skin.x*17.)+skin.x*11.);
	float edge=pow(1.-abs(sin(skin.y)),3.);
	float lateral=exp(-abs(skin.y-1.76-.08*cos(skin.x*9.))*160.);
	float scars=pow(max(0.,cos(skin.x*198.+sin(skin.x*36.)*1.6)),4.);
	vec3 dim=vec3(.004,.012,.022)+vec3(.009,.058,.077)*edge*(.75+.25*rib);
	dim+=vec3(.025,.19,.19)*lateral*(.12+.88*scars);
	float gill=exp(-pow(abs(skin.x-.77)*12.,2.))*pow(max(0.,sin(skin.y)),3.);
	float pleat=.5+.5*sin(skin.x*107.+2.7*sin(skin.y*5.));
	dim+=vec3(.017,.078,.093)*gill*pleat*pleat*(.56+.44*rib);
	gl_FragColor=vec4(dim,fade);
}`;

export function Passage({ elapsed, clock, reducedMotion }: {
	elapsed:{ readonly current:number }; clock:{ readonly value:number }; reducedMotion:boolean;
}) {
	const body=useRef<Mesh>(null);
	const material=useRef<ShaderMaterial>(null);
	useFrame(()=>{
		const s=elapsed.current, mesh=body.current;
		if (!mesh || !material.current) return;
		const uniforms=material.current.uniforms;
		mesh.visible=s>104 && s<133;
		if (!mesh.visible) return;
		const offset=(s-118)*10.8;
		mesh.position.set(175+offset*.82,-208+(s-118)*.36,-275+offset*.57);
		uniforms.travel.value=s;
		uniforms.time.value=reducedMotion ? 0 : clock.value;
		uniforms.fade.value=MathUtils.smoothstep(s,104,111)*(1-MathUtils.smoothstep(s,126,133));
	});
	return <mesh ref={body} name="Abyss passage" rotation={[0,-.606,.08]} frustumCulled={false} renderOrder={-4}>
		<planeGeometry args={[1,1,152,64]}/>
		<shaderMaterial ref={material} uniforms={{time:{value:0},travel:{value:0},fade:{value:0}}} side={DoubleSide} forceSinglePass transparent depthWrite={false}
			vertexShader={vertex} fragmentShader={fragment}/>
	</mesh>;
}
