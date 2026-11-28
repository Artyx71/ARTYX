"use client";

import { Suspense, useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Surface, type SurfaceState } from "../../src/widgets/ocean-experience/scene/Surface";

declare global {
	interface Window {
		takeBuoyFrame?: (phase: number) => Promise<string>;
	}
}

function Capture({ surface }: { surface: SurfaceState }) {
	const phase = useRef(.45);
	const complete = useRef<((data: string) => void) | null>(null);
	useEffect(() => {
		window.takeBuoyFrame = (next: number) => {
			phase.current = next;
			return new Promise(resolve => { complete.current = resolve; });
		};
		return () => { delete window.takeBuoyFrame; };
	}, []);
	// Между ходом часов поверхности и обновлением наклона корпуса выставляем время кадра.
	useFrame(() => { surface.uniforms.time.value = phase.current; }, -2);
	useFrame(({ gl }) => {
		if (complete.current) {
			complete.current(gl.domElement.toDataURL("image/jpeg", .93));
			complete.current = null;
		}
	}, 2);
	return null;
}

export default function LoopScene() {
	const small = window.innerWidth < 760;
	return <div style={{position:"fixed",inset:0}}>
		<Canvas dpr={1} camera={{near:.045,far:510,position:[0,2,18],fov:48}}
			gl={{alpha:false,antialias:true,powerPreference:"high-performance"}}>
			<Suspense fallback={null}>
				<Surface introVideo={{current:null}} balanced={small} skyPath={small ? "/textures/polar-sky-2k.webp" : "/textures/polar-sky.webp"}
					lightPath="/textures/overcast-light.hdr" startLoading={()=>{}}
					onFailure={()=>{throw Error("Не удалось нарисовать поверхность");}}>
					{surface=><Capture surface={surface}/>}
				</Surface>
			</Suspense>
		</Canvas>
	</div>;
}
