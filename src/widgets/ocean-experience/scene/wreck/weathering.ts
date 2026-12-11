export const wreckWeathering = `
uniform mat3 uWorldToHull;
uniform vec2 uWreckFinish;

float wreckHash(vec2 p) {
  vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  return fract((h.x+h.y)*h.z);
}

float wreckNoise(vec2 p) {
  vec2 cell=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(wreckHash(cell),wreckHash(cell+vec2(1,0)),f.x),
    mix(wreckHash(cell+vec2(0,1)),wreckHash(cell+vec2(1,1)),f.x),f.y);
}

`;

export const wreckExteriorFinish = `
#include <metalnessmap_fragment>
vec3 hull=uWorldToHull*vPortLight;
vec2 steel=vec2(hull.x+.34*hull.z,hull.y+.20*hull.z);
float paintIslands=wreckNoise(steel*vec2(.82,1.42)+8.4);
float runoff=wreckNoise(steel*vec2(5.8,.61)+hull.z*.28);
// Шероховатость подложки уже прошла mip-фильтрацию вместе с основной картой.
float pits=clamp(roughnessFactor*1.65-.32,.16,.87);
float deepPlate=smoothstep(.74,3.04,-hull.y);
float flank=smoothstep(1.85,2.81,abs(hull.z))*(1.-smoothstep(-.04,.4,hull.y));

// Размер листов и положение продольной планки взяты из исходной геометрии судна.
float panel=(hull.x+12.6)*(34./24.3);
float panelSpan=smoothstep(-12.9,-12.4,hull.x)*(1.-smoothstep(11.3,11.9,hull.x));
float seamDistance=abs(fract(panel+.5)-.5);
float seam=(1.-smoothstep(.033,.14,seamDistance))*panelSpan;
float sheer=1.1*(1.-smoothstep(-14.,-7.,hull.x))+.28*smoothstep(7.,12.,hull.x);
float strakeUnder=hull.y+1.65-.75*sheer;
float strake=smoothstep(-.42,-.04,strakeUnder)*(1.-smoothstep(-.04,.10,strakeUnder));

// Вода и частицы задерживаются в нишах иллюминаторов и ниже вдоль борта.
float bank=hull.x<0. ? smoothstep(-9.44,-9.03,hull.x)*(1.-smoothstep(-4.18,-3.87,hull.x))
  : smoothstep(4.01,4.35,hull.x)*(1.-smoothstep(6.83,7.18,hull.x));
float portStation=hull.x<0. ? hull.x+9. : hull.x-4.4;
float portOffset=abs(fract(portStation/1.2+.5)-.5)*1.2;
float portHeight=hull.y+.66;
float portDistance=length(vec2(portOffset,portHeight));
float portRim=smoothstep(.10,.19,portDistance)*(1.-smoothstep(.21,.38,portDistance));
float portDrip=(1.-smoothstep(.08,.25,portOffset))*smoothstep(-1.08,-.26,portHeight)
  *(1.-smoothstep(-.15,-.03,portHeight));
float attachments=bank*(.48*portRim+.38*portDrip);
float joint=(max(seam,strake)*smoothstep(.38,.76,runoff)*.58+attachments)*flank;
float oxide=smoothstep(.34,.73,.66*paintIslands+.22*runoff+.12*pits);
#ifdef WRECK_BODY_FINISH
  // Скан плоского листа задаёт форму отслоений. Глубина и стыки привязаны к корпусу.
  vec2 scanUV=steel*vec2(.54,.76)+vec2(paintIslands-.5,runoff-.5)*.21;
  vec4 scannedPatina=texture2D(uHullPatina,scanUV);
  float scannedRust=smoothstep(.013,.11,scannedPatina.r-scannedPatina.b);
  oxide=clamp(oxide*(.56+.84*scannedRust)+.22*scannedRust*flank,0.,1.);
#endif
// Потеки идут от трёх конкретных линий болтов у окон и шпангоутов надстройки.
float actualX=min(abs(hull.x+2.79),min(abs(hull.x-1.45),abs(hull.x-2.76)));
float underBolt=(hull.y>1.08?2.34:(hull.y>.34?1.08:.34))-hull.y;
float drip=(1.-smoothstep(.013,.083,actualX+.022*(runoff-.5)))
  *(1.-smoothstep(.05,.46,underBolt))*smoothstep(-.012,.03,underBolt)
  *(1.-smoothstep(.025,.069,abs(hull.z-2.875)));
float coating=min(.94,oxide*(.52+.32*deepPlate)+joint+drip*.72);
float fittings=smoothstep(.27,.70,.64*paintIslands+.22*runoff+.14*pits);
float exposed=mix(.46,.88,fittings);
float brightShaft=mix(.12,.50,fittings);
coating=mix(coating,exposed,uWreckFinish.x);
coating=mix(coating,brightShaft,uWreckFinish.y);

float silt=deepPlate*smoothstep(.43,.74,mix(paintIslands,runoff,.32));
vec3 oxideColor=mix(vec3(.052,.023,.012),vec3(.255,.105,.044),pits);
#ifdef WRECK_BODY_FINISH
  oxideColor=mix(oxideColor,scannedPatina.rgb,.66*scannedRust);
  pits=mix(pits,scannedPatina.a,.47);
#endif
vec3 coatingColor=mix(oxideColor,vec3(.105,.111,.083),silt);
diffuseColor.rgb=mix(diffuseColor.rgb,coatingColor,coating);
roughnessFactor=mix(roughnessFactor,mix(.68,.96,max(pits,silt)),coating);
metalnessFactor=mix(metalnessFactor,.035,coating);
float wreckRelief=(.0042*(pits-.5)+.0018*joint)*coating;
`;

