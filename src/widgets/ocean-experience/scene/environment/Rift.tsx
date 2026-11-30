import { assetPath } from "../../../../shared/asset";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo } from "react";
import {
	AdditiveBlending, BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Frustum,
	InstancedMesh, MathUtils, Matrix4, Mesh, Object3D,
	MeshStandardMaterial, ShaderMaterial, UniformsLib, UniformsUtils, type Material, type Texture,
} from "three";
import { jellyLodFactory, jellyLodPaths } from "../creatures/jelly-lod";
import { jellyStroke } from "../creatures/jelly";
import { FaunaLoader, MeshoptModelLoader } from "../assets/fauna-loader";
import { cinematicPreview } from "../assets/cinematic-preview";
import { useClockUniform } from "./optics";
import { lightRock, RiftGlow } from "./RiftGlow";
import { floorHeight } from "./layout";

type Clock = { value: number };
type Props = { balanced:boolean; position: number; bridge: boolean; time: Clock };
const rockFile = assetPath("/models/rift.glb");
export const riftDetailsPath = assetPath("/models/asset-redesign/rift-faces.glb");

function basaltTint(material: MeshStandardMaterial) {
	material.color.setRGB(.46, .52, .53);
	material.onBeforeCompile = shader => {
		shader.fragmentShader = shader.fragmentShader
			.replace("#include <map_fragment>", `#include <map_fragment>
				// Плоскости сланцеватости продолжаются через соседние сканы и инстансы.
				vec3 strataPoint=glowWorld-vec3(44.,-115.,0.);
				float beddingHeight=strataPoint.y+.17*strataPoint.x-.088*strataPoint.z;
				float fault=sin(strataPoint.x*.44+strataPoint.z*.19);
				float foldedHeight=beddingHeight+.48*fault+.22*sin(strataPoint.z*.61);
				float bed=sin(foldedHeight*2.7+.63*sin(foldedHeight*.81));
				float oxidized=smoothstep(.04,.83,sin(strataPoint.z*.64+strataPoint.x*.57+bed*.7));
				float seam=smoothstep(.69,.97,bed)*(1.-oxidized*.53);
				float basalt=dot(diffuseColor.rgb,vec3(.23,.59,.18));
				vec3 mineral=mix(vec3(.72,.87,.94),vec3(1.13,.97,.78),oxidized);
				diffuseColor.rgb=mix(diffuseColor.rgb,basalt*mineral,.79)*(1.-seam*.24);
			`)
			.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
				roughnessFactor=clamp(roughnessFactor-.12*seam+.13*oxidized,.42,1.);
			`)
			.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
				// Тонкие отложения задерживаются на обращённых вверх уступах.
				float upFacing=smoothstep(.24,.86,dot(nonPerturbedNormal,viewMatrix[1].xyz));
				float sediment=upFacing*smoothstep(.08,.82,oxidized+.24*bed);
				diffuseColor.rgb=mix(diffuseColor.rgb,basalt*vec3(1.35,1.2,.94),sediment*.58);
			`);
	};
}

// Ближайшая медуза дрейфует над правой бровкой, центральная и дальние дают меру глубины.
const bloom = [
	[50.8,-114.5,.1,1.24,1.42],
	[46.2,-119,-9,.63,2.07],
	[39.7,-112.4,-18,.49,2.76],
	[55.5,-123.6,-28,.56,2.49],
	[42.8,-113.1,-33,.39,1.67],
	[28.3,-76.2,2.4,.61,2.36],
	[35.7,-84.1,-2.1,.8,1.81],
];

