import { type MeshStandardMaterial, ShaderChunk } from "three";

const directEquation = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";

function guardLightPass(source: string, kind: "point" | "directional") {
	const assignment = `${kind}Light = ${kind}Lights[ i ];`;
	const start = source.indexOf(assignment);
	if (start < 0) return source;
	const end = source.indexOf("\n\t#pragma unroll_loop_end", start);
	if (end < 0) return source;

	const block = source.slice(start, end);
	if (!block.includes(directEquation)) return source;
	const equation = kind === "point" ? `if ( directLight.visible ) ${directEquation}` : directEquation;
	const guarded = block
		.replace(assignment, `${assignment}\n\t\tif ( any( notEqual( ${kind}Light.color, vec3( 0.0 ) ) ) ) {`)
		.replace(directEquation, `${equation}\n\t\t}`)
		.replace(
			"directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap",
			"directLight.visible && receiveShadow && directionalLightShadow.shadowIntensity != 0.0 ) ? getShadow( directionalShadowMap",
		);
	return source.slice(0, start) + guarded + source.slice(end);
}

const directLights = guardLightPass(guardLightPass(ShaderChunk.lights_fragment_begin, "point"), "directional");
const installed = new WeakMap<MeshStandardMaterial, MeshStandardMaterial["onBeforeCompile"]>();

export function guardDirectLights(material: MeshStandardMaterial) {
	const compile = material.onBeforeCompile;
	if (installed.get(material) === compile) return false;

	// Постоянный набор источников сохраняет прогретые программы на обеих ветках.
	const key = material.customProgramCacheKey();
	material.onBeforeCompile = function (shader, renderer) {
		compile.call(this, shader, renderer);
		shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", directLights);
	};
	material.customProgramCacheKey = () => key + "/direct-light-v1";
	material.needsUpdate = true;
	installed.set(material, material.onBeforeCompile);
	return true;
}
