import { buoySky } from "../buoy/light";
import { useCallback } from "react";
import { type ShaderMaterial, DataTexture, LinearFilter, RepeatWrapping, RGBAFormat } from "three";

export function useClockUniform(clock: { value: number }) {
	// R3F копирует запись uniform. Привязываем к материалу сами часы, чтобы шейдер получал время каждого кадра.
	return useCallback(
		(material: ShaderMaterial | null) => {
			if (material) material.uniforms.time = clock;
		},
		[clock],
	);
}

export function makeNoise() {
	const size = 256,
		data = new Uint8Array(size * size * 4);
	let seed = 18071996;
	for (let i = 0; i < data.length; i += 4) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		data[i] = seed >>> 24;
		data[i + 1] = seed >>> 16;
		data[i + 2] = seed >>> 8;
		data[i + 3] = 255;
	}
	const texture = new DataTexture(data, size, size, RGBAFormat);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.magFilter = texture.minFilter = LinearFilter;
	texture.needsUpdate = true;
	return texture;
}

export const atmosphere = `
uniform sampler2D grain;
uniform float time;
float noise(vec2 p) { return texture2D(grain,(p+.5)/256.).r; }
float fbm(vec2 p) {
  return noise(p)*.5+noise(p*2.03+14.1)*.27+noise(p*4.14-7.1)*.145+noise(p*8.52)*.085;
}
uniform sampler2D clouds;
${buoySky}
vec3 sky(vec3 dir) {
  vec2 uv=vec2(.5+atan(dir.x,-dir.z)/6.283185, asin(clamp(dir.y,0.,1.))/1.570796);
  float height=uv.y;
  // Нижняя гряда медленнее верхних перистых облаков; слои сходятся в воздушной дымке у горизонта.
  uv.x+=.018+time*.000092;
  uv.y=pow(height,.78);
  vec3 high=texture2D(clouds,uv).rgb;
  vec2 lowerUV=vec2(uv.x+.312-time*.00016,uv.y*.74+.018);
  vec3 lower=texture2D(clouds,lowerUV).rgb;
  float gap=dot(normalize(vec3(-.34,.47,-.91)),dir);
  float shadow=(1.-smoothstep(.35,.55,dot(lower,vec3(.23,.64,.13))));
  vec3 bank=mix(high,lower*.90,shadow*.38*(1.-smoothstep(.80,.99,gap)));
  bank=(bank-vec3(.47,.51,.54))*1.13+vec3(.46,.50,.53);
  bank+=vec3(.052,.051,.046)*smoothstep(.91,.998,gap);
  // Просвет у горизонта отражается в воде по той же угловой карте, что и облака.
  float azimuth=dot(dir.xz,normalize(vec2(-.23,-1.)));
  float opening=smoothstep(.88,.995,azimuth)*exp(-abs(dir.y-.018)*29.);
  vec3 dusk=mix(vec3(.43,.54,.60),vec3(.89,.65,.45),opening);
  bank*=mix(vec3(.71,.82,.89),vec3(1.),smoothstep(.34,.79,dot(bank,vec3(.21,.72,.07))));
  bank+=vec3(.16,.064,.012)*opening*(1.-shadow*.65);
  vec3 horizon=mix(dusk,max(bank,vec3(.075)),smoothstep(0.,.095,dir.y));
  // Косые полосы дождя под западной грядой видны и в отражении.
  float rainX=dir.x-.32*dir.y+.008*sin(time*.14);
  float veil=(1.-smoothstep(.08,.31,abs(rainX+.41)))*(1.-smoothstep(.08,.29,dir.y));
  if(veil>.001){
    float rain=fbm(vec2(122.*rainX,dir.y*3.+time*.13));
    horizon=mix(horizon,vec3(.205,.296,.355),veil*smoothstep(.015,.083,dir.y)*(.08+.18*rain));
  }
  return coldHarbour(horizon,dir);
}
vec3 seaMist(vec3 dir,float depth) {
  float trans=exp(-depth*.027);
  vec3 lightDir=normalize(vec3(-.40,1.,-.18));
  float glow=pow(max(0.,dot(dir,lightDir)),5.);
  float shaft=0.;
  for(int i=0;i<4;i++){
    float distance=3.+float(i)*7.;
    vec3 samplePos=cameraPosition+dir*distance;
    vec2 footprint=samplePos.xz-samplePos.y*lightDir.xz/lightDir.y;
    float bank=noise(footprint*vec2(.22,.29)+vec2(.022,-.016)*time);
    float wave=noise(footprint*vec2(.42,.20)+vec2(-.033,.018)*time);
    shaft+=pow(max(0.,.83*bank+.32*wave-.34),2.)/(1.+.46*float(i));
  }
  float zenith=pow(max(0.,dir.y*.57+.56),1.6);
  vec3 deep=vec3(.011,.038,.054);
  vec3 lit=vec3(.10,.35,.39)*(.31+.69*trans);
  vec3 scattered=vec3(.13,.316,.355)*shaft*trans*(.39+zenith+glow*.74);
  return deep+lit*(.1+zenith*1.29)+scattered;
}
`;

export const worldVertex = `
#include <fog_pars_vertex>
varying vec3 world;
varying vec3 smoothNormal;
void main(){
  world=(modelMatrix*vec4(position,1.)).xyz;
  smoothNormal=normalize(mat3(modelMatrix)*normal);
  vec4 mvPosition=viewMatrix*vec4(world,1.);
  #include <fog_vertex>
  gl_Position=projectionMatrix*mvPosition;
  #ifdef POLAR_SKY_BACKGROUND
    gl_Position.z=gl_Position.w;
  #endif
}
`;
