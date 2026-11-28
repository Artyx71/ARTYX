import { floorHeight, iceBlocks } from "./layout";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	BackSide,
	BufferGeometry,
	DoubleSide,
	Float32BufferAttribute,
	Color,
	Matrix4,
	Scene,
	ShaderMaterial,
	PerspectiveCamera,
	type WebGLRenderTarget,
	Mesh,
	Points,
	type Texture,
	Group,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { waves } from "../water/waves";
import { useClockUniform, atmosphere, worldVertex } from "./optics";

type Uniforms = { grain: { value: Texture }; time: { value: number }; reflectionVP: { value: Matrix4 } };

const skyFragment = `
${atmosphere}
${waves}
varying vec3 world;
void main(){
 vec3 dir=normalize(world-cameraPosition);
 float d=-cameraPosition.y;
 float radius=max(.45,lensRadius(cameraPosition.y));
 vec2 bearing=dir.xz/max(length(dir.xz),.0001);
 float localHeight=swell(cameraPosition.xz+bearing*radius,time).x;
 float edge=dir.y*radius/max(length(dir.xz),.001)+cameraPosition.y-localHeight;
 float up=smoothstep(-.055,.055,edge);
 vec3 water=seaMist(dir,max(0.,d));
 // Встречный рассеянный свет в открытой воде за седловиной подчёркивает силуэт корпуса.
 if(d>26. && dir.z<-.04){
   float reach=(-43.-cameraPosition.z)/dir.z;
   vec3 samplePos=cameraPosition+dir*max(0.,reach);
   vec2 delta=(samplePos.xy-vec2(-23.,-41.))/vec2(27.,12.);
   float window=exp(-dot(delta,delta)*1.25)*smoothstep(26.,41.,d);
   float strata=.78+.22*noise(vec2(samplePos.x*.13+samplePos.y*.044,time*.043));
   water+=vec3(.065,.144,.155)*window*strata;
 }
 vec3 col=mix(water,sky(dir),up);
 gl_FragColor=vec4(col,1.);
}
`;
const iceFragment = `
#include <fog_pars_fragment>
uniform sampler2D cleavage;
uniform sampler2D firn;
${atmosphere}
varying vec3 world;
varying vec3 smoothNormal;
void main(){
 vec3 p=world;
 #ifdef MIRRORED_ICE
 if(p.y<-.03)discard;
 #endif
 vec3 n=normalize(smoothNormal);
 if(dot(n,cameraPosition-p)<0.)n=-n;
 vec2 plane=vec2(p.x-.54*p.z,p.y+.075*p.z);
 float folds=fbm(plane*.24), faults=fbm(plane*vec2(1.1,.38));
 vec2 grainPos=vec2(plane.x-.24*plane.y+1.3*folds,plane.y);
 float flute=fbm(grainPos*vec2(2.15,.51));
 float chips=fbm(grainPos*vec2(6.3,4.6));
 float bed=plane.y*.39+plane.x*.094+folds*.94;
 float seam=abs(fract(bed)-.5);
 float line=(1.-smoothstep(.012,.046,seam))*smoothstep(.34,.65,faults);
 float rift=(1.-smoothstep(.008,.059,abs(flute-.45)))*smoothstep(.41,.67,folds);
 vec3 relief=vec3(flute-.5,chips-.5,faults-.5);
 n=normalize(n+relief*.28);
 vec3 weights=pow(abs(n),vec3(4.));
 weights/=max(.001,dot(weights,vec3(1.)));
 vec3 reliefX=texture2D(cleavage,p.zy*vec2(.095,.09)).rgb*2.-1.;
 vec3 reliefZ=texture2D(cleavage,p.xy*vec2(.095,.09)).rgb*2.-1.;
 vec3 snow=texture2D(firn,p.xz*.22).rgb*2.-1.;
 n=normalize(n+.68*weights.x*vec3(0.,reliefX.y,reliefX.x)+.68*weights.z*vec3(reliefZ.x,reliefZ.y,0.)+.44*weights.y*vec3(snow.x,0.,snow.y));
 vec3 light=normalize(vec3(-.72,.68,-.32));
 float exposure=.26+.74*dot(n,light);
 float shelf=smoothstep(.16,.78,n.y+faults*.31-.14);
 float trap=smoothstep(.23,.87,faults*.64+folds*.36);
 float subsurface=pow(max(0.,dot(normalize(cameraPosition-p),-light)),2.);
 vec3 blue=mix(vec3(.065,.27,.38),vec3(.45,.64,.69),trap*.5+clamp(exposure,0.,1.)*.5);
 vec3 crystal=mix(blue,vec3(.84,.90,.91),smoothstep(.08,.90,exposure));
 vec3 air=mix(crystal,vec3(.91,.94,.94),shelf*.71);
 air*=.78+.29*folds+.12*chips-.13*line-.12*rift;
 float recess=clamp(dot(abs(vec2(reliefX.y,reliefZ.y)),weights.xz),0.,1.);
 air*=1.-.23*recess;
 float immersion=1.-smoothstep(-.39,.42,p.y);
 float depth=max(0.,-p.y);
 float caustic=abs(fbm(plane*.83+vec2(.08,-.095)*time+1.7*folds)-.47);
 float causticNet=(1.-smoothstep(.008,.072,caustic))*exp(-depth*.107)*.22;
 float transmission=exp(-depth*.078)*clamp(.68-.30*n.x+.17*n.y,0.,1.);
 float fracture=(1.-smoothstep(.013,.049,seam))*smoothstep(.35,.71,folds+faults*.14);
 vec3 submerged=mix(vec3(.021,.098,.136),vec3(.34,.62,.63),clamp(exposure*.61+trap*.28+shelf*.18,0.,1.));
 submerged*=.64+.43*folds+.15*chips-.15*line-.10*rift;
 submerged+=vec3(.16,.52,.55)*(causticNet+subsurface*.045);
 submerged+=vec3(.145,.41,.43)*transmission*(.47+faults*.56);
 submerged+=vec3(.19,.37,.37)*fracture*(.20+.30*transmission);
 vec3 col=mix(air,submerged*exp(-depth*.029),immersion);

 gl_FragColor=vec4(col,1.);
 #include <fog_fragment>
}
`;
const sedimentVertex = worldVertex
	.replace(
		"varying vec3 world;",
		"attribute float stone; varying float rock; varying vec3 world;",
	)
	.replace("world=(modelMatrix", "rock=stone; world=(modelMatrix");

