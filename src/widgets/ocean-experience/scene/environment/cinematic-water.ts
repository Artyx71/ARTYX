import { Matrix4, Vector3, Vector4, type DirectionalLight, type ShaderMaterial, type Texture, type Vector2 } from "three";

export type CinematicWater = { value: Vector2 };

type VolumeUniforms = {
	cinemaLightDepth: { value: Texture | null };
	cinemaLightMatrix: { value: Matrix4 };
	cinemaLightDirection: { value: Vector3 };
	cinemaLightState: { value: Vector4 };
};

const volumeUniforms = new WeakMap<CinematicWater, VolumeUniforms>();

export function cinematicVolumeUniforms(water: CinematicWater) {
	let uniforms = volumeUniforms.get(water);
	if (!uniforms) {
		uniforms = {
			cinemaLightDepth: { value: null },
			cinemaLightMatrix: { value: new Matrix4() },
			cinemaLightDirection: { value: new Vector3(.51, .58, -.62).normalize() },
			cinemaLightState: { value: new Vector4() },
		};
		volumeUniforms.set(water, uniforms);
	}
	return uniforms;
}

export function bindCinematicVolume(material: ShaderMaterial | null, water: CinematicWater) {
	// R3F копирует записи uniform. Замена текстуры после прогрева должна обновлять тот же объект.
	if (material) Object.assign(material.uniforms, cinematicVolumeUniforms(water));
}

export function updateCinematicVolume(
	water: CinematicWater, sun: DirectionalLight | null, time: number, balanced: boolean, unoccluded: boolean,
) {
	const uniforms = cinematicVolumeUniforms(water);
	const depth = sun?.shadow.map?.depthTexture ?? null;
	uniforms.cinemaLightDepth.value = depth;
	uniforms.cinemaLightState.value.set(depth ? 1 : 0, balanced ? 3 : 5, time, unoccluded ? 0 : 1);
	if (sun && depth) {
		uniforms.cinemaLightMatrix.value.copy(sun.shadow.matrix);
		uniforms.cinemaLightDirection.value.subVectors(sun.position, sun.target.position).normalize();
	}
	return Boolean(depth);
}

export const cinematicSun = `
uniform vec2 cinematicWater;
uniform highp sampler2DShadow cinemaLightDepth;
uniform mat4 cinemaLightMatrix;
uniform vec3 cinemaLightDirection;
uniform vec4 cinemaLightState;

float cinemaLightVisibility(vec3 uvz) {
  if(cinemaLightState.w<.5) return 1.;
  vec3 bounds=min(uvz,1.-uvz);
  float inset=min(bounds.x,min(bounds.y,bounds.z));
  if(inset<=0.) return 1.;
  // Направленный ортографический свет использует ту же аппаратную PCF-карту, что и PBR.
  float visible=texture(cinemaLightDepth,vec3(uvz.xy,uvz.z-.001));
  return mix(1.,visible,smoothstep(0.,.024,inset));
}

float cinemaSunVisibility(vec3 point) {
  if(cinemaLightState.x<.5) return 1.;
  return cinemaLightVisibility((cinemaLightMatrix*vec4(point,1.)).xyz);
}

float cinemaVolumeVisibility(vec3 shadow, float depth, float deep) {
  if(cinemaLightState.w<.5) return 1.;
  if(deep>.5) return cinemaLightVisibility(shadow);
  // В верхней толще свет из разных участков поверхности даёт устойчивую полутень.
  // Смещения в карте света общие для соседних пикселей и не меняются с кадром.
  float radius=mix(.003,.014,smoothstep(1.,30.,depth));
  return (
    cinemaLightVisibility(shadow+vec3(0.,radius,0.))+
    cinemaLightVisibility(shadow+vec3(-.866,-.5,0.)*radius)+
    cinemaLightVisibility(shadow+vec3(.866,-.5,0.)*radius)
  )/3.;
}

vec3 cinemaLightExtinction(float deep) {
  return mix(vec3(.063,.032,.024),vec3(.031,.025,.020),deep);
}

float cinemaSurfaceFocus(vec3 point) {
  // Фазы первых двух компонент swell. Кривизна гребней фокусирует прошедший свет.
  float depth=max(0.,-point.y);
  vec2 footprint=point.xz+cinemaLightDirection.xz*depth/max(.3,cinemaLightDirection.y);
  float t=cinemaLightState.z;
  float a=dot(footprint,vec2(.27,.55))-t*1.08+1.2;
  float b=dot(footprint,vec2(-.49,.32))-t*.91+.45;
  float curvature=.59*sin(a)+.26*sin(b)+.15*sin(.54*a+.46*b+.5);
  float focusing=smoothstep(-.24,.82,curvature);
  return mix(1.,.36+1.38*focusing,1.-smoothstep(8.,72.,depth)*.68);
}

vec3 cinemaIncident(vec3 point, float deep) {
  float waterPath=max(0.,-point.y)/max(.3,cinemaLightDirection.y);
  vec3 incident=exp(-cinemaLightExtinction(deep)*waterPath);
  return incident*cinemaSunVisibility(point)*cinemaSurfaceFocus(point);
}
`;

