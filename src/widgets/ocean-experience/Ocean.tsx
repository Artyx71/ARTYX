"use client";

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import {
	Color,
	FogExp2,
	MathUtils,
	Object3D,
	TextureLoader,
	RepeatWrapping,
	PCFShadowMap,
	EquirectangularReflectionMapping,
	Matrix4,
	WebGLRenderTarget, LinearMipmapLinearFilter,
	UniformsUtils,
	UniformsLib,
	type DirectionalLight,
	PerspectiveCamera,
	Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { cameraPose } from "./scene/camera/route";
import { makeNoise } from "./scene/environment/optics";
import { UnderIceShafts } from "./scene/environment/underIce";
import { Rift } from "./scene/environment/Rift";
import { Environment } from "./scene/environment/Environment";
import { Krill } from "./scene/environment/Krill";
import { DriftIce } from "./scene/environment/DriftIce";
import Benthos from "./scene/environment/Benthos";
import { CoastalShelf } from "./scene/environment/CoastalShelf";
import CabinCurrent from "./scene/environment/CabinCurrent";
import { surfaceGust } from "./scene/water/wind";
import Water from "./scene/water/Water";
import Creatures from "./scene/creatures/Creatures";
import Wreck from "./scene/wreck/Wreck";

const terrainMaps = ["/textures/firn.webp", "/textures/cleavage.webp", "/textures/shingle.webp"];
const lightMapPath = "/textures/overcast-light.hdr";
if (typeof window !== "undefined") {
	useLoader.preload(TextureLoader, terrainMaps);
	useLoader.preload(HDRLoader, lightMapPath);
	useLoader.preload(GLTFLoader, "/models/iceberg.glb");
}

type Props = { position: number; nativeProgress: {readonly current: number}; bridge: boolean; onFailure: () => void };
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

function World({ position, nativeProgress, bridge, onFailure }: Props) {
	const { gl, size, scene } = useThree();
	const balanced = size.width < 760;
	const target = useMemo(() => new Vector3(), []);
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
	useEffect(() => {
		if (shelfSun.current) shelfSun.current.shadow.needsUpdate = true;
		gl.shadowMap.needsUpdate = true;
	}, [gl, balanced]);
	const underwater = MathUtils.smoothstep(position, .80, 1.50);
	const shallows = underwater * (1 - MathUtils.smoothstep(position, 3.3, 4.0));
	const attenuation = MathUtils.smoothstep(position, 0.8, 5);
	const cabin = bridge ? MathUtils.smoothstep(position, 6, 7.5) : 0;
	const smallSky = balanced || gl.capabilities.maxTextureSize < 8192;
	const skyMap = useLoader(TextureLoader, smallSky ? "/textures/polar-sky-2k.webp" : "/textures/polar-sky.webp");
	const lightMap = useLoader(HDRLoader, lightMapPath);
	const [firn, cleavage, shingle] = useLoader(TextureLoader, terrainMaps);
	const reflectionWidth = Math.min(2048, Math.ceil(size.width * .65));
	const reflectionHeight = Math.min(1536, Math.ceil(size.height * .65));
	const reflection = useMemo(
		() => new WebGLRenderTarget(reflectionWidth, reflectionHeight,{ generateMipmaps:true, minFilter:LinearMipmapLinearFilter }),
		[reflectionWidth, reflectionHeight],
	);
	const time = useMemo(() => ({ value: 0 }), []);
	const noise = useMemo(makeNoise, []);
	const uniforms = useMemo(() => {
		for (const scan of [firn, cleavage, shingle]) {
			scan.wrapS = scan.wrapT = RepeatWrapping;
			scan.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
		}
		skyMap.wrapS = RepeatWrapping;
		return {
			...UniformsUtils.clone(UniformsLib.fog),
			time,
			grain: { value: noise },
			clouds: { value: skyMap },
			firn: { value: firn },
			cleavage: { value: cleavage },
			shingle: { value: shingle },
			iceReflection: { value: reflection.texture },
			reflectionVP: { value: new Matrix4() },
		};
	}, [time, noise, skyMap, firn, cleavage, shingle, gl, reflection]);
	const fog = useMemo(() => new FogExp2("#0b2934", 0.018), []);
	const air = useMemo(() => new Color("#a5bcc4"), []);
	const shallow = useMemo(() => new Color("#144151"), []);
	const canyon = useMemo(() => new Color("#09232d"), []);
	const abyss = useMemo(() => new Color("#112b35"), []);
	const lastWind = useRef(-1);
	const forcedTime = useRef<number | null>(null);
	useEffect(() => {
		if (process.env.NEXT_PUBLIC_SCENE_TEST === "1") {
			const t = new URLSearchParams(window.location.search).get("time");
			if (t !== null && Number.isFinite(Number(t)))
				forcedTime.current = Math.max(0, Number(t));
		}
		const handle = (event: Event) => {
			event.preventDefault();
			onFailure();
		};
		const canvas = gl.domElement;
		canvas.addEventListener("webglcontextlost", handle);
		scene.fog = fog;
		lightMap.mapping = EquirectangularReflectionMapping;
		scene.environment = lightMap;
		scene.environmentRotation.y = -.8;
		return () => {
			canvas.removeEventListener("webglcontextlost", handle);
			scene.fog = null;
			scene.environment = null;
		};
	}, [gl, onFailure, fog, scene, lightMap]);
	useEffect(() => () => noise.dispose(), [noise]);
	useEffect(() => () => reflection.dispose(), [reflection]);
	useFrame(({ camera }, dt) => {
		if (!(camera instanceof PerspectiveCamera)) return;
		const cameraPosition = nativeProgress.current;
		const nextFov = cameraPose(cameraPosition, bridge, camera.aspect, camera.position, target);
		camera.lookAt(target);
		if (Math.abs(camera.fov - nextFov) > 0.005) {
			camera.fov = nextFov;
			camera.updateProjectionMatrix();
		}
		scene.environmentIntensity = .31 - .19 * attenuation - .085 * cabin;
		const depth = Math.max(0, -camera.position.y);
		const deepRift = bridge ? 0 : MathUtils.smoothstep(depth,60,112);
		fog.color
			.copy(shallow)
			.lerp(abyss, MathUtils.smoothstep(depth, 2, 42))
			.lerp(canyon,deepRift)
			.lerp(air, MathUtils.smoothstep(camera.position.y, -1, 1.4));
		// У нижнего края айсберга боковой свет отделяет грани от синей глубины.
		const passage = MathUtils.smoothstep(depth, 18, 30) * (1 - MathUtils.smoothstep(depth, 49, 55));
		const seaDensity = .025 + .008 * MathUtils.smoothstep(depth, 3, 36) - .012*passage - .009*deepRift;
		fog.density = MathUtils.lerp(.005, seaDensity, 1 - MathUtils.smoothstep(camera.position.y, -.7, 1.25));
		if (!document.hidden)
			uniforms.time.value = forcedTime.current ?? uniforms.time.value + Math.min(0.055, dt);
		if (position < 1.35 && uniforms.time.value-lastWind.current >= .4) {
			lastWind.current=uniforms.time.value;
			window.dispatchEvent(new CustomEvent("artyx:wind",{detail:surfaceGust(uniforms.time.value)}));
		}
		gl.domElement.dataset.sceneReady = "true";
		const key = cameraPosition.toFixed(3) + (bridge ? "b" : "e");
		if (gl.domElement.dataset.pose !== key) gl.domElement.dataset.pose = key;
	}, -2);
	return (
		<>
			<hemisphereLight
				color="#d5f4fd"
				groundColor="#274654"
				intensity={1.27 - attenuation * .46 - cabin * .49 - .66 * shallows}
			/>
			<primitive object={shelfTarget} />
			<directionalLight ref={shelfSun} target={shelfTarget} position={[33,29,-42]}
				color="#b4e9f1" intensity={2.65*shallows} castShadow
				shadow-mapSize={balanced ? [1024,1024] : [2048,2048]}
				shadow-camera-left={-35} shadow-camera-right={35}
				shadow-camera-top={32} shadow-camera-bottom={-32}
				shadow-camera-near={1} shadow-camera-far={118} shadow-normalBias={.045} shadow-bias={-.00018}
			/>
			<primitive object={shipCenter} />
			<directionalLight
				target={shipCenter}
				position={[-14, -24, 4]}
				color={position < 1 ? "#f2f9ff" : "#c9ecf1"}
				intensity={2.1 - attenuation * .65 - 1.15 * shallows}
				castShadow={position > 2.65}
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
				intensity={1.36 + attenuation * .37 - cabin * 1.5 - .78 * shallows}
			/>
			<Environment uniforms={uniforms} balanced={balanced} reflection={reflection} />
			{position < 3.5 && <Water uniforms={uniforms} balanced={balanced} />}
			{position < 2.5 && <DriftIce uniforms={uniforms} />}
			{position > 2.6 && <Suspense fallback={null}><CoastalShelf /></Suspense>}
			{position > 3.15 && position < 5.75 && <UnderIceShafts time={time} />}
			{position > .65 && position < 5.75 && <Krill balanced={balanced} time={time} />}
			<Rift position={position} bridge={bridge} time={uniforms.time} />
			<Benthos balanced={balanced} time={time} position={position} />
			<Creatures position={position} bridge={bridge} clock={uniforms.time} />
			<Wreck position={position} bridge={bridge} time={uniforms.time} />
			{position > 4 && <CabinCurrent balanced={balanced} time={uniforms.time} />}
		</>
	);
}

export default function Ocean(props: Props) {
	return (
		<Boundary report={props.onFailure}>
			<Canvas
				shadows={{ type: PCFShadowMap, autoUpdate: false }}
				camera={{ near: 0.045, far: 510, position: [0, 2, 18], fov: 48 }}
				dpr={[1.25, 3]}
				gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
			>
				<Suspense fallback={null}>
					<World {...props} />
				</Suspense>
			</Canvas>
		</Boundary>
	);
}
