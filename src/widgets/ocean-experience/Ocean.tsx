"use client";

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Color, FogExp2, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { cameraPose } from "./scene/camera/route";
import { makeNoise } from "./scene/environment/optics";
import { Environment } from "./scene/environment/Environment";
import Water from "./scene/water/Water";
import Creatures from "./scene/creatures/Creatures";
import Wreck from "./scene/wreck/Wreck";

type Props = { position: number; bridge: boolean; onFailure: () => void };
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

function World({ position, bridge, onFailure }: Props) {
	const { gl, size, scene } = useThree();
	const balanced = size.width < 760;
	const target = useMemo(() => new Vector3(), []);
	const uniforms = useMemo(() => ({ time: { value: 0 }, grain: { value: makeNoise() } }), []);
	const fog = useMemo(() => new FogExp2("#0b2934", 0.018), []);
	const air = useMemo(() => new Color("#a5bcc4"), []);
	const shallow = useMemo(() => new Color("#185968"), []);
	const abyss = useMemo(() => new Color("#112b35"), []);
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
		return () => {
			canvas.removeEventListener("webglcontextlost", handle);
			scene.fog = null;
		};
	}, [gl, onFailure, fog, scene]);
	useEffect(
		() => () => {
			uniforms.grain.value.dispose();
		},
		[uniforms],
	);
	useFrame(({ camera }, dt) => {
		if (!(camera instanceof PerspectiveCamera)) return;
		const nextFov = cameraPose(position, bridge, camera.aspect, camera.position, target);
		camera.lookAt(target);
		if (Math.abs(camera.fov - nextFov) > 0.005) {
			camera.fov = nextFov;
			camera.updateProjectionMatrix();
		}
		const depth = Math.max(0, -camera.position.y);
		fog.color
			.copy(shallow)
			.lerp(abyss, MathUtils.smoothstep(depth, 2, 42))
			.lerp(air, MathUtils.smoothstep(camera.position.y, -1, 1.4));
		fog.density = 0.006 + 0.014 * MathUtils.smoothstep(depth, 0, 36);
		if (bridge && position > 6) fog.density *= 1 - 0.78 * MathUtils.smoothstep(position, 6, 7);
		if (!document.hidden)
			uniforms.time.value = forcedTime.current ?? uniforms.time.value + Math.min(0.055, dt);
		gl.domElement.dataset.sceneReady = "true";
		const key = position.toFixed(3) + (bridge ? "b" : "e");
		if (gl.domElement.dataset.pose !== key) gl.domElement.dataset.pose = key;
	}, -2);
	return (
		<>
			<hemisphereLight args={["#d5f4fd", "#355364", 1.35]} />
			<directionalLight position={[-16, 24, 6]} color="#f2f9ff" intensity={2.25} />
			<directionalLight position={[4, 7, -18]} color="#a8edff" intensity={1.45} />
			<Environment uniforms={uniforms} balanced={balanced} />
			{position < 3.5 && <Water uniforms={uniforms} balanced={balanced} />}
			<Creatures position={position} bridge={bridge} />
			<Wreck position={position} bridge={bridge} />
		</>
	);
}

export default function Ocean(props: Props) {
	return (
		<Boundary report={props.onFailure}>
			<Canvas
				camera={{ near: 0.045, far: 510, position: [0, 2, 18], fov: 48 }}
				dpr={[1, typeof window !== "undefined" && window.innerWidth < 760 ? 1.15 : 1.5]}
				gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
			>
				<Suspense fallback={null}>
					<World {...props} />
				</Suspense>
			</Canvas>
		</Boundary>
	);
}
