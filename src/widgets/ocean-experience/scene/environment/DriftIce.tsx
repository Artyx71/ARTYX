import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, type Texture } from "three";
import { windGLSL } from "../water/wind";
import { waves } from "../water/waves";
import { atmosphere, useClockUniform } from "./optics";

function brash() {
	const vertex: number[] = [], anchors: number[] = [], triangles: number[] = [];
	let seed = 3642;
	const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
	const near = [
		[-5.25, 8.7, .53], [6.05, 7.9, .94], [5.75, 6.55, .24], [-8.65, 6.2, .42],
		[6.85, 7.15, .22], [-1.95, .7, .23], [2.4, -4.2, .54],
	] as const;
	for (let i = 0; i < 57 + near.length; i++) {
		// Крошево скапливается вдоль внешней кромки откола. Несколько обломков ушли в открытую воду.
		const edge = i / 57;
		const floe = near[i - 57];
		const x = floe ? floe[0] : edge < .79 ? 1.1 + random() * 34 : -5 + random() * 12;
		const z = floe ? floe[1] : edge < .79 ? -13 + 6 * Math.sin(x * .12) + 4 * random() : -17 + random() * 6;
		const r = floe ? floe[2] : edge < .79 ? .16 + random() ** 2 * 1.15 : .12 + random() ** 3 * .52;
		const angle = random() * Math.PI * 2, phase = random() * 6.28;
		const width = .36 + .53 * random(), height = r * (.21 + .34 * random());
		const base = vertex.length / 3, sides = 7 + Math.floor(6 * random());
		const outline = Array.from({length:sides}, (_,j) => {
			const a = (j + .35 * random()) / sides * Math.PI * 2;
			const reach = r * (.75 + .40 * random());
			return [Math.cos(a) * reach, Math.sin(a) * reach * width];
		});
		// Число случайных выборок сохраняет прежние центры и размеры всех обломков.
		const crown = outline.map(() => height * (.5 + .54 * random()));
		for (let ring = 0; ring < 5; ring++) {
			for (let edge = 0; edge < sides; edge++) {
				const [u,v] = outline[edge];
				const cleave = Math.max(0, Math.cos(phase + edge * 2.7)) ** 8;
				// Под водой виден широкий плечевой скол, над водой — отдельная сбитая кромка.
				const scale = ring === 0 ? .66 : ring === 1 ? .94 : ring === 2 ? 1
					: ring === 3 ? .91 - .07 * cleave : .72 + .15 * Math.sin(u * 4 + phase) - .08 * cleave;
				const y = ring === 0 ? -height * .8 : ring === 1 ? -height * .35 : ring === 2 ? height * .14
					: ring === 3 ? height * (.31 - .04 * cleave) : crown[edge];
				vertex.push(scale * (u * Math.cos(angle) - v * Math.sin(angle)), y, scale * (u * Math.sin(angle) + v * Math.cos(angle)));
				anchors.push(x,z,phase);
			}
		}
		for (let ring = 0; ring < 4; ring++) for (let j=0; j<sides; j++) {
			const a = base + ring*sides+j, b = base+ring*sides+(j+1)%sides;
			triangles.push(a,a+sides,b+sides,a,b+sides,b);
		}
		for (let j=1; j<sides-1; j++) {
			triangles.push(base,base+j,base+j+1);
		}
		const cap = vertex.length / 3;
		vertex.push(0, height * .72, 0);
		anchors.push(x,z,phase);
		for (let j=0; j<sides; j++) triangles.push(cap,base+4*sides+(j+1)%sides,base+4*sides+j);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position",new Float32BufferAttribute(vertex,3));
	geometry.setAttribute("anchor",new Float32BufferAttribute(anchors,3));
	geometry.setIndex(triangles);
	geometry.computeVertexNormals();
	return geometry;
}

const vertex = `
#include <fog_pars_vertex>
uniform float time;
attribute vec3 anchor;
varying vec3 world;
varying float freeboard;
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
varying vec3 iceLocal;
varying vec3 iceNormal;
void main(){
  vec3 facet=normalize(cross(dFdx(world),dFdy(world)));
  vec3 n=normalize(mix(facet,iceNormal,.38));
  float crumb=fbm(iceLocal.xz*vec2(19.,12.)+iceLocal.y*1.8);
  float lens=noise(iceLocal.xz*17.+vec2(1.7*iceLocal.y,0.));
  float cleavage=smoothstep(.4,.48,lens)*(1.-smoothstep(.49,.57,lens));
  float wet=1.-smoothstep(-.14,.16,freeboard);
  float skylight=.39+.50*max(0.,dot(n,normalize(vec3(-.42,.84,-.32))));
  vec3 ice=mix(vec3(.21,.44,.52),vec3(.76,.83,.84),smoothstep(-.1,.84,n.y));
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
