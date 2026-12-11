import { useCallback, useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, Vector3, Float32BufferAttribute, type ShaderMaterial } from "three";
import { bindCinematicVolume, cinematicSun, cinematicVolumeUniforms, type CinematicWater } from "./cinematic-water";

const vertex = `
${cinematicSun}
attribute vec3 grainProfile;
uniform vec3 animal;
uniform float cinemaPointScale;
varying vec3 lighting;
varying float opacity;
varying float shape;

void main() {
  float seed=grainProfile.y;
  float layer=grainProfile.z;
  float time=cinemaLightState.z;
  vec3 flow=vec3(2.9*sin(time*.013)+.23*sin(time*.31+seed*13.),
    .13*sin(time*.16+seed*19.),2.1*sin(time*.014)+.22*cos(time*.23+seed*17.));
  vec3 point=position+flow;
  vec3 fromBody=point-animal;
  float pressure=(1.-smoothstep(1.7,7.5,length(fromBody*vec3(.65,1.,1.))))*(1.-layer);
  point+=pressure*fromBody*.48;
  point.y+=pressure*.75*sin(time*1.1+fromBody.x*.58);
  vec4 view=viewMatrix*vec4(point,1.);
  float distance=max(.1,-view.z);
  float fade=smoothstep(.65,2.1,distance)*(1.-smoothstep(25.,48.,distance));
  float group=mix(cinematicWater.x,cinematicWater.y,layer);
  vec3 incoming=cinemaIncident(point,layer);
  vec3 extinction=vec3(.049,.025,.020);
  float phase=.72+.28*max(0.,dot(normalize(point-cameraPosition),cinemaLightDirection));
  lighting=(vec3(.017,.028,.038)+2.4*incoming*vec3(.40,.62,.76))
    *exp(-extinction*length(point-cameraPosition))*phase;
  opacity=fade*group*(.16+.38*seed)*(.23+.77*max(incoming.g,incoming.b));
  shape=.48+.47*seed;
  gl_PointSize=clamp(cinemaPointScale*grainProfile.x/distance,.8,4.8);
  gl_Position=projectionMatrix*view;
}
`;

const fragment = `
varying vec3 lighting;
varying float opacity;
varying float shape;
void main(){
  vec2 p=(gl_PointCoord-.5)*2.;
  float radius=dot(p,p*vec2(1.,1./shape));
  if(radius>=1.) discard;
  gl_FragColor=vec4(lighting,opacity*(1.-smoothstep(.03,1.,radius)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function grainGeometry(count: number) {
	const positions = new Float32Array(count * 6);
	const grains = new Float32Array(count * 6);
	let seed = 896_317;
	const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
	for (let layer = 0; layer < 2; layer++) {
		for (let index = 0; index < count; index++) {
			const offset = (layer * count + index) * 3;
			const depth = random();
			positions[offset] = -26 + random() * 65;
			positions[offset + 1] = layer ? -30 - depth * 31 : -.6 - depth * 27;
			positions[offset + 2] = -46 + random() * 76;
			const size = random();
			grains[offset] = .010 + .062 * size * size;
			grains[offset + 1] = random();
			grains[offset + 2] = layer;
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setAttribute("grainProfile", new Float32BufferAttribute(grains, 3));
	return geometry;
}

export function CinematicParticles({ balanced, water, visible }: { balanced: boolean; water: CinematicWater; visible: boolean }) {
	const geometry = useMemo(() => grainGeometry(balanced ? 270 : 520), [balanced]);
	const uniforms = useMemo(() => ({
		animal: { value: new Vector3() },
		...cinematicVolumeUniforms(water), cinematicWater: water, cinemaPointScale: { value: 1 },
	}), [water]);
	const bindMaterial = useCallback((material: ShaderMaterial | null) => {
		if (!material) return;
		bindCinematicVolume(material, water);
		material.uniforms.animal = uniforms.animal;
		material.uniforms.cinemaPointScale = uniforms.cinemaPointScale;
	}, [uniforms, water]);
	const whale = useMemo(() => ({ position: null as Vector3 | null }), [geometry]);
	useFrame(({ camera, gl, scene }) => {
		if (visible) {
			whale.position ??= scene.getObjectByName("Humpback whale")?.position ?? null;
			if (whale.position) uniforms.animal.value.copy(whale.position);
		}
		if (visible) uniforms.cinemaPointScale.value = gl.domElement.height * .5 * camera.projectionMatrix.elements[5];
	});
	useEffect(() => () => geometry.dispose(), [geometry]);
	return <points geometry={geometry} visible={visible} frustumCulled={false} name="Suspended sea particles">
		<shaderMaterial ref={bindMaterial} transparent depthWrite={false} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} />
	</points>;
}
