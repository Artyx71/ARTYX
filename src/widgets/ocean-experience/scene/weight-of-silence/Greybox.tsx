import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
	BoxGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, MathUtils,
	MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SpotLight, Vector3,
} from "three";
import { expeditionTime } from "../../model/expedition";
import { expeditionLayout } from "./layout";

type Point = readonly [number, number, number];
type Mass = [position: Point, scale: Point, rotation?: Point];

const descent: Mass[] = [
	[[24, -152, -9], [20, 32, 24], [.1, -.4, -.1]],
	[[80, -161, -21], [17, 35, 29], [.25, -.1, .2]],
	[[25, -188, -43], [18, 30, 30], [.3, .7, .1]],
	[[79, -196, -59], [15, 30, 24], [-.3, .25, .1]],
	[[40, -236, -46], [28, 17, 28], [.05, .2, -.1]],
	[[69, -252, -80], [30, 13, 30], [-.26, -.4, 0]],
	[[34, -222, -77], [12, 19, 18], [-.2, -.4, .3]],
];

const monoliths: Mass[] = [
	[[40, -202, -52], [8, 24, 5], [.1, -.35, -.19]],
	[[72, -218, -54], [7, 42, 8], [-.11, .26, .07]],
	[[34, -215, -72], [10, 58, 8], [.32, .3, -.21]],
	[[80, -219, -86], [14, 30, 9], [.15, -.5, .15]],
	[[27, -229, -104], [13, 54, 7], [0, -.26, -.24]],
	[[86, -245, -111], [12, 38, 13], [-.3, .3, .13]],
];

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

function makeGuardianHead() {
	const geometry = new IcosahedronGeometry(1, 2);
	const positions = geometry.getAttribute("position");
	for (let index = 0; index < positions.count; index++) {
		const y = positions.getY(index);
		const jaw = Math.max(0, Math.min(1, (y + 1) / .77));
		const cheek = .62 + .38 * jaw;
		const z = positions.getZ(index);
		positions.setX(index, positions.getX(index) * cheek);
		if (z > 0) positions.setZ(index, Math.min(z * (.87 + .13 * jaw), .8 + y * .065));
	}
	geometry.computeVertexNormals();
	return geometry;
}

function makePalette() {
	const materials = {
		wall: new MeshStandardMaterial({ color: "#28373b", roughness: .88, flatShading: true }),
		slab: new MeshStandardMaterial({ color: "#353d3c", roughness: .82, flatShading: true }),
		statue: new MeshStandardMaterial({ color: "#414947", roughness: .76, flatShading: true }),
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
		head: makeGuardianHead(),
		box: new BoxGeometry(),
		slab: new CylinderGeometry(.48, .63, 1, 5),
		cylinder: new CylinderGeometry(.5, .5, 1, 12),
		shade: new CylinderGeometry(.27, .5, 1, 14, 1, false),
		plane: new PlaneGeometry(),
	};
	return { materials, geometries };
}

type Palette = ReturnType<typeof makePalette>;

function limb(from: Point, to: Point, width: number, depth: number) {
	const direction = new Vector3(...to).sub(new Vector3(...from));
	return {
		position: new Vector3(...from).addScaledVector(direction, .5),
		quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.clone().normalize()),
		scale: [width, direction.length() * .69, depth] as Point,
	};
}

const limbs = [
	limb([44, -228, -105], [43, -225.6, -92], 3.9, 3.7),
	limb([52, -228, -105], [53, -225, -92.5], 4.2, 4),
	limb([43, -225.5, -92], [41.5, -237.7, -93], 3, 3.2),
	limb([53, -225, -92.5], [54, -237.7, -93], 3.3, 3.4),
	limb([41.3, -215, -107], [39.1, -223.6, -100.6], 2.8, 2.7),
	limb([39.1, -223.6, -100.6], [41.4, -225.8, -93], 2.5, 2.4),
	limb([54.6, -215.2, -105.5], [56.2, -222.6, -99.3], 2.8, 2.9),
	limb([56.2, -222.6, -99.3], [52.3, -224.7, -91.9], 2.3, 2.45),
	limb([48, -215.2, -105.4], [48, -210, -103.8], 2.4, 2.55),
];