const sedimentFragment = `
#include <fog_pars_fragment>
uniform sampler2D shingle;
${atmosphere}
varying vec3 world;
varying float rock;
varying vec3 smoothNormal;
void main(){
 vec3 dir=normalize(world-cameraPosition);
 float dist=length(world-cameraPosition);
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 if(n.y<0.)n=-n;
 n=normalize(mix(n,normalize(smoothNormal),rock*.58));
 float deposit=fbm(world.xz*.48);
 float grit=fbm(world.xz*4.9);
 float shale=smoothstep(.35,.73,deposit + .26*(1.-n.y));
 float ripple=sin(world.z*5.2+world.x*.9+6.4*deposit);
 float flake=smoothstep(.71,.91,noise(world.xz*19.))*(1.-smoothstep(8.,34.,dist));
 float l=max(0.,dot(n,normalize(vec3(-.42,.89,-.66))));
 float contact=smoothstep(.51,1.4,length((world.xz-vec2(0.,-6.))/vec2(13.,3.2)));
 vec3 col=mix(vec3(.035,.066,.079),vec3(.118,.197,.201),l*.65+grit*.35);
 col*= (.50+.40*grit+.067*ripple*(1.-shale))*(.57+.43*contact);
 col=mix(col,col*vec3(.71,.84,.89),shale);
 col+=vec3(.025,.045,.044)*flake;
 float wet=smoothstep(.46,.78,deposit+grit*.12);
 vec3 stoneTint=mix(vec3(.038,.073,.085),vec3(.27,.33,.34),
   clamp(.12+.83*dot(n,normalize(vec3(-.42,.77,-.53))),0.,1.));
 float strata=sin(world.y*7.8+world.x*.90+1.7*deposit);
 stoneTint*=.65+.31*grit+.105*strata;
 stoneTint=mix(stoneTint,vec3(.16,.23,.22),wet*(.12+.17*smoothstep(.65,1.,n.y)));
 col=mix(col,stoneTint,rock);
 vec2 shoreUV=mix(world.xz,vec2(world.x+.36*world.z,world.y-.37*world.z),rock*.80);
 vec3 pebble=texture2D(shingle,shoreUV*.24+.17*deposit).rgb;
 col*=.55+1.4*pebble;
 col+=vec3(.045,.089,.091)*pow(max(0.,dot(pebble,vec3(.3,.5,.2))),2.)*(1.-rock);
 float dust=fbm(world.xz*vec2(.38,.78)-vec2(.10,.032)*time);
 col+=vec3(.024,.035,.035)*smoothstep(.48,.76,dust)*(.5+.5*grit)*(1.-rock);


 gl_FragColor=vec4(col,1.);
 #include <fog_fragment>
}
`;

