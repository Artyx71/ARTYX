"use client";

import { Suspense, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import { AdditiveBlending, Group, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const SHIP_ORIGIN: [number, number, number] = [0, -49, -6];
export const SHIP_ROTATION: [number, number, number] = [0.16, 0, -0.1];

function Model({ file }: { file: string }) {
	const { scene } = useLoader(GLTFLoader, file);
	return <primitive object={scene} />;
}

type Props = { position: number; bridge: boolean };

export default function Wreck({ position, bridge }: Props) {
	const ship = useRef<Group>(null);
	const screen = useMemo(() => [new Vector3(), new Vector3(), new Vector3(), new Vector3()], []);
	const projection = useRef({ position: -1, width: 0, height: 0 });
	useFrame(({ camera, size }) => {
		if (!bridge || position < 7 || !ship.current) return;
		const previous = projection.current;
		if (
			previous.position === position &&
			previous.width === size.width &&
			previous.height === size.height
		)
			return;
		projection.current = { position, width: size.width, height: size.height };
		camera.updateMatrixWorld();
		const [left, right, top, bottom] = screen;
		left.set(-1.605, 1.35, -2.648);
		right.set(-0.135, 1.35, -2.648);
		top.set(-0.87, 1.765, -2.648);
		bottom.set(-0.87, 0.935, -2.648);
		for (const point of screen) {
			ship.current.localToWorld(point).project(camera);
		}
		const x = (50 + (left.x + right.x) * 25).toFixed(3) + "vw";
		const y = (50 - (top.y + bottom.y) * 25).toFixed(3) + "vh";
		const width = ((right.x - left.x) * 50).toFixed(3) + "vw";
		const height = ((top.y - bottom.y) * 50).toFixed(3) + "vh";
		const roll =
			(
				(Math.atan2((left.y - right.y) * size.height, (right.x - left.x) * size.width) *
					180) /
				Math.PI
			).toFixed(2) + "deg";
		const values = [x, y, width, height, roll];
		const style = document.documentElement.style;
		["--crt-x", "--crt-y", "--crt-width", "--crt-height", "--crt-roll"].forEach((key, i) =>
			style.setProperty(key, values[i]),
		);
	});

	if (position < 2.7) return null;
	return (
		<group ref={ship} position={SHIP_ORIGIN} rotation={SHIP_ROTATION}>
			<Suspense fallback={null}>
				<Model file="/models/wreck-exterior.glb" />
			</Suspense>
			{position > 4.95 && (
				<Suspense fallback={null}>
					<Model file="/models/wreck-interior.glb" />
				</Suspense>
			)}
			<mesh position={[0.91, 2.23, 3.12]}>
				<planeGeometry args={[1.5, 1.5]} />
				<shaderMaterial
					transparent
					depthWrite={false}
					blending={AdditiveBlending}
					vertexShader={`varying vec2 tex;
						void main(){ tex=uv; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); p.xy+=position.xy; gl_Position=projectionMatrix*p; }`}
					fragmentShader={`varying vec2 tex;
						void main(){ float r=length(tex-.5)*2.; float glow=exp(-6.*r*r)*(1.-smoothstep(.65,1.,r)); gl_FragColor=vec4(1.,.42,.07,.53*glow); }`}
				/>
			</mesh>
			<pointLight
				position={[0.88, 2.1, 3.34]}
				color="#ffbf74"
				intensity={8}
				distance={5.2}
				decay={1.65}
			/>
			{position > 4.95 && (
				<>
					<pointLight
						position={[-0.65, 2.31, 1.56]}
						color="#ffd7a0"
						intensity={6}
						distance={4.5}
					/>
					<pointLight
						position={[-2.13, 2.25, -2.35]}
						color="#ffc07c"
						intensity={9}
						distance={6.2}
					/>
					<pointLight
						position={[1.87, 2.05, -2.69]}
						color="#68b5cc"
						intensity={4.4}
						distance={6}
					/>
				</>
			)}
		</group>
	);
}
