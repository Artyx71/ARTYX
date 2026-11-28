import { useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, DoubleSide, type Texture } from "three";
import { atmosphere } from "../environment/optics";

function makeWater(balanced: boolean) {
	const rings = balanced ? 76 : 115,
		sectors = balanced ? 100 : 152;
	const vertices = [],
		indices = [];
	for (let j = 0; j <= rings; j++) {
		const r = 0.09 + 300 * Math.pow(j / rings, 2.25);
		for (let i = 0; i < sectors; i++) {
			const a = (i / sectors) * Math.PI * 2;
			vertices.push(Math.sin(a) * r, 0, Math.cos(a) * r);
			if (j === 0) continue;
			const k = j * sectors + i,
				n = j * sectors + ((i + 1) % sectors);
			indices.push(k, n, k - sectors, n, n - sectors, k - sectors);
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute("position", new Float32BufferAttribute(vertices, 3));
	geo.setIndex(indices);
	return geo;
}

const waves = `
float swell(vec2 p,float t) {
 return .17*sin(dot(p,vec2(.49,.68))-.78*t)+.12*sin(dot(p,vec2(-.71,.51))-.64*t)+
 .063*sin(dot(p,vec2(.47,1.77))-1.08*t)+.033*sin(dot(p,vec2(-1.61,2.33))-1.36*t);
}`;
const vertex = `
uniform float time;
varying vec3 world;
${waves}
void main(){
  world=vec3(position.x+cameraPosition.x,0.,position.z+cameraPosition.z);
  world.y=swell(world.xz,time);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
const fragment = `
varying vec3 world;
${atmosphere}
${waves}
float chop(vec2 p,float t) {
 vec2 drift=vec2(.17,-.22)*t;
 return swell(p,t)+.043*(noise(p*vec2(2.,4.2)+drift*2.)-.5)+.019*(noise(p*vec2(5.2,11.)-drift*3.)-.5)
     +.008*(noise(p*vec2(13.,24.)+drift*5.)-.5);
}
void main(){
 vec2 p=world.xz;
 vec3 incident=normalize(world-cameraPosition);
 float dist=length(world-cameraPosition);
 float eye=cameraPosition.y;
 if(abs(eye)<1.4 && length(p-cameraPosition.xz)<1.6*(1.-smoothstep(.2,1.4,abs(eye)))) discard;
 float eps=.024+.00065*dist;
 vec3 n=normalize(vec3(chop(p-vec2(eps,0.),time)-chop(p+vec2(eps,0.),time),2.*eps,chop(p-vec2(0.,eps),time)-chop(p+vec2(0.,eps),time)));
 float below=step(eye,world.y);
 vec3 refl=reflect(incident,n);
 float slope=clamp(dot(n,-incident),0.,1.);
 float fresnel=.039+.90*pow(1.-slope,4.);
 vec3 reflectColor=sky(vec3(refl.x,abs(refl.y),refl.z));
 float kz=(-23.-world.z)/min(-.01,refl.z);
 vec3 projected=world+refl*kz;
 float width=abs((projected.x-17.)/18.);
 float ice=step(0.,kz)*step(refl.z,-.01)*(1.-smoothstep(.88,1.,width))*smoothstep(-.1,.1,projected.y)*(1.-smoothstep(9.,12.,projected.y+8.*width));
 reflectColor=mix(reflectColor,vec3(.37,.63,.71)*(.72+.25*noise(projected.xy*1.1)),ice);
 vec3 body=vec3(.011,.064,.082)+.045*max(n.z,0.);
 float glint=pow(max(dot(normalize(vec3(-.35,.36,-1.)),refl),0.),110.);
 vec3 col=mix(body,reflectColor,fresnel)+glint*vec3(1.,.99,.93)*.46;
 float glitter=smoothstep(.46,.68,n.z)*(.15+.85*noise(p*14.));
 col+=vec3(.27,.39,.43)*glitter;
 float underLight=clamp(.23+incident.y*.6+n.z*.59+n.x*.31,0.,1.);
 vec3 underside=mix(vec3(.035,.14,.16),vec3(.39,.58,.60),underLight)+vec3(.08,.13,.14)*pow(max(0.,n.z+.31),2.);
 col=mix(col,underside+refl.y*.03,below);
 float horizon=1.-exp(-dist*mix(.003,.039,smoothstep(.0,2.,-eye)));
 col=mix(col,mix(vec3(.56,.66,.68),seaMist(incident,-eye),smoothstep(.0,2.,-eye)),horizon);
 float transmission=(1.-smoothstep(.0,.8,abs(eye)))*(1.-smoothstep(4.,16.,dist));
 gl_FragColor=vec4(col,1.-transmission*.34);
}
`;

export default function Water({
	uniforms,
	balanced,
}: {
	uniforms: { grain: { value: Texture }; time: { value: number } };
	balanced: boolean;
}) {
	const geo = useMemo(() => makeWater(balanced), [balanced]);
	return (
		<mesh geometry={geo} frustumCulled={false}>
			<shaderMaterial
				uniforms={uniforms}
				vertexShader={vertex}
				fragmentShader={fragment}
				side={DoubleSide}
				transparent
				forceSinglePass
			/>
		</mesh>
	);
}
