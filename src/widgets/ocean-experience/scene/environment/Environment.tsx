import { floorHeight, iceBlocks } from "./layout";
import { useCallback, useEffect, useMemo, useRef } from "react";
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
	type Vector4,
} from "three";
import { MeshoptModelLoader, geometryInLocalSpace } from "../assets/fauna-loader";
import { cinematicPreview, iceModelPath } from "../assets/cinematic-preview";
import { icePreviewDefines, icePreviewUniforms, studioIceFragment } from "./ice-preview";
import { wreckContactGlsl } from "../wreck/preview";
import { underIceLight } from "./underIce";
import { coastline, horizonIce, horizonFragment } from "./horizon";
import { waves } from "../water/waves";
import { useClockUniform, atmosphere, worldVertex } from "./optics";
import { cinematicOptics, cinematicVolumeUniforms, type CinematicWater } from "./cinematic-water";

type Uniforms = { grain: { value: Texture }; time: { value: number }; reflectionVP: { value: Matrix4 }; cinematicWater: CinematicWater };
const coastlineDefines = cinematicPreview ? { ARTYX_ARCTIC_COAST: 1 } : undefined;

function useIceUniforms(uniforms: Uniforms) {
	const clock=useClockUniform(uniforms.time);
	const lighting=cinematicVolumeUniforms(uniforms.cinematicWater);
	return useCallback((material: ShaderMaterial | null)=>{
		clock(material);
		if(material) Object.assign(material.uniforms,lighting);
	},[clock,lighting]);
}

const skyDefines = { POLAR_SKY_BACKGROUND: 1 };
const skyFragment = `
${atmosphere}
${cinematicOptics}
${waves}
varying vec3 world;
uniform vec4 expeditionBackdrop;
void main(){
 vec3 dir=normalize(world-cameraPosition);
 float d=-cameraPosition.y;
 float edge=sightlineThroughSurface(dir,time);
 float up=smoothstep(-.037,.037,edge);
 vec3 backdrop=expeditionBackdrop.rgb*(.84+.16*smoothstep(-.4,.4,dir.y));
 if(up>=1.) {gl_FragColor=vec4(mix(sky(dir),backdrop,expeditionBackdrop.a),1.);return;}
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
 float cinema=max(cinematicWater.x,cinematicWater.y);
 if(cinema>0. && d>0.){
   float deep=step(cinematicWater.x,cinematicWater.y);
   water=mix(water,cinemaDisplay(cinemaVeil(dir,deep)),cinema);
 }
 vec3 col=water;
 if(up>0.)col=mix(water,sky(dir),up);
 gl_FragColor=vec4(mix(col,backdrop,expeditionBackdrop.a),1.);
}
`;
// У ватерлинии преломление сдвигает видимую стенку под гребнем.
// Коллизия, поглощение и подсветка трещин используют фактические мировые координаты льда.
const iceBaseVertex = worldVertex
	.replace("varying vec3 world;", `varying vec3 icePoint; varying vec3 world;
		#ifdef ARTYX_STUDIO_ICE
		varying vec2 studioIceUV;
		varying vec4 studioIceProfile;
		attribute vec4 color;
		#endif`)
	.replace("world=(modelMatrix", `icePoint=position;
		#ifdef ARTYX_STUDIO_ICE
		studioIceUV=uv;
		studioIceProfile=color;
		#endif
		world=(modelMatrix`)
	.replace("smoothNormal=normalize(mat3(modelMatrix)*normal);", `
		#ifdef ARTYX_STUDIO_ICE
		smoothNormal=normalize(transpose(mat3(viewMatrix))*normalMatrix*normal);
		#else
		smoothNormal=normalize(mat3(modelMatrix)*normal);
		#endif`);
