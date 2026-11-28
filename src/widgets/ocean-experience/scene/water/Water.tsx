import { useMemo, useCallback } from "react";
import { BufferGeometry, Float32BufferAttribute, DoubleSide, type ShaderMaterial, type Texture } from "three";
import { buoyGlint, lampPulse } from "../buoy/light";
import { windGLSL } from "./wind";
import { waves } from "./waves";
import { useClockUniform, atmosphere } from "../environment/optics";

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

const vertex = `
#include <fog_pars_vertex>
uniform float time;
varying vec3 world;
varying vec2 swellSlope;
${waves}
void main(){
  world=vec3(position.x+cameraPosition.x,0.,position.z+cameraPosition.z);
  vec3 wave=swell(world.xz,time);
  world.y=wave.x;
  swellSlope=wave.yz;
  vec4 mvPosition=viewMatrix*vec4(world,1.);
  #include <fog_vertex>
  gl_Position=projectionMatrix*mvPosition;
}
`;
const fragment = `
#include <fog_pars_fragment>
uniform mat4 reflectionVP;
uniform float buoyFlash;
uniform sampler2D iceReflection;
varying vec3 world;
varying vec2 swellSlope;
${atmosphere}
${waves}
${windGLSL}
void main(){
 vec2 p=world.xz;
 vec3 ray=world-cameraPosition;
 float dist=length(ray);
 vec3 incident=ray/dist;
 float eye=cameraPosition.y;
 float rimRadius=lensRadius(eye);
 float rimDistance=length(ray.xz)-rimRadius;
 if(rimDistance<0.)discard;
 vec2 uv=vec2(dot(p,vec2(.89,-.45)),dot(p,vec2(.45,.89)));
 float fade=1.-smoothstep(20.,130.,dist);
 vec2 ripple=uv*vec2(2.9,5.6)-vec2(.23,1.19)*time;
 vec2 micro=texture2D(grain,(ripple+.5)/256.).rg-.5;
 vec2 fine=texture2D(grain,(ripple*2.91+vec2(.18,-.66)*time)/256.).bg-.5;
 float ribbon=.83*uv.y+1.9*noise(uv*.4-vec2(0.,.16*time));
 float front=surfaceGust(time-dot(p,vec2(.064,-.035)));
 float gust=(.57+.32*noise(uv*.38-.075*time))*(.86+.83*front);
 vec2 slope=swellSlope+(.19*micro+.085*fine)*fade*gust;
 slope+=vec2(.037,.074)*sin(4.6*ribbon-1.83*time)*fade;
 slope+=vec2(-.029,.061)*sin(dot(uv,vec2(-3.1,6.8))+2.2*micro.x-2.3*time)*fade*gust;
 float pixelFootprint=max(length(dFdx(uv)),length(dFdy(uv)));
 float resolved=1.-smoothstep(.018,.12,pixelFootprint);
 vec2 breeze=uv*vec2(13.,27.)+vec2(-.44,2.35)*time;
 vec2 capillarySlope=texture2D(grain,(breeze+.5)/256.).rg-.5;
 slope+=resolved*fade*(.062*capillarySlope+vec2(.014,.026)*cos(breeze.y+3.7*micro.y));
 vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 refl=reflect(incident,n);
 float incidence=clamp(abs(dot(n,incident)),0.,1.);
 float fresnel=.025+.935*pow(1.-incidence,4.6);
 vec3 reflectColor=sky(vec3(refl.x,abs(refl.y),refl.z));
 float kz=(-24.-world.z)/min(-.01,refl.z);
 vec3 projected=world+refl*kz;
 vec4 clip=reflectionVP*vec4(projected,1.);
 vec2 mirrorUV=clip.xy/max(.001,clip.w)*.5+.5;
 if(eye>-.4 && kz>0. && all(greaterThan(mirrorUV,vec2(0.))) && all(lessThan(mirrorUV,vec2(1.)))){
   vec4 ice=texture2D(iceReflection,mirrorUV,.75+1.6*(1.-resolved)+.85*front);
   reflectColor=mix(reflectColor,ice.rgb,ice.a);
 }
 vec3 col;
 if(gl_FrontFacing){
  vec3 water=vec3(.009,.058,.075)+vec3(.015,.046,.05)*max(0.,world.y+.24);
  float silver=pow(max(dot(normalize(vec3(-.40,.40,-1.)),refl),0.),69.);
  col=mix(water,reflectColor,fresnel)+silver*vec3(.43,.44,.42)*(.55+.45*fade);
  // Свежий откол отсекает свет неба у подножия стенки. На открытой воде это влияние убывает.
  vec2 foot=(p-vec2(17.,-26.))/vec2(18.8,13.3);
  float shoreDistance=(length(foot)-1.)*13.;
  float occlusion=1.-smoothstep(-.6,8.,shoreDistance);
  col*=1.-.31*occlusion*(1.-.47*fresnel);
  if(fade>0.){
  float lace=fbm(uv*vec2(2.4,5.1)-vec2(.15,1.21)*time);
  float breaking=smoothstep(.31,.55,world.y+.16*noise(uv*.82-.31*time));
  float froth=breaking*smoothstep(.41,.67,lace);
  float capillary=pow(clamp(1.-incidence*2.5,0.,1.),7.)*smoothstep(.35,.71,lace);
  col+=vec3(.14,.16,.15)*capillary*fade;
  float bubbles=noise(uv*vec2(32.,39.)-vec2(.55,1.2)*time);
  float whitecap=froth*(.65+.52*smoothstep(.3,.68,bubbles));
  col=mix(col,vec3(.66,.73,.74),whitecap*(.47+.33*front)*fade);
  }
  float glitter=pow(max(0.,dot(refl,normalize(vec3(-.19,.32,-.93)))),330.);
  col+=vec3(.53,.59,.62)*glitter*(.5+.5*resolved);
  col*=mix(vec3(1.),vec3(.56,.74,.79),lanternView());
  ${buoyGlint}
 } else {
  vec3 underside=mix(vec3(.018,.10,.128),vec3(.40,.60,.62),
     clamp(.29+incident.y*.75+.72*n.z+.36*n.x,0.,1.));
  float window=pow(max(0.,dot(incident,n)),3.);
  col=mix(underside,reflectColor,.24*window);
 }
 float meniscus=exp(-max(0.,rimDistance)*4.4)*smoothstep(.2,1.4,rimRadius);
 col=mix(col,mix(vec3(.021,.093,.107),vec3(.58,.72,.71),fresnel),.63*meniscus);
 float transmission=(1.-smoothstep(.0,1.1,abs(eye)))*(1.-smoothstep(3.,20.,dist));
 float distantWindow=1.-smoothstep(42.,127.,dist)*smoothstep(.45,3.5,-eye);
 gl_FragColor=vec4(col,(1.-transmission*.44)*distantWindow);
 #include <fog_fragment>
}
`;

export default function Water({
	uniforms,
	balanced,
}: {
	uniforms: { grain: { value: Texture }; time: { value: number } };
	balanced: boolean;
}) {
	const bindClock = useClockUniform(uniforms.time);
	const bind = useCallback((material: ShaderMaterial | null)=>{
		bindClock(material);
		if(material)material.uniforms.buoyFlash=lampPulse(uniforms.time);
	},[bindClock,uniforms.time]);
	const geo = useMemo(() => makeWater(balanced), [balanced]);
	return (
		<mesh geometry={geo} frustumCulled={false}>
			<shaderMaterial
				ref={bind}
				uniforms={uniforms}
				vertexShader={vertex}
				fragmentShader={fragment}
				fog
				side={DoubleSide}
				transparent
				forceSinglePass
			/>
		</mesh>
	);
}