const seatedForm: Mass[] = [
	[[48, -226.3, -106], [7.5, 5, 7]],
	[[48, -218.2, -106.1], [6.9, 9.5, 5.5], [.26, 0, -.045]],
	[[51.8, -214.1, -105.6], [4.1, 3.65, 4.4], [.2, -.2, 0]],
	[[43.9, -213.6, -106.3], [4.3, 3.7, 4.45], [.22, .1, 0]],
	[expeditionLayout.guardian.hand, [2.42, 1.25, 2.55], [.3, -.26, .32]],
	[[40.8, -225.8, -92], [2.4, 1.3, 2.25], [.26, .2, -.2]],
	[[41, -238, -90.9], [3.5, 1.8, 4.2], [0, .1, .03]],
	[[54.4, -238.2, -91.4], [3.85, 1.95, 4.35], [0, -.1, -.02]],
];

function Guardian({ palette, target }: { palette: Palette; target: Object3D }) {
	const { materials, geometries } = palette;
	const [baseX, baseY, baseZ] = expeditionLayout.guardian.base;
	const hand = expeditionLayout.guardian.hand;
	const [faceX, faceY, faceZ] = expeditionLayout.guardian.face;
	return <>
		<mesh position={[baseX - 3, baseY - 5, baseZ - 3]} scale={[18, 10, 16]} rotation={[.15, -.1, .08]} geometry={geometries.stone} material={materials.wall} />
		<mesh position={[baseX - 9, baseY + 6, baseZ - 10]} scale={[14, 16, 11]} rotation={[.3, .1, .41]} geometry={geometries.stone} material={materials.wall} />
		{limbs.map((shape, index) => <mesh key={index} {...shape} geometry={geometries.body} material={materials.statue} />)}
		{seatedForm.map(([position, scale, rotation], index) => (
			<mesh key={index} position={position} scale={scale} rotation={rotation} geometry={geometries.body} material={materials.statue} />
		))}
		<mesh position={[faceX, faceY, faceZ - 2.08]} scale={[3.42, 4, 3.7]} rotation={[.37, -.055, .045]}
			geometry={geometries.head} material={materials.statue} />
		{[0, 1, 2, 3].map(index => (
			<mesh key={index} position={[hand[0] - 1.55 + index * .93, hand[1] - .65, hand[2] + 1.37 - index * .16]}
				scale={[.52, .6, 1.42 - index * .14]} rotation={[.12, -.19, .23]}
				geometry={geometries.body} material={materials.statue} />
		))}
		<mesh position={[hand[0] + 1.6, hand[1] - .4, hand[2] + .5]} scale={[.69, .65, 1.13]}
			rotation={[.3, .66, -.36]} geometry={geometries.body} material={materials.statue} />
		<spotLight position={[53, -185, -83]} target={target} color="#c7d7d2" intensity={1000} distance={71} angle={.53} penumbra={1} />
	</>;
}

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

export function ExpeditionGreybox({ nativeProgress, active }: {
	nativeProgress: { readonly current: number };
	active: boolean;
}) {
	const palette = useMemo(makePalette, []);
	const guardianLightTarget = useMemo(() => {
		const target = new Object3D();
		target.position.set(48, -219, -102);
		return target;
	}, []);
	const pathLightTarget = useMemo(() => new Object3D(), []);
	const pathLight = useRef<SpotLight>(null);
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
		const elapsed = expeditionTime(nativeProgress.current);
		const inExpedition = active && elapsed > 0;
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
			const slabLight = 1 + .25 * Math.max(0, Math.min(1, (elapsed - 15) / 5, (45 - elapsed) / 5));
			pathLight.current.intensity = 1150 * slabLight * Math.min(elapsed / 8, 1, Math.max(0, (62 - elapsed) / 17));
			camera.getWorldDirection(pathLightTarget.position);
			pathLightTarget.position.multiplyScalar(40).add(camera.position);
		}
	});

	const { materials, geometries } = palette;
	const { center, width, length } = expeditionLayout.surface;
	return <>
		<group visible={false} ref={canyon}>
			<primitive object={pathLightTarget} />
			<spotLight ref={pathLight} target={pathLightTarget} color="#b4ccd2"
				intensity={0} distance={90} angle={.69} penumbra={1} />
			{descent.map(([position, scale, rotation], index) => (
				<mesh key={index} position={position} scale={scale} rotation={rotation} geometry={geometries.stone} material={materials.wall} />
			))}
			{monoliths.map(([position, scale, rotation], index) => (
				<mesh key={index} position={position} scale={scale} rotation={rotation} geometry={geometries.slab} material={materials.slab} />
			))}
		</group>
		<group visible={false} ref={carving}>
			<primitive object={guardianLightTarget} />
			<Guardian palette={palette} target={guardianLightTarget} />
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
