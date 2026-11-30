import { MeshPhysicalMaterial, type IUniform, type Mesh } from "three";
import { cinematicPreview } from "../assets/cinematic-preview";

export const icePreviewDefines = cinematicPreview ? { ARTYX_STUDIO_ICE: 1 } : undefined;

export function icePreviewUniforms(mesh: Mesh): Record<string, IUniform> {
	if (!cinematicPreview) return {};
	const material = mesh.material;
	if (!(material instanceof MeshPhysicalMaterial) || !material.map || !material.normalMap || !material.roughnessMap)
		throw new Error("В студийном леднике отсутствует физический материал или одна из PBR-карт");
	return {
		studioIceColor: { value: material.map },
		studioIceNormal: { value: material.normalMap },
		studioIceRoughness: { value: material.roughnessMap },
		studioIceNormalScale: { value: material.normalScale },
		studioIceIor: { value: material.ior },
		studioIceTransmission: { value: material.transmission },
	};
}

export const studioIceFragment = `
#ifdef ARTYX_STUDIO_ICE
varying vec2 studioIceUV;
varying vec4 studioIceProfile;
uniform sampler2D studioIceColor;
uniform sampler2D studioIceNormal;
uniform sampler2D studioIceRoughness;
uniform vec2 studioIceNormalScale;
uniform float studioIceIor;
uniform float studioIceTransmission;

vec3 studioIceMappedNormal(vec3 point, vec3 surfaceNormal) {
 vec3 map=texture2D(studioIceNormal,studioIceUV).xyz*2.-1.;
 map.xy*=studioIceNormalScale;
 vec3 dp1=dFdx(point), dp2=dFdy(point);
 vec2 du1=dFdx(studioIceUV), du2=dFdy(studioIceUV);
 vec3 across=cross(dp2,surfaceNormal), along=cross(surfaceNormal,dp1);
 vec3 tangent=across*du1.x+along*du2.x;
 vec3 bitangent=across*du1.y+along*du2.y;
 float scale=inversesqrt(max(1e-12,max(dot(tangent,tangent),dot(bitangent,bitangent))));
 return normalize(mat3(tangent*scale,bitangent*scale,surfaceNormal)*map);
}
#endif
`;
