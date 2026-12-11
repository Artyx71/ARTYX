import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Color, DoubleSide, MathUtils, PlaneGeometry, ShaderMaterial, UnsignedByteType, Vector3 } from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { expeditionLayout } from "./layout";
import { dissolutionAt, dissolutionField } from "./dissolve-field";

const shader = {
	name: "ARTYX second waterline",
	uniforms: {
		tDiffuse: { value: null },
		textureMatrix: { value: null },
		color: { value: null },
		deepTint: { value: new Color("#19505f") },
		surfaceTint: { value: new Color("#1a2e36") },
		time: { value: 0 },
		reveal: { value: 0 },
		worldDissolve: { value: 0 },
		reflectionReady: { value: 0 },
	},
	vertexShader: /* glsl */ `
		uniform mat4 textureMatrix;
		varying vec4 vReflection;
		varying vec3 vWorld;
		varying vec2 vLakeUv;
		void main() {
			vec4 vertex = vec4(position, 1.);
			vReflection = textureMatrix * vertex;
			vWorld = (modelMatrix * vertex).xyz;
			vLakeUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vertex;
		}
	`,
	fragmentShader: dissolutionField + /* glsl */ `
		uniform sampler2D tDiffuse;
		uniform vec3 deepTint;
		uniform vec3 surfaceTint;
		uniform float time;
		uniform float reveal;
		uniform float worldDissolve;
		uniform float reflectionReady;
		varying vec4 vReflection;
		varying vec3 vWorld;
		varying vec2 vLakeUv;
		void main() {
			vec3 toCamera = cameraPosition - vWorld;
			float distanceToWater = max(length(toCamera), .001);
			vec3 view = toCamera / distanceToWater;
			float air = smoothstep(-.16, .42, toCamera.y);
			float rippleA = cos(dot(vWorld.xz, vec2(3.2, 1.4)) + time * .76);
			float rippleB = cos(dot(vWorld.xz, vec2(-1.9, 3.8)) - time * .54);
			vec2 slope = .011 * vec2(rippleA + .41 * rippleB, .45 * rippleA - rippleB);
			vec3 normal = normalize(vec3(slope.x, 1., slope.y));
			float cosine = clamp(abs(dot(view, normal)), 0., 1.);
			float grazing = pow(1. - cosine, 4.);
			float opticalPath = distanceToWater * (1. - air);
			float transmittance = exp(-.031 * opticalPath);
			float undersideSheen = grazing * (.22 + .78 * transmittance);
			vec3 underside = deepTint * mix(.60, 1.36, undersideSheen);
			vec3 wave = vec3(vWorld.xz*.19,time*.08);
			float grain = dissolveNoise(wave);
			float fine = dissolveNoise(wave*3.1 + grain*1.7);
			float caustic = pow(1.-abs(fine-.49), 9.) * (.25 + .75 * grain);
			underside += vec3(.015,.083,.089)*(caustic + .37*grain)*transmittance;
			vec3 reflected = surfaceTint;
			float reflectionExposure = smoothstep(.024, .42, toCamera.y);
			if (reflectionReady > .5 && reflectionExposure > 0. && vReflection.w > 0.) {
				vec2 uv = vReflection.xy / vReflection.w;
				uv += slope * (.19 + .15 * grazing);
				if (all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
					reflected = texture2D(tDiffuse, uv).rgb;
				}
			}
			float reflectance = mix(.29, .83, grazing) * reflectionExposure;
			vec3 lake = mix(surfaceTint, reflected, reflectance);
			vec3 water = mix(underside, lake, air);
			// Дальний край поверхности растворяется в воде до края плоскости.
			vec2 edge = min(vLakeUv, 1. - vLakeUv);
			float shoreline = smoothstep(.001, .14, min(edge.x, edge.y));
			float opacity = mix(.61 + .25 * grazing, .96, air) * shoreline;
			if (worldDissolve > .001) {
				opacity *= smoothstep(worldDissolve - .13, worldDissolve + .01, dissolveField(vWorld));
			}
			gl_FragColor = vec4(water, opacity * reveal);
			#include <tonemapping_fragment>
			#include <colorspace_fragment>
		}
	`,
};

type Props = {
	elapsed: { readonly current: number };
	clock: { readonly value: number };
	balanced: boolean;
};

export function ImpossibleSurface({ elapsed, clock, balanced }: Props) {
	const { width, height } = useThree(state => state.size);
	const halfFloat = useThree(({ gl }) => gl.extensions.has("EXT_color_buffer_float"));
	const { center, width: lakeWidth, length: lakeLength, level } = expeditionLayout.surface;
	const reflectionScale = balanced ? .44 : .57;
	const bufferWidth = Math.max(1, Math.min(1152, Math.round(width * reflectionScale)));
	const bufferHeight = Math.max(1, Math.min(832, Math.round(height * reflectionScale)));
	const { surface, uniforms } = useMemo(() => {
		const geometry = new PlaneGeometry(lakeWidth, lakeLength);
		const surface = new Reflector(geometry, {
			shader, textureWidth: bufferWidth, textureHeight: bufferHeight, multisample: 0,
		});
		if (!halfFloat) surface.getRenderTarget().texture.type = UnsignedByteType;
		surface.name = "Impossible Surface";
		const material = surface.material;
		if (!(material instanceof ShaderMaterial)) throw new Error("Нет материала второй ватерлинии");
		material.side = DoubleSide;
		material.transparent = true;
		material.depthWrite = false;
		material.forceSinglePass = true;
		const { uniforms } = material;
		const reflect = surface.onBeforeRender;
		const eye = new Vector3();
		let nextPass = 0;
		surface.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
			if (renderer.getRenderTarget() || camera.getWorldPosition(eye).y <= level + .018) return;
			const now = performance.now();
			if (now < nextPass && uniforms.reflectionReady.value === 1) return;
			reflect.call(this, renderer, scene, camera, geometry, material, group);
			uniforms.reflectionReady.value = 1;
			nextPass = now + (balanced ? 48 : 31);
		};
		return { surface, uniforms };
	}, [balanced, bufferHeight, bufferWidth, halfFloat, lakeLength, lakeWidth, level]);

	useEffect(() => () => {
		surface.dispose();
		surface.geometry.dispose();
	}, [surface]);
	useFrame(() => {
		const reveal = MathUtils.smoothstep(elapsed.current, 148, 162);
		const progress = dissolutionAt(elapsed.current);
		surface.visible = reveal > 0 && progress < .99;
		uniforms.reveal.value = reveal;
		uniforms.worldDissolve.value = progress;
		uniforms.time.value = clock.value;
		if (reveal === 0) uniforms.reflectionReady.value = 0;
	});

	return <primitive object={surface} position={center} rotation={[-Math.PI / 2, 0, 0]} />;
}
