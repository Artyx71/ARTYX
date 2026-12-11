import { useMemo, useRef, useEffect, useLayoutEffect } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	AdditiveBlending, Color, Group, MathUtils, MeshStandardMaterial, Sprite, SpriteMaterial, Vector3,
	CanvasTexture, SRGBColorSpace, TextureLoader, type Mesh,
} from "three";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { assetPath } from "../../../../shared/asset";
import { lampPulse } from "./light";
import { buoyAnchor, sampleBuoyWave } from "./pose";

export const buoyModelPath = assetPath("/models/amber-buoy.glb");

function haloTexture() {
	const canvas=document.createElement("canvas");
	canvas.width=128; canvas.height=128;
	const ctx=canvas.getContext("2d");
	if (!ctx) return undefined;
	const gradient=ctx.createRadialGradient(64,64,0,64,64,63);
	gradient.addColorStop(0,"rgba(255,232,173,.96)");
	gradient.addColorStop(.13,"rgba(255,197,98,.63)");
	gradient.addColorStop(.36,"rgba(255,161,63,.38)");
	gradient.addColorStop(.72,"rgba(249,118,40,.056)");
	gradient.addColorStop(1,"rgba(243,97,24,0)");
	ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
	const texture=new CanvasTexture(canvas);
	texture.colorSpace=SRGBColorSpace;
	return texture;
}

export function Buoy({time,turn}:{time:{value:number};turn:{readonly current:number}}) {
	const {scene}=useLoader(MeshoptModelLoader,buoyModelPath);
	const mark=useLoader(TextureLoader,assetPath("/textures/weight-of-silence/mark.svg"));
	const buoy=useRef<Group>(null);
	const glow=useRef<Sprite>(null);
	const wave=useMemo(()=>new Vector3(),[]);
	const halo=useMemo(haloTexture,[]);
	useEffect(()=>()=>halo?.dispose(),[halo]);
	const pulse=useMemo(()=>lampPulse(time),[time]);
	useLayoutEffect(()=>{
		const shell=scene.getObjectByName("Salt-worn_shell") as Mesh | undefined;
		const paint=shell?.material;
		if(!shell || !(paint instanceof MeshStandardMaterial))return;
		const compile=paint.onBeforeCompile;
		const cache=paint.customProgramCacheKey;
		const key=cache.call(paint);
		paint.onBeforeCompile=function(shader,renderer){
			compile.call(this,shader,renderer);
			shader.uniforms.uBuoyMark={value:mark};
			shader.uniforms.uPanelOrigin={value:shell.position};
			shader.uniforms.uPanelScale={value:shell.scale};
			// Центр между сварными швами на 300° и 340°. Пигмент качается вместе с корпусом.
			shader.vertexShader="varying vec3 vShell; uniform vec3 uPanelOrigin, uPanelScale;\n"+shader.vertexShader.replace(
				"#include <begin_vertex>", "#include <begin_vertex>\nvShell=position*uPanelScale+uPanelOrigin;");
			shader.fragmentShader="varying vec3 vShell; uniform sampler2D uBuoyMark;\n"+shader.fragmentShader.replace(
				"#include <map_fragment>", `
					#include <map_fragment>
					vec2 bearing=vec2(.766044,.642788);
					vec2 stencil=vec2(dot(vShell.xz,vec2(bearing.y,-bearing.x)),(vShell.y-.47)*1.15)/.55+.5;
					if(dot(vShell.xz,bearing)>.7 && all(greaterThan(stencil,vec2(0.))) && all(lessThan(stencil,vec2(1.)))){
						float pigment=texture2D(uBuoyMark,stencil).a*smoothstep(.02,.16,diffuseColor.g);
						diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.028,.032),.88*pigment);
					}
				`);
		};
		paint.customProgramCacheKey=()=>key+"/stamp";
		paint.needsUpdate=true;
		return ()=>{paint.onBeforeCompile=compile;paint.customProgramCacheKey=cache;paint.needsUpdate=true;};
	},[mark,scene]);
	const lamp=useMemo(()=>{
		let material: MeshStandardMaterial | undefined;
		scene.traverse(o=>{
			const m=(o as Mesh).material;
			if(!(m instanceof MeshStandardMaterial))return;
			if(m.name==="Amber Fresnel emitter"){
				m.emissive.copy(new Color(1,.21,.025));
				material=m;
			}
			if(m.name==="Salt-worn shell")m.color.setRGB(.41,.46,.44);
		});
		return material;
	},[scene]);
	useFrame(()=>{
		if(!buoy.current)return;
		// Затухание вспышки совпадает с первыми градусами поворота камеры.
		const flash=Math.sin(Math.PI*MathUtils.smoothstep(turn.current,0,.34))**2;
		pulse.value=flash;
		const t=time.value;
		sampleBuoyWave(t,wave);
		buoy.current.position.set(buoyAnchor.x+.06*Math.sin(.53*t),wave.y,buoyAnchor.z+.05*Math.sin(.79*t+.8));
		buoy.current.rotation.set(-.64*wave.z,.29+.04*Math.sin(.31*t),.64*wave.x);
		if(lamp)lamp.emissiveIntensity=4.4+2.7*flash;
		if(glow.current){
			glow.current.scale.setScalar(1.42+.36*flash);
			(glow.current.material as SpriteMaterial).opacity=.91+.085*flash;
		}
	});
	return <group ref={buoy} name="Швартовный буй">
		<primitive object={scene}/>
		<sprite ref={glow} position={[0,1.526,0]} renderOrder={3}>
			<spriteMaterial map={halo} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false}/>
		</sprite>
	</group>;
}
