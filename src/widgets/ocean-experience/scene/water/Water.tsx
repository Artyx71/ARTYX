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
 vec2 uv=vec2(dot(p,vec2(.89,-.45)),dot(p,vec2(.45,.89)));
 float pixelFootprint=max(length(dFdx(uv)),length(dFdy(uv)));
 float rimPixel=clamp(fwidth(rimDistance),.012,.11);
 if(rimDistance<0.)discard;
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
 float resolved=1.-smoothstep(.018,.12,pixelFootprint);
 vec2 breeze=uv*vec2(13.,27.)+vec2(-.44,2.35)*time;
 vec2 capillarySlope=texture2D(grain,(breeze+.5)/256.).rg-.5;
 slope+=resolved*fade*(.062*capillarySlope+vec2(.014,.026)*cos(breeze.y+3.7*micro.y));
 vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 refl=reflect(incident,n);
 float facing=dot(n,incident);
 float incidence=clamp(abs(facing),0.,1.);
 float beaconView=lanternView();
 // На открытой воде отражение диэлектрика усиливается на скользящих углах.
 // У буя сохраняется профиль моря исходного клипа.
 float fresnel=mix(.0204,.025,beaconView)
   +mix(.9796,.935,beaconView)*pow(1.-incidence,mix(5.,4.6,beaconView));
 vec3 skyRay=vec3(refl.x,abs(refl.y),refl.z);
 float airWindow=0.;
 if(!gl_FrontFacing && facing>0.){
   // Преломление из воды в воздух. При полном отражении направление остаётся касательным, а вклад неба исчезает.
   const float waterToAir=1.333;
   float transmittedCos2=1.-waterToAir*waterToAir*(1.-incidence*incidence);
   vec3 tangent=incident-facing*n;
   skyRay=normalize(waterToAir*tangent+sqrt(max(0.,transmittedCos2))*n);
   airWindow=smoothstep(0.,.08,transmittedCos2);
 }
 vec3 reflectColor=sky(skyRay);
 float kz=(-24.-world.z)/min(-.01,refl.z);
 vec3 projected=world+refl*kz;
 vec4 clip=reflectionVP*vec4(projected,1.);
 vec2 mirrorUV=clip.xy/max(.001,clip.w)*.5+.5;
 if(gl_FrontFacing && eye>-.4 && refl.z<-.01 && kz>0. && clip.w>0.
     && all(greaterThan(mirrorUV,vec2(0.))) && all(lessThan(mirrorUV,vec2(1.)))){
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
  float crest=world.y+.16*noise(uv*.82-.31*time);
  float breaking=smoothstep(mix(.27,.31,beaconView),.55,crest);
  float froth=breaking*smoothstep(.41,.67,lace);
  float capillary=pow(clamp(1.-incidence*2.5,0.,1.),7.)*smoothstep(.35,.71,lace);
  col+=vec3(.14,.16,.15)*capillary*fade;
  float bubbles=noise(uv*vec2(32.,39.)-vec2(.55,1.2)*time);
  float whitecap=froth*(.65+.52*smoothstep(.3,.68,bubbles));
  col=mix(col,vec3(.66,.73,.74),whitecap*(.47+.33*front)*fade);
  }
  float glitter=pow(max(0.,dot(refl,normalize(vec3(-.19,.32,-.93)))),330.);
  col+=vec3(.53,.59,.62)*glitter*(.5+.5*resolved);
  col*=mix(vec3(1.),vec3(.56,.74,.79),beaconView);
  // Облачный фронт и едва заметная тень под гребнями на подходе к ватерлинии.
  vec2 drift=p*vec2(.036,.054)+vec2(time*.013,-time*.016);
  float veil=smoothstep(.22,.74,noise(drift)+.16*noise(drift*2.7));
  col*=1.-.19*veil*(1.-beaconView);
  vec2 trace=(p-vec2(4.5-2.6*eye,7.8+.65*sin(time*.27)))/vec2(6.6,1.52);
  col*=1.-.43*exp(-dot(trace,trace))*(1.-smoothstep(.2,1.5,eye))*(1.-fresnel);
  ${buoyGlint}
 } else {
  vec3 underside=mix(vec3(.018,.10,.128),vec3(.40,.60,.62),
     clamp(.29+incident.y*.75+.72*n.z+.36*n.x,0.,1.));
  float window=max(0.,facing);
  col=mix(underside,reflectColor,.24*window*window*window*airWindow);
 }
 // Смешиваем тонкую кромку гребня в том же проходе, с шириной по экранному следу.
 float rimPresence=smoothstep(.2,1.4,rimRadius);
 float meniscus=(1.-smoothstep(0.,.22+rimPixel,rimDistance))*rimPresence;
 col=mix(col,mix(vec3(.035,.12,.135),vec3(.41,.57,.59),fresnel),.34*meniscus);
 float rimCoverage=mix(1.,smoothstep(0.,rimPixel,rimDistance),rimPresence);
 float transmission=(1.-smoothstep(.0,1.1,abs(eye)))*(1.-smoothstep(3.,20.,dist));
 float distantWindow=1.-smoothstep(42.,127.,dist)*smoothstep(.45,3.5,-eye);
 gl_FragColor=vec4(col,(1.-transmission*.44)*distantWindow*rimCoverage);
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
