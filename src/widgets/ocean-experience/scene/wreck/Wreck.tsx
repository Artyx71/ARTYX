"use client";
import { assetPath } from "../../../../shared/asset";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import {
	AdditiveBlending,
	AnimationMixer,
	CatmullRomCurve3,
	Euler,
	Group,
	Matrix3,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	ShaderChunk,
	TubeGeometry,
	Vector3,
} from "three";
import { underIceLight } from "../environment/underIce";
import { cinematicMaterial, cinematicVolumeUniforms, type CinematicWater } from "../environment/cinematic-water";
import { WindowWater } from "./WindowWater";
import { MeshoptModelLoader } from "../assets/fauna-loader";
import { cinematicPreview } from "../assets/cinematic-preview";
import { wreckPatina, wreckPatinaNormal } from "./preview";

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
const weatheredPlates = new Set(["Marine paint", "Hull", "Red lead", "Plate", "Edges"]);
const hardwarePlates = new Set(["Nickel", "Gunmetal", "Piping"]);
const previewWeatheredPlates = new Set([...weatheredPlates, ...hardwarePlates, "Chequer deck"]);
export const wreckPipesPath = assetPath("/cinematic-preview/ship-pipes-v3.glb");
const shipBasis = new Matrix3().setFromMatrix4(
	new Matrix4().makeRotationFromEuler(new Euler(...SHIP_ROTATION)),
).transpose();

const plateWeathering = `
float plateHash(vec2 p) {
  vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  return fract((h.x+h.y)*h.z);
}
float plateNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(plateHash(i),plateHash(i+vec2(1,0)),f.x),
    mix(plateHash(i+vec2(0,1)),plateHash(i+vec2(1,1)),f.x),f.y);
}
`;

function projectWaterLight(material: MeshStandardMaterial, time: ShipClock, water?: CinematicWater) {
	const painted = paintedSurfaces.has(material.name);
	const weathered = Boolean(water) && weatheredPlates.has(material.name);
	const preview = cinematicPreview && Boolean(water) && previewWeatheredPlates.has(material.name);
	const originalCompile = material.onBeforeCompile;
	const originalKey = material.customProgramCacheKey;
	const originalOcclusion = material.aoMap;
	const packedOcclusion = water && !originalOcclusion && material.roughnessMap?.name.endsWith("-orm");
	// В существующей ORM текстуре красный канал хранит окклюзию микрорельефа.
	if (packedOcclusion) material.aoMap = material.roughnessMap;
	const key = originalKey.call(material);
	material.onBeforeCompile = function (shader, renderer) {
		originalCompile.call(this, shader, renderer);
		shader.uniforms.uShipTime = time;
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
		if (painted) shader.fragmentShader =
			`varying vec3 vPortLight; uniform float uShipTime;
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
			float caustic=reach*focus;
			vec3 fromKeys=p-vec3(-.76,1.48,-1.97);
			float spill=exp(-dot(fromKeys*vec3(1.49,4.8,2.65),fromKeys*vec3(1.49,4.8,2.65)));
			outgoingLight+=vec3(.29,.113,.021)*spill*(.19+diffuseColor.rgb*1.6);
			float outsideLight=iceOpening(p+vec3(0.,-49.,-6.),uShipTime)*smoothstep(3.1,4.4,max(abs(p.z),abs(p.x)*.63));
			outgoingLight+=outsideLight*vec3(.032,.17,.21)*(.19+diffuseColor.rgb);
			vec3 lampDistance=(p-vec3(1.,1.52,3.65))*vec3(1.25,.84,1.92);
			outgoingLight+=vec3(.29,.096,.018)*exp(-dot(lampDistance,lampDistance))*(.18+diffuseColor.rgb);
			outgoingLight+=caustic*(vec3(.020,.12,.145)*(.28+1.65*diffuseColor.rgb)+outgoingLight*vec3(.14,.27,.31));
			#include <opaque_fragment>`,
			);
		else shader.fragmentShader = "varying vec3 vPortLight;\n" + shader.fragmentShader;
		if (water) {
			shader.uniforms.cinematicWater = water;
			Object.assign(shader.uniforms, cinematicVolumeUniforms(water));
			if (packedOcclusion) shader.fragmentShader = shader.fragmentShader.replace(
				"#include <aomap_fragment>",
				ShaderChunk.aomap_fragment.replace(" * aoMapIntensity ", " * (aoMapIntensity * .85 * cinematicWater.y) "),
			);
			if (preview) {
				shader.uniforms.uWorldToHull = { value: shipBasis };
				shader.uniforms.uHullHardware = { value: Number(hardwarePlates.has(material.name)) };
				shader.fragmentShader = plateWeathering + "uniform mat3 uWorldToHull; uniform float uHullHardware;\n" + shader.fragmentShader
					.replace("#include <metalnessmap_fragment>", wreckPatina)
					.replace("#include <normal_fragment_maps>", wreckPatinaNormal);
			} else if (weathered) shader.fragmentShader = plateWeathering + shader.fragmentShader.replace(
				"#include <metalnessmap_fragment>", `
				#include <metalnessmap_fragment>
				if(cinematicWater.y>0.) {
					// Высота в системе судна сохраняет направление потёков относительно крена борта.
					float height=dot(vPortLight,vec3(.100,.982,.158));
					float span=vPortLight.x+.47*vPortLight.z;
					float low=1.-smoothstep(-.9,1.3,height);
					float corrosion=plateNoise(vec2(span*1.23,height*1.54));
					float runoff=plateNoise(vec2(span*5.2,height*.53));
					float scab=smoothstep(.38,.79,corrosion*.57+runoff*.43);
					// Шаг и начало продольного ряда заданы сеткой сварных листов.
					float station=dot(vPortLight,vec3(.995,-.099,-.016));
					float weld=abs(fract((station+12.6)*(34./24.3)+.5)-.5);
					float side=smoothstep(1.8,2.7,abs(vPortLight.z))*(1.-smoothstep(-.1,.52,height));
					float seam=(1.-smoothstep(.014,.089,weld))*side;
					float oxide=cinematicWater.y*min(.94,scab*(.32+.52*low)+seam*(.18+.32*runoff));
					vec3 deposit=mix(vec3(.068,.049,.034),vec3(.24,.18,.128),scab);
					diffuseColor.rgb=mix(diffuseColor.rgb,deposit,oxide);
					roughnessFactor=mix(roughnessFactor,.91,oxide);
					metalnessFactor*=1.-.73*oxide;
				}
			`);
			if (weathered) shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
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
	material.customProgramCacheKey = () => `${key}/port-light-v4/${Number(painted)}${Number(Boolean(water))}${Number(weathered)}${Number(Boolean(packedOcclusion))}${Number(preview)}`;
	material.needsUpdate = true;
	return () => {
		material.onBeforeCompile = originalCompile;
		material.customProgramCacheKey = originalKey;
		material.aoMap = originalOcclusion;
		material.needsUpdate = true;
	};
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
	time,
}: {
	anchor: [number, number, number];
	phase: number;
	scale?: number;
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
			<mesh position={[0.015, -0.605, 0]} rotation={[0, 0.22, 0]}>
				<boxGeometry args={[0.048, 0.092, 0.012]} />
				<meshStandardMaterial color="#bea577" metalness={0.38} roughness={0.53} />
			</mesh>
		</group>
	);
}

