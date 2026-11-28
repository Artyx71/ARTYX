import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, type Texture } from "three";
import { waves } from "../water/waves";
import { atmosphere, useClockUniform } from "./optics";

function brash() {
	const vertex: number[] = [], anchors: number[] = [], triangles: number[] = [];
	let seed = 3642;
	const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
	for (let i = 0; i < 57; i++) {
		// Крошево скапливается вдоль внешней кромки откола. Несколько обломков ушли в открытую воду.
		const edge = i / 57;
		const x = edge < .79 ? 1.1 + random() * 34 : -5 + random() * 12;
		const z = edge < .79 ? -13 + 6 * Math.sin(x * .12) + 4 * random() : -17 + random() * 6;
		const r = edge < .79 ? .16 + random() ** 2 * 1.15 : .12 + random() ** 3 * .52;
		const angle = random() * Math.PI * 2, phase = random() * 6.28;
		const width = .36 + .53 * random(), height = r * (.21 + .34 * random());
		const base = vertex.length / 3, sides = 7;
		const outline = Array.from({length:sides}, (_,j) => {
			const a = (j + .35 * random()) / sides * Math.PI * 2;
			const reach = r * (.75 + .40 * random());
			return [Math.cos(a) * reach, Math.sin(a) * reach * width];
		});
		for (let ring = 0; ring < 3; ring++) {
			for (const [u,v] of outline) {
				const scale = ring === 1 ? 1 : ring === 0 ? .66 : .71;
				const y = ring === 0 ? -height * .8 : ring === 1 ? height * .14 : height * (.5 + .54 * random());
				vertex.push(scale * (u * Math.cos(angle) - v * Math.sin(angle)), y, scale * (u * Math.sin(angle) + v * Math.cos(angle)));
				anchors.push(x,z,phase);
			}
		}
		for (let ring = 0; ring < 2; ring++) for (let j=0; j<sides; j++) {
			const a = base + ring*sides+j, b = base+ring*sides+(j+1)%sides;
			triangles.push(a,a+sides,b+sides,a,b+sides,b);
		}
		for (let j=1; j<sides-1; j++) {
			triangles.push(base,base+j,base+j+1,base+2*sides,base+2*sides+j+1,base+2*sides+j);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position",new Float32BufferAttribute(vertex,3));
	geometry.setAttribute("anchor",new Float32BufferAttribute(anchors,3));
	geometry.setIndex(triangles);
	return geometry;
}

const vertex = `
#include <fog_pars_vertex>
uniform float time;
attribute vec3 anchor;
varying vec3 world;
varying float freeboard;
${waves}
void main(){
  vec2 center=anchor.xy+vec2(.38*sin(time*.087+anchor.z),.23*cos(time*.094+anchor.z));
  vec3 surface=swell(center,time);
  float angle=.13*sin(time*.18+anchor.z);
  vec2 offset=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xz;
  float y=surface.x+position.y+dot(offset,surface.yz)*.7;
  world=vec3(center.x+offset.x,y,center.y+offset.y);
  freeboard=position.y;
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
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float soft=.5+.5*dot(n,normalize(vec3(-.45,.78,-.24)));
  float vein=fbm(world.xz*7.+world.y*2.7);
  vec3 ice=mix(vec3(.18,.47,.54),vec3(.81,.89,.90),soft*(.68+.31*vein));
  ice*=mix(.57,1.,smoothstep(-.15,.04,freeboard));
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
