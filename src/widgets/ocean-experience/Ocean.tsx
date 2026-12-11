"use client";
import { assetPath } from "../../shared/asset";

import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import {
	Color,
	FogExp2,
	MathUtils,
	Object3D,
	TextureLoader,
	RepeatWrapping,
	PCFShadowMap,
	Texture, Mesh, Vector4,
	type DirectionalLight,
	PerspectiveCamera,
	Vector3,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { prepareAudio } from "./audio/assets";
import { FaunaLoader, MeshoptModelLoader, fishLodPaths, seabedFaunaLodPaths, whaleLodPaths } from "./scene/assets/fauna-loader";
import { cinematicPreview, iceModelPath } from "./scene/assets/cinematic-preview";
import { gullLodPaths } from "./scene/creatures/gull-lod";
import { jellyLodPaths } from "./scene/creatures/jelly-lod";
import { buoyModelPath } from "./scene/buoy/Buoy";
import { beaconTurn, surfaceCut } from "./model/epilogue";
import { buoyCamera, returnCamera } from "./scene/buoy/pose";
import { ascentChapter, ascentPose, type AscentOrigin } from "./scene/camera/ascent";
import { compileVisible, drawWarmFrame, finishUploads, warmShots } from "./scene/warmup";
import { operatorMotion } from "./scene/camera/operator";
import { cameraPose } from "./scene/camera/route";
import { expeditionCameraPose } from "./scene/camera/expedition";
import { expeditionLookStrength, useExpeditionLook } from "./scene/camera/expedition-look";
import { expeditionReading, expeditionTime } from "./model/expedition";
import { ExpeditionGreybox, expeditionGuardianPath, expeditionMarkPath, expeditionMonolithsPath } from "./scene/weight-of-silence/Greybox";
import { expeditionIslandPath, expeditionWorkspacePath } from "./scene/weight-of-silence/QuietWorkspace";
import { expeditionLayout } from "./scene/weight-of-silence/layout";
import { desktopProjection, interpolateQuad, viewportQuad, type ScreenQuad } from "../artyx-os/model/projection";
import type { RendererMetrics } from "../artyx-os/model/renderer-metrics";
import type { DesktopPreferences } from "../artyx-os/model/workspace";
import { Surface, type SurfaceState } from "./scene/Surface";
import { legacyShaftFadeEnd, UnderIceShafts } from "./scene/environment/underIce";
import { updateCinematicVolume } from "./scene/environment/cinematic-water";
import { CinematicParticles } from "./scene/environment/CinematicParticles";
import { Rift, riftDetailsPath, riftFoundationPath } from "./scene/environment/Rift";
import { Environment } from "./scene/environment/Environment";
import { Krill } from "./scene/environment/Krill";
import { DriftIce } from "./scene/environment/DriftIce";
import { Fracture } from "./scene/environment/Fracture";
import Benthos from "./scene/environment/Benthos";
import { CoastalShelf } from "./scene/environment/CoastalShelf";
import CabinCurrent from "./scene/environment/CabinCurrent";
import { surfaceGust } from "./scene/water/wind";
import Creatures from "./scene/creatures/Creatures";
import Wreck, { bridgeFittingsPath, wreckCorrosionPath, wreckHullPath, wreckMachineryPath, wreckPipesPath } from "./scene/wreck/Wreck";
import { wreckKeelPose } from "./scene/wreck/preview";

const terrainMaps = [assetPath("/textures/firn.webp"), assetPath("/textures/cleavage.webp"), assetPath("/textures/shingle.webp")];
const lightMapPath = assetPath("/textures/overcast-light.hdr");
const packedModels = [buoyModelPath, iceModelPath, wreckHullPath, wreckMachineryPath, bridgeFittingsPath, riftFoundationPath, riftDetailsPath,
	expeditionMonolithsPath, expeditionGuardianPath, expeditionWorkspacePath, expeditionIslandPath,
	...["coastal-shelf","wreck-exterior","wreck-interior"]
	.map(name=>assetPath("/models/"+name+".glb")),
	...(cinematicPreview ? [wreckPipesPath] : [])];
const faunaModels = [whaleLodPaths, fishLodPaths, gullLodPaths, jellyLodPaths, seabedFaunaLodPaths];
const skyTexture = (small:boolean) => assetPath(small ? "/textures/polar-sky-2k.webp" : "/textures/polar-sky.webp");

function fetchAssets(small:boolean) {
	useLoader.preload(TextureLoader,terrainMaps);
	useLoader.preload(TextureLoader,wreckCorrosionPath);
	useLoader.preload(TextureLoader,expeditionMarkPath);
	useLoader.preload(TextureLoader,skyTexture(small));
	useLoader.preload(HDRLoader,lightMapPath);
	for(const path of packedModels) useLoader.preload(MeshoptModelLoader,path);
	for (const paths of faunaModels) useLoader.preload(FaunaLoader, paths);
}
function clearAssets(){
	useLoader.clear(TextureLoader,terrainMaps);
	useLoader.clear(TextureLoader,wreckCorrosionPath);
	useLoader.clear(TextureLoader,expeditionMarkPath);
	useLoader.clear(TextureLoader,skyTexture(true));
	useLoader.clear(TextureLoader,skyTexture(false));
	useLoader.clear(HDRLoader,lightMapPath);
	for(const path of packedModels) useLoader.clear(MeshoptModelLoader,path);
	for (const paths of faunaModels) useLoader.clear(FaunaLoader, paths);
}
type Ref<T>={readonly current:T};
type Props = {
	epilogue:Ref<number|null>; position:number; nativeProgress:Ref<number>; bridge:boolean; onFailure:()=>void;
	onBootStage:(stage:"materials"|"turn"|"ready")=>void;
	onExpeditionDepth:(reading:string|null)=>void;
	introVideo:Ref<HTMLVideoElement|null>; ascent:Ref<number|null>; ascentOrigin:Ref<AscentOrigin>;
	desktopPlane:Ref<HTMLDivElement|null>; rendererMetrics:RendererMetrics;
	paused:boolean; reducedMotion:boolean; graphics:DesktopPreferences["graphics"];
};
type RenderQuality = { balanced: boolean; smallSky: boolean; onDprReduced: (ratio: number) => void };
function Failure({ report }: { report: () => void }) {
	useEffect(() => {
		report();
	}, [report]);
	return null;
}
class Boundary extends Component<{ children: ReactNode; report: () => void }, { failed: boolean }> {
	state = { failed: false };
	static getDerivedStateFromError() {
		return { failed: true };
	}
	render() {
		return this.state.failed ? <Failure report={this.props.report} /> : this.props.children;
	}
}

function World({ epilogue, position:livePosition, nativeProgress, bridge:liveBridge, onFailure, onBootStage, onExpeditionDepth, ascent, ascentOrigin, surface, balanced, onDprReduced, desktopPlane, rendererMetrics, reducedMotion, paused }: Props & RenderQuality & {surface:SurfaceState}) {
	const { gl, scene, size } = useThree();
	const {reflection, turn, water, worldMounted, drawBuoy}=surface;
	const time=surface.uniforms.time;
	const [shot,setShot]=useState(0);
	const warming=shot<warmShots.length;
	const [risingPosition,setRisingPosition]=useState<number|null>(null);
	const warmRise=warming ? warmShots[shot][2] : undefined;
	const warmOrigin=warming && warmShots[shot][1] ? "terminal" : "rift";
	const warmEye=useMemo(()=>new Vector3(),[]), warmTarget=useMemo(()=>new Vector3(),[]);
	if(warmRise!==undefined)ascentPose(warmRise,warmOrigin,size.width/size.height,warmEye,warmTarget);
	const position=warmRise!==undefined ? ascentChapter(warmRise,warmOrigin,Math.max(0,-warmEye.y))
		: warming ? warmShots[shot][0] : risingPosition ?? livePosition;
	const bridge=warming ? warmShots[shot][1] : risingPosition===null ? liveBridge : ascentOrigin.current==="terminal";
	const turnStart=useRef<number|null>(null);
	const turnQueuedAt=useRef<number|null>(null);
	const launched=useRef(false);
	const resolution = useRef({ slowSeconds: 0, reduced: false });
	const controls=useRef({onFailure,onBootStage,onExpeditionDepth});
	controls.current={onFailure,onBootStage,onExpeditionDepth};
	const lastReading = useRef<string | null>("115 м");
	const expeditionElapsed = useRef(0);
	const screenPoint = useMemo(() => new Vector3(), []);
	const sampling = useRef({ frames: [] as number[], last: 0 });
	const work=useMemo(()=>({compiled:new Set<string>(),uploaded:new WeakSet<Object3D>(),started:-1,settled:-1,finished:false}),[]);
	const owner=useRef<AbortController|null>(null);
	const previousViewport=useMemo(()=>new Vector4(),[]);
	const target = useMemo(() => new Vector3(), []);
	const gullCameraOffset = useMemo(() => new Vector3(1.9, -.52, 5.3), []);
	const shipCenter = useMemo(() => {
		const anchor = new Object3D();
		anchor.position.set(0, -48, -6);
		return anchor;
	}, []);
	const shelfTarget = useMemo(() => {
		const anchor = new Object3D();
		anchor.position.set(0,-9,-4);
		return anchor;
	}, []);
	const shelfSun = useRef<DirectionalLight>(null);
	const fixture = useMemo(() => {
		if (process.env.NEXT_PUBLIC_SCENE_TEST !== "1") return null;
		const params = new URLSearchParams(location.search);
		return {
			fixedTime: params.has("time"),
			matchedReveal: params.get("camera") === "matched",
			unoccluded: params.get("volume") === "unoccluded",
			previewCamera: cinematicPreview ? params.get("camera") : null,
			swim: params.get("swim") === "1",
		};
	}, []);
	useEffect(() => {
		resolution.current = { slowSeconds: 0, reduced: false };
		if (shelfSun.current) shelfSun.current.shadow.needsUpdate = true;
		gl.shadowMap.needsUpdate = true;
	}, [gl, balanced]);
	const underwater = MathUtils.smoothstep(position, .80, 1.50);
	const shallows = underwater * (1 - MathUtils.smoothstep(position, 3.3, 4.0));
	const attenuation = MathUtils.smoothstep(position, 0.8, 5);
	const whaleKey = risingPosition !== null || warmRise !== undefined ? 0
		: .20 * MathUtils.smoothstep(position, 1.32, 1.90) * (1 - MathUtils.smoothstep(position, 2.20, 2.60));
	const whaleLight = risingPosition !== null || warmRise !== undefined ? 0
		: MathUtils.smoothstep(position, 1.43, 1.87) * (1 - MathUtils.smoothstep(position, 2.24, 2.66));
	const wreckLight = risingPosition !== null || warmRise !== undefined ? 0
		: MathUtils.smoothstep(position, 3.96, 4.54) * (1 - MathUtils.smoothstep(position, 5.12, 5.78));
	const cabin = bridge ? MathUtils.smoothstep(position, 6, 7.5) : 0;
	const expeditionSeconds = bridge ? 0 : expeditionTime(position);
	const operator = useMemo(operatorMotion, []);
	const swimmer = useRef<Object3D | undefined>(undefined);
	const look = useExpeditionLook(!warming && !paused && !fixture?.fixedTime);
	const legacyLight = 1 - MathUtils.smoothstep(expeditionSeconds, 0, 29);
	const riftLight = 1 - MathUtils.smoothstep(expeditionSeconds, 22, 34.5);
	const legacyEnvironment = expeditionSeconds < 35;
	const [firn,cleavage,shingle]=useLoader(TextureLoader,terrainMaps);
	const uniforms=useMemo(()=>{
		for(const scan of [firn,cleavage,shingle]){
			scan.wrapS=scan.wrapT=RepeatWrapping;
			scan.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());
		}
		return {...surface.uniforms,firn:{value:firn},cleavage:{value:cleavage},shingle:{value:shingle}};
	},[surface.uniforms,firn,cleavage,shingle,gl]);
	const fog = useMemo(() => new FogExp2("#0b2934", 0.018), []);
	const air = useMemo(() => new Color("#a5bcc4"), []);
	const shallow = useMemo(() => new Color("#144151"), []);
	const canyon = useMemo(() => new Color("#081f2a"), []);
	const abyss = useMemo(() => new Color("#112b35"), []);
	const expeditionFog = useMemo(() => ({
		stone: new Color("#102632"),
		void: new Color("#09202b"),
		cave: new Color("#08090b"),
	}), []);
	const expeditionSky = useMemo(() => ({
		stone: new Vector3(.054,.124,.152),
		void: new Vector3(.018,.060,.087),
		cave: new Vector3(.019,.019,.022),
		tint: new Vector3(),
	}), []);
	const lastWind = useRef(-1);
	useLayoutEffect(()=>{
		const life=new AbortController();
		owner.current=life;
		worldMounted.current=true;
		// Все карты GLB, включая те, что встречаются только за створкой люка, сразу загружаются в GPU.
		const atlas=new Set<Texture>();
		scene.traverse(node=>{
			const mat=(node as Mesh).material;
			if(!mat) return;
			for(const material of Array.isArray(mat)?mat:[mat]){
				for(const entry of Object.values(material)) if(entry instanceof Texture) atlas.add(entry);
			}
		});
		for(const texture of atlas) gl.initTexture(texture);
		controls.current.onBootStage("materials");
		return ()=>{life.abort();worldMounted.current=false;};
	},[scene,gl,worldMounted]);
	const audioReady=useRef(false);
	useEffect(()=>{
		let alive=true;
		prepareAudio().then(()=>{if(alive)audioReady.current=true;},()=>{if(alive)controls.current.onFailure();});
		return ()=>{alive=false;};
	},[]);
	useEffect(()=>{
		scene.fog=fog;
		return ()=>{scene.fog=null;};
	},[scene,fog]);
	useFrame(({ camera }, delta) => {
		if(water.current)water.current.visible=position<3.5;
		if (!(camera instanceof PerspectiveCamera)) return;
		const cameraPosition = warming ? position : nativeProgress.current;
		let nextFov:number;
		const returning = epilogue.current;
		if (!warming && launched.current) {
			turn.current = returning !== null && returning >= surfaceCut ? beaconTurn(returning) : 1;
		} else if(!warming && turn.current<1){
			const now=performance.now();
			const skipIntro = nativeProgress.current>.04 || (location.hash.length>1 && location.hash!=="#surface");
			turnQueuedAt.current ??= now;
			// Запас ограничивает ожидание, если клип перестал выдавать кадры у конца петли.
			if(turnStart.current===null && (skipIntro || surface.canStartTurn() || now-turnQueuedAt.current>=1100)) {
				turnStart.current=now;
				controls.current.onBootStage("turn");
			}
			if(turnStart.current!==null)turn.current=skipIntro ? 1 : Math.min(1,(now-turnStart.current)/2400);
		}
		const rise=warming ? warmRise ?? null : ascent.current;
		const seconds = rise === null && !bridge ? expeditionTime(cameraPosition) : 0;
		expeditionElapsed.current = seconds;
		if(rise!==null){
			const origin=warming ? warmOrigin : ascentOrigin.current;
			nextFov=ascentPose(rise,origin,camera.aspect,camera.position,target);
			const depth=Math.max(0,-camera.position.y);
			if(!warming){
				gl.domElement.dataset.ascentDepth=String(Math.round(depth));
				const stepped=ascentChapter(rise,origin,depth);
				if(risingPosition!==stepped) setRisingPosition(stepped);
			}
		}else{
			if(risingPosition!==null) setRisingPosition(null);
			if(gl.domElement.dataset.ascentDepth!==undefined) delete gl.domElement.dataset.ascentDepth;
			nextFov=(!warming && turn.current<1) || (warming && shot===0)
				? buoyCamera(turn.current,camera.aspect,camera.position,target)
				: seconds > 0
					? expeditionCameraPose(seconds,camera.aspect,camera.position,target)
					: cameraPose(cameraPosition,bridge,camera.aspect,camera.position,target,fixture?.matchedReveal);
			if (!warming && turn.current === 1 && fixture?.previewCamera === "whale-close" && cameraPosition > 1.91 && cameraPosition < 2.2) {
				if (fixture.swim) {
					camera.position.set(-7.4, -9, 5.3);
					target.set(-.2, -9.5, -2);
					nextFov = 56;
				} else {
					camera.position.set(-5.8, -9.1, 5.2);
					target.set(-1.45, -9.65, -.6);
					nextFov = 49;
				}
			}
			if (!warming && turn.current === 1 && fixture?.previewCamera === "ship-keel" && cameraPosition > 4.4 && cameraPosition < 5.06)
				nextFov = wreckKeelPose(camera.aspect, camera.position, target);
			if (!warming && turn.current === 1 && fixture?.previewCamera === "gull-flight" && cameraPosition < .08) {
				const gull = scene.getObjectByName("Herring gull");
				if (gull) {
					target.copy(gull.position);
					camera.position.copy(target).add(gullCameraOffset);
					nextFov = 43;
				}
			}
		}
		if (!warming && returning !== null && returning >= surfaceCut) {
			nextFov = returnCamera(turn.current, camera.aspect, camera.position, target);
		}
		const filming = !warming && returning === null && rise === null && turn.current === 1 && !fixture?.fixedTime && !fixture?.previewCamera;
		if (filming && !reducedMotion) {
			if (!swimmer.current?.parent || !swimmer.current.parent.parent) swimmer.current = scene.getObjectByName("Humpback whale");
			nextFov += operator.frame(camera.position, target, cameraPosition, seconds, camera.aspect, delta,
				time.value, swimmer.current?.position);
		} else operator.reset(cameraPosition);
		camera.lookAt(target);
		if (filming) {
			const view = look.current;
			const strength = seconds > 0 ? expeditionLookStrength(seconds, reducedMotion || view.reducedMotion)
				: reducedMotion ? 0 : .46 * MathUtils.smoothstep(cameraPosition, .6, 1.7) * (1 - MathUtils.smoothstep(cameraPosition, 5.3, 5.9));
			const elapsed = Math.min(delta, .055);
			view.yaw = MathUtils.damp(view.yaw, view.x, 6, elapsed);
			view.pitch = MathUtils.damp(view.pitch, view.y, 6, elapsed);
			camera.rotateY(-view.yaw * .057 * strength);
			camera.rotateX(view.pitch * .035 * strength);
		}
		if (Math.abs(camera.fov - nextFov) > 0.005) {
			camera.fov = nextFov;
			camera.updateProjectionMatrix();
		}
		const desktop = desktopPlane.current;
		if (!warming && desktop) {
			const style = desktop.style;
			if (seconds >= 189) {
				camera.updateMatrixWorld();
				const quad = expeditionLayout.workspace.screenCorners.map(point => {
					screenPoint.fromArray(point).project(camera);
					return [(1 + screenPoint.x) * size.width * .5, (1 - screenPoint.y) * size.height * .5];
				}) as unknown as ScreenQuad;
				const spread = MathUtils.smoothstep(seconds, 220, 229.75);
				const screen = desktopProjection(interpolateQuad(quad, viewportQuad(size.width, size.height), spread), size.width, size.height);
				if (screen) {
					style.setProperty("--screen-projection", screen);
					style.setProperty("--screen-visibility", "visible");
					style.setProperty("--screen-opacity", String(MathUtils.smoothstep(seconds, 189, 195)));
				}
			} else if (style.getPropertyValue("--screen-visibility")) {
				style.removeProperty("--screen-visibility");
				style.removeProperty("--screen-opacity");
				style.removeProperty("--screen-projection");
			}
		}
		uniforms.cinematicWater.value.set(rise === null ? whaleLight : 0, rise === null ? wreckLight : 0);
		const unoccluded = fixture?.unoccluded ?? false;
		const volumeDepth = updateCinematicVolume(uniforms.cinematicWater, shelfSun.current, time.value, balanced, unoccluded);
		if (fixture) {
			const active = rise === null && whaleLight + wreckLight > .01;
			const mark = active ? volumeDepth ? unoccluded ? "unoccluded" : "ready" : "absent" : "off";
			if (gl.domElement.dataset.volumeDepth !== mark) gl.domElement.dataset.volumeDepth = mark;
			const samples = balanced ? "3" : "5";
			if (gl.domElement.dataset.volumeSamples !== samples) gl.domElement.dataset.volumeSamples = samples;
		}
		scene.environmentIntensity = .31 - .19 * attenuation - .085 * cabin - .12 * whaleLight - .034 * wreckLight;
		const depth = Math.max(0, -camera.position.y);
		const deepRift = bridge ? 0 : MathUtils.smoothstep(depth,60,112);
		fog.color
			.copy(shallow)
			.lerp(abyss, MathUtils.smoothstep(depth, 2, 42))
			.lerp(canyon,deepRift)
			.lerp(air, MathUtils.smoothstep(camera.position.y, -1, 1.4));
		// В верхнем слое рассеяние отделяет дальний лёд и редеет у судна.
		const upperScatter = MathUtils.smoothstep(depth, .5, 4) * (1 - MathUtils.smoothstep(depth, 20, 46));
		const passage = MathUtils.smoothstep(depth, 18, 30) * (1 - MathUtils.smoothstep(depth, 49, 55));
		const seaDensity = .025 + .008 * MathUtils.smoothstep(depth, 3, 36) + .004 * upperScatter - .012 * passage - .007 * deepRift;
		fog.density = MathUtils.lerp(.005, seaDensity, 1 - MathUtils.smoothstep(camera.position.y, -.7, 1.25));
		const backdrop = uniforms.expeditionBackdrop.value;
		backdrop.w = 0;
		if (seconds > 0) {
			const level = expeditionLayout.surface.level;
			const cave = MathUtils.smoothstep(seconds, 164, 170) * MathUtils.smoothstep(camera.position.y, level - .6, level + .55);
			const intoVoid = MathUtils.smoothstep(seconds, 86, 109);
			fog.color
				.lerp(expeditionFog.stone, MathUtils.smoothstep(seconds, 0, 19))
				.lerp(expeditionFog.void, intoVoid)
				.lerp(expeditionFog.cave, cave);
			fog.density = MathUtils.lerp(fog.density, .012, MathUtils.smoothstep(seconds, 12, 97));
			fog.density = MathUtils.lerp(fog.density, .023, cave);
			const tint = expeditionSky.tint.copy(expeditionSky.stone).lerp(expeditionSky.void, intoVoid).lerp(expeditionSky.cave, cave);
			const scatter = MathUtils.smoothstep(seconds, 98, 111) * (1 - MathUtils.smoothstep(seconds, 123, 137));
			backdrop.set(tint.x, tint.y + .058 * scatter, tint.z + .068 * scatter, MathUtils.smoothstep(seconds, 10, 40));
			const reading = expeditionReading(seconds, depth, camera.position.y >= level);
			if (!warming && lastReading.current !== reading) {
				lastReading.current = reading;
				controls.current.onExpeditionDepth(reading);
			}
		}
		if (!warming && position < 1.35 && uniforms.time.value-lastWind.current >= .4) {
			lastWind.current=uniforms.time.value;
			window.dispatchEvent(new CustomEvent("artyx:wind",{detail:surfaceGust(uniforms.time.value)}));
		}
		if(!warming && turn.current===1 && !launched.current){
			launched.current=true;
			gl.domElement.dataset.sceneReady="true";
			controls.current.onBootStage("ready");
		}
		const key = cameraPosition.toFixed(3) + (bridge ? "b" : "e");
		if (gl.domElement.dataset.pose !== key) gl.domElement.dataset.pose = key;
	}, -2);
	useFrame((_, delta) => {
		if (!launched.current || document.hidden || !gl.info.render.frame || delta <= 0 || delta > .45) return;
		const sample = sampling.current;
		const now = performance.now();
		sample.frames.push(delta * 1000);
		if (sample.frames.length > 60) sample.frames.shift();
		if (sample.frames.length < 6 || now - sample.last < 1000) return;
		sample.last = now;
		const sorted = [...sample.frames].sort((a, b) => a - b);
		const { render, memory } = gl.info;
		rendererMetrics.sample({
			time: Date.now(), frameMs: sorted.reduce((total, frame) => total + frame, 0) / sorted.length,
			p95Ms: sorted[Math.ceil(sorted.length * .95) - 1], calls: render.calls, triangles: render.triangles,
			geometries: memory.geometries, textures: memory.textures, dpr: gl.getPixelRatio(), quality: balanced ? "balanced" : "high",
		});
	}, -1);
	useFrame(({camera, setDpr, viewport}, delta)=>{
		if(!(camera instanceof PerspectiveCamera)) return;
		if(!warming){
			const quality = resolution.current;
			if (launched.current && !fixture?.fixedTime && !quality.reduced) {
				// После фоновой паузы начинаем измерять заново. Короткий сбой не меняет размер буфера.
				if (document.hidden || delta > .25) quality.slowSeconds = 0;
				else {
					const pressure = delta >= .038 ? Math.min(delta, .08) : -2 * delta;
					quality.slowSeconds = Math.max(0, quality.slowSeconds + pressure);
				}
				if (quality.slowSeconds >= 1.6) {
					quality.reduced = true;
					const nextDpr = viewport.dpr * .82;
					setDpr(nextDpr);
					onDprReduced(nextDpr);
				}
			}
			gl.render(scene,camera);
			return;
		}
		const signal=owner.current?.signal;
		if(!signal || signal.aborted) return;
		try{
			if(work.started!==shot){
				work.started=shot;
				compileVisible(gl,scene,camera,work.compiled).then(()=>{
					if(!signal.aborted)work.settled=shot;
				},()=>{if(!signal.aborted)controls.current.onFailure();});
			}
			if(work.settled===shot && !work.finished){
				// Настоящий draw подготавливает VAO, текстуры morph targets и глубину теней.
				// Малый viewport оставляет неизменным цветовой профиль основного framebuffer.
				gl.getViewport(previousViewport);
				gl.setViewport(0,0,112,72);
				if(position===0 || position===3 || (bridge && position===6))gl.shadowMap.needsUpdate=true;
				try{drawWarmFrame(gl,scene,camera,work.uploaded);}finally{gl.setViewport(previousViewport);}
				work.settled=-1;
				gl.domElement.dataset.warmShots=String(shot+1);
				if(shot===warmShots.length-1){
					work.finished=true;
					finishUploads(gl,signal).then(()=>{
						if(!signal.aborted)work.settled=warmShots.length;
					},()=>{if(!signal.aborted)controls.current.onFailure();});
				}else setShot(shot+1);
			}
			if(work.finished && work.settled===warmShots.length && audioReady.current) setShot(warmShots.length);
			// Во время пробных кадров видны только вода, небо, фонарь и его рабочее отражение.
			// Камера буя использует тот же canvas, тот же материал воды и те же часы.
			drawBuoy();
		}catch{controls.current.onFailure();}
	},1);
	return (
		<>
			<Environment uniforms={uniforms} balanced={balanced} reflection={reflection} />
			<group visible={legacyEnvironment}>
				<hemisphereLight
					color="#d5f4fd"
					groundColor="#274654"
					intensity={(1.27 - attenuation * .46 - cabin * .49 - .66 * shallows - .30 * whaleLight - .31 * wreckLight) * legacyLight}
				/>
				<primitive object={shelfTarget} />
				<directionalLight ref={shelfSun} target={shelfTarget} position={[33,29,-42]}
					color="#b4e9f1" intensity={2.65 * shallows + 1.25 * whaleLight} castShadow
					shadow-mapSize={balanced ? [1024,1024] : [2048,2048]}
					shadow-camera-left={-49} shadow-camera-right={49}
					shadow-camera-top={37} shadow-camera-bottom={-62}
					shadow-camera-near={1} shadow-camera-far={150} shadow-normalBias={.045} shadow-bias={-.00018}
				/>
				<primitive object={shipCenter} />
				<directionalLight
					target={shipCenter}
					position={[-14, -24, 4]}
					color={position < 1 ? "#f2f9ff" : "#c9ecf1"}
					intensity={(2.1 - attenuation * .65 - 1.15 * shallows + whaleKey - .17 * whaleLight + 1.26 * wreckLight) * legacyLight}
					castShadow
					shadow-intensity={position > 2.65 ? 1 : 0}
					shadow-mapSize={balanced ? [1024, 1024] : [2048, 2048]}
					shadow-camera-left={-17}
					shadow-camera-right={17}
					shadow-camera-top={14}
					shadow-camera-bottom={-14}
					shadow-camera-far={55}
					shadow-normalBias={0.024}
					shadow-bias={-0.0003}
				/>
				<directionalLight
					position={[4, 7, -18]}
					color="#a8edff"
					intensity={(1.36 + attenuation * .37 - cabin * 1.5 - .78 * shallows - .36 * whaleLight - .92 * wreckLight) * legacyLight}
				/>
				<group visible={position<2.5}><DriftIce uniforms={uniforms} /></group>
				<Fracture position={position} bridge={bridge} warming={warming} time={time} reducedMotion={reducedMotion}/>
				<group visible={position>2.6}><CoastalShelf water={uniforms.cinematicWater} /></group>
				<group visible={position>3.15 && position<5.75 && wreckLight<legacyShaftFadeEnd}>
					<UnderIceShafts time={time} cinematicWater={uniforms.cinematicWater} />
				</group>
				<CinematicParticles balanced={balanced} water={uniforms.cinematicWater} visible={whaleLight+wreckLight>.01} />
				<group visible={position>.65 && position<5.75}><Krill balanced={balanced} time={time} /></group>
				<Rift position={position} bridge={bridge || !legacyEnvironment} time={uniforms.time} balanced={balanced} lightScale={riftLight} />
				<Benthos balanced={balanced} time={time} position={position} />
				<Creatures position={position} bridge={bridge} clock={uniforms.time} cinematicWater={uniforms.cinematicWater}
					balanced={balanced} warming={warming} rising={risingPosition!==null}/>
				<Wreck reduced={reducedMotion} position={position} bridge={bridge} time={uniforms.time} cinematicWater={uniforms.cinematicWater}
					warming={warming || risingPosition!==null}/>
				<group visible={position>4}><CabinCurrent balanced={balanced} time={time} /></group>
			</group>
			<ExpeditionGreybox legacyEnvironment={legacyEnvironment} elapsed={expeditionElapsed} backdrop={uniforms.expeditionBackdrop}
				clock={uniforms.time} balanced={balanced} reducedMotion={reducedMotion} />
		</>
	);
}