const iceVertex = iceBaseVertex
	.replace("varying vec3 world;", "uniform float time; " + waves + "\nvarying vec3 world;")
	.replace("vec4 mvPosition=viewMatrix*vec4(world,1.);", `
		vec3 apparent=world;
		if(cameraPosition.y>-.6 && cameraPosition.y<1.8 && world.y> -6. && world.y<.7) {
			float crest=swell(world.xz,time).x;
			float below=max(0.,crest-world.y);
			float lens=smoothstep(-.45,.48,cameraPosition.y)*(1.-smoothstep(.90,1.8,cameraPosition.y));
			float amount=lens*smoothstep(0.,.5,below)*(1.-smoothstep(2.7,6.,below));
			apparent.y+=amount*(.17*below+.075*crest);
			apparent.x+=amount*.10*swell(world.xz*.42,time).z;
		}
		vec4 mvPosition=viewMatrix*vec4(apparent,1.);`);
const iceFragment = `
${underIceLight}
#include <fog_pars_fragment>
uniform sampler2D cleavage;
uniform sampler2D firn;
${waves}
${atmosphere}
${cinematicOptics}
${studioIceFragment}
varying vec3 world;
varying vec3 smoothNormal;
varying vec3 icePoint;
void main(){
 vec3 p=world;
 #ifdef MIRRORED_ICE
 if(p.y<-.03)discard;
 #endif
 vec3 n=normalize(smoothNormal);
 if(dot(n,cameraPosition-p)<0.)n=-n;
 #ifdef ARTYX_STUDIO_ICE
 n=studioIceMappedNormal(p,n);
 vec3 mappedNormal=n;
 vec3 authoredIce=texture2D(studioIceColor,studioIceUV).rgb;
 float authoredRoughness=texture2D(studioIceRoughness,studioIceUV).g;
 #endif
 vec2 plane=vec2(p.x-.54*p.z,p.y+.075*p.z);
 float folds=fbm(plane*.24), faults=fbm(plane*vec2(1.1,.38));
 vec2 grainPos=vec2(plane.x-.24*plane.y+1.3*folds,plane.y);
 float flute=fbm(grainPos*vec2(2.15,.51));
 float chips=fbm(grainPos*vec2(6.3,4.6));
 // Граница старого льда затухает у поперечных трещин и меняет наклон по стенке.
 float bed=plane.y*.24+plane.x*.12+2.2*folds+1.45*faults;
 float seam=abs(fract(bed)-.5);
 float line=(1.-smoothstep(.009,.040,seam))*smoothstep(.49,.68,faults);
 float rift=(1.-smoothstep(.008,.059,abs(flute-.45)))*smoothstep(.41,.67,folds);
 vec3 relief=vec3(flute-.5,chips-.5,faults-.5);
 n=normalize(n+relief*.28);
 vec3 weights=pow(abs(n),vec3(4.));
 weights/=max(.001,dot(weights,vec3(1.)));
 vec2 faultOffset=vec2(folds-.5,faults-.5)*.16;
 vec2 xFace=p.zy*vec2(.071,.091)+faultOffset;
 vec2 frontFace=mat2(.982,.189,-.189,.982)*p.xy*vec2(.066,.084)-faultOffset;
 vec3 reliefX=texture2D(cleavage,xFace).rgb*2.-1.;
 vec3 reliefZ=texture2D(cleavage,frontFace).rgb*2.-1.;
 vec3 snow=texture2D(firn,p.xz*.22).rgb*2.-1.;
 #ifdef ARTYX_STUDIO_ICE
 float triplanar=.28;
 #else
 float triplanar=1.;
 #endif
 n=normalize(n+triplanar*(.68*weights.x*vec3(0.,reliefX.y,reliefX.x)+.68*weights.z*vec3(reliefZ.x,reliefZ.y,0.)+.44*weights.y*vec3(snow.x,0.,snow.y)));
 vec3 light=normalize(vec3(-.72,.68,-.32));
 float exposure=.26+.74*dot(n,light);
 float leePocket=fbm(p.xz*.12+vec2(.13*p.y,-.062*p.y));
 float shelf=smoothstep(.26,.79,.72*normalize(smoothNormal).y+.28*n.y+.23*leePocket-.13);
 // Припасённый снег вытянут ветром, в крупных свежих сколах виден выщербленный голубой лёд.
 float trap=smoothstep(.23,.87,faults*.64+folds*.36);
 float subsurface=pow(max(0.,dot(normalize(cameraPosition-p),-light)),2.);
 vec3 blue=mix(vec3(.065,.27,.38),vec3(.45,.64,.69),trap*.5+clamp(exposure,0.,1.)*.5);
 vec3 crystal=mix(blue,vec3(.84,.90,.91),smoothstep(.08,.90,exposure));
 float clearCut=smoothstep(.47,.70,flute*.45+folds*.55)*(1.-shelf)*.54;
 vec3 air=mix(crystal,vec3(.18,.48,.57)*( .65+.35*max(exposure,0.)),clearCut);
 // Пластины прозрачного льда проходят через снег: несколько наклонных прожилок разной ширины.
 float crossJoint=plane.x+.23*plane.y+.54*sin(.41*plane.y)+1.8*folds;
 float fissureDistance=min(abs(crossJoint-9.4),min(abs(crossJoint-17.65),abs(crossJoint-26.3)));
 float breakLine=exp(-8.*fissureDistance)*smoothstep(.17,.54,flute)*(1.-shelf*.66);
 float pocket=smoothstep(.43,.67,flute*.6+faults*.4);
 air*=.86+.14*pocket;
 air=mix(air,vec3(.11,.28,.34),breakLine*.70);
 air=mix(air,vec3(.91,.94,.94),shelf*.81);
 float movingPatch=smoothstep(-.35,.91,cos(.042*p.x+.019*p.z+time*.023+.35*folds));
 air*=.88+.12*movingPatch;
 air*=.78+.29*folds+.12*chips-.13*line-.12*rift;
 float recess=clamp(dot(abs(vec2(reliefX.y,reliefZ.y)),weights.xz),0.,1.);
 air*=1.-.23*recess;
 float tide=abs(p.y)<1.8 ? swell(p.xz,time).x : 0.;
 float immersion=1.-smoothstep(tide-.18,tide+.38,p.y);
 air*=.78+.22*smoothstep(tide-.11,tide+.88,p.y);

 #if defined(ARTYX_STUDIO_ICE) && !defined(MIRRORED_ICE)
 vec3 wetNormal=normalize(mix(normalize(smoothNormal),mappedNormal,.55));
 float wetExposure=.26+.74*dot(wetNormal,light);
 float frozenBubbles=0., deposits=0.;
 if(immersion>0.){
   vec2 fabric=vec2(p.z+.63*p.x,p.y-.18*p.x+.26*p.z);
   vec2 bubbles=fabric*.64+vec2(3.1*folds,2.7*faults);
   float inclusions=.67*noise(bubbles)+.33*noise(bubbles*2.03+14.1);
   frozenBubbles=smoothstep(.42,.72,.68*inclusions+.32*authoredRoughness);
   // Осадок удерживается на пологих участках и в локальных карманах шероховатого льда.
   float ledge=smoothstep(.13,.68,wetNormal.y);
   deposits=ledge*smoothstep(.44,.73,.71*inclusions+.29*leePocket)*smoothstep(.25,.62,authoredRoughness);
 }
 #endif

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
 #ifndef MIRRORED_ICE
 // Под верхним светом ближайшие сколы рассеивают больше света, трещины сохраняют тень.
 if(cameraPosition.y<0. && cameraPosition.y>-13. && p.y<tide+.38){
   float nearFace=1.-smoothstep(22.,43.,distance(p,cameraPosition));
   float upperLight=1.-smoothstep(1.,13.,depth);
   float facet=smoothstep(-.13,.72,exposure);
   float layering=(.14+.86*facet)*(.45+.55*pocket)-.25*breakLine-.18*recess;
   submerged+=vec3(.05,.118,.13)*layering*nearFace*upperLight*smoothstep(0.,1.6,-cameraPosition.y);
 }
 #endif
 float deepLight=smoothstep(15.,29.,depth);
 float fractureLight=.20+.80*max(0.,dot(n,normalize(vec3(-.46,.72,.39))));
 float opening=iceOpening(p,time);
 submerged+=deepLight*(vec3(.030,.21,.29)*fractureLight+vec3(.22,.58,.65)*opening*(.46+.61*fractureLight));
 #ifdef ARTYX_STUDIO_ICE
 vec3 mapTone=sqrt(max(vec3(0.),authoredIce));
 vec3 observedAir=studioIceProfile.rgb*(.60+.38*clamp(exposure,0.,1.));
 air=mix(air,observedAir,.58*(1.-shelf*.51)*smoothstep(-.14,1.4,p.y));
 #ifndef MIRRORED_ICE
 vec3 wetColour=mix(mapTone*vec3(.41,.78,.85),vec3(.46,.64,.66),frozenBubbles*.54);
 wetColour=mix(wetColour,vec3(.27,.34,.33),deposits*.46);
 float wetLight=.37+.60*smoothstep(-.20,.97,wetExposure);
 float rimVisibility=pow(1.-abs(dot(wetNormal,normalize(cameraPosition-p))),2.4);
 float sheetLight=exp(-3.9*studioIceProfile.a)*(rimVisibility*.68+subsurface*.32);
 vec3 wetScatter=vec3(.075,.27,.30)*(causticNet+.31*transmission+.12*frozenBubbles+.42*sheetLight);
 // Карта скола и макрорельеф дают пятна плотности вместо повторяющихся продольных прожилок.
 submerged=mix(submerged,wetColour*wetLight+wetScatter,.79);
 #endif
 #endif
 vec3 col=mix(air,submerged*exp(-depth*mix(.029,.012,deepLight)),immersion);

 gl_FragColor=vec4(col,1.);
 #include <fog_fragment>
 #ifndef MIRRORED_ICE
 float cinema=max(cinematicWater.x,cinematicWater.y)*immersion;
 if(cinema>0.){
   float deep=step(cinematicWater.x,cinematicWater.y);
   vec3 faceNormal=normalize(mix(n,normalize(smoothNormal),.63));
   vec3 toEye=normalize(cameraPosition-p);
   vec3 sunDirection=normalize(vec3(.54,.61,-.63));
   float facet=max(0.,dot(faceNormal,sunDirection));
   float layerNoise=fbm(vec2(icePoint.x*.085+icePoint.z*.043,icePoint.y*.20));
   float lamina=icePoint.y*.23+icePoint.x*.052+layerNoise*.53;
   float bubbleLayer=smoothstep(.42,.69,layerNoise);
   float clearLayer=1.-smoothstep(.025,.16,abs(fract(lamina)-.46));
   #ifdef ARTYX_STUDIO_ICE
   faceNormal=normalize(mix(wetNormal,normalize(smoothNormal),.40));
   facet=max(0.,dot(faceNormal,sunDirection));
   bubbleLayer=mix(bubbleLayer,frozenBubbles,.72);
   // Просветы отдельных пластов затухают в пузырьках и не продолжаются по всей стенке.
   clearLayer*=1.-.85*smoothstep(.18,.65,bubbleLayer);
   #endif
   // Толщина возрастает от тонкой грани к лицевой плоскости, мягко меняясь между слоями.
   float edge=1.-abs(dot(faceNormal,toEye));
   float thickness=mix(5.2,.32,edge*edge)*(.68+.52*layerNoise);
   #ifdef ARTYX_STUDIO_ICE
   float brokenRim=edge*edge*smoothstep(.12,.72,abs(faceNormal.y))*(.37+.63*clearLayer);
   float sectionThickness=mix(1.65,5.8,studioIceProfile.a);
   thickness=mix(sectionThickness,.42,brokenRim)*(.67+.65*bubbleLayer);
   #endif
   vec3 transmittance=exp(-thickness*vec3(.64,.19,.095));
   float backLight=pow(max(0.,dot(toEye,-sunDirection)),2.);
   vec3 incident=cinemaIncident(p+faceNormal*.12,deep);
   float exposed=cinemaSunVisibility(p+faceNormal*.12);
   vec3 iceTint=mix(vec3(.24,.36,.42),vec3(.68,.73,.75),bubbleLayer);
   iceTint*=.78+.22*folds+.11*chips-.08*line-.09*rift;
   vec3 diffuse=iceTint*(.13+.79*facet);
   vec3 scattering=vec3(.21,.34,.38)*(1.-transmittance)*(.25+.48*bubbleLayer);
   vec3 through=transmittance*vec3(.47,.65,.71)*(.13+.69*backLight+.34*edge);
   #ifdef ARTYX_STUDIO_ICE
   through*=.70+.30*clearLayer;
   #else
   through*=.38+.62*(1.-clearLayer);
   #endif
   float fresnel=.018+.982*pow(edge,5.);
   vec3 halfVector=normalize(sunDirection+toEye);
   float gloss=pow(max(0.,dot(faceNormal,halfVector)),mix(38.,110.,clearLayer));
   #ifdef ARTYX_STUDIO_ICE
   // Усреднённая толщина относится к слою льда. Видимый по лучу объём остаётся в текущем проходе воды.
   vec3 skinTint=mix(iceTint,authoredIce*1.35,.68);
   skinTint=mix(skinTint,vec3(.27,.34,.33),.38*deposits);
   diffuse=skinTint*(.15+.80*facet);
   iceTint=skinTint;
   through*=mix(.50,1.35,clamp(3.*studioIceTransmission,0.,1.))*(1.-.46*bubbleLayer)*(1.-.50*deposits);
   float r0=(studioIceIor-1.)/(studioIceIor+1.);
   fresnel=r0*r0+(1.-r0*r0)*pow(edge,5.);
   float wetRoughness=clamp(authoredRoughness+.18*bubbleLayer+.20*deposits-.12*clearLayer,.12,.78);
   gloss=pow(max(0.,dot(faceNormal,halfVector)),mix(110.,13.,wetRoughness));
   #endif
   vec3 surfaceLight=(diffuse+scattering+through)*incident;
   surfaceLight+=vec3(.41,.52,.55)*gloss*fresnel*exposed;
   // Свет, рассеянный водой, проявляет шероховатость граней внутри прямой тени.
   #ifdef ARTYX_STUDIO_ICE
   float lee=clamp(.71+.23*folds+.11*frozenBubbles-.13*recess-.24*deposits,.42,1.);
   #else
   float lee=clamp(.67+.34*folds+.18*chips-.28*recess-.16*rift,.34,1.);
   #endif
   float skyFacing=smoothstep(-.49,.83,faceNormal.y);
   surfaceLight+=iceTint*(.18+.19*skyFacing)*exp(-depth*.031)*lee*mix(1.,.49,deep);
   surfaceLight+=vec3(.036,.077,.091)*(.29+.71*bubbleLayer)*exp(-depth*.024);
   surfaceLight+=vec3(.019,.039,.043)*clearLayer*(.33+.67*transmittance);
   surfaceLight*=1.-.15*breakLine;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,cinemaDisplay(cinemaView(surfaceLight,p,deep)),cinema);
 }
 #endif
}
`;
const sedimentVertex = worldVertex
	.replace(
		"varying vec3 world;",
		"attribute float stone; varying float rock; varying vec3 world;",
	)
	.replace("world=(modelMatrix", "rock=stone; world=(modelMatrix");

