import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
	Color, Group, HemisphereLight, IcosahedronGeometry, MathUtils, Matrix4,
	Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SpotLight,
	SRGBColorSpace, TextureLoader, Vector3, type Vector4,
} from "three";
import { assetPath } from "../../../../shared/asset";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { DescentRock } from "./DescentRock";
import { Dissolution } from "./Dissolution";
import { applyDissolution, dissolutionAt, stoneNoise } from "./dissolve-field";
import { GuardianFish } from "./GuardianFish";
import { ImpossibleSurface } from "./ImpossibleSurface";
import { QuietWorkspace } from "./QuietWorkspace";
import { Passage } from "./Passage";
import { Drift } from "./Drift";
import { Unknown } from "./Unknown";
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

const caveRocks: Mass[] = [
	[[154, -176, -289], [11, 9, 18], [.18, -.23, .3]],
	[[199, -183, -285], [9, 6, 13], [.13, -.67, -.15]],
];

function makeCave() {
	const dissolve = { value: 0 };
	const rock = new MeshStandardMaterial({ color: "#282421", roughness: .92, flatShading: true, alphaHash: true });
	applyDissolution(rock, dissolve);
	return {
		rock, dissolve,
		geometry: new IcosahedronGeometry(1, 1),
		markGeometry: new PlaneGeometry(),
	};
}