// Эффективные RGB-коэффициенты CR-01 заданы в обратных метрах.
export const cinematicOptics = `
${cinematicSun}

vec3 cinemaFallbackVeil(vec3 direction, float deep) {
  vec3 shallowOpening=normalize(vec3(-.46,.26,-.96));
  vec3 deepOpening=normalize(vec3(-18.,-39.,-43.)-cameraPosition);
  vec3 opening=mix(shallowOpening,deepOpening,deep);
  float spread=mix(16.,7.,deep);
  float aperture=pow(max(0.,dot(direction,opening)),spread);
  float above=smoothstep(-.42,.28,direction.y);
  vec3 base=mix(vec3(.005,.020,.034),vec3(.007,.022,.035),deep);
  vec3 scattered=mix(vec3(.040,.102,.133),vec3(.023,.046,.058),deep);
  return base+scattered*aperture*(.53+.47*above);
}

float cinemaUnderwaterLength(vec3 direction,float metres) {
  if(cameraPosition.y>=0.) {
    if(direction.y>=-.001) return 0.;
    return max(0.,metres+cameraPosition.y/direction.y);
  }
  if(direction.y<=.001) return metres;
  return min(metres,-cameraPosition.y/direction.y);
}

vec3 cinemaWaterRadiance(vec3 ray,float metres,float deep) {
  float waterLength=cinemaUnderwaterLength(ray,metres);
  if(cinemaLightState.x<.5) {
    return cinemaFallbackVeil(ray,deep)*(1.-exp(-mix(vec3(.054,.034,.032),vec3(.043,.029,.026),deep)*waterLength));
  }
  if(waterLength<=0.) return vec3(0.);
  float span=min(80.,waterLength);
  float stride=max(span/cinemaLightState.y,12.);
  vec3 delta=ray*stride;
  // Для камеры над водой первый отрезок начинается у пересечения с поверхностью.
  float entry=cameraPosition.y>0. ? metres-waterLength : 0.;
  vec3 point=cameraPosition+ray*entry;
  vec3 shadowStep=(cinemaLightMatrix*vec4(delta,0.)).xyz;
  vec3 shadow=(cinemaLightMatrix*vec4(point,1.)).xyz;
  float visibility=cinemaVolumeVisibility(shadow,max(0.,-point.y),deep);
  vec3 pathExtinction=mix(vec3(.049,.026,.022),vec3(.049,.022,.018),deep);
  vec3 pathToSurface=cinemaLightExtinction(deep)/max(.3,cinemaLightDirection.y);
  vec3 transmission=exp(pathToSurface*min(point.y,0.));
  vec3 netExtinction=pathExtinction-pathToSurface*ray.y;
  vec3 halfStepTransmission=exp(-netExtinction*(stride*.5));
  vec3 stepTransmission=halfStepTransmission*halfStepTransmission;
  vec3 integral=vec3(0.);
  // Предел из uniform удерживает интеграл в одном цикле при компиляции каждого материала.
  int steps=int(cinemaLightState.y);
  for(int i=0;i<steps;i++){
    float segment=min(stride,span-stride*float(i));
    if(segment<=0.) break;
    float fraction=segment/stride;
    vec3 midpoint=point+delta*(fraction*.5);
    vec3 nextShadow=shadow+shadowStep*fraction;
    float nextDepth=max(0.,-point.y-delta.y*fraction);
    float nextVisibility=cinemaVolumeVisibility(nextShadow,nextDepth,deep);
    // Границы соседних отрезков общие. Доля освещённого пути плавно меняется без шума по пикселям.
    float incident=.5*(visibility+nextVisibility)*cinemaSurfaceFocus(midpoint);
    // В верхнем слое меньше взвеси. Крутые лучи постепенно входят в более мутную воду.
    float localDensity=mix(.47+.53*smoothstep(7.,20.,-midpoint.y),1.,deep);
    vec3 midpointTransmission=segment<stride ? exp(-netExtinction*(segment*.5)) : halfStepTransmission;
    integral+=transmission*midpointTransmission*(incident*localDensity*segment);
    visibility=nextVisibility;
    point+=delta;
    shadow=nextShadow;
    transmission*=stepTransmission;
  }
  // Фазовая функция Хеньи — Гринстейна с ограниченной анизотропией.
  float g=mix(.55,.39,deep);
  float phase=(1.-g*g)/pow(1.+g*g-2.*g*dot(ray,cinemaLightDirection),1.5);
  vec3 scatterColour=mix(vec3(.0026,.0049,.0064),vec3(.0029,.0036,.0042),deep);
  float skyFill=mix(.82,1.12,smoothstep(-.48,.34,ray.y));
  vec3 ambience=mix(vec3(.0045,.014,.023),vec3(.014,.027,.037),deep)*skyFill;
  vec3 broadFill=ambience*(1.-exp(-pathExtinction*waterLength));
  return broadFill+scatterColour*integral*mix(.29+.71*phase,.39+.43*phase,deep);
}

vec3 cinemaVeil(vec3 direction, float deep) {
  return cinemaWaterRadiance(direction,105.,deep);
}

vec3 cinemaView(vec3 radiance, vec3 point, float deep) {
  vec3 ray=point-cameraPosition;
  float metres=max(length(ray),.001);
  vec3 extinction=mix(vec3(.049,.026,.022),vec3(.049,.022,.018),deep);
  vec3 direction=ray/metres;
  vec3 direct=exp(-extinction*cinemaUnderwaterLength(direction,metres));
  return radiance*direct+cinemaWaterRadiance(direction,metres,deep);
}

vec3 cinemaDisplay(vec3 radiance) {
  #ifdef TONE_MAPPING
    radiance=toneMapping(radiance);
  #endif
  return linearToOutputTexel(vec4(radiance,1.)).rgb;
}
`;

export function cinematicMaterial(source: string, point: string, layer: "x" | "y") {
	const deep = layer === "y" ? "1." : "0.";
	return cinematicOptics + source
		.replace("#include <opaque_fragment>", `
			float cinemaBlend=cinematicWater.${layer};
			vec3 cinemaOriginal=outgoingLight;
			if(cinemaBlend>0.) outgoingLight=cinemaView(outgoingLight,${point},${deep});
			#include <opaque_fragment>
		`)
		.replace("#include <fog_fragment>", `
			// На границе окна смешиваются два результата. Каждый использует своё затухание.
			if(cinemaBlend<1.) {
				vec3 cinemaOutput=gl_FragColor.rgb;
				if(cinemaBlend>0.) gl_FragColor.rgb=cinemaDisplay(cinemaOriginal);
				#include <fog_fragment>
				gl_FragColor.rgb=mix(gl_FragColor.rgb,cinemaOutput,cinemaBlend);
			}
		`);
}
