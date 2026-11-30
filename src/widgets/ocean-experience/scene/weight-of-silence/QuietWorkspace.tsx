import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Mesh, MeshStandardMaterial, Object3D } from "three";
import { assetPath } from "../../../../shared/asset";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { expeditionLayout } from "./layout";

export const expeditionWorkspacePath = assetPath("/models/weight-of-silence/workspace.glb");
export const expeditionIslandPath = assetPath("/models/weight-of-silence/island.glb");

export function QuietWorkspace() {
	const room = useLoader(MeshoptModelLoader, expeditionWorkspacePath);
	const rock = useLoader(MeshoptModelLoader, expeditionIslandPath);
	const { roomRoot, screen, lampTarget } = useMemo(() => {
		const roomRoot = room.scene.clone();
		const display = roomRoot.getObjectByName("DisplaySurface");
		if (!(display instanceof Mesh) || !(display.material instanceof MeshStandardMaterial)) {
			throw new Error("Не найден материал дисплея рабочего места");
		}
		const screen = display.material.clone();
		screen.emissive.set("#243748");
		screen.emissiveIntensity = .48;
		display.material = screen;
		const lampTarget = new Object3D();
		lampTarget.position.set(212.68, -172.392, -326.295);
		return { roomRoot, screen, lampTarget };
	}, [room]);
	useEffect(() => () => screen.dispose(), [screen]);

	return <>
		<primitive object={rock.scene} position={expeditionLayout.workspace.island} />
		<primitive object={roomRoot} position={expeditionLayout.workspace.origin} />
		<primitive object={lampTarget} />
		<spotLight position={expeditionLayout.workspace.lamp} target={lampTarget}
			color="#ffd3a1" intensity={20} distance={7} angle={.92} penumbra={.96} />
	</>;
}