export function ExpeditionGreybox({ elapsed: elapsedRef, backdrop, clock, balanced, reducedMotion, legacyEnvironment }: {
	elapsed: { readonly current: number };
	backdrop: { readonly value: Vector4 };
	clock: { readonly value: number };
	balanced: boolean;
	reducedMotion: boolean;
	legacyEnvironment: boolean;
}) {
	const monoliths = useLoader(MeshoptModelLoader, expeditionMonolithsPath);
	const guardian = useLoader(MeshoptModelLoader, expeditionGuardianPath);
	const mark = useLoader(TextureLoader, expeditionMarkPath);
	mark.colorSpace = SRGBColorSpace;
	const cave = useMemo(makeCave, []);
	const guardianClearWater = useMemo(() => ({ value: 0 }), []);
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
			shader.uniforms.guardianClearWater = guardianClearWater;
			shader.vertexShader = "varying vec3 vStone;\n" + shader.vertexShader.replace("#include <project_vertex>", `
				vStone = (modelMatrix * vec4(transformed, 1.)).xyz;
				#include <project_vertex>
			`);
			shader.fragmentShader = "varying vec3 vStone;\n" + stoneNoise + shader.fragmentShader
				.replace("#include <color_fragment>", `
					#include <color_fragment>
					// В мировых координатах слои базальта проходят от скульптуры до скальной подошвы без швов.
					vec3 pos = vStone - vec3(48., -239., -106.);
					float slope = dissolveNoise(pos * .68);
					float ridge = dissolveNoise(pos * vec3(1.3, 3.8, 1.3));
					float crust = dissolveNoise(pos * 4. + ridge*.7);
					float pores = dissolveNoise(pos * 19. + crust);
					float grain = dissolveNoise(pos * 58.);
					float lamina = dot(pos, vec3(.38, 1., -.16)) + .66*slope + .22*ridge + .065*pores;
					float vein = abs(sin(1.28 * lamina + crust * .12));
					float tracer = (1. - smoothstep(.015,.094,vein)) * smoothstep(.19,.62,slope);
					float shell = smoothstep(.62,.85,crust) * smoothstep(.55,.78,pores) * smoothstep(.43,.64,grain);
					// Разломы на скуле и темени совпадают с линиями, высеченными скриптом Blender.
					float face = smoothstep(27.,29.,pos.y) * smoothstep(1.,3.,pos.z);
					float mainCut = abs(pos.x+.4*(pos.y-31.)-.66+.145*sin(pos.y*2.7)+.043*sin(pos.y*8.));
					float branch = abs(pos.x-.45*(pos.y-31.)-.91+.1*sin(pos.y*4.8));
					float fissure = min(mainCut, branch + max(.0,1.4-pos.x)) + (pores-.5)*.084 + .031*(grain-.5);
					float split = 1. - smoothstep(.005, .092, fissure);
					float erosion = (.38+.5*crust+.30*pores+.38*grain) * (.8+.30*ridge);
					diffuseColor.rgb *= erosion * (1.-.83*face*split);
					diffuseColor.rgb *= mix(vec3(.71,.81,.82), vec3(1.12,1.04,.9), smoothstep(.22,.72,slope));
					diffuseColor.rgb += (shell * vec3(.39,.32,.19) + tracer * vec3(.16,.145,.12)) * (1. - face*split);
				`)
				.replace("#include <roughnessmap_fragment>", `
					#include <roughnessmap_fragment>
					roughnessFactor = clamp(.64 + .24*crust - .12*pores + .17*shell, .43, .96);
				`)
				.replace("#include <normal_fragment_maps>", `
					#include <normal_fragment_maps>
					// Градиент микрорельефа в касательной плоскости подавляет блеск на дальних склонах.
					float relief = .018*crust + .009*pores + .004*grain - .022*face*split;
					vec3 dx = dFdx(-vViewPosition);
					vec3 dy = dFdy(-vViewPosition);
					vec3 cotX = cross(dy,normal);
					vec3 cotY = cross(normal,dx);
					float area = dot(dx,cotX);
					vec3 steepness = sign(area) * (dFdx(relief)*cotX + dFdy(relief)*cotY);
					normal = normalize((abs(area)+.000001)*normal - steepness);
				`)
				.replace("#include <fog_pars_fragment>", `
					#include <fog_pars_fragment>
					uniform vec4 guardianBackdrop;
					uniform float guardianClearWater;
				`)
				.replace("#include <fog_fragment>", `
					#include <fog_fragment>
					#ifdef USE_FOG
						float inclination = transformDirectionByInverseViewMatrix(-vViewPosition, viewMatrix).y;
						vec3 distantWater = guardianBackdrop.rgb * (.84 + .16 * smoothstep(-.4, .4, inclination));
						vec3 veilingLight = mix(fogColor * .68, distantWater, guardianBackdrop.a);
						float clearDistance = mix(21., 40., guardianClearWater);
						float visibility = exp(-.15 * max(0., length(vViewPosition) - clearDistance));
						float edge = pow(1. - abs(dot(normal,normalize(vViewPosition))), 3.);
						gl_FragColor.rgb += edge * vec3(.039,.165,.183) * smoothstep(-.4,.73,normal.y-.41*normal.x);
						gl_FragColor.rgb = mix(veilingLight, gl_FragColor.rgb, visibility);
					#endif
				`);
		};
		mesh.material = material;
		return { root, material };
	}, [guardian, backdrop, guardianClearWater]);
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
	const beyond = useRef<Group>(null);
	useEffect(() => () => {
		cave.rock.dispose();
		cave.geometry.dispose();
		cave.markGeometry.dispose();
	}, [cave]);
	useFrame(({ camera }) => {
		const elapsed = elapsedRef.current;
		const inExpedition = elapsed > 0;
		if (canyon.current) canyon.current.visible = inExpedition && elapsed < 101;
		if (carving.current) carving.current.visible = !legacyEnvironment && elapsed < 113;
		// Вода проявляется у входа в следующую среду, сохраняя глубину и движение при обратной прокрутке.
		const reveal = MathUtils.smoothstep(elapsed, 148, 162);
		if (beyond.current) beyond.current.visible = inExpedition && reveal > 0;
		cave.rock.opacity = reveal;
		cave.dissolve.value = dissolutionAt(elapsed);
		if (pathLight.current && !inExpedition) pathLight.current.intensity = 0;
		if (pathLight.current && inExpedition) {
			pathLight.current.position.copy(camera.position);
			pathLight.current.position.y += .5;
			const slabLight = 1 + .68 * MathUtils.smoothstep(elapsed, 22, 32) * (1 - MathUtils.smoothstep(elapsed, 39, 49));
			pathLight.current.intensity = 1150 * slabLight * Math.min(elapsed / 8, 1, Math.max(0, (62 - elapsed) / 17));
			pathLight.current.distance = 47 + 28 * MathUtils.smoothstep(elapsed, 38, 48);
			const handFocus = MathUtils.smoothstep(elapsed, 37, 43) * (1 - MathUtils.smoothstep(elapsed, 48, 57));
			pathLight.current.angle = .69 - .34 * handFocus;
			camera.getWorldDirection(pathLightTarget.position);
			pathLightTarget.position.multiplyScalar(40).add(camera.position);
		}
		if (stoneFill.current) {
			stoneFill.current.intensity = .5 * MathUtils.smoothstep(elapsed, 14, 29) * (1 - MathUtils.smoothstep(elapsed, 43, 61));
		}
		guardianClearWater.value = MathUtils.smoothstep(elapsed, 46, 51) *
			(1 - MathUtils.smoothstep(elapsed, 54, 60));
		if (guardianLight.current) {
			guardianLight.current.intensity = (3360 + 2010 * guardianClearWater.value) *
				MathUtils.smoothstep(elapsed, 39, 51) * (1 - MathUtils.smoothstep(elapsed, 88, 104));
		}
	});

	return <>
		{/* Постоянный состав света исключает повторную компиляцию материалов шельфа на 115 м. */}
		<primitive object={pathLightTarget} />
		<spotLight ref={pathLight} target={pathLightTarget} color="#b4ccd2"
			intensity={0} distance={90} angle={.69} penumbra={.83} />
		<hemisphereLight ref={stoneFill} color="#8da2a9" groundColor="#20303a" intensity={0} />
		<group visible={false} ref={canyon}>
			<DescentRock />
			<primitive object={monoliths.scene} />
			<mesh name="Expedition monolith mark" position={markPosition} quaternion={markRotation}
				scale={1.45} geometry={cave.markGeometry}>
				<meshBasicMaterial map={mark} color={markTint} transparent opacity={.70} depthWrite={false} />
			</mesh>
		</group>
		<group visible={false} ref={carving}>
			<primitive object={guardianLightTarget} />
			<primitive object={figure.root} position={expeditionLayout.guardian.base} />
			<GuardianFish elapsed={elapsedRef} clock={clock} reducedMotion={reducedMotion} />
			<spotLight ref={guardianLight} position={[65, -190, -92]} target={guardianLightTarget}
				color="#c8e3e3" intensity={0} distance={71} angle={.53} penumbra={1} />
		</group>
		<Passage elapsed={elapsedRef} clock={clock} reducedMotion={reducedMotion}/>
		<Drift elapsed={elapsedRef} clock={clock} balanced={balanced} reducedMotion={reducedMotion} />
		<Unknown elapsed={elapsedRef} balanced={balanced} clock={clock} reducedMotion={reducedMotion} />
		<group visible={false} ref={beyond}>
			<ImpossibleSurface elapsed={elapsedRef} clock={clock} balanced={balanced} />
			{caveRocks.map(([position, scale, rotation], index) => (
				<mesh key={index} position={position} scale={scale} rotation={rotation} geometry={cave.geometry} material={cave.rock} />
			))}
			<QuietWorkspace elapsed={elapsedRef} clock={clock} reducedMotion={reducedMotion} />
			<Dissolution elapsed={elapsedRef} balanced={balanced} reducedMotion={reducedMotion} />
		</group>
	</>;
}
