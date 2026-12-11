"use client";
import { Scope } from "./Scope";
import { Salvage } from "./Salvage";
import { assetPath } from "../../../../shared/asset";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import {
	AdditiveBlending,
	AnimationMixer,
	CatmullRomCurve3,
	Color,
	DoubleSide,
	Euler,
	Group,
	Matrix3,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	RepeatWrapping,
	ShaderChunk,
	SRGBColorSpace,
	TextureLoader,
	TubeGeometry,
	Vector2,
	Vector3,
	type Texture,
} from "three";
import { underIceLight } from "../environment/underIce";
import { cinematicMaterial, cinematicVolumeUniforms, type CinematicWater } from "../environment/cinematic-water";
import { makePennant } from "./pennant";
import { nearbyFasteners } from "./fasteners";
import { WindowWater } from "./WindowWater";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { cinematicAsset, cinematicPreview } from "../assets/cinematic-preview";
import { wreckExteriorFinish, wreckInteriorFinish, wreckWeathering, wreckWeatheringNormal } from "./weathering";

export const SHIP_ORIGIN: [number, number, number] = [0, -49, -6];
export const SHIP_ROTATION: [number, number, number] = [0.16, 0, -0.1];

type ShipClock = { value: number };

const paintedSurfaces = new Set([
	"Marine paint",
	"Console enamel",
	"Plate",
	"Hull",
	"Edges",
	"Nickel",
	"Brass",
	"Gunmetal",
	"Piping",
	"Keys",
	"Key legends",
]);
const hullPlates = new Set(["Marine paint", "Hull", "Red lead", "Plate", "Edges"]);
const exposedFittings = new Set(["Edges", "Brass", "Gunmetal", "Piping"]);
const exteriorWeathering = new Set([...hullPlates, ...exposedFittings, "Chequer deck", "Nickel"]);
const interiorWeathering = new Set(["Marine paint", "Console enamel", "Plate", "Chequer deck", ...exposedFittings, "Nickel"]);
export const wreckPipesPath = cinematicAsset("ship-pipes-v3.glb");
export const wreckMachineryPath = assetPath("/models/asset-redesign/ship-machinery.glb");
export const wreckHullPath = assetPath("/models/asset-redesign/trawler-hull.glb");
export const bridgeFittingsPath = assetPath("/models/asset-redesign/bridge-fittings.glb");
export const wreckCorrosionPath = assetPath("/textures/wreck/hull-corrosion.webp");
const vesselMarkPath = assetPath("/textures/weight-of-silence/mark.svg");
const shipBasis = new Matrix3().setFromMatrix4(
	new Matrix4().makeRotationFromEuler(new Euler(...SHIP_ROTATION)),
).transpose();

