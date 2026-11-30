import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
	BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, HemisphereLight, IcosahedronGeometry, MathUtils, Matrix4,
	Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SpotLight,
	SRGBColorSpace, TextureLoader, Vector3, type Vector4,
} from "three";
import { assetPath } from "../../../../shared/asset";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { DescentRock } from "./DescentRock";
import { expeditionLayout } from "./layout";

type Point = readonly [number, number, number];
type Mass = [position: Point, scale: Point, rotation?: Point];

export const expeditionMonolithsPath = assetPath("/models/weight-of-silence/monoliths.glb");
export const expeditionGuardianPath = assetPath("/models/weight-of-silence/guardian.glb");
export const expeditionMarkPath = assetPath("/textures/weight-of-silence/mark.svg");

// Площадка знака на WS_Monolith_05 остаётся открытой между скальными стенами.
const slabNormal = new Vector3(-.2593442, .0279268, .9653811).normalize();
const slabUp = new Vector3(.0072455, .9996099, -.0269705).normalize();
const markPosition = new Vector3(32.0055771, -222.7999725, -100.2128525).addScaledVector(slabNormal, .014);
const markRotation = new Quaternion().setFromRotationMatrix(
	new Matrix4().makeBasis(new Vector3().crossVectors(slabUp, slabNormal).normalize(), slabUp, slabNormal),
);
const markTint = new Color(2.4, 2.2, 2);

const distantForms: Mass[] = [
	[[104, -231, -168], [5.4, .56, .74], [0, -.3, -.32]],
	[[128, -200, -211], [7.6, .39, .92], [.5, .2, .28]],
	[[159, -221, -249], [5.9, .34, 1.18], [.2, -.17, -.4]],
];

const caveRocks: Mass[] = [
	[[154, -176, -289], [11, 9, 18], [.18, -.23, .3]],
	[[199, -183, -285], [9, 6, 13], [.13, -.67, -.15]],
];

const [islandX, islandY, islandZ] = expeditionLayout.workspace.island;
const islandRocks: Mass[] = [
	[[islandX, islandY - .37, islandZ - .32], [3.5, 1.55, 2.61], [0, .09, -.04]],
	[[islandX - .2, islandY + .47, islandZ - .3], [2.22, .43, 1.78]],
];

const leadingFragments: Mass[] = [
	[[-3.4, .4, .2], [2.45, .55, .82], [.17, .42, -.14]],
	[[.3, -.35, -.64], [1.71, .44, .54], [.22, .58, -.35]],
	[[3.48, -1.32, -1.66], [1.38, .32, .44], [.39, .63, -.51]],
];

function makePalette() {
	const materials = {
		island: new MeshStandardMaterial({ color: "#282421", roughness: .92, flatShading: true, alphaHash: true }),
		water: new MeshStandardMaterial({
			color: "#091018", emissive: "#162839", emissiveIntensity: .16,
			metalness: .75, roughness: .22, side: DoubleSide, alphaHash: true,
		}),
		wood: new MeshStandardMaterial({ color: "#6b4c37", roughness: .65 }),
		metal: new MeshStandardMaterial({ color: "#646970", metalness: .57, roughness: .39 }),
		dark: new MeshStandardMaterial({ color: "#17191c", roughness: .8 }),
		paper: new MeshStandardMaterial({ color: "#9b8b73", roughness: .95 }),
		book: new MeshStandardMaterial({ color: "#4b5048", roughness: .78 }),
		cup: new MeshStandardMaterial({ color: "#817b64", roughness: .38 }),
		screen: new MeshBasicMaterial({ color: "#263c54" }),
		panel: new MeshBasicMaterial({ color: "#152336" }),
		bulb: new MeshBasicMaterial({ color: "#eac088" }),
		glow: new MeshBasicMaterial({ color: "#377679" }),
		guide: new MeshBasicMaterial({ color: "#233e43" }),
	};
	const geometries = {
		stone: new IcosahedronGeometry(1, 1),
		body: new IcosahedronGeometry(1, 2),
		box: new BoxGeometry(),
		cylinder: new CylinderGeometry(.5, .5, 1, 12),
		shade: new CylinderGeometry(.27, .5, 1, 14, 1, false),
		plane: new PlaneGeometry(),
	};
	return { materials, geometries };
}

