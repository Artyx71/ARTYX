import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Mesh, MeshStandardMaterial, Object3D, type Material } from "three";
import { assetPath } from "../../../../shared/asset";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { shadeBasalt } from "./Basalt";
import { DeskDetails, shadeDesk } from "./DeskDetails";
import { expeditionLayout } from "./layout";
import { applyDissolution, dissolutionAt } from "./dissolve-field";

export const expeditionWorkspacePath = assetPath("/models/weight-of-silence/workspace.glb");
export const expeditionIslandPath = assetPath("/models/weight-of-silence/island.glb");

export function QuietWorkspace({ elapsed, clock, reducedMotion }: {
	elapsed: { readonly current: number };
	clock: { readonly value: number };
	reducedMotion: boolean;
}) {
	const room = useLoader(MeshoptModelLoader, expeditionWorkspacePath);
	const rock = useLoader(MeshoptModelLoader, expeditionIslandPath);
	const anisotropy = useThree(state => Math.min(8, state.gl.capabilities.getMaxAnisotropy()));
	const { roomRoot, islandRoot, materials, progress, lampTarget } = useMemo(() => {
		const roomRoot = room.scene.clone();
		const islandRoot = rock.scene.clone();
		const materials = new Map<Material, Material>();
		const progress = { value: 0 };
		function clone(material: Material) {
			const cached = materials.get(material);
			if (cached) return cached;
			const copy = material.clone();
			if (copy instanceof MeshStandardMaterial) {
				applyDissolution(copy, progress);
				shadeDesk(copy);
				shadeBasalt(copy);
			}
			materials.set(material, copy);
			return copy;
		}
		for (const root of [roomRoot, islandRoot]) root.traverse(node => {
			if (node instanceof Mesh) node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material);
		});
		const display = roomRoot.getObjectByName("DisplaySurface");
		if (!(display instanceof Mesh) || !(display.material instanceof MeshStandardMaterial)) {
			throw new Error("Не найден материал дисплея рабочего места");
		}
		const screen = display.material;
		screen.emissive.set("#243748");
		screen.emissiveIntensity = .48;
		const notebook = roomRoot.getObjectByName("NotebookPaper");
		if (notebook instanceof Mesh && notebook.material instanceof MeshStandardMaterial) {
			notebook.material.color.multiplyScalar(.43);
			if (notebook.material.map) notebook.material.map.anisotropy = anisotropy;
		}
		display.material = screen;
		const lampTarget = new Object3D();
		lampTarget.position.set(212.68, -172.392, -326.295);
		return { roomRoot, islandRoot, materials, progress, lampTarget };
	}, [anisotropy, rock, room]);
	useEffect(() => () => { for (const material of materials.values()) material.dispose(); }, [materials]);
	useFrame(() => { progress.value = dissolutionAt(elapsed.current); });

	return <>
		<primitive object={islandRoot} position={expeditionLayout.workspace.island} />
		<primitive object={roomRoot} position={expeditionLayout.workspace.origin} />
		<DeskDetails clock={clock} reducedMotion={reducedMotion} progress={progress} anisotropy={anisotropy} />
		<primitive object={lampTarget} />
		<spotLight position={expeditionLayout.workspace.lamp} target={lampTarget}
			color="#ffd3a1" intensity={11.8} distance={7} angle={.92} penumbra={.96} />
	</>;
}
