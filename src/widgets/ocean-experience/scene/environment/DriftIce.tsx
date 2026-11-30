import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, type Texture } from "three";
import { windGLSL } from "../water/wind";
import { waves } from "../water/waves";
import { atmosphere, useClockUniform } from "./optics";

// Очертания адаптированы из опубликованных контуров льдины MOSAiC.
// Niels Fuchs, DOI 10.5281/zenodo.14717210, CC BY 4.0.
const contours = [
	[
		[0.648,0.527], [0.466,0.687], [0.236,0.772], [0.023,0.886], [-0.217,0.934], [-0.421,0.843],
		[-0.589,0.669], [-0.729,0.467], [-0.86,0.269], [-0.89,0.026], [-0.895,-0.209], [-0.866,-0.448],
		[-0.73,-0.646], [-0.543,-0.8], [-0.302,-0.766], [-0.071,-0.738], [0.167,-0.771], [0.408,-0.755],
		[0.623,-0.653], [0.823,-0.513], [0.909,-0.287], [0.984,-0.053], [0.983,0.185], [0.841,0.375],
	],
	[
		[-0.056,0.432], [-0.274,0.486], [-0.472,0.401], [-0.64,0.265], [-0.78,0.088], [-0.88,-0.106],
		[-0.886,-0.33], [-0.807,-0.498], [-0.599,-0.431], [-0.511,-0.227], [-0.348,-0.092], [-0.199,0.024],
		[-0.023,0.062], [0.194,0.093], [0.413,0.076], [0.584,-0.059], [0.726,-0.235], [0.89,-0.375],
		[0.951,-0.311], [0.901,-0.112], [0.744,0.048], [0.551,0.161], [0.365,0.286], [0.154,0.351],
	],
	[
		[0.752,-0.108], [0.587,0.031], [0.427,0.248], [0.261,0.281], [0.092,0.203], [-0.077,0.111],
		[-0.243,0.223], [-0.413,0.217], [-0.583,0.161], [-0.752,0.081], [-0.916,-0.092], [-0.85,-0.527],
		[-0.694,-0.427], [-0.526,-0.303], [-0.428,0.14], [-0.268,0.202], [-0.103,0.057], [0.067,0.143],
		[0.236,0.217], [0.404,0.212], [0.557,-0.049], [0.693,-0.424], [0.856,-0.416], [0.921,-0.18],
	],
	[
		[0.861,-0.029], [0.691,0.075], [0.53,0.259], [0.357,0.295], [0.181,0.267], [0.007,0.277],
		[-0.165,0.362], [-0.342,0.359], [-0.518,0.336], [-0.691,0.241], [-0.86,0.126], [-0.988,-0.14],
		[-0.823,-0.18], [-0.651,-0.122], [-0.498,-0.251], [-0.355,-0.509], [-0.19,-0.343], [-0.016,-0.295],
		[0.157,-0.214], [0.328,-0.094], [0.5,0.006], [0.673,-0.041], [0.824,-0.246], [0.99,-0.139],
	],
] as const;

const sections = [
	[[0,.78],[.08,.89],[.32,.98],[.64,1],[.81,.97],[.91,.93],[1,.72]],
	[[0,.55],[.14,.78],[.39,.95],[.63,1],[.78,.98],[.94,.72],[1,.65]],
	[[0,.87],[.12,.94],[.42,1],[.67,.97],[.82,.92],[.94,.86],[1,.69]],
	[[0,.69],[.18,.86],[.36,1],[.59,.96],[.81,.93],[.9,.8],[1,.61]],
] as const;

type IcePoint = readonly [number, number, number];

function submergedVolume(points: readonly IcePoint[], faces: readonly number[], level: number) {
	let volume = 0;
	for (let i = 0; i < faces.length; i+=3) {
		const a = points[faces[i]], b = points[faces[i+1]], c = points[faces[i+2]];
		const ya = a[1]-level, yb = b[1]-level, yc = c[1]-level;
		if (ya > 0 && yb > 0 && yc > 0) continue;
		if (ya <= 0 && yb <= 0 && yc <= 0) {
			volume += a[0]*(yb*c[2]-b[2]*yc) + ya*(b[2]*c[0]-b[0]*c[2]) + a[2]*(b[0]*yc-yb*c[0]);
			continue;
		}
		const triangle = [a, b, c];
		const below: IcePoint[] = [];
		for (let j = 0; j < 3; j++) {
			const a = triangle[j], b = triangle[(j+1)%3];
			const ya = a[1]-level, yb = b[1]-level;
			if (ya <= 0) below.push([a[0],ya,a[2]]);
			if ((ya > 0) !== (yb > 0)) {
				const t = ya/(ya-yb);
				below.push([a[0]+t*(b[0]-a[0]),0,a[2]+t*(b[2]-a[2])]);
			}
		}
		// Сечение на уровне воды лежит в плоскости начала координат
		// и поэтому не добавляет объёма при суммировании тетраэдров.
		for (let j = 1; j < below.length-1; j++) {
			const a=below[0], b=below[j], c=below[j+1];
			volume += a[0]*(b[1]*c[2]-b[2]*c[1]) + a[1]*(b[2]*c[0]-b[0]*c[2]) + a[2]*(b[0]*c[1]-b[1]*c[0]);
		}
	}
	return volume/6;
}

