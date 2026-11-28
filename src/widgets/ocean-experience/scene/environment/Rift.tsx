import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
	AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, LineSegments, MathUtils, Mesh, Object3D,
	MeshStandardMaterial, ShaderMaterial, UniformsLib, UniformsUtils,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { makeJelly, pulseJelly } from "../creatures/jelly";
import { useClockUniform } from "./optics";
import { lightRock, RiftGlow } from "./RiftGlow";
import { floorHeight } from "./layout";

type Clock = { value: number };
type Props = { position: number; bridge: boolean; time: Clock };
const rockFile = "/models/rift.glb";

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
	const animals = useMemo(() => {
		const prototypes = [makeJelly(true),makeJelly(false)];
		for (const jelly of prototypes) {
			jelly.oral.material.opacity *= .66;
			jelly.oral.material.color.multiply(new Color(.53,.77,.82));
			jelly.veil.material.color.multiply(new Color(.58,.82,.85));
		}
		return bloom.map((_,i)=>{
			const source=prototypes[i===0?0:1];
			const group=source.group.clone(false), bell=source.bell.clone(true), strips=source.strips.clone(false);
			const oral=source.oral.clone(), veil=source.veil.clone();
			strips.add(oral,veil);group.add(bell,strips);
			group.name = i === 0 ? "Rift moon jelly" : "Rift jelly " + i;
			return {group,bell,strips,oral,veil};
		});
	}, []);
	useEffect(()=>()=>{
		// У дальних медуз общие буферы и материалы, индивидуальны только веса морфинга.
		for(const {group} of animals.slice(0,2)) group.traverse(part=>{
			if(!(part instanceof Mesh || part instanceof LineSegments)) return;
			part.geometry.dispose();
			const materials=Array.isArray(part.material) ? part.material : [part.material];
			for(const material of materials)material.dispose();
		});
	},[animals]);
	useFrame(() => {
		if (!active) return;
		const t = time.value;
		for (const [i, jelly] of animals.entries()) {
			const [x,y,z,scale,rate] = bloom[i];
			const phase = i * 2.413 + t * rate + .27 * Math.sin(t*.31 + i);
			const approach = i === 0 ? MathUtils.smoothstep(Math.sin(t*.083 - 1.75), .18, .96) : 0;
			jelly.group.position.set(
				x + .32 * Math.sin(t*(.105+i*.009)+i) - .33*approach,
				y + .35 * Math.sin(t*(.137+i*.008)+i*1.6) + .08*Math.sin(phase-.45) + 1.12*approach,
				z + .61 * Math.sin(t*.076 + 5*i) + 1.07*approach,
			);
			jelly.group.rotation.set(-.29+.09*Math.cos(t*.14+i), .83+i*.92+t*.019, -.26+.09*Math.sin(t*.20+i));
			jelly.group.scale.setScalar(scale);
			pulseJelly(jelly, phase);
			// Вскрывшийся купол уже расслабился, а длинные нити ещё вытянуты восходящим течением.
			jelly.strips.scale.y *= i === 0 ? 1.54 : 1.23;
			jelly.strips.rotation.z = -.12+.10*Math.sin(phase*.49-.91);
		}
	});
	return <group>{animals.map((a,i)=><primitive key={i} object={a.group} />)}</group>;
}

function RiftStone({time}:{time:Clock}) {
	const gltf = useLoader(GLTFLoader, rockFile);
	const scan = useLoader(GLTFLoader, "/models/coastal-shelf.glb");
	const gl = useThree(s=>s.gl);
	const crown = useMemo(()=>{
		const source=scan.scene.children[0];
		if(!(source instanceof Mesh) || !(source.material instanceof MeshStandardMaterial)) throw Error("Скан поверхности уступа недоступен");
		const material=source.material.clone();
		material.color.setRGB(.34,.56,.62);material.roughness=.80;
		material.name="Скальная кромка"; lightRock(material,time);
		const patches=[
			[40.4,-117.22,4.0,-.36,1.16], [39.7,-116.23,-2.55,1.24,1.13],
			[42.55,-119.15,.7,-1.14,.93], [43.35,-120.52,5.0,.72,.98],
			[43.35,-122.0,-6.2,-.48,.79], [36.85,-112.82,-10.6,.45,1.14],
		];
		const mesh=new InstancedMesh(source.geometry,material,patches.length);
		const transform=new Object3D();
		patches.forEach(([x,y,z,angle,size],i)=>{
			transform.position.set(x,y,z);transform.rotation.set(.08*Math.sin(i),angle,-.085);
			transform.scale.set(size,size*.72,size);transform.updateMatrix();
			mesh.setMatrixAt(i,transform.matrix);
		});
		mesh.name="Rift lip scree";mesh.computeBoundingSphere();return mesh;
	},[scan,time]);
	const rock = useMemo(() => {
		const source = gltf.scene.getObjectByName("Fractured_basalt_shelves") ?? gltf.scene.children[0];
		if (!(source instanceof Mesh) || !(source.material instanceof MeshStandardMaterial)) {
			throw Error("В модели разлома отсутствуют скальные уступы");
		}
		const material = source.material.clone();
		material.color.setRGB(.26,.54,.61);
		material.onBeforeCompile=s=>{
			s.fragmentShader=s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
				float basalt=dot(diffuseColor.rgb,vec3(.23,.59,.18));
				diffuseColor.rgb=mix(diffuseColor.rgb,basalt*vec3(.69,1.04,1.09),.78);`);
		};
		material.name="Базальтовая стена"; lightRock(material,time);
		material.roughness = .8;
		material.normalScale.setScalar(1.22);
		if (material.map) material.map.anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), 8);
		const cliff = new Mesh(source.geometry, material);
		cliff.name = "Rift cliffs";
		return cliff;
	}, [gltf,gl,time]);
	useLayoutEffect(()=>{
		gl.domElement.dataset.riftReady="true";
		return ()=>{delete gl.domElement.dataset.riftReady;};
	},[gl,rock]);
	useEffect(()=>()=>rock.material.dispose(),[rock]);
	useEffect(()=>()=>{crown.material.dispose();crown.dispose();},[crown]);
	return <><primitive object={rock} /><primitive object={crown} /></>;
}

function RiftCurrent({time}: {time: Clock}) {
	const balanced = useThree(s=>s.size.width<760);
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

export function Rift({position,bridge,time}: Props) {
	const approach = !bridge && position>5.1;
	const active = !bridge && position>=5.9;
	const [prepared,setPrepared] = useState(false);
	useEffect(()=>{
		if (!approach || prepared) return;
		useLoader.preload(GLTFLoader,rockFile);
		if (active) {setPrepared(true);return;}
		if ('requestIdleCallback' in window) {
			const id=window.requestIdleCallback(()=>setPrepared(true),{timeout:900});
			return ()=>window.cancelIdleCallback(id);
		}
		const id=setTimeout(()=>setPrepared(true),120);
		return ()=>clearTimeout(id);
	},[approach,active,prepared]);
	if (!prepared && !active) return null;
	return <group name="Glacial rift" visible={active}>
		<Suspense fallback={null}><RiftStone time={time} /></Suspense>
		<group visible={position>7.45}>
			<RiftCurrent time={time} />
			<RiftLight time={time} />
			<RiftBlooms time={time} active={active && position>7.45} />
			<RiftGlow time={time} />
		</group>
		<hemisphereLight color="#91c7d1" groundColor="#102c32" intensity={.24} />
		<pointLight color="#b8e0e3" position={[48,-107,-3]} intensity={64} distance={32} decay={2} />
	</group>;
}