function Model({ file, time, water }: { file: string; time: ShipClock; water?: CinematicWater }) {
	const { scene, animations } = useLoader(MeshoptModelLoader, file);
	const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
	useLayoutEffect(() => {
		for (const clip of animations) mixer.clipAction(clip).play();
		return () => {
			mixer.stopAllAction();
			mixer.uncacheRoot(scene);
		};
	}, [animations, scene, mixer]);
	useFrame((_, delta) => {
		if (!document.hidden) mixer.update(Math.min(delta, 0.08));
	});
	const gl = useThree((state) => state.gl);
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
				if (material instanceof MeshStandardMaterial && (paintedSurfaces.has(material.name) || (water && !material.transparent)))
					lit.add(material);
			}
		});
		const restore = [...lit].map((material) => projectWaterLight(material, time, water));
		gl.shadowMap.needsUpdate = true;
		return () => {
			delete gl.domElement.dataset[marker];
			for (const reset of restore) reset();
			gl.shadowMap.needsUpdate = true;
		};
	}, [scene, gl, time, file, water]);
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

type Props = { warming: boolean; position: number; bridge: boolean; time: ShipClock; cinematicWater: CinematicWater };

export default function Wreck({ position, bridge, time, warming, cinematicWater }: Props) {
	const ship = useRef<Group>(null);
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
				<group visible={bridge && position > 5.85}><WindowWater time={time} /></group>
				<MooringLine time={time} position={warming ? -1 : position} />
					<Model file={assetPath("/models/wreck-exterior.glb")} time={time} water={cinematicWater} />
				<group visible={nearCabin || (bridge && position > 4.45)}>
						<Model file={assetPath("/models/wreck-interior.glb")} time={time} />
						{cinematicPreview && <InteriorPipes />}
				</group>
				<group visible={nearCabin}>
						<HangingLead anchor={[-0.61, 2.53, 3.04]} phase={1.2} time={time} />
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