const sedimentFragment = `
${underIceLight}
#include <fog_pars_fragment>
uniform sampler2D shingle;
${atmosphere}
${cinematicOptics}
${cinematicPreview ? wreckContactGlsl : ""}
varying vec3 world;
varying float rock;
varying vec3 smoothNormal;
void main(){
 // Старое дно заканчивается открытым трогом. Крышка уходит в дальнюю взвесь до приближения камеры.
 if(cameraPosition.y < -126.) {
   vec2 entry = (world.xz - vec2(52., -52.)) / vec2(12., 67.);
   float aperture = 1. - smoothstep(.82, 1., dot(entry, entry));
   float reveal = smoothstep(126., 142., -cameraPosition.y);
   if(noise(world.xz * 1.7) < aperture * reveal) discard;
 }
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

 float underBank=smoothstep(-57.,-49.,world.y);
 col+=iceOpening(world,time)*underBank*vec3(.05,.19,.205)*(.32+.71*l)*(.36+pebble);
 // Рассеянный свет над бровкой проявляет только ближние грани склона.
 float cameraDepth=-cameraPosition.y;
 if(cameraDepth>61. && cameraDepth<96. && dist<27.){
   float nearSlope=1.-smoothstep(9.,27.,dist);
   float downSlope=smoothstep(61.,70.,cameraDepth)*(1.-smoothstep(82.,96.,cameraDepth));
   float facets=smoothstep(.24,.89,l)*(.68+.32*shale)*(1.+.25*strata);
   col+=vec3(.019,.037,.042)*facets*nearSlope*downSlope;
 }
 ${cinematicPreview ? "col*=1.-wreckContact(world);" : ""}
 gl_FragColor=vec4(col,1.);
 #include <fog_fragment>
 // Дальний край сетки грунта растворяется в том же рассеянном свете, что и открытая вода.
 if(cameraPosition.y < -55. && dist>33.) {
   float veil=smoothstep(33.,76.,dist)*smoothstep(55.,90.,-cameraPosition.y);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,seaMist(dir,-cameraPosition.y),veil);
 }
 if(cinematicWater.y>0.){
   vec3 rockRadiance=col*col*(1.6+.6*l);
   vec3 indirect=vec3(.42,.46,.48);
   rockRadiance*=indirect+cinemaIncident(world+n*.14,1.)*(.22+.78*l);
   vec3 submerged=cinemaDisplay(cinemaView(rockRadiance,world,1.));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,submerged,cinematicWater.y);
 }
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
		vertices: number[] = [],
		indices: number[] = [];
	const nx = floor ? 160 : 128,
		nz = floor ? 80 : 8;
	for (let i = 0; i <= nz; i++)
		for (let j = 0; j <= nx; j++) {
			// Короткий шаг сосредоточен у судна и бровки, дальние края остаются редкими.
			const x = floor
				? j < 20 ? -150 + j * 5.6 : j <= 128 ? -38 + j - 20 : 70 + (j - 128) * 2.5
				: (j / nx - 0.5) * 300;
			const z = floor
				? i < 12 ? 45 - i * (17 / 12) : i <= 64 ? 28 - (i - 12) * (80 / 52) : -52 - (i - 64) * (63 / 16)
				: -100 - i * 5;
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
			const detailed = i < clusters.length || scale > .48;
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
					if (tier && !detailed) {
						const cur = base + j,
							next = base + ((j + 1) % sides);
						indices.push(cur, cur + sides, next + sides, cur, next + sides, next);
					}
				}
			}
			const crown = vertices.length / 3;
			vertices.push(x + skew * scale * 0.42, y + scale * tall * 1.13, z + scale * 0.11);
			if (detailed) {
				// Только крупные камни получают два сколотых пояса, лежащих внутри прежнего габарита.
				let previous = base;
				for (const [height, inset] of [[.32, .91], [.64, .98], [1, 1]]) {
					const row = height === 1 ? base + sides : vertices.length / 3;
					if (height < 1) for (let j = 0; j < sides; j++) {
						const lower = (base + j) * 3, upper = (base + sides + j) * 3;
						vertices.push(
							x + (vertices[lower] + height * (vertices[upper] - vertices[lower]) - x) * inset,
							vertices[lower + 1] + height * (vertices[upper + 1] - vertices[lower + 1]),
							z + (vertices[lower + 2] + height * (vertices[upper + 2] - vertices[lower + 2]) - z) * inset,
						);
					}
					for (let j = 0; j < sides; j++) {
						const next = (j + 1) % sides;
						indices.push(previous + j, row + j, row + next, previous + j, row + next, previous + next);
					}
					previous = row;
				}
			}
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
	const bindClock = useIceUniforms(uniforms);
	const asset = useLoader(MeshoptModelLoader, iceModelPath);
	const iceMesh = asset.scene.children[0] as Mesh;
	const opticalUniforms=useMemo(()=>({...uniforms,...cinematicVolumeUniforms(uniforms.cinematicWater)}),[uniforms]);
	const iceUniforms = useMemo(() => ({...opticalUniforms, ...icePreviewUniforms(iceMesh)}), [opticalUniforms, iceMesh]);
	const ice = useMemo(() => {
		asset.scene.updateMatrixWorld(true);
		// Ледяной шейдер использует мировые метры после декодирования квантованной сетки.
		return geometryInLocalSpace(asset.scene.children[0] as Mesh);
	}, [asset]);
	useEffect(() => () => ice.dispose(), [ice]);
	// Отражаем только надводный лёд. Неподвижная камера повторно использует уже отрисованный вид.
	const mirror = useMemo(() => {
		const scene = new Scene();
		const material = new ShaderMaterial({
			defines: { MIRRORED_ICE: 1, ...icePreviewDefines }, uniforms:iceUniforms, vertexShader: iceBaseVertex, fragmentShader: iceFragment, side: DoubleSide,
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
	}, [ice, iceUniforms]);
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
	const relief = useMemo(coastline, []);
	const shelves = useMemo(horizonIce, []);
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
			shelves.dispose();
			specks.dispose();
		},
		[bed, relief, shelves, specks, silt],
	);
	const particles = useRef<Points>(null);
	const seabed = useRef<Mesh>(null);
	const ridge = useRef<Group>(null);
	useFrame(({ camera }) => {
		if (particles.current) {
			const t = uniforms.time.value;
			particles.current.position.set(
				Math.sin(t * 0.11) * 0.65,
				Math.sin(t * 0.085) * 0.24,
				Math.sin(t * 0.092) * 0.46,
			);
		}
		if (ridge.current) ridge.current.visible = camera.position.y > -2;
		if (seabed.current) seabed.current.visible = camera.position.y < -18;
	});
	return (
		<>

			{iceBlocks.map(({ position, scale, yaw }) => (
				<mesh key={yaw} name="Iceberg" position={position} scale={scale} rotation={[0,yaw,0]} geometry={ice} castShadow>
					<shaderMaterial
						ref={bindClock} defines={icePreviewDefines} uniforms={iceUniforms} vertexShader={iceVertex}
						fragmentShader={iceFragment} fog side={DoubleSide}
					/>
				</mesh>
			))}
			<group ref={ridge}>
				<mesh geometry={shelves}>
					<shaderMaterial ref={bindClock} uniforms={uniforms} vertexShader={worldVertex}
						fragmentShader={horizonFragment} fog side={DoubleSide} />
				</mesh>
				<mesh geometry={relief} position={[0,-.28,-19]}>
				<shaderMaterial
					ref={bindClock}
					defines={coastlineDefines}
					uniforms={opticalUniforms}
					vertexShader={worldVertex}
					fragmentShader={horizonFragment}
					fog
					side={DoubleSide}
				/>
			</mesh>
			</group>
			<mesh ref={seabed} geometry={bed} userData={{ benthosOccluder: true }}>
				<shaderMaterial
					ref={bindClock}
					uniforms={opticalUniforms}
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


export function PolarSky({uniforms}:{uniforms:Uniforms & {expeditionBackdrop:{value:Vector4}}}) {
	const world=useRef<Group>(null);
	const bindClock=useIceUniforms(uniforms);
	const opticalUniforms=useMemo(()=>({...uniforms,...cinematicVolumeUniforms(uniforms.cinematicWater)}),[uniforms]);
	useFrame(({camera})=>world.current?.position.copy(camera.position));
	return (
			<group ref={world} name="Polar sky">
				{/* После непрозрачных мешей фон закрашивает пиксели с дальней глубиной. */}
				<mesh renderOrder={10000}>
					<sphereGeometry args={[420, 32, 24]} />
					<shaderMaterial
						ref={bindClock}
						defines={skyDefines}
						uniforms={opticalUniforms}
						vertexShader={worldVertex}
						fragmentShader={skyFragment}
						side={BackSide}
						depthWrite={false}
					/>
				</mesh>
			</group>
	);
}
