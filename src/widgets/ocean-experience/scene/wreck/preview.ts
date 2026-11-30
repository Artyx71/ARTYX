import type { Vector3 } from "three";

export function wreckKeelPose(aspect: number, eye: Vector3, target: Vector3) {
	const portrait = Math.max(0, Math.min(1, (1.35 - aspect) / .7));
	eye.set(-18.1 - 2.4 * portrait, -49, 10.7 + 1.8 * portrait);
	target.set(-3.6, -48.1, -6.7);
	// Перевод 35 мм при ширине сенсора 36 мм в вертикальный FOV Three.js.
	const studioFov = 2 * Math.atan(18 / (35 * aspect)) * 180 / Math.PI;
	return Math.min(63, studioFov);
}

export const wreckContactGlsl = `
float wreckContact(vec3 point) {
  float x=point.x;
  if(x < -14.5 || x > 13. || point.y > -49.5) return 0.;
  // Продольная и поперечная формы повторяют нижнюю грань корпуса в метрах по пробам BVH.
  float keelZ=mix(-5.7,-4.95,smoothstep(-14.,-1.,x))-.72*smoothstep(2.,12.,x);
  float beam=(2.13+.92*smoothstep(-13.,-7.,x))*(1.-.41*smoothstep(9.,13.,x));
  float offKeel=abs(point.z-keelZ);
  float beamPosition=offKeel/beam;
  float bow=max(0.,-x-5.);
  float stern=max(0.,x-9.);
  float lowerHull=-52.4-.105*x+.013*bow*bow+.065*stern*stern;
  lowerHull+=.41*offKeel+1.72*pow(max(0.,beamPosition-.65),2.);
  float gap=max(0.,lowerHull-point.y);
  float span=smoothstep(-14.5,-11.8,x)*(1.-smoothstep(10.2,13.,x));
  float diffusePenumbra=(1.-smoothstep(.48,1.48,beamPosition))*(1.-smoothstep(.45,5.1,gap));
  float crease=(1.-smoothstep(.23,.89,beamPosition))*(1.-smoothstep(.08,1.2,gap));
  return span*(.21*diffusePenumbra+.36*crease);
}
`;

export const wreckPatina = `
#include <metalnessmap_fragment>
// Те же масштабы стока, шва и локального рельефа, что в студийной сцене Blender.
vec3 hullMeter=uWorldToHull*vPortLight;
vec2 plateMeter=vec2(hullMeter.x+.44*hullMeter.z,hullMeter.y+.19*hullMeter.z);
float oxideBase=.68*plateNoise(plateMeter*vec2(.63,1.9))+.32*plateNoise(plateMeter*vec2(1.41,4.56)+4.6);
float runoff=plateNoise(plateMeter*vec2(5.3,.38)+hullMeter.z*.31);
float oxygen=smoothstep(.37,.73,mix(oxideBase,runoff,.28));
float lowPlate=1.-smoothstep(-.95,.38,hullMeter.y);
float weld=abs(fract((hullMeter.x+12.6)*(34./24.3)+.5)-.5);
float seam=(1.-smoothstep(.012,.09,weld))*lowPlate*smoothstep(1.65,2.8,abs(hullMeter.z));
float thickness=min(.94,oxygen*mix(.53,.96,lowPlate)+seam*mix(.12,.62,runoff));
// Открытые соединения ловят отложения вокруг крепежа, оставляя блеск на трущихся участках.
float hardwareMask=smoothstep(.45,.79,.61*oxideBase+.39*runoff)*(.40+.50*lowPlate);
thickness=mix(thickness,hardwareMask,uHullHardware);
// Мелкий рельеф затухает, когда его шаг становится меньше пикселя.
float grainDetail=1.-smoothstep(.32,1.,length(fwidth(plateMeter))*21.);
float metalGrain=.5;
if(grainDetail>.005) metalGrain=mix(.5,plateNoise(plateMeter*21.),grainDetail);
float sediment=lowPlate*smoothstep(.53,.78,oxideBase);
vec3 oxide=mix(vec3(.026,.017,.011),vec3(.19,.105,.058),metalGrain);
vec3 deposits=mix(oxide,vec3(.081,.094,.080),sediment);
diffuseColor.rgb=mix(diffuseColor.rgb,deposits,thickness);
roughnessFactor=mix(roughnessFactor,mix(.69,.96,metalGrain),thickness);
metalnessFactor=mix(metalnessFactor,.06,thickness);
float hullRelief=.00486*metalGrain*thickness;
`;

export const wreckPatinaNormal = `
#include <normal_fragment_maps>
vec3 hullDx=dFdx(-vViewPosition);
vec3 hullDy=dFdy(-vViewPosition);
vec3 hullCrossX=cross(hullDy,normal);
vec3 hullCrossY=cross(normal,hullDx);
float hullDet=dot(hullDx,hullCrossX)*faceDirection;
vec3 reliefGradient=sign(hullDet)*(dFdx(hullRelief)*hullCrossX+dFdy(hullRelief)*hullCrossY);
normal=normalize(normal*max(abs(hullDet),1e-9)-reliefGradient);
`;