function RiftBlooms({time,active}: {time: Clock; active:boolean}) {
	const [close] = useLoader(FaunaLoader, jellyLodPaths);
	const { animals, factory } = useMemo(() => {
		const factory = jellyLodFactory(close.scene, "rift");
		const animals = bloom.map((_, i) => {
			const animal = factory.create();
			animal.group.name = i === 0 ? "Rift moon jelly" : `Rift jelly ${i}`;
			return animal;
		});
		return { animals, factory };
	}, [close]);
	useEffect(() => () => factory.dispose(), [factory]);
	useFrame(() => {
		const t = time.value;
		for (const [i, jelly] of animals.entries()) {
			jelly.group.visible = active;
			const [x,y,z,scale,rate] = bloom[i];
			const phase = i * 2.413 + t * rate + .27 * Math.sin(t*.31 + i);
			const approach = i === 0 ? MathUtils.smoothstep(Math.sin(t*.083 - 1.75), .18, .96) : 0;
			if (active) {
				jelly.group.position.set(
					x + .32 * Math.sin(t*(.105+i*.009)+i) - .33*approach,
					y + .35 * Math.sin(t*(.137+i*.008)+i*1.6) + .10*jellyStroke(phase-.34) + 1.12*approach,
					z + .61 * Math.sin(t*.076 + 5*i) + 1.07*approach,
				);
				jelly.group.rotation.set(-.29+.09*Math.cos(t*.14+i), .83+i*.92+t*.019, -.26+.09*Math.sin(t*.20+i));
				jelly.group.scale.setScalar(scale);
			}
			// Вскрывшийся купол уже расслабился, а длинные нити ещё вытянуты восходящим течением.
			jelly.update({
				phase,
				stretch: i === 0 ? 1.54 : 1.23, trailingTilt: -.12 + .10 * Math.sin(phase * .49 - .91),
			});
		}
	});
	return <group>{animals.map((a,i)=><primitive key={i} object={a.group} />)}</group>;
}

function RiftStone({time}:{time:Clock}) {
	const gltf = useLoader(MeshoptModelLoader, rockFile);
	const scan = useLoader(MeshoptModelLoader, assetPath("/models/coastal-shelf.glb"));
	const gl = useThree(s=>s.gl);
	const crown = useMemo(()=>{
		const source=scan.scene.children[0];
		if(!(source instanceof Mesh) || !(source.material instanceof MeshStandardMaterial)) throw Error("Скан поверхности уступа недоступен");
		scan.scene.updateMatrixWorld(true);
		const material=source.material.clone();
		basaltTint(material);
		material.roughness=.80;
		material.name="Скальная кромка"; lightRock(material,time);
		const patches=cinematicPreview ? [] : [
			[40.4,-117.22,4.0,-.36,1.16], [39.7,-116.23,-2.55,1.24,1.13],
			[42.55,-119.15,.7,-1.14,.93], [43.35,-120.52,5.0,.72,.98],
			[43.35,-122.0,-6.2,-.48,.79], [36.85,-112.82,-10.6,.45,1.14],
		];
		const mesh=new InstancedMesh(source.geometry,material,patches.length);
		mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		mesh.frustumCulled=false;
		source.geometry.computeBoundingBox();
		const transform=new Object3D();
		const placements=patches.map(([x,y,z,angle,size],i)=>{
			transform.position.set(x,y,z);transform.rotation.set(.08*Math.sin(i),angle,-.085);
			transform.scale.set(size,size*.72,size);transform.updateMatrix();
			const matrix=transform.matrix.clone().multiply(source.matrixWorld);
			return {matrix,bounds:source.geometry.boundingBox!.clone().applyMatrix4(matrix)};
		});
		mesh.name="Rift lip scree";
		mesh.count=0;
		return {mesh, placements, viewport:new Matrix4(), previous:new Matrix4(), frustum:new Frustum()};
	},[scan,time]);
	const rock = useMemo(() => {
		const cliffs = gltf.scene.clone(true);
		cliffs.name = "Rift cliffs";
		const materials = new Map<Material, MeshStandardMaterial>();
		const colorMaps = new Map<Texture, Texture>();
		const instances: {mesh: InstancedMesh; placements: typeof crown.placements}[] = [];
		const anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), 8);
		const shade = (source: Material) => {
			const cached = materials.get(source);
			if (cached) return cached;
			if (!(source instanceof MeshStandardMaterial)) throw Error("В модели разлома отсутствует материал породы");
			const material = source.clone();
			basaltTint(material);
			material.name = "Базальтовая стена";
			lightRock(material, time);
			material.roughness = .8;
			material.normalScale.setScalar(1.22);
			if (material.map && material.map.anisotropy !== anisotropy) {
				const sourceMap = material.map;
				let localMap = colorMaps.get(sourceMap);
				if (!localMap) {
					localMap = sourceMap.clone();
					localMap.anisotropy = anisotropy;
					colorMaps.set(sourceMap, localMap);
				}
				material.map = localMap;
			}
			materials.set(source, material);
			return material;
		};
		cliffs.updateMatrixWorld(true);
		cliffs.traverse(node => {
			if (!(node instanceof Mesh)) return;
			node.material = Array.isArray(node.material) ? node.material.map(shade) : shade(node.material);
			if (!(node instanceof InstancedMesh)) return;
			node.geometry.computeBoundingBox();
			const placements = Array.from({length:node.count}, (_, index) => {
				const matrix = new Matrix4();
				node.getMatrixAt(index, matrix);
				const world = new Matrix4().multiplyMatrices(node.matrixWorld, matrix);
				return {matrix,bounds:node.geometry.boundingBox!.clone().applyMatrix4(world)};
			}).filter(({ matrix }) => {
				if (!cinematicPreview || !node.name.includes("stratum")) return true;
				const [, , , , , , , , , , , , x, y, z] = matrix.elements;
				// Ближнюю линию пластов заменяет непрерывный скан. Дальние стены и осыпь остаются.
				return x < 38.3 || x > 44.1 || y < -125.8 || y > -116 || z < -8.5 || z > 8.5;
			});
			node.frustumCulled = false;
			node.instanceMatrix.setUsage(DynamicDrawUsage);
			instances.push({mesh:node,placements});
		});
		if (!materials.size) throw Error("В модели разлома отсутствуют скальные уступы");
		return { cliffs, materials, colorMaps, instances };
	}, [gltf.scene, gl, time]);
	useLayoutEffect(()=>{
		gl.domElement.dataset.riftReady="true";
		return ()=>{delete gl.domElement.dataset.riftReady;};
	},[gl,rock]);
	useEffect(() => () => {
		for (const material of rock.materials.values()) material.dispose();
		for (const map of rock.colorMaps.values()) map.dispose();
		rock.cliffs.traverse(node => {
			if (node instanceof InstancedMesh) node.dispose();
		});
	}, [rock]);
	useFrame(({camera})=>{
		camera.updateMatrixWorld();
		crown.viewport.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
		if(crown.previous.equals(crown.viewport)) return;
		crown.previous.copy(crown.viewport);
		crown.frustum.setFromProjectionMatrix(crown.viewport);
		for (const {mesh,placements} of (cinematicPreview ? rock.instances : [crown, ...rock.instances])) {
			mesh.count=0;
			for (const {matrix,bounds} of placements) {
				if (crown.frustum.intersectsBox(bounds)) mesh.setMatrixAt(mesh.count++,matrix);
			}
			mesh.visible=mesh.count>0;
			mesh.instanceMatrix.needsUpdate=mesh.visible;
		}
	});
	useEffect(()=>()=>{crown.mesh.material.dispose();crown.mesh.dispose();},[crown]);
	return <><primitive object={rock.cliffs} />{!cinematicPreview && <primitive object={crown.mesh} />}</>;
}

