import { useMemo, useRef, useEffect } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	AdditiveBlending, Color, Group, MathUtils, MeshStandardMaterial, Sprite, SpriteMaterial, Vector3,
	CanvasTexture, SRGBColorSpace, type Mesh,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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
	const {scene}=useLoader(GLTFLoader,buoyModelPath);
	const buoy=useRef<Group>(null);
	const glow=useRef<Sprite>(null);
	const wave=useMemo(()=>new Vector3(),[]);
	const halo=useMemo(haloTexture,[]);
	useEffect(()=>()=>halo?.dispose(),[halo]);
	const pulse=useMemo(()=>lampPulse(time),[time]);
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