function Voyage(props:Props & RenderQuality){
	const gl=useThree(s=>s.gl);
	const small=props.smallSky || gl.capabilities.maxTextureSize<8192;
	const start=useCallback(()=>fetchAssets(small),[small]);
	useEffect(()=>{
		const canvas=gl.domElement;
		const lost=(event:Event)=>{event.preventDefault();props.onFailure();};
		canvas.addEventListener("webglcontextlost",lost);
		return ()=>canvas.removeEventListener("webglcontextlost",lost);
	},[gl,props.onFailure]);
	return <Surface introVideo={props.introVideo} balanced={props.balanced} skyPath={skyTexture(small)} lightPath={lightMapPath} startLoading={start} onFailure={props.onFailure}>
		{surface=><World {...props} surface={surface}/>}
	</Surface>;
}

export default function Ocean(props: Props) {
	const [mobile]=useState(()=>window.innerWidth<760);
	const balanced = props.graphics === "balanced" || props.graphics === "auto" && mobile;
	const [reducedDpr, setReducedDpr] = useState<number>();
	useEffect(() => setReducedDpr(undefined), [balanced]);
	const failure=useMemo(()=>()=>{clearAssets();props.onFailure();},[props.onFailure]);
	return (
		<Boundary report={failure}>
			<Canvas
				frameloop={props.paused ? "never" : "always"}
				shadows={{ type: PCFShadowMap, autoUpdate: false }}
				camera={{ near: 0.045, far: 510, position: [0, 2, 18], fov: 48 }}
				dpr={reducedDpr ?? (balanced ? [1,1.5] : [1,2])}
				onCreated={({gl})=>{
					useLoader.preload(MeshoptModelLoader,buoyModelPath);
					useLoader.preload(HDRLoader,lightMapPath);
					useLoader.preload(TextureLoader,skyTexture(mobile || gl.capabilities.maxTextureSize<8192));
					gl.debug.onShaderError=(context, program, vertex, fragment)=>{
						if (process.env.NEXT_PUBLIC_SCENE_TEST === "1") {
							console.error("WebGL", context.getProgramInfoLog(program), context.getShaderInfoLog(vertex), context.getShaderInfoLog(fragment));
						}
						failure();
					};
				}}
				gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
			>
				<Suspense fallback={null}>
					<Voyage {...props} balanced={balanced} smallSky={mobile} onDprReduced={setReducedDpr} onFailure={failure} />
				</Suspense>
			</Canvas>
		</Boundary>
	);
}