function RiftScannedDetails({time}: {time: Clock}) {
	const source = useLoader(MeshoptModelLoader, riftDetailsPath);
	const {root, materials} = useMemo(() => {
		const root = source.scene.clone(true);
		root.name = "Фрагменты скана разлома";
		const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
		root.traverse(node => {
			if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
			let material = materials.get(node.material);
			if (!material) {
				material = node.material.clone();
				basaltTint(material);
				lightRock(material, time);
				materials.set(node.material, material);
			}
			node.material = material;
		});
		return {root, materials};
	}, [source, time]);
	useEffect(() => () => {
		for (const material of materials.values()) material.dispose();
	}, [materials]);
	return <primitive object={root} />;
}

function RiftCurrent({time,balanced}: {time: Clock; balanced:boolean}) {
	const motes = useMemo(() => {
		let seed=88217;
		const random = () => ((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
		const points: number[]=[], phases: number[]=[];
		for(let i=0;i<(balanced?2100:4600);i++){
			const wall=i%3===0;
			const x=wall ? 20+random()*45 : 37+random()*24;
			const z=wall ? -52+random()*72 : -26+random()*44;
			const y=wall ? floorHeight(x,z)+.3+random()**1.7*6.8 : -127+random()*28;
			points.push(x,y,z);
			phases.push(random(),random());
		}
		const geometry=new BufferGeometry();
		geometry.setAttribute("position",new Float32BufferAttribute(points,3));
		geometry.setAttribute("seed",new Float32BufferAttribute(phases,2));
		return geometry;
	}, [balanced]);
	const material=useMemo(()=>new ShaderMaterial({
		uniforms:{...UniformsUtils.clone(UniformsLib.fog),time,pixelRatio:{value:1}},
		fog:true, transparent:true, depthWrite:false, blending:AdditiveBlending,
		vertexShader:`
		#include <fog_pars_vertex>
		attribute vec2 seed; uniform float time,pixelRatio; varying float alpha;
		void main(){
			float phase=fract(seed.x+time*(.026+.025*seed.y));
			vec3 p=position;
			p.z+=5.8*phase; p.x+=.38*sin(phase*5.+seed.x*91.);
			p.y+=.56*sin(phase*3.+p.z*.18)+.37*phase;
			vec4 mvPosition=modelViewMatrix*vec4(p,1.);
			#include <fog_vertex>
			gl_Position=projectionMatrix*mvPosition;
			gl_PointSize=clamp((14.+seed.y*22.)/max(1.,-mvPosition.z),1.,3.4)*pixelRatio;
			float light=.75+.25*sin(dot(p,vec3(.47,.15,.22))+time*.12);
			alpha=(.25+.67*seed.y)*light*smoothstep(0.,.18,phase)*(1.-smoothstep(.84,1.,phase));
		}`,
		fragmentShader:`
		#include <fog_pars_fragment>
		varying float alpha;
		void main(){
			float grain=1.-smoothstep(.06,.5,length(gl_PointCoord-.5));
			float transmission=1.;
			#ifdef FOG_EXP2
				transmission=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
			#endif
			gl_FragColor=vec4(.51,.77,.79,alpha*grain*transmission);
		}`,
	}),[time]);
	useFrame(({gl})=>{material.uniforms.pixelRatio.value=gl.getPixelRatio();});
	useEffect(()=>()=>motes.dispose(),[motes]);
	useEffect(()=>()=>material.dispose(),[material]);
	return <points geometry={motes} material={material} frustumCulled={false} />;
}

function RiftLight({time}: {time: Clock}) {
	const bindClock = useClockUniform(time);
	const sheets = useMemo(() => [-35,-20,-8,3].map((z,i)=>({
		z, uniforms:{time, layer:{value:i}},
	})),[time]);
	return <group name="Light through the rift">{sheets.map(({z,uniforms})=>
		<mesh key={z} position={[48,-116,z]} renderOrder={-1}>
			<planeGeometry args={[85,105]} />
			<shaderMaterial ref={bindClock} uniforms={uniforms} transparent depthWrite={false} side={DoubleSide}
				vertexShader={`varying vec3 point;
					void main(){vec4 wp=modelMatrix*vec4(position,1.);point=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`}
				fragmentShader={`uniform float time,layer;varying vec3 point;
					void main(){
						float depth=smoothstep(61.,101.,-cameraPosition.y);
						float u=(point.x-46.+.29*(point.y+115.))*.22 + layer*.49;
						float opening=exp(-.0018*pow(point.x-49.+.27*(point.y+117.),2.));
						float noise=sin(u+sin(u*2.7+time*.017))*.5+.5;
						float column=pow(noise,3.)+.15*pow(.5+.5*cos(u*9.+time*.032),3.);
						float heights=smoothstep(-146.,-91.,point.y);
						float edge=1.-smoothstep(29.,40.,abs(point.x-48.));
						float haze=(.014+.10*opening*column)*heights*edge*depth;
						gl_FragColor=vec4(.13,.43,.47,haze);
					}`} />
		</mesh>
	)}</group>;
}

export function Rift({position,bridge,time,balanced}: Props) {
	const active = !bridge && position>=5.9;
	return <>
		<group name="Glacial rift" visible={active}>
			<RiftStone time={time} />
			{cinematicPreview && <RiftScannedDetails time={time} />}
			<group visible={position>7.45}>
				<RiftCurrent time={time} balanced={balanced} />
				<RiftLight time={time} />
				<RiftBlooms time={time} active={active && position>7.45} />
				<RiftGlow time={time} />
			</group>
		</group>
		<hemisphereLight color="#91c7d1" groundColor="#102c32" intensity={active ? .24 : 0} />
		<pointLight color="#b8e0e3" position={[48,-107,-3]} intensity={active ? 64 : 0} distance={32} decay={2} />
	</>;
}