function flotation(points: readonly IcePoint[], faces: readonly number[]) {
	let low = 0, high = Math.max(...points.map((point) => point[1]));
	const displacement = submergedVolume(points, faces, high)*(910/1027);
	for (let step = 0; step < 11; step++) {
		const level = (low+high)/2;
		if (submergedVolume(points, faces, level) < displacement) low = level;
		else high = level;
	}
	return (low+high)/2;
}

function brash() {
	const vertex: number[] = [], anchors: number[] = [], triangles: number[] = [];
	const profiles: number[] = [];
	let seed = 3642;
	const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
	const near = [
		[-5.25, 8.7, .53], [6.05, 7.9, .94], [5.75, 6.55, .24], [-8.65, 6.2, .42],
		[6.85, 7.15, .22], [-1.95, .7, .23], [2.4, -4.2, .54],
	] as const;
	for (let i = 0; i < 57 + near.length; i++) {
		// Сохраняются прежние области дрейфа и расстановка ближних фрагментов.
		const edge = i / 57;
		const floe = near[i - 57];
		const x = floe ? floe[0] : edge < .79 ? 1.1 + random() * 34 : -5 + random() * 12;
		const z = floe ? floe[1] : edge < .79 ? -13 + 6 * Math.sin(x * .12) + 4 * random() : -17 + random() * 6;
		const r = floe ? floe[2] : edge < .79 ? .16 + random() ** 2 * 1.15 : .12 + random() ** 3 * .52;
		const angle = random() * Math.PI * 2, phase = random() * 6.28;
		const width = .36 + .53 * random(), originalHeight = r * (.21 + .34 * random());
		const samples = 7 + Math.floor(6 * random());
		const shoulders = Array.from({length:samples}, () => [random(), random()]);
		const erosion = Array.from({length:samples}, random);

		const kind = (i + Math.floor(angle*1.9)) % contours.length;
		const base = vertex.length / 3;
		const contour = contours[kind];
		const section = sections[kind].map(([level, radius], band) => [level, radius * (.94 + .12*erosion[band])] as const);
		const thickness = originalHeight * ([1.05, 1.59, .93, 1.65][kind]);
		const points: IcePoint[] = [], faces: number[] = [];
		const length = contour.length;
		const widthScale = .94 + .12*shoulders[0][1];
		const outline = contour.map(([u,v]) => new Vector2(u*r, v*(.74 + .3*width)*r*widthScale));
		const strips = ShapeUtils.triangulateShape(outline, []);
		if (strips.length !== length-2)
			throw new Error("Некорректный контур дрейфующего льда");
		for (let layer = 0; layer < section.length; layer++) {
			const [level, shell] = section[layer];
			for (let j = 0; j < length; j++) {
				const along = Math.floor(j/length*samples);
				const point = outline[j];
				// Сбои скола смещаются с глубиной, а верхняя грань имеет слабый уклон.
				const u = shell * point.x + r * level * (.15*width - .105);
				const v = shell * point.y - r *.14*level*width;
				const crown = (erosion[along] + .25*shoulders[along][0] - .625) * (kind === 1 || kind === 3 ? .21 : .10);
				const y = thickness*(level + level*level*crown - .16*level*point.x/r);
				points.push([u, y, v]);
			}
		}
		for (let layer = 0; layer < section.length-1; layer++) for (let j=0; j<length; j++) {
			const a = layer*length+j, b = layer*length+(j+1)%length;
			faces.push(a,a+length,b+length,a,b+length,b);
		}
		const last = (section.length-1)*length;
		for (const [left, middle, right] of strips) {
			const a = outline[left], b = outline[middle], c = outline[right];
			const ccw = (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x) > 0;
			const j = ccw ? middle : right, k = ccw ? right : middle;
			faces.push(left,j,k,last+left,last+k,last+j);
		}
		const waterLevel = flotation(points, faces);
		const cosine = Math.cos(angle), sine = Math.sin(angle);
		for (const [u,y,v] of points) {
			vertex.push(u*cosine-v*sine, y-waterLevel, u*sine+v*cosine);
			anchors.push(x,z,phase);
			profiles.push(kind/3);
		}
		for (const index of faces) triangles.push(base+index);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position",new Float32BufferAttribute(vertex,3));
	geometry.setAttribute("anchor",new Float32BufferAttribute(anchors,3));
	geometry.setAttribute("profile", new Float32BufferAttribute(profiles,1));
	geometry.setIndex(triangles);
	geometry.computeVertexNormals();
	return geometry;
}

const vertex = `
#include <fog_pars_vertex>
uniform float time;
attribute vec3 anchor;
attribute float profile;
varying vec3 world;
varying float freeboard;
varying float iceProfile;
varying vec3 iceLocal;
varying vec3 iceNormal;
${waves}
${windGLSL}
void main(){
  vec2 center=anchor.xy+vec2(.38*sin(time*.087+anchor.z),.23*cos(time*.094+anchor.z));
  vec3 surface=swell(center,time);
  float gust=surfaceGust(time);
  float response=.59+.35*sin(2.83*anchor.z);
  float angle=(.11+.065*gust)*sin(time*(.13+.037*response)+anchor.z);
  center+=vec2(.19,-.055)*response*gust;
  vec2 offset=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xz;
  vec3 inertial=swell(center,time-.17*(1.-response));
  float y=mix(surface.x,inertial.x,.58)+position.y+dot(offset,mix(surface.yz,inertial.yz,.35))*(.40+.51*response);
  world=vec3(center.x+offset.x,y,center.y+offset.y);
  freeboard=position.y;
  iceProfile=profile;
  iceLocal=position+vec3(anchor.x,anchor.z,anchor.y);
  iceNormal=normalize(vec3(normal.x-surface.y*.42, normal.y, normal.z-surface.z*.42));
  vec4 mvPosition=viewMatrix*vec4(world,1.);
  #include <fog_vertex>
  gl_Position=projectionMatrix*mvPosition;
}
`;
const fragment = `
#include <fog_pars_fragment>
${atmosphere}
varying vec3 world;
varying float freeboard;
varying float iceProfile;
varying vec3 iceLocal;
varying vec3 iceNormal;
void main(){
  vec3 facet=normalize(cross(dFdx(world),dFdy(world)));
  vec3 n=normalize(mix(facet,iceNormal,.65));
  float crumb=fbm(iceLocal.xz*vec2(19.,12.)+iceLocal.y*1.8);
  float lens=noise(iceLocal.xz*17.+vec2(1.7*iceLocal.y,0.));
  float cleavage=smoothstep(.4,.48,lens)*(1.-smoothstep(.49,.57,lens));
  float wet=1.-smoothstep(-.14,.16,freeboard);
  float skylight=.39+.50*max(0.,dot(n,normalize(vec3(-.42,.84,-.32))));
  vec3 glaze=mix(vec3(.15,.33,.41),vec3(.25,.51,.57),iceProfile);
  float snow=smoothstep(-.08,.87,n.y)*(.72+.24*crumb);
  vec3 ice=mix(glaze,vec3(.79,.85,.86),snow);
  ice*=skylight*(.79+.29*crumb-.11*cleavage);
  ice=mix(ice,vec3(.16,.41,.49)*(.84+.29*crumb),wet*.56);
  ice+=vec3(.095,.11,.10)*smoothstep(.55,.82,crumb)*max(n.y,0.);
  float rim=pow(1.-abs(dot(n,normalize(cameraPosition-world))),2.4);
  ice+=vec3(.10,.18,.19)*rim*(.47+.53*crumb);
  float under=1.-smoothstep(-.9,.15,cameraPosition.y);
  vec3 dir=normalize(world-cameraPosition);
  ice=mix(ice,seaMist(dir,max(0.,-cameraPosition.y)),under*.69);
  gl_FragColor=vec4(ice,1.);
  #include <fog_fragment>
}
`;

export function DriftIce({ uniforms }: { uniforms: {time:{value:number};grain:{value:Texture}} }) {
	const geometry = useMemo(brash, []);
	const bind = useClockUniform(uniforms.time);
	useEffect(() => () => geometry.dispose(), [geometry]);
	return <mesh geometry={geometry} frustumCulled={false}>
		<shaderMaterial ref={bind} fog uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} />
	</mesh>;
}