const particleVertex = `
#include <fog_pars_vertex>
uniform float time;
varying float visibility;
void main(){
 float seed=fract(dot(position,vec3(.39,.83,.57)));
 vec3 drift=.23*vec3(sin(time*.21+position.y*.31),cos(time*.17+position.x*.53),sin(time*.11+position.z*.36));
 vec4 mvPosition=modelViewMatrix*vec4(position+drift,1.);
 #include <fog_vertex>
 vec4 view=mvPosition;
 float depth=max(.1,-view.z);
 gl_Position=projectionMatrix*view;
 gl_PointSize=clamp((14.+24.*seed*seed)/depth,.9,6.);
 visibility=(.22+.44*seed)*smoothstep(.15,1.,depth);
}
`;
const particleFragment = `
#include <fog_pars_fragment>
varying float visibility;
void main(){
 float dist=length(gl_PointCoord-.5);
 float alpha=(1.-smoothstep(.05,.5,dist))*visibility;
 gl_FragColor=vec4(.52,.67,.67,alpha);
 #include <fog_fragment>
}
`;

const siltVertex = `
#include <fog_pars_vertex>
uniform float time;
attribute float phase;
varying float density;
void main(){
 float flow=time*.17+phase;
 vec3 drift=vec3(1.25*sin(flow),.26*sin(flow*1.3),.73*cos(flow*.81));
 vec4 mv=modelViewMatrix*vec4(position+drift,1.);
 vec4 mvPosition=mv;
 #include <fog_vertex>
 gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp((290.+95.*sin(phase))/max(1.,-mv.z),2.,90.);
 density=(.044+.021*sin(flow+phase));
}
`;
const siltFragment = `
#include <fog_pars_fragment>
varying float density;
void main(){
 vec2 p=(gl_PointCoord-.5)*vec2(2.,3.5);
 float weight=max(0.,1.-dot(p,p));
 gl_FragColor=vec4(.30,.45,.44,density*weight*weight);
 #include <fog_fragment>
}
`;