function projectWaterLight(material: MeshStandardMaterial, time: ShipClock, water?: CinematicWater, patina?: Texture, mark?: Texture, control?: Vector2) {
	const painted = paintedSurfaces.has(material.name);
	const weathered = (water ? exteriorWeathering : interiorWeathering).has(material.name);
	const stampTexture = material.name === "Console enamel" || material.name === "Hull" || (water && material.name === "Marine paint") ? mark : undefined;
	const jacket = material.userData.oilskin === true;
	const journal = material.name === "Station log";
	const indicator = material.name === "Indicator";
	const spacebar = material.name === "Keys" && control;
	const hullFill = Boolean(water) && hullPlates.has(material.name);
	const causticStrength = water ? ".46" : "1.";
	const originalCompile = material.onBeforeCompile;
	const originalKey = material.customProgramCacheKey;
	const originalOcclusion = material.aoMap;
	const packedOcclusion = weathered && !originalOcclusion && material.roughnessMap?.name.endsWith("-orm");
	// В существующей ORM текстуре красный канал хранит окклюзию микрорельефа.
	if (packedOcclusion) material.aoMap = material.roughnessMap;
	const key = originalKey.call(material);
	material.onBeforeCompile = function (shader, renderer) {
		originalCompile.call(this, shader, renderer);
		shader.uniforms.uShipTime = time;
		if (control) shader.uniforms.uConsole = {value:control};
		shader.vertexShader =
			"varying vec3 vPortLight;\n" +
			shader.vertexShader.replace(
				"#include <project_vertex>",
				`vec4 portPosition=vec4(transformed,1.);
				#ifdef USE_INSTANCING
					portPosition=instanceMatrix*portPosition;
				#endif
				vPortLight=(modelMatrix*portPosition).xyz-vec3(0.,-49.,-6.);
			#include <project_vertex>`,
			);
		if (spacebar) {
			// Пробел и буквенные клавиши упакованы в одну сетку. Границы берём из build_wreck.py.
			shader.uniforms.uKeyboardBasis = { value: shipBasis };
			shader.vertexShader = "uniform vec2 uConsole; uniform mat3 uKeyboardBasis;\n" +
				shader.vertexShader.replace("#include <begin_vertex>", `
					#include <begin_vertex>
					vec3 key = uKeyboardBasis * ((modelMatrix * vec4(position,1.)).xyz - vec3(0.,-49.,-6.));
					if (abs(key.x+.63)<.24 && abs(key.z+2.065)<.036 && abs(abs(key.y-1.065)-.0225)<.001)
						transformed.y -= sin(uConsole.y*3.14159)*.019/length(modelMatrix[1].xyz);
				`);
		}
		if (jacket) {
			// Жилет закреплён на крючке. Течение отгибает только мягкую нижнюю кромку.
			shader.vertexShader = "uniform float uShipTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
				#include <begin_vertex>
				float hem = smoothstep(.7, 1.95, 1.-position.y);
				float eddy = sin(.87*uShipTime+position.z*2.7-position.y*.9);
				transformed.x += hem*(.078+.055*eddy+.019*sin(2.2*uShipTime+position.z*9.));
				transformed.z += hem*.047*sin(.74*uShipTime-position.y*1.3);
			`);
		}
		if (journal) {
			// Страница закреплена вдоль сгиба. Волна переходит от внешнего угла к переплёту.
			shader.vertexShader = "uniform float uShipTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
				#include <begin_vertex>
				float corner = pow(abs(uv.x*2.-1.), 2.)*(1.-uv.y*.63);
				transformed.y += corner*(.005+.0045*sin(uShipTime*.87+uv.x*5.-uv.y*1.6));
			`);
		}
		if (painted) shader.fragmentShader =
			`varying vec3 vPortLight; uniform float uShipTime; ${control ? "uniform vec2 uConsole;" : ""}
${underIceLight}
` +
			shader.fragmentShader.replace(
				"#include <opaque_fragment>",
				`vec3 p=vPortLight;
			float aperture=min(length(vec2((p.x+.35)*.55,p.z-3.1)),length(vec2((p.x-.45)*.38,p.z+2.7)));
			float reach=1.-smoothstep(1.25,5.3,aperture);
			vec2 q=vec2(p.x+.47*p.y+.26*p.z,p.z+.69*p.y);
			float slow=uShipTime*.57;
			float warp=sin(q.y*2.33+slow*.72)+.51*sin(q.x*1.45-q.y*1.83-slow*.63);
			float ribbon=sin(q.x*3.12-q.y*1.42+warp*1.67+slow);
			float crossWave=sin(q.y*3.66-q.x*.78+sin(q.x*1.8+slow*.38)-slow*.68);
			float focus=pow(.5+.5*ribbon,5.)*(.40+.60*pow(.5+.5*crossWave,2.));
			float caustic=reach*focus*${causticStrength};
			vec3 fromKeys=p-vec3(-.76,1.48,-1.97);
			float spill=exp(-dot(fromKeys*vec3(1.49,4.8,2.65),fromKeys*vec3(1.49,4.8,2.65)));
			${control ? `
			float power = smoothstep(.18,.80,uConsole.x);
			vec3 falloff = (p-vec3(-.72,1.81,-2.36))*vec3(.78,1.6,1.8);
			float response = .08*sin(uConsole.y*3.14159)+.035*sin(uShipTime*.67);
			float halo = exp(-dot(falloff,falloff))*(.12+response);
			outgoingLight+=vec3(1.,.39,.075)*(.39*spill+halo)*(.19+diffuseColor.rgb*1.6)*power;` : ""}
			float outsideLight=iceOpening(p+vec3(0.,-49.,-6.),uShipTime)*smoothstep(3.1,4.4,max(abs(p.z),abs(p.x)*.63));
			outgoingLight+=outsideLight*vec3(.032,.17,.21)*(.19+diffuseColor.rgb);
			vec3 lampDistance=(p-vec3(1.,1.52,3.65))*vec3(1.25,.84,1.92);
			outgoingLight+=vec3(.29,.096,.018)*exp(-dot(lampDistance,lampDistance))*(.18+diffuseColor.rgb);
			${water ? "" : `
			float windowReach = (1.-smoothstep(.2,2.1,abs(p.z+2.55)))*smoothstep(.35,2.1,p.y);
			float windowBars = smoothstep(.06,.32,abs(sin((p.x+.24+p.y*.19)*1.69)));
			outgoingLight += vec3(.022,.086,.102)*windowReach*windowBars*(.32+diffuseColor.rgb);
			`}
			outgoingLight+=caustic*(vec3(.020,.12,.145)*(.28+1.65*diffuseColor.rgb)+outgoingLight*vec3(.14,.27,.31));
			#include <opaque_fragment>`,
			);
		else shader.fragmentShader = "varying vec3 vPortLight;\n" + shader.fragmentShader;
		if (indicator) {
			shader.fragmentShader = "uniform float uShipTime;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>", `
				#include <emissivemap_fragment>
				float voltage = .88 + .085*sin(2.1*uShipTime+vPortLight.x*4.);
				voltage -= .34*pow(max(0.,sin(.64*uShipTime+.7*vPortLight.x)), 28.);
				totalEmissiveRadiance *= voltage;
			`);
		}
		if (packedOcclusion) shader.fragmentShader = shader.fragmentShader.replace(
			"#include <aomap_fragment>",
			ShaderChunk.aomap_fragment.replace(" * aoMapIntensity ", " * (aoMapIntensity * .78) "),
		);
		if (weathered) {
			shader.uniforms.uWorldToHull = { value: shipBasis };
			shader.uniforms.uWreckFinish = {
				value: new Vector2(Number(exposedFittings.has(material.name)), Number(material.name === "Nickel")),
			};
			shader.fragmentShader = wreckWeathering + shader.fragmentShader
				.replace("#include <metalnessmap_fragment>", water ? wreckExteriorFinish : wreckInteriorFinish)
				.replace("#include <normal_fragment_maps>", wreckWeatheringNormal);
			if (hullFill && patina) {
				shader.uniforms.uHullPatina = { value: patina };
				shader.fragmentShader = "#define WRECK_BODY_FINISH\nuniform sampler2D uHullPatina;\n" + shader.fragmentShader;
			}
		}
		if (stampTexture) {
			// Один трафарет в координатах борта, откинутой двери и эмали между приборами.
			const patch = material.name === "Hull" ? "vec4(2.78,-.92,1.21,3.8)"
				: material.name === "Marine paint" ? "vec4(-1.55,1.90,.43,3.152)"
				: "vec4(.688,1.542,.153,-2.725)";
			shader.uniforms.uVesselMark = { value: stampTexture };
			shader.fragmentShader = "uniform sampler2D uVesselMark;\n" + shader.fragmentShader.replace("#include <normal_fragment_maps>", `
				#include <normal_fragment_maps>
				vec3 platePoint = uWorldToHull * vPortLight;
				const vec4 patchSite = ${patch};
				vec2 emblemUv = (platePoint.xy - patchSite.xy) / patchSite.z + .5;
				if (abs(platePoint.z - patchSite.w) < ${material.name === "Hull" ? ".45" : ".008"} &&
					all(greaterThan(emblemUv, vec2(0.))) && all(lessThan(emblemUv, vec2(1.)))) {
					float stamp = texture2D(uVesselMark, emblemUv).a;
					float pigment = .79 - .43 * wreckNoise(platePoint.xy * 86.);
					diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .43 + vec3(.37, .355, .275), stamp * pigment);
				}
			`);
		}
		if (water) {
			shader.uniforms.cinematicWater = water;
			Object.assign(shader.uniforms, cinematicVolumeUniforms(water));
			if (hullFill) shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
				if(cinematicWater.y>0.) {
					// Холодный отражённый свет над ближним бортом убывает к затенённой нижней кромке.
					vec3 source=normalize(mat3(viewMatrix)*vec3(.43,.64,.63));
					float incidence=max(0.,dot(normal,source));
					float height=dot(vPortLight,vec3(.100,.982,.158));
					float shadow=smoothstep(-1.65,.85,height);
					float reach=smoothstep(-11.,8.,vPortLight.x);
					float illumination=incidence*shadow*(.24+.76*reach)*cinematicWater.y;
					illumination*=.26+.74*cinemaSunVisibility(vPortLight+vec3(0.,-49.,-6.));
					outgoingLight+=vec3(.80,.86,.86)*diffuseColor.rgb*illumination;
				}
				#include <opaque_fragment>
			`);
			shader.fragmentShader = cinematicMaterial(shader.fragmentShader, "(vPortLight+vec3(0.,-49.,-6.))", "y");
		}
	};
	material.customProgramCacheKey = () => `${key}/port-light-v6/${control ? "console" : ""}${spacebar ? "key" : ""}/${Number(painted)}${Number(Boolean(water))}${Number(weathered)}${Number(Boolean(packedOcclusion))}${Number(hullFill)}/${Number(Boolean(patina) && hullFill)}${stampTexture ? "/vessel-mark-"+material.name : ""}${jacket ? "/oilskin" : ""}${journal ? "/log" : ""}${indicator ? "/relay" : ""}`;
	material.needsUpdate = true;
	return () => {
		material.onBeforeCompile = originalCompile;
		material.customProgramCacheKey = originalKey;
		material.aoMap = originalOcclusion;
		material.needsUpdate = true;
	};
}

function Pennant({ time }: { time: ShipClock }) {
	const cloth = useMemo(makePennant, []);
	const material = useMemo(() => {
		const linen = new MeshStandardMaterial({ side: DoubleSide, roughness: .93, vertexColors: true });
		linen.onBeforeCompile = shader => {
			shader.uniforms.uFlow = time;
			shader.vertexShader = "uniform float uFlow;\n"+shader.vertexShader.replace("#include <begin_vertex>", `
				#include <begin_vertex>
				float drop = 1.-uv.y;
				float ripple = sin(uFlow*1.34-drop*4.8+uv.x*.92);
				transformed.x += .048*drop*drop*sin(uFlow*.73-drop*2.7);
				transformed.z += drop*(.043*ripple+.015*sin(2.43*uFlow-drop*8.6));
			`);
		};
		return linen;
	}, [time]);
	useEffect(() => () => { cloth.dispose(); material.dispose(); }, [cloth, material]);
	return <mesh position={[.015, -.552, .002]} geometry={cloth} material={material}/>;
}

const leadCurve = new CatmullRomCurve3([
	new Vector3(0, 0, 0),
	new Vector3(0.016, -0.12, 0.012),
	new Vector3(0.062, -0.29, 0.023),
	new Vector3(0.052, -0.44, 0.019),
	new Vector3(0.015, -0.54, 0),
]);

function HangingLead({
	anchor,
	phase,
	scale = 1,
	flag = false,
	time,
}: {
	anchor: [number, number, number];
	phase: number;
	scale?: number;
	flag?: boolean;
	time: ShipClock;
}) {
	const swivel = useRef<Group>(null);
	useFrame(() => {
		if (!swivel.current) return;
		const t = time.value;
		swivel.current.rotation.z =
			0.11 * Math.sin(t * 0.84 + phase) + 0.064 * Math.sin(t * 1.35 + phase);
		swivel.current.rotation.x = 0.1 * Math.sin(t * 0.68 + phase);
	});
	return (
		<group ref={swivel} position={anchor} scale={scale}>
			<mesh>
				<tubeGeometry args={[leadCurve, 12, 0.015, 7, false]} />
				<meshStandardMaterial color="#343d35" roughness={0.68} />
			</mesh>
			<mesh position={[0.015, -0.54, 0.002]}>
				<torusGeometry args={[0.022, 0.007, 6, 12]} />
				<meshStandardMaterial color="#a89669" metalness={0.55} roughness={0.44} />
			</mesh>
			{flag ? <Pennant time={time}/> : <mesh position={[0.015, -0.605, 0]} rotation={[0, 0.22, 0]}>
				<boxGeometry args={[0.048, 0.092, 0.012]} />
				<meshStandardMaterial color="#bea577" metalness={0.38} roughness={0.53} />
			</mesh>}
		</group>
	);
}

function Model({ file, time, water, patina, mark, control }: { file: string; time: ShipClock; control?: Vector2; water?: CinematicWater; patina?: Texture; mark?: Texture }) {
	const { scene, animations } = useLoader(MeshoptModelLoader, file);
	const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
	useLayoutEffect(() => {
		for (const [i, clip] of animations.entries()) {
			const action = mixer.clipAction(clip);
			if (clip.name.startsWith("Gauge")) action.timeScale = .87 + i * .29;
			action.play();
		}
		return () => {
			mixer.stopAllAction();
			mixer.uncacheRoot(scene);
		};
	}, [animations, scene, mixer]);
	useFrame((_, delta) => {
		if (!document.hidden) mixer.update(Math.min(delta, 0.08));
	});
	const gl = useThree((state) => state.gl);
	const bolts = useRef<ReturnType<typeof nearbyFasteners>>(undefined);
	useFrame(({ camera }) => bolts.current?.update(camera));
	useLayoutEffect(() => {
		const marker=file.endsWith("interior.glb")?"interiorReady":"vesselReady";
		gl.domElement.dataset[marker]="true";
		const lit = new Set<MeshStandardMaterial>();
		scene.traverse((item) => {
			if (!(item instanceof Mesh)) return;
			const materials = Array.isArray(item.material) ? item.material : [item.material];
			item.castShadow = materials.every((material) => !material.transparent);
			item.receiveShadow = item.castShadow;
			for (const material of materials) {
				if (material instanceof MeshStandardMaterial && (paintedSurfaces.has(material.name) || interiorWeathering.has(material.name) || material.name === "Indicator" || material.name === "Station log" || (water && !material.transparent)))
					lit.add(material);
			}
		});
		bolts.current = nearbyFasteners(scene);
		const restore = [...lit].map((material) => projectWaterLight(material, time, water, patina, mark, control));
		gl.shadowMap.needsUpdate = true;
		return () => {
			delete gl.domElement.dataset[marker];
			bolts.current?.restore();
			bolts.current = undefined;
			for (const reset of restore) reset();
			gl.shadowMap.needsUpdate = true;
		};
	}, [scene, gl, time, file, water, patina, mark, control]);
	return <primitive object={scene} />;
}

function InteriorPipes() {
	const { scene } = useLoader(MeshoptModelLoader, wreckPipesPath);
	useLayoutEffect(() => {
		scene.traverse(node => {
			if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
		});
	}, [scene]);
	return <primitive object={scene} />;
}

function ShipFittings({ file, time, water, patina, mark }: { file: string; time: ShipClock; water?: CinematicWater; patina?: Texture; mark?: Texture }) {
	const { scene } = useLoader(MeshoptModelLoader, file);
	const { root, finishes } = useMemo(() => {
		const root = scene.clone();
		const finishes = new Map<MeshStandardMaterial, MeshStandardMaterial>();
		const adapt = (source: MeshStandardMaterial) => {
			const existing = finishes.get(source);
			if (existing) return existing;
			const material = source.clone();
			if (source.name === "life_jacket") material.userData.oilskin = true;
			material.name = source.name === "Trawler hull finish" ? "Hull" : water ? "Piping" : "Console enamel";
			material.color.multiply(water ? new Color(.75, .88, .88) : new Color(.64, .78, .76));
			material.roughness = Math.max(material.roughness, .64);
			finishes.set(source, material);
			return material;
		};
		root.traverse(node => {
			if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) {
				node.material = adapt(node.material);
				node.castShadow = node.receiveShadow = true;
			}
		});
		return { root, finishes };
	}, [scene, water]);
	useLayoutEffect(() => {
		const restore = [...finishes.values()].map(material => projectWaterLight(material, time, water, patina, mark));
		return () => restore.forEach(reset => reset());
	}, [finishes, time, water, patina, mark]);
	useEffect(() => () => finishes.forEach(material => material.dispose()), [finishes]);
	return <primitive object={root} />;
}

function MooringLine({time,position}:{time:ShipClock;position:number}) {
	const line=useRef<Mesh>(null);
	const lastPull=useRef(0);
	const rope=useMemo(()=>{
		const nodes=[new Vector3(4.5,.46,3.52),new Vector3(5.1,-.85,4.23),new Vector3(6.7,-1.62,4.52),new Vector3(8.4,-1.06,4.13),new Vector3(9.4,.36,3.32)];
		const base=new TubeGeometry(new CatmullRomCurve3(nodes),36,.034,7,false);
		const loaded=nodes.map((v,i)=>v.clone().add(new Vector3(0,i===0||i===4?0:.48*Math.sin(i*.8),i===0||i===4?0:.31)));
		const tension=new TubeGeometry(new CatmullRomCurve3(loaded),36,.034,7,false);
		base.morphAttributes.position=[tension.attributes.position.clone()];
		base.morphAttributes.normal=[tension.attributes.normal.clone()];
		tension.dispose();
		return base;
	},[]);
	useEffect(()=>()=>rope.dispose(),[rope]);
	useFrame(()=>{
		const t=time.value;
		const pulse=Math.max(0,Math.sin(t*.168+Math.sin(t*.061)*.47))**6;
		if(line.current?.morphTargetInfluences)line.current.morphTargetInfluences[0]=.16+.64*pulse+.08*Math.sin(t*.71);
		if(position>=4.62&&position<7.7&&pulse>.74&&lastPull.current<=.74&&!document.hidden)
			window.dispatchEvent(new Event("artyx:cable"));
		lastPull.current=pulse;
	});
	return <mesh ref={line} name="Mooring line" args={[rope]}>
		<meshStandardMaterial color="#565547" roughness={.91}/>
	</mesh>;
}

type Props = { reduced?: boolean; warming: boolean; position: number; bridge: boolean; time: ShipClock; cinematicWater: CinematicWater };

export default function Wreck({ reduced, position, bridge, time, warming, cinematicWater }: Props) {
	const patina = useLoader(TextureLoader, wreckCorrosionPath);
	const mark = useLoader(TextureLoader, vesselMarkPath);
	useLayoutEffect(() => {
		patina.wrapS = patina.wrapT = RepeatWrapping;
		patina.colorSpace = SRGBColorSpace;
		patina.needsUpdate = true;
	}, [patina]);
	const ship = useRef<Group>(null);
	const control = useMemo(() => new Vector2(), []);
	const screen = useMemo(() => [new Vector3(), new Vector3(), new Vector3(), new Vector3()], []);
	const projection = useRef({ position: -1, width: 0, height: 0 });
	useFrame(({ camera, size }) => {
		if (warming || !bridge || position < 7 || !ship.current) return;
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

	const visible = position >= 2.7 && (bridge || position <= 8.55);
	const nearCabin = position > 5.42 && (bridge || position < 6.75);
	return (
		<>
			<group ref={ship} visible={visible} position={SHIP_ORIGIN} rotation={SHIP_ROTATION}>
				<group visible={bridge && position > 5.85}><Scope control={control} active={bridge && !warming} time={time} position={position} reduced={!!reduced}/><WindowWater time={time} /></group>
				<Salvage time={time} position={position} bridge={bridge} reduced={!!reduced}/>
				<MooringLine time={time} position={warming ? -1 : position} />
					<Model file={assetPath("/models/wreck-exterior.glb")} time={time} water={cinematicWater} patina={patina} mark={mark} />
				<ShipFittings file={wreckHullPath} time={time} water={cinematicWater} patina={patina} mark={mark} />
				<group visible={position > 3.9 && !(bridge && position > 7)}>
					<ShipFittings file={wreckMachineryPath} time={time} water={cinematicWater} />
				</group>
				<group visible={nearCabin}>
						<Model file={assetPath("/models/wreck-interior.glb")} control={control} time={time} mark={mark} />
						{cinematicPreview && <InteriorPipes />}
						<ShipFittings file={bridgeFittingsPath} time={time} />
				</group>
				<group visible={nearCabin}>
						<HangingLead flag anchor={[-0.61, 2.53, 3.04]} phase={1.2} time={time} />
						<HangingLead anchor={[0.85, 2.5, 1.27]} phase={2.8} scale={0.81} time={time} />
						<HangingLead
							anchor={[1.83, 2.55, -2.85]}
							phase={0.4}
							scale={0.69}
							time={time}
						/>
				</group>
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
			</group>
			{/* Общий набор источников сохраняет те же GLSL-программы на обоих маршрутах. */}
			<group position={SHIP_ORIGIN} rotation={SHIP_ROTATION}>
				<pointLight
					position={[0.88, 2.1, 3.34]}
					color="#ffad60"
					intensity={visible ? 4.9 : 0}
					distance={5.2}
					decay={1.65}
				/>
				<pointLight
					position={[-0.65, 2.31, 1.56]}
					color="#ffc485"
					intensity={visible && nearCabin ? 2.6 : 0}
					distance={4.5}
				/>
				<pointLight
					position={[-1.94, 2.31, -1.65]}
					color="#ffbe88"
					intensity={visible && nearCabin ? 6.7 : 0}
					distance={5.0}
				/>
				<pointLight
					position={[1.66, 2.28, -1.15]}
					color="#8dcdd3"
					intensity={visible && nearCabin ? 6.1 : 0}
					distance={6}
				/>
			</group>
		</>
	);
}