type Palette = ReturnType<typeof makePalette>;

const chairLegs = [[-.18, -.18], [-.18, .18], [.18, -.18], [.18, .18]] as const;
const deskLegs = [[-.62, -.28], [-.62, .28], [.62, -.28], [.62, .28]] as const;
const displayTilt = -.17;

function Workspace({ palette }: { palette: Palette }) {
	const { materials, geometries } = palette;
	const [screenX, screenY, screenZ] = expeditionLayout.workspace.screen;
	const top = screenY - .108;
	const feet = top - .75;
	const [deskX, , deskZ] = expeditionLayout.workspace.desk;
	const lampX = deskX - .49;
	const lampZ = deskZ - .18;
	const chairX = deskX + .6;
	const chairZ = deskZ + .78;
	return <>
		{islandRocks.map(([position, scale, rotation], index) => (
			<mesh key={index} position={position} scale={scale} rotation={rotation} geometry={geometries.stone} material={materials.island} />
		))}
		<mesh position={[deskX, top - .029, deskZ]} scale={[1.47, .058, .72]} geometry={geometries.box} material={materials.wood} />
		{deskLegs.map(([x, z]) => (
			<mesh key={`${x}/${z}`} position={[deskX + x, feet + .36, deskZ + z]} scale={[.062, .72, .062]} geometry={geometries.box} material={materials.dark} />
		))}
		<group position={[chairX, feet, chairZ]} rotation={[0, -.29, 0]}>
			<mesh position={[0, .43, 0]} scale={[.48, .06, .46]} geometry={geometries.box} material={materials.wood} />
			{chairLegs.map(([x, z]) => (
				<mesh key={`${x}/${z}`} position={[x, .205, z]} scale={[.038, .45, .039]} geometry={geometries.box} material={materials.wood} />
			))}
			<mesh position={[0, .68, .21]} scale={[.455, .3, .052]} rotation={[-.11, 0, 0]} geometry={geometries.box} material={materials.wood} />
			<mesh position={[-.18, .56, .2]} scale={[.044, .24, .043]} geometry={geometries.box} material={materials.wood} />
			<mesh position={[.18, .56, .2]} scale={[.044, .24, .043]} geometry={geometries.box} material={materials.wood} />
		</group>
		<mesh position={[lampX, top + .014, lampZ]} scale={[.16, .028, .16]} geometry={geometries.cylinder} material={materials.dark} />
		<mesh position={[lampX, top + .255, lampZ]} scale={[.028, .49, .028]} geometry={geometries.cylinder} material={materials.metal} />
		<mesh position={[lampX + .09, top + .48, lampZ + .02]} scale={[.22, .031, .031]} geometry={geometries.box} material={materials.metal} />
		<mesh position={[lampX + .21, top + .453, lampZ + .025]} scale={[.21, .12, .21]} geometry={geometries.shade} material={materials.dark} />
		<mesh position={[lampX + .21, top + .392, lampZ + .025]} scale={[.15, .008, .15]} geometry={geometries.cylinder} material={materials.bulb} />
		<pointLight position={[lampX + .21, top + .377, lampZ + .025]} color="#ffd29a" intensity={8} distance={8} />
		<mesh position={[deskX + .43, top + .016, deskZ - .06]} scale={[.25, .032, .195]} rotation={[0, .08, 0]}
			geometry={geometries.box} material={materials.book} />
		<mesh position={[deskX + .44, top + .051, deskZ -.06]} scale={[.20, .039, .15]} rotation={[0, -.14, 0]}
			geometry={geometries.box} material={materials.wood} />
		<mesh position={[deskX -.4, top + .008, deskZ + .16]} scale={[.29, .016, .20]} rotation={[0, -.21, 0]}
			geometry={geometries.box} material={materials.paper} />
		<mesh position={[deskX + .44, top + .052, deskZ + .187]} scale={[.079, .097, .08]}
			geometry={geometries.cylinder} material={materials.cup} />
		<mesh position={[deskX + .44, top + .101, deskZ + .187]} scale={[.069, .003, .07]}
			geometry={geometries.cylinder} material={materials.dark} />
		<mesh position={[screenX, top + .008, screenZ + .094]} scale={[.347, .016, .221]} geometry={geometries.box} material={materials.metal} />
		<mesh position={[screenX, top + .017, screenZ + .079]} scale={[.283, .003, .103]} geometry={geometries.box} material={materials.dark} />
		<group position={[screenX, screenY, screenZ]} rotation={[displayTilt, 0, 0]}>
			<mesh position={[0, 0, -.006]} scale={[.345, .2, .012]} geometry={geometries.box} material={materials.metal} />
			<mesh name="Expedition display" position={[0, 0, .001]} scale={[.32, .18, 1]} geometry={geometries.plane} material={materials.screen} />
			<mesh position={[-.037, .017, .0014]} scale={[.141, .085, 1]} geometry={geometries.plane} material={materials.panel} />
		</group>
	</>;
}

