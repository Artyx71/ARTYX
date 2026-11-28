import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	BackSide,
	BufferGeometry,
	DoubleSide,
	Float32BufferAttribute,
	Mesh,
	Points,
	type Texture,
	Group,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { atmosphere, worldVertex } from "./optics";

type Uniforms = { grain: { value: Texture }; time: { value: number } };

const skyFragment = `
${atmosphere}
varying vec3 world;
void main(){
 vec3 dir=normalize(world-cameraPosition);
 float d=-cameraPosition.y;
 float up=smoothstep(-.025,.025,dir.y+cameraPosition.y/1.6);
 vec3 col=mix(seaMist(dir,max(0.,d)),sky(dir),up);
 gl_FragColor=vec4(col,1.);
}
`;
const iceFragment = `
${atmosphere}
varying vec3 world;
varying vec3 smoothNormal;
void main(){
 vec3 p=world;
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 if(dot(n,cameraPosition-p)<0.)n=-n;
 vec2 q=vec2(p.x-p.z*.61-p.y*.36,p.y*.72+p.z*.13);
 float big=fbm(q*.22);
 vec2 cleft=vec2(q.x*2.8+big*3.1,q.y*.9);
 float stria=fbm(cleft*2.2);
 float groove=abs(noise(cleft*.94+big)-.5);
 float vein=(1.-smoothstep(.005,.052,groove))*.20;
 float fine=fbm(q*18.1);
 float rift=abs(sin(q.x*4.4+7.3*big+1.9*stria));
 float fluting=1.-smoothstep(.0,.33,rift);
 float l=clamp(.5+.5*dot(n,normalize(vec3(-.72,.72,.32))),0.,1.);
 float shade=smoothstep(.18,.9,l+stria*.31-.14);
 float snow=smoothstep(.34,.78,n.y+big*.43+stria*.17-.25);
 vec3 color=mix(vec3(.09,.32,.44),vec3(.72,.81,.83),shade);
 color=mix(color,vec3(.87,.93,.94),snow*.8);
 color*=.63+.29*big+.34*stria+.23*fine-vein-.065*fluting;
 float below=1.-smoothstep(-.42,.27,p.y);
 vec3 sub=mix(vec3(.033,.16,.21),vec3(.29,.64,.69),shade)*(.59+stria*.62-vein+.28*fine-.085*fluting);
 color=mix(color,sub*exp(min(0.,p.y)*.027),below);
 vec3 dir=normalize(p-cameraPosition);
 float d=length(p-cameraPosition);
 color=mix(color,mix(vec3(.57,.66,.68),seaMist(dir,max(0.,-p.y)),below),1.-exp(-d*mix(.0026,.012,below)));
 gl_FragColor=vec4(color,1.);
}
`;
const sedimentFragment = `
${atmosphere}
varying vec3 world;
void main(){
 vec3 dir=normalize(world-cameraPosition);
 float dist=length(world-cameraPosition);
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 if(n.y<0.)n=-n;
 float grit=fbm(world.xz*2.2);
 float ripple=sin(world.z*5.2+world.x*.9+3.6*fbm(world.xz*.58));
 float l=max(0.,dot(n,normalize(vec3(-.42,.89,-.66))));
 float contact=smoothstep(.51,1.4,length((world.xz-vec2(0.,-6.))/vec2(13.,3.2)));
 vec3 col=mix(vec3(.035,.066,.079),vec3(.118,.197,.201),l*.65+grit*.35);
 col*= (.46+.49*grit+.065*ripple)*(.57+.43*contact);
 vec3 mist=seaMist(dir,max(0.,-cameraPosition.y));
 col=mix(mist,col,1.-smoothstep(24.,88.,dist));
 gl_FragColor=vec4(col,1.);
}
`;

function floorHeight(x: number, z: number) {
	return (
		-51.85 +
		1.1 * Math.abs(Math.sin(x * 0.075 + z * 0.096) * Math.cos(x * 0.129 - z * 0.071)) +
		Math.max(0, Math.abs(x) - 25) * 0.18
	);
}