export const wreckInteriorFinish = `
#include <metalnessmap_fragment>
vec3 cabin=uWorldToHull*vPortLight;
vec2 cabinSteel=vec2(cabin.x+.56*cabin.z,cabin.y+.22*cabin.z);
float islands=wreckNoise(cabinSteel*vec2(2.1,2.6)+12.9);
float pits=clamp(roughnessFactor*1.65-.32,.16,.87);
float floorDamp=1.-smoothstep(.13,.68,cabin.y);
float passage=smoothstep(.69,1.06,cabin.z);
float frameDistance=abs(abs(cabin.x)-1.15);
float frameSeep=(1.-smoothstep(.035,.24,frameDistance))*passage*floorDamp;
float lowerConsole=(1.-smoothstep(.08,.58,cabin.y))*(1.-smoothstep(.12,.43,abs(cabin.z+2.048)));
float damp=max(frameSeep,lowerConsole);
float edgeFlake=smoothstep(.42,.76,.75*islands+.25*pits);
float coating=edgeFlake*(.19+.63*damp+.28*floorDamp+.27*uWreckFinish.x);
float handling=(1.-floorDamp)*uWreckFinish.y*(.36+.64*(1.-damp));
coating=clamp(coating*mix(1.,.32,handling),0.,.87);
vec3 stain=mix(vec3(.055,.036,.021),vec3(.168,.105,.058),pits);
stain=mix(stain,vec3(.074,.078,.060),floorDamp*.57);
diffuseColor.rgb=mix(diffuseColor.rgb,stain,coating);
roughnessFactor=mix(roughnessFactor,mix(.74,.94,pits),coating);
metalnessFactor=mix(metalnessFactor,.045,coating);
float wreckRelief=.0033*(pits-.5)*coating;
`;

export const wreckWeatheringNormal = `
// Тонкая взвесь оседает на обращённых вверх ступенях, рёбрах и горизонтальных панелях.
float upward = transformDirectionByInverseViewMatrix(normal, viewMatrix).y;
float sediment = smoothstep(.60,.99,upward) * (.10 + .24 * pits);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.184,.164,.112), sediment);
roughnessFactor = mix(roughnessFactor, .96, sediment);
metalnessFactor *= 1.-sediment;
#include <normal_fragment_maps>
vec3 wreckDx=dFdx(-vViewPosition);
vec3 wreckDy=dFdy(-vViewPosition);
vec3 wreckCrossX=cross(wreckDy,normal);
vec3 wreckCrossY=cross(normal,wreckDx);
float wreckDet=dot(wreckDx,wreckCrossX)*faceDirection;
vec3 wreckGradient=sign(wreckDet)*(dFdx(wreckRelief)*wreckCrossX+dFdy(wreckRelief)*wreckCrossY);
normal=normalize(normal*max(abs(wreckDet),1e-9)-wreckGradient);
`;