export function ExpeditionGreybox({ elapsed: elapsedRef, backdrop }: {
	elapsed: { readonly current: number };
	backdrop: { readonly value: Vector4 };
}) {
	const monoliths = useLoader(MeshoptModelLoader, expeditionMonolithsPath);
	const guardian = useLoader(MeshoptModelLoader, expeditionGuardianPath);
	const mark = useLoader(TextureLoader, expeditionMarkPath);
	mark.colorSpace = SRGBColorSpace;
	const palette = useMemo(makePalette, []);
	const figure = useMemo(() => {
		const root = guardian.scene.clone();
		const mesh = root.getObjectByName("Guardian_LOD0");
		if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) {
			throw new Error("Не найден материал Стража");
		}
		const material = mesh.material.clone();
		// Взвесь вокруг скульптуры рассеивает свет на дальнем плане. Ближняя кисть читается первой.
		material.onBeforeCompile = shader => {
			shader.uniforms.guardianBackdrop = backdrop;
			shader.fragmentShader = shader.fragmentShader
				.replace("#include <fog_pars_fragment>", "#include <fog_pars_fragment>\nuniform vec4 guardianBackdrop;")
				.replace("#include <fog_fragment>", `
					#include <fog_fragment>
					#ifdef USE_FOG
						float inclination = inverseTransformDirection(-vViewPosition, viewMatrix).y;
						vec3 distantWater = guardianBackdrop.rgb * (.84 + .16 * smoothstep(-.4, .4, inclination));
						vec3 veilingLight = mix(fogColor * .68, distantWater, guardianBackdrop.a);
						float visibility = exp(-.15 * max(0., length(vViewPosition) - 17.5));
						gl_FragColor.rgb = mix(veilingLight, gl_FragColor.rgb, visibility);
					#endif
				`);
		};
		mesh.material = material;
		return { root, material };
	}, [guardian, backdrop]);
	useEffect(() => () => figure.material.dispose(), [figure]);
	const guardianLightTarget = useMemo(() => {
		const target = new Object3D();
		target.position.set(48, -219, -102);
		return target;
	}, []);
	const pathLightTarget = useMemo(() => new Object3D(), []);
	const pathLight = useRef<SpotLight>(null);
	const stoneFill = useRef<HemisphereLight>(null);
	const guardianLight = useRef<SpotLight>(null);
	const canyon = useRef<Group>(null);
	const carving = useRef<Group>(null);
	const voidZone = useRef<Group>(null);
	const leadingForm = useRef<Group>(null);
	const beyond = useRef<Group>(null);
	useEffect(() => () => {
		Object.values(palette.materials).forEach(material => material.dispose());
		Object.values(palette.geometries).forEach(geometry => geometry.dispose());
	}, [palette]);
	useFrame(({ camera }) => {
		const elapsed = elapsedRef.current;
		const inExpedition = elapsed > 0;
		if (canyon.current) canyon.current.visible = inExpedition && elapsed < 101;
		if (carving.current) carving.current.visible = inExpedition && elapsed > 30 && elapsed < 113;
		if (voidZone.current) voidZone.current.visible = inExpedition && elapsed > 92 && elapsed < 166;
		// Вода проявляется у входа в следующую среду, сохраняя глубину и движение при обратной прокрутке.
		const reveal = MathUtils.smoothstep(elapsed, 148, 162);
		if (beyond.current) beyond.current.visible = inExpedition && reveal > 0;
		palette.materials.water.opacity = reveal;
		palette.materials.island.opacity = reveal;
		const glow = Math.max(0, Math.min(1, (elapsed - 130) / 8, (164 - elapsed) / 10));
		if (leadingForm.current) {
			leadingForm.current.visible = glow > 0;
			leadingForm.current.position.set(169 + (elapsed - 130) * .28, -204 + (elapsed - 130) * .6, -264 - (elapsed - 130) * .46);
			leadingForm.current.scale.setScalar(.85 + glow * .15);
		}
		if (pathLight.current && inExpedition && elapsed < 101) {
			pathLight.current.position.copy(camera.position);
			pathLight.current.position.y += .5;
			const slabLight = 1 + 1.25 * MathUtils.smoothstep(elapsed, 14, 23) * (1 - MathUtils.smoothstep(elapsed, 39, 49));
			pathLight.current.intensity = 1150 * slabLight * Math.min(elapsed / 8, 1, Math.max(0, (62 - elapsed) / 17));
			pathLight.current.distance = 47 + 28 * MathUtils.smoothstep(elapsed, 38, 48);
			const handFocus = MathUtils.smoothstep(elapsed, 37, 43) * (1 - MathUtils.smoothstep(elapsed, 48, 57));
			pathLight.current.angle = .69 - .34 * handFocus;
			camera.getWorldDirection(pathLightTarget.position);
			pathLightTarget.position.multiplyScalar(40).add(camera.position);
		}
		if (stoneFill.current) {
			stoneFill.current.intensity = .34 * MathUtils.smoothstep(elapsed, 14, 23) * (1 - MathUtils.smoothstep(elapsed, 33, 41));
		}
		if (guardianLight.current) {
			guardianLight.current.intensity = 1400 * MathUtils.smoothstep(elapsed, 39, 51) *
				(1 - MathUtils.smoothstep(elapsed, 88, 104));
		}
	});

	const { materials, geometries } = palette;
	const { center, width, length } = expeditionLayout.surface;
	return <>
		<group visible={false} ref={canyon}>
			<primitive object={pathLightTarget} />
			<spotLight ref={pathLight} target={pathLightTarget} color="#b4ccd2"
				intensity={0} distance={90} angle={.69} penumbra={.83} />
			<hemisphereLight ref={stoneFill} color="#8da2a9" groundColor="#20303a" intensity={0} />
			<DescentRock />
			<primitive object={monoliths.scene} />
			<mesh name="Expedition monolith mark" position={markPosition} quaternion={markRotation}
				scale={1.45} geometry={geometries.plane}>
				<meshBasicMaterial map={mark} color={markTint} transparent opacity={.70} depthWrite={false} />
			</mesh>
		</group>
		<group visible={false} ref={carving}>
			<primitive object={guardianLightTarget} />
			<primitive object={figure.root} position={expeditionLayout.guardian.base} />
			<spotLight ref={guardianLight} position={[61, -187, -92]} target={guardianLightTarget}
				color="#c7d7d2" intensity={0} distance={71} angle={.53} penumbra={1} />
		</group>
		<group visible={false} ref={voidZone}>
			{distantForms.map(([position, scale, rotation], index) => (
				<mesh key={index} position={position} scale={scale} rotation={rotation} geometry={geometries.body} material={materials.glow} />
			))}
			<group visible={false} ref={leadingForm} rotation={[.2, -.25, -.35]}>
				{leadingFragments.map(([position, scale, rotation], index) => (
					<mesh key={index} position={position} scale={scale} rotation={rotation}
						geometry={geometries.body} material={materials.guide} />
				))}
			</group>
		</group>
		<group visible={false} ref={beyond}>
			<mesh name="Impossible Surface" position={center} rotation={[-Math.PI / 2, 0, 0]} scale={[width, length, 1]}
				geometry={geometries.plane} material={materials.water} />
			{caveRocks.map(([position, scale, rotation], index) => (
				<mesh key={index} position={position} scale={scale} rotation={rotation} geometry={geometries.stone} material={materials.island} />
			))}
			<Workspace palette={palette} />
		</group>
	</>;
}
