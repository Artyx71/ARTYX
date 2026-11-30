import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import {
	EquirectangularReflectionMapping, FogExp2, Group, LinearMipmapLinearFilter, Matrix4, PerspectiveCamera, RepeatWrapping,
	Texture, TextureLoader, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4, WebGLRenderTarget,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { Buoy } from "./buoy/Buoy";
import { buoyCamera } from "./buoy/pose";
import { PolarSky } from "./environment/Environment";
import { makeNoise } from "./environment/optics";
import type { CinematicWater } from "./environment/cinematic-water";
import Water from "./water/Water";

export type SurfaceState = {
	uniforms: {
		time:{value:number};grain:{value:Texture};clouds:{value:Texture};iceReflection:{value:Texture};
		reflectionVP:{value:Matrix4};cinematicWater:CinematicWater;expeditionBackdrop:{value:Vector4};
	};
	reflection: WebGLRenderTarget;
	turn:RefObject<number>;
	water:RefObject<Group|null>;
	worldMounted:RefObject<boolean>;
	drawBuoy:()=>void;
	canStartTurn:()=>boolean;
};

type Props={
	introVideo:RefObject<HTMLVideoElement|null>;balanced:boolean;skyPath:string;lightPath:string;startLoading:()=>void;onFailure:()=>void;
	children:(surface:SurfaceState)=>ReactNode;
};

// Длительность перехода opacity у .buoy-film и начальная фаза исходного клипа.
const filmFadeMs=350, filmPhase=.45;
const filmFrameSeconds=1/24, loopFadeSeconds=10*filmFrameSeconds;

export function Surface({introVideo,balanced,skyPath,lightPath,startLoading,onFailure,children}:Props){
	const {gl,scene,size}=useThree();
	const clouds=useLoader(TextureLoader,skyPath), env=useLoader(HDRLoader,lightPath);
	const time=useMemo(()=>({value:0}),[]);
	const turn=useRef(0), worldMounted=useRef(false), water=useRef<Group>(null), actors=useRef<Group>(null);
	const noise=useMemo(makeNoise,[]);
	const preview=useMemo(()=>new PerspectiveCamera(43,1,.045,510),[]);
	const target=useMemo(()=>new Vector3(),[]);
	const fog=useMemo(()=>new FogExp2("#a5bcc4",.005),[]);
	const [started,setStarted]=useState(false);
	const fixture=useMemo(()=>{
		if(process.env.NEXT_PUBLIC_SCENE_TEST!=="1")return null;
		const t=new URLSearchParams(location.search).get("time");
		return t!==null && Number.isFinite(Number(t)) ? Math.max(0,Number(t)) : null;
	},[]);
	const reflection=useMemo(()=>new WebGLRenderTarget(Math.min(2048,Math.ceil(size.width*.65)),Math.min(1536,Math.ceil(size.height*.65)),
		{generateMipmaps:true,minFilter:LinearMipmapLinearFilter}),[size.height,size.width]);
	const uniforms=useMemo(()=>{
		clouds.wrapS=RepeatWrapping;
		return {...UniformsUtils.clone(UniformsLib.fog),time,grain:{value:noise},clouds:{value:clouds},
			cinematicWater:{value:new Vector2()},expeditionBackdrop:{value:new Vector4(0,0,0,0)},
			iceReflection:{value:reflection.texture},reflectionVP:{value:new Matrix4()}};
	},[clouds,time,noise,reflection]);
	useLayoutEffect(()=>{
		actors.current?.traverse(node=>node.layers.enable(1));
		preview.layers.set(1);
		env.mapping=EquirectangularReflectionMapping;
		scene.environment=env;
		scene.environmentRotation.y=-.8;
		return ()=>{scene.environment=null;};
	},[scene,env,preview]);
	useEffect(()=>()=>noise.dispose(),[noise]);
	useEffect(()=>()=>reflection.dispose(),[reflection]);
	const drawBuoy=useCallback(()=>{
		const surface=water.current;
		if(!surface) return;
		preview.aspect=size.width/size.height;
		preview.fov=buoyCamera(0,preview.aspect,preview.position,target);
		preview.lookAt(target);
		preview.updateProjectionMatrix();
		const oldWater=surface.visible,oldFog=scene.fog,oldAmbient=scene.environmentIntensity;
		surface.visible=true;
		scene.fog=fog;
		scene.environmentIntensity=.31;
		try{gl.render(scene,preview);}finally{
			surface.visible=oldWater;
			scene.fog=oldFog;
			scene.environmentIntensity=oldAmbient;
		}
		gl.domElement.dataset.buoyReady="true";
	},[preview,target,scene,fog,gl,size.height,size.width]);
	const active=useRef(true);
	useEffect(()=>{
		active.current=true;
		return ()=>{active.current=false;};
	},[]);
	const filmFrame=useRef<number|null>(null);
	const fadeStart=useRef<number|null>(null);
	const stopFilmFrames=useRef<(()=>void)|null>(null);
	const canStartTurn=useCallback(()=>{
		const film=introVideo.current;
		if(!film || !film.loop || film.paused || film.playbackRate<=0 || film.dataset.playing!=="true")return true;
		// При сбросе петли currentTime и readyState меняются раньше кадра на экране.
		if(film.seeking || film.readyState<HTMLMediaElement.HAVE_CURRENT_DATA
			|| (stopFilmFrames.current!==null && filmFrame.current===null))return false;
		if(!Number.isFinite(film.duration))return true;
		// Перекрытие должно закончиться до последних десяти смешанных кадров петли.
		const phase=Math.max(film.currentTime,filmFrame.current ?? 0);
		const overlap=(filmFadeMs/1000+filmFrameSeconds)*film.playbackRate;
		return phase+overlap<film.duration-loopFadeSeconds;
	},[introVideo]);
	useEffect(()=>{
		const element=introVideo.current;
		if(fixture!==null || typeof element?.requestVideoFrameCallback!=="function"
			|| typeof element.cancelVideoFrameCallback!=="function")return;
		const film=element;
		let handle=film.requestVideoFrameCallback(onFrame);
		function onFrame(_:number,frame:VideoFrameCallbackMetadata){
			if(!film.seeking)filmFrame.current=frame.mediaTime;
			handle=film.requestVideoFrameCallback(onFrame);
		}
		function reset(){
			filmFrame.current=null;
		}
		// При смене ориентации источник перезагружается на том же элементе.
		function reload(){
			reset();
			film.cancelVideoFrameCallback(handle);
			handle=film.requestVideoFrameCallback(onFrame);
		}
		film.addEventListener("emptied",reload);
		film.addEventListener("seeking",reset);
		const stop=()=>{
			if(stopFilmFrames.current!==stop)return;
			stopFilmFrames.current=null;
			film.cancelVideoFrameCallback(handle);
			film.removeEventListener("emptied",reload);
			film.removeEventListener("seeking",reset);
			reset();
		};
		stopFilmFrames.current=stop;
		return stop;
	},[introVideo,fixture]);
	useFrame((_,dt)=>{
		if(document.hidden) return;
		if(turn.current>0 && fadeStart.current===null)fadeStart.current=performance.now();
		const overlapping=turn.current<1 && (fadeStart.current===null || performance.now()-fadeStart.current<filmFadeMs);
		if(!overlapping)stopFilmFrames.current?.();
		// Во время перекрытия часы идут по кадру, переданному видеокомпозитору.
		const film=introVideo.current;
		const filmTime=overlapping && film?.dataset.playing==="true" && film.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA
			? filmPhase+(filmFrame.current ?? film.currentTime) : null;
		time.value=fixture ?? filmTime ?? time.value + Math.min(.055,dt);
	},-3);
	const firstPaint=useRef(false);
	useFrame(()=>{
		if(worldMounted.current)return;
		try{
			drawBuoy();
			if(firstPaint.current)return;
			firstPaint.current=true;
			// Сначала браузер показывает морскую поверхность. Построение мешей начинается в следующем кадре.
			requestAnimationFrame(()=>{
				if(!active.current)return;
				startLoading();
				setStarted(true);
			});
		}catch{onFailure();}
	},1);
	const state=useMemo(()=>({uniforms,reflection,turn,water,worldMounted,drawBuoy,canStartTurn}),
		[uniforms,reflection,drawBuoy,canStartTurn]);
	return <>
		<group ref={actors}>
			<PolarSky uniforms={uniforms}/>
			<group ref={water}><Water uniforms={uniforms} balanced={balanced}/></group>
			<Buoy time={time} turn={turn}/>
		</group>
		<hemisphereLight layers-mask={2} color="#d5f4fd" groundColor="#274654" intensity={1.27}/>
		<directionalLight layers-mask={2} position={[-14,26,16]} color="#f2f9ff" intensity={2.1}/>
		<directionalLight layers-mask={2} position={[4,7,-18]} color="#a8edff" intensity={1.36}/>
		{started && <Suspense fallback={null}>{children(state)}</Suspense>}
	</>;
}
