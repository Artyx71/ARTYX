import { useFrame } from "@react-three/fiber";
import { useMemo, useEffect } from "react";
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, MathUtils, Points, ShaderMaterial } from "three";

type Value = { readonly value: number };

function makeDrift(balanced:boolean) {
	const geometry = new BufferGeometry();
	let seed=731;
	const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
	const count=balanced?3200:5600;
	geometry.setAttribute("position",new Float32BufferAttribute(Float32Array.from({length:count*3},()=>random()*68),3));
	geometry.setAttribute("phase",new Float32BufferAttribute(Float32Array.from({length:count},random),1));
	const material=new ShaderMaterial({
		blending:AdditiveBlending,transparent:true,depthWrite:false,
		uniforms:{passage:{value:0},tick:{value:0},gain:{value:0},scale:{value:1}},
		vertexShader:`
			uniform float tick, gain, scale, passage;
			attribute float phase;
			varying float brightness;
			varying float glint;
			void main(){
				float flow=1.-smoothstep(128.,166.,-cameraPosition.y);
				vec3 drift=vec3(.55*sin(.22*tick+phase*93.)+flow*tick*.79,.08*tick-flow*tick*.34,.16*cos(.35*tick+phase*99.));
				vec3 p=mod(position+drift-cameraPosition+34.,68.)-34.;
				vec3 wake=p+cameraPosition-vec3(175.+8.86*(passage-118.),-208.,-275.+6.15*(passage-118.));
				float swept=1.-smoothstep(20.,57.,length(vec2(dot(wake.xz,vec2(.57,-.82)),wake.y)));
				float surge=swept*smoothstep(102.,114.,passage)*(1.-smoothstep(124.,139.,passage));
				p+=surge*vec3(5.,sin(phase*63.+tick*.34)*1.25,2.);
				float d=length(p);
				vec4 q=viewMatrix*vec4(p+cameraPosition,1.);
				glint=smoothstep(.86,1.,phase);
				brightness=gain*smoothstep(1.6,6.,d)*(1.-smoothstep(15.,33.,d))*
					(.23+.68*glint)*(.78+.22*sin(tick*1.1+phase*170.));
				gl_PointSize=clamp(scale*(.055+.102*glint)/max(1.,d),1.,13.);
				gl_Position=projectionMatrix*q;
			}`,
		fragmentShader:`
			varying float brightness;
			varying float glint;
			void main(){
				vec2 p=gl_PointCoord*2.-1.;
				float r=dot(p,p);
				float falloff=exp(-r*7.)+.22*exp(-r*3.);
				gl_FragColor=vec4(mix(vec3(.39,.66,.68),vec3(.17,.95,.9),glint),falloff*brightness);
			}`
	});
	const points=new Points(geometry,material);
	points.frustumCulled=false;
	return points;
}

export function Drift({elapsed,clock,balanced,reducedMotion}:{elapsed:{readonly current:number},clock:Value,balanced:boolean,reducedMotion:boolean}){
	const tick=useMemo(()=>({previous:clock.value}),[clock]);
	const dust=useMemo(()=>makeDrift(balanced),[balanced]);
	useEffect(()=>()=>{dust.material.dispose();dust.geometry.dispose()},[dust]);
	useFrame(({size,viewport})=>{
		const s=elapsed.current;
		const u=dust.material.uniforms;
		u.gain.value=MathUtils.smoothstep(s,0,4)*(1-MathUtils.smoothstep(s,158,170));
		dust.visible=u.gain.value>0;
		u.passage.value=s;
		if (!reducedMotion) {
			const motion = 1 - MathUtils.smoothstep(s,149,162);
			u.tick.value += MathUtils.clamp(clock.value - tick.previous, 0, .1) * motion;
		}
		tick.previous=clock.value;
		u.scale.value=size.height*viewport.dpr;
	});
	return <primitive object={dust}/>;
}
