import type { MeshStandardMaterial } from "three";

// Единое поле в метрах скрывает швы между осыпью и скалой.
// Вершинный цвет содержит запечённую окклюзию из Blender.
const lava = /* glsl */ `
	vec3 basalt = vDissolvePoint - vec3(213.,-174.,-326.);
	float field = dissolveNoise(basalt * 2.67);
	float stratum = dissolveNoise(basalt * vec3(7., 27., 8.) + 1.8*field);
	float grain = dissolveNoise(basalt * 42. + stratum);
	float grit = dissolveNoise(basalt * 129.);
	float wear = smoothstep(.49,.8,grain) * smoothstep(.42,.85,grit);
	float slope = dot(basalt,vec3(-.72,1.8,.47)) + .15*field + .056*stratum + .022*grain;
	float vein = (1. - smoothstep(.012,.091,abs(sin(4.72*slope)))) * smoothstep(.14,.55,stratum);
	float crack = 1. - smoothstep(.016,.11,abs(sin(7.5*slope + 1.8*field + grain*.14)));
	float wet = 1. - smoothstep(.12,.59,basalt.y - field*.18 - stratum*.06);
	float tide = (1. - smoothstep(.0,.052,abs(basalt.y-.084-.034*field))) * (.25 + wear);
	diffuseColor.rgb *= (.64+.37*stratum+.25*grain+.21*grit) * (1.-.61*crack) * (1.-.42*wet);
	diffuseColor.rgb += (.053*vein + .067*wear) * vec3(.98,.97,.85);
	diffuseColor.rgb += tide * vec3(.12,.15,.13);
`;

const stoneNormal = /* glsl */ `
	float height = .004*stratum + .002*grain + .0007*grit - .003*crack;
	vec3 dx = dFdx(-vViewPosition);
	vec3 dy = dFdy(-vViewPosition);
	vec3 cotX = cross(dy,normal);
	vec3 cotY = cross(normal,dx);
	float area = dot(dx,cotX);
	vec3 gradient = sign(area) * (dFdx(height)*cotX + dFdy(height)*cotY);
	normal = normalize((abs(area)+1e-8)*normal-gradient);
`;

const stoneLight = /* glsl */ `
	float edge = 1.-abs(dot(normal,normalize(vViewPosition)));
	vec3 sky = vec3(.004,.009,.012) * edge*edge * (.41+wet);
	outgoingLight += sky + diffuseColor.rgb * (.032+.035*field) * vec3(.56,.82,1.);
`;

// Неглубокие лужицы отражают холодный горизонт под скользящим углом.
const poolLight = /* glsl */ `
	float angle = 1.-abs(dot(normal,normalize(vViewPosition)));
	outgoingLight += vec3(.036,.064,.078) * pow(angle,3.);
`;

export function shadeBasalt(material: MeshStandardMaterial) {
	const water = material.name === "DC tide pools";
	if (!water && material.name !== "DC Basalt") return;
	const previous = material.onBeforeCompile;
	material.customProgramCacheKey = () => material.name;
	material.onBeforeCompile = (shader, renderer) => {
		previous.call(material, shader, renderer);
		if (!water) {
			shader.fragmentShader = shader.fragmentShader
				.replace("#include <color_fragment>", "#include <color_fragment>\n" + lava)
				.replace("#include <roughnessmap_fragment>", `
					#include <roughnessmap_fragment>
					roughnessFactor = mix(.74,.26,wet) + .21*(grain-.5);
				`)
				.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + stoneNormal);
		}
		shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",
			(water ? poolLight : stoneLight) + "\n#include <opaque_fragment>");
	};
}