function farRelief(floor: boolean) {
	const geo = new BufferGeometry(),
		vertices = [],
		indices = [];
	const nx = 128,
		nz = floor ? 45 : 8;
	for (let i = 0; i <= nz; i++)
		for (let j = 0; j <= nx; j++) {
			const x = (j / nx - 0.5) * 300,
				z = floor ? 45 - (i / nz) * 160 : -100 - i * 5;
			const crag = Math.abs(
				Math.sin(x * 0.041 + z * 0.031) * Math.cos(x * 0.058 - z * 0.099),
			);
			const h = floor
				? floorHeight(x, z)
				: -1 + (i / 8) * crag * (6 + 4 * Math.sin(x * 0.04)) + 0.25 * Math.sin(j * 3.4 + i);
			vertices.push(x, h, z);
			if (i && j) {
				const k = i * (nx + 1) + j;
				indices.push(k, k - 1, k - nx - 1, k - nx - 1, k - 1, k - nx - 2);
			}
		}
	if (floor) {
		let state = 43892;
		const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
		for (let rock = 0; rock < 290; rock++) {
			const x = rand() * 94 - 47,
				z = rand() * 74 - 52,
				scale = 0.15 + rand() ** 3 * 1.3;
			const y = floorHeight(x, z) - 0.18,
				base = vertices.length / 3;
			const phase = rand() * 3;
			vertices.push(x + 0.08 * scale, y + 0.55 * scale, z);
			for (let j = 0; j < 6; j++) {
				const a = phase + (j / 3) * Math.PI,
					r = scale * (0.6 + rand() * 0.55);
				vertices.push(
					x + r * Math.cos(a),
					y + rand() * 0.19 * scale,
					z + 0.74 * r * Math.sin(a),
				);
				indices.push(base, base + 1 + ((j + 1) % 6), base + 1 + j);
			}
		}
	}
	geo.setAttribute("position", new Float32BufferAttribute(vertices, 3));
	geo.setIndex(indices);
	geo.computeVertexNormals();
	return geo;
}

export function Environment({ uniforms, balanced }: { uniforms: Uniforms; balanced: boolean }) {
	const asset = useLoader(GLTFLoader, "/models/iceberg.glb");
	const ice = (asset.scene.children[0] as Mesh).geometry;
	const relief = useMemo(() => farRelief(false), []);
	const bed = useMemo(() => farRelief(true), []);
	const specks = useMemo(() => {
		const vertices = [];
		let seed = 99321;
		const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
		for (let i = 0; i < (balanced ? 450 : 1100); i++)
			vertices.push(rand() * 60 - 30, -rand() * 49 - 0.55, rand() * 52 - 30);
		const geo = new BufferGeometry();
		geo.setAttribute("position", new Float32BufferAttribute(vertices, 3));
		return geo;
	}, [balanced]);
	useEffect(
		() => () => {
			bed.dispose();
			relief.dispose();
			specks.dispose();
		},
		[bed, relief, specks],
	);
	const particles = useRef<Points>(null);
	const world = useRef<Group>(null);
	const seabed = useRef<Mesh>(null);
	const ridge = useRef<Mesh>(null);
	useFrame(({ camera }) => {
		if (particles.current) {
			const t = uniforms.time.value;
			particles.current.position.set(
				Math.sin(t * 0.11) * 0.65,
				Math.sin(t * 0.085) * 0.24,
				Math.sin(t * 0.092) * 0.46,
			);
		}
		if (world.current) world.current.position.copy(camera.position);
		if (ridge.current) ridge.current.visible = camera.position.y > -2;
		if (seabed.current) seabed.current.visible = camera.position.y < -18;
	});
	return (
		<>
			<group ref={world}>
				<mesh renderOrder={-1000}>
					<sphereGeometry args={[420, 32, 24]} />
					<shaderMaterial
						uniforms={uniforms}
						vertexShader={worldVertex}
						fragmentShader={skyFragment}
						side={BackSide}
						depthWrite={false}
					/>
				</mesh>
			</group>
			<mesh position={[17, 0, -26]} geometry={ice}>
				<shaderMaterial
					uniforms={uniforms}
					vertexShader={worldVertex}
					fragmentShader={iceFragment}
					side={DoubleSide}
				/>
			</mesh>
			<mesh ref={ridge} geometry={relief}>
				<shaderMaterial
					uniforms={uniforms}
					vertexShader={worldVertex}
					fragmentShader={iceFragment}
					side={DoubleSide}
				/>
			</mesh>
			<mesh ref={seabed} geometry={bed}>
				<shaderMaterial
					uniforms={uniforms}
					vertexShader={worldVertex}
					fragmentShader={sedimentFragment}
					side={DoubleSide}
				/>
			</mesh>
			<points ref={particles} geometry={specks}>
				<pointsMaterial
					color="#83bbc4"
					size={0.028}
					transparent
					opacity={0.46}
					depthWrite={false}
				/>
			</points>
		</>
	);
}
