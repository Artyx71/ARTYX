import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat } from "three";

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
vec3 sky(vec3 dir) {
  float elevation=max(.0,dir.y);
  vec2 cloud=dir.xz/(elevation+.13)*3.4+vec2(.004*time,1.);
  float vapour=fbm(cloud+fbm(cloud*.72)*1.45);
  float billow=fbm(cloud*2.1+vapour*2.);
  float opening=smoothstep(.24,.79,vapour+.22*(billow-.5));
  float sun=pow(max(dot(dir,normalize(vec3(-.24,.46,-1.))),0.),13.);
  vec3 upper=mix(vec3(.245,.322,.367),vec3(.61,.69,.72),opening);
  upper+=sun*(.072+opening*opening*.36);
  return mix(vec3(.57,.67,.70),upper,smoothstep(.0,.26,elevation));
}
vec3 seaMist(vec3 dir,float depth) {
  float trans=exp(-depth*.027);
  float az=atan(dir.x+.24,1.18-dir.y);
  float shaft=pow(fbm(vec2(az*29.+time*.016,4.)),2.)*2.3;
  float zenith=pow(max(0.,dir.y*.57+.56),1.6);
  vec3 deep=vec3(.011,.038,.054);
  vec3 lit=vec3(.10,.35,.39)*(.31+.69*trans);
  return deep+lit*(.1+zenith*(1.22+.62*trans*shaft));
}
`;

export const worldVertex = `
varying vec3 world;
varying vec3 smoothNormal;
void main(){
  world=(modelMatrix*vec4(position,1.)).xyz;
  smoothNormal=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`;
