import type { Vector2 } from "three";

export type CinematicWater = { value: Vector2 };

// Эффективные RGB-коэффициенты CR-01 заданы в обратных метрах.
export const cinematicOptics = `
uniform vec2 cinematicWater;

vec3 cinemaVeil(vec3 direction, float deep) {
  vec3 shallowOpening=normalize(vec3(-.46,.26,-.96));
  vec3 deepOpening=normalize(vec3(-18.,-39.,-43.)-cameraPosition);
  vec3 opening=mix(shallowOpening,deepOpening,deep);
  float spread=mix(16.,12.,deep);
  float aperture=pow(max(0.,dot(direction,opening)),spread);
  float above=smoothstep(-.42,.28,direction.y);
  vec3 base=mix(vec3(.005,.020,.034),vec3(.004,.014,.023),deep);
  vec3 scattered=mix(vec3(.040,.102,.133),vec3(.032,.068,.094),deep);
  return base+scattered*aperture*(.53+.47*above);
}

vec3 cinemaView(vec3 radiance, vec3 point, float deep) {
  vec3 ray=point-cameraPosition;
  float metres=max(length(ray),.001);
  vec3 extinction=mix(vec3(.057,.028,.023),vec3(.058,.025,.020),deep);
  vec3 haze=mix(vec3(.054,.034,.032),vec3(.043,.029,.026),deep);
  vec3 direct=exp(-extinction*metres);
  vec3 scattered=1.-exp(-haze*metres);
  return radiance*direct + cinemaVeil(ray/metres,deep)*scattered;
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