function siltGeometry(balanced: boolean) {
	const vertices = [],
		phase = [];
	let seed = 5167;
	const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
	const banks = [
		[-10, 3.8],
		[8.2, 5.2],
		[16.8, -12],
		[-17, -15],
		[-9, -25],
	];
	for (let i = 0; i < (balanced ? 90 : 170); i++) {
		const [cx, cz] = banks[i % banks.length];
		const d = rand();
		const x = cx + (d - 0.5) * 12 + (rand() - 0.5) * 2;
		const z = cz + Math.sin(d * 5 + cz) * 1.5 + (rand() - 0.5) * 2.8;
		vertices.push(x, floorHeight(x, z) + 0.38 + rand() * 0.85, z);
		phase.push(rand() * 6.28);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
	geometry.setAttribute("phase", new Float32BufferAttribute(phase, 1));
	return geometry;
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
	const groundVertices = vertices.length / 3;
	if (floor) {
		let state = 43892;
		const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
		// Крупные валуны и мелкая осыпь лежат по краям промоины, с открытым подходом к борту.
		const clusters = [
			[-6, 5.8, 2.5],
			[10.5, 9.4, 2.4],
			[-14, -1, 3.4],
			[16, -13, 3.6],
			[-21, -20, 4.2],
			[-6, -28, 2.9],
			[19, -25, 4.6],
			[-16, 18, 2.7],
		];
		for (let i = 0; i < 680; i++) {
			const cluster = clusters[i % clusters.length];
			const grouped = i < 320;
			const angle = rand() * Math.PI * 2;
			const radius = i < clusters.length ? 0 : Math.sqrt(rand()) * cluster[2] * 2.6;
			const x = grouped ? cluster[0] + radius * Math.cos(angle) : rand() * 94 - 47;
			const z = grouped ? cluster[1] + radius * Math.sin(angle) * 0.62 : rand() * 74 - 52;
			if (Math.abs(x) < 13 && Math.abs(z + 6) < 4.65) continue;
			const scale =
				i < clusters.length ? .82 + rand() * .49 : 0.1 + rand() ** 3 * (grouped ? 1.26 : 0.83);
			const y = floorHeight(x, z) - 0.12;
			const base = vertices.length / 3;
			const phase = rand() * 6.28;
			const tall = 0.24 + 0.39 * rand();
			const skew = rand() - 0.5;
			const flatten = 0.48 + 0.49 * rand();
			const sides = 7;
			for (let tier = 0; tier < 2; tier++) {
				for (let j = 0; j < sides; j++) {
					const a = phase + (j * 2 * Math.PI) / sides;
					const r = scale * (0.7 + 0.32 * rand()) * (tier ? 0.5 + 0.24 * rand() : 1);
					vertices.push(
						x + Math.cos(a) * r + skew * tier * scale * 0.32,
						y +
							scale *
								(tier ? tall * (0.49 + rand() * 0.46 + 0.13 * Math.sin(a)) : -0.12),
						z + flatten * r * Math.sin(a),
					);
					if (tier) {
						const cur = base + j,
							next = base + ((j + 1) % sides);
						indices.push(cur, cur + sides, next + sides, cur, next + sides, next);
					}
				}
			}
			const crown = vertices.length / 3;
			vertices.push(x + skew * scale * 0.42, y + scale * tall * 1.13, z + scale * 0.11);
			for (let j = 0; j < sides; j++)
				indices.push(crown, base + sides + ((j + 1) % sides), base + sides + j);
		}
		const rock = new Float32Array(vertices.length / 3);
		rock.fill(1, groundVertices);
		geo.setAttribute("stone", new Float32BufferAttribute(rock, 1));
	}
	geo.setAttribute("position", new Float32BufferAttribute(vertices, 3));
	geo.setIndex(indices);
	geo.computeVertexNormals();
	return geo;
}

export function Environment({ uniforms, balanced, reflection }: { uniforms: Uniforms; balanced: boolean; reflection: WebGLRenderTarget }) {
	const bindClock = useClockUniform(uniforms.time);
	const asset = useLoader(GLTFLoader, "/models/iceberg.glb");
	const ice = (asset.scene.children[0] as Mesh).geometry;
	// Отражаем только надводный лёд. Неподвижная камера повторно использует уже отрисованный вид.
	const mirror = useMemo(() => {
		const scene = new Scene();
		const material = new ShaderMaterial({
			defines: { MIRRORED_ICE: 1 }, uniforms, vertexShader: worldVertex, fragmentShader: iceFragment, side: DoubleSide,
		});
		for (const {position, scale, yaw} of iceBlocks) {
			const berg = new Mesh(ice, material);
			berg.position.fromArray(position);
			berg.scale.fromArray(scale);
			berg.rotation.y = yaw;
			scene.add(berg);
		}
		const camera = new PerspectiveCamera();
		camera.matrixAutoUpdate = false;
		camera.matrixWorldAutoUpdate = false;
		return { scene, material, camera, flip: new Matrix4().makeScale(1,-1,1), lastView: new Matrix4(), lastProjection: new Matrix4(), clear: new Color() };
	}, [ice, uniforms]);
	useEffect(() => () => mirror.material.dispose(), [mirror]);
	useFrame(({ gl, camera }) => {
		if (camera.position.y < -.45) return;
		camera.updateMatrixWorld();
		if (mirror.lastView.equals(camera.matrixWorld) && mirror.lastProjection.equals(camera.projectionMatrix)) return;
		mirror.lastView.copy(camera.matrixWorld);
		mirror.lastProjection.copy(camera.projectionMatrix);
		const reflected = mirror.camera;
		reflected.matrixWorld.multiplyMatrices(mirror.flip, camera.matrixWorld);
		reflected.matrixWorldInverse.copy(reflected.matrixWorld).invert();
		reflected.projectionMatrix.copy(camera.projectionMatrix);
		uniforms.reflectionVP.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
		const target = gl.getRenderTarget(), alpha = gl.getClearAlpha();
		gl.getClearColor(mirror.clear);
		gl.setRenderTarget(reflection);
		gl.setClearColor(0, 0);
		gl.render(mirror.scene, reflected);
		gl.setRenderTarget(target);
		gl.setClearColor(mirror.clear, alpha);
	}, -1);
	const relief = useMemo(() => farRelief(false), []);
	const bed = useMemo(() => farRelief(true), []);
	const silt = useMemo(() => siltGeometry(balanced), [balanced]);
	const specks = useMemo(() => {
		const vertices = [];
		let seed = 99321;
		const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
		for (let i = 0; i < (balanced ? 700 : 1550); i++)
			vertices.push(rand() * 60 - 30, -rand() * 51 - 0.55, rand() * 52 - 30);
		const geo = new BufferGeometry();
		geo.setAttribute("position", new Float32BufferAttribute(vertices, 3));
		return geo;
	}, [balanced]);
	useEffect(
		() => () => {
			bed.dispose();
			silt.dispose();
			relief.dispose();
			specks.dispose();
		},
		[bed, relief, specks, silt],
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
						ref={bindClock}
						uniforms={uniforms}
						vertexShader={worldVertex}
						fragmentShader={skyFragment}
						side={BackSide}
						depthWrite={false}
					/>
				</mesh>
			</group>
			{iceBlocks.map(({ position, scale, yaw }) => (
				<mesh key={yaw} position={position} scale={scale} rotation={[0,yaw,0]} geometry={ice} castShadow>
					<shaderMaterial
						ref={bindClock} uniforms={uniforms} vertexShader={worldVertex}
						fragmentShader={iceFragment} fog side={DoubleSide}
					/>
				</mesh>
			))}
			<mesh ref={ridge} geometry={relief}>
				<shaderMaterial
					ref={bindClock}
					uniforms={uniforms}
					vertexShader={worldVertex}
					fragmentShader={iceFragment}
					fog
					side={DoubleSide}
				/>
			</mesh>
			<mesh ref={seabed} geometry={bed}>
				<shaderMaterial
					ref={bindClock}
					uniforms={uniforms}
					vertexShader={sedimentVertex}
					fragmentShader={sedimentFragment} fog
					side={DoubleSide}
				/>
			</mesh>
			<points geometry={silt}>
				<shaderMaterial
					ref={bindClock}
					uniforms={uniforms}
					vertexShader={siltVertex}
					fragmentShader={siltFragment} fog
					transparent
					depthWrite={false}
				/>
			</points>
			<points ref={particles} geometry={specks}>
				<shaderMaterial
					ref={bindClock}
					uniforms={uniforms}
					vertexShader={particleVertex}
					fragmentShader={particleFragment}
					fog
					transparent
					depthWrite={false}
				/>
			</points>
		</>
	);
}
