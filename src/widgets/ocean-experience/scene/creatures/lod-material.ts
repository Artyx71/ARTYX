import type { Material, Vector2 } from "three";

export function bindOpaqueLodVisibility(material: Material, range: { value: Vector2 }) {
	const compile = material.onBeforeCompile.bind(material);
	const program = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `${program}:opaque-lod`;
	material.onBeforeCompile = (shader, renderer) => {
		compile(shader, renderer);
		shader.uniforms.lodVisibleRange = range;
		shader.fragmentShader = "uniform vec2 lodVisibleRange;\n" + shader.fragmentShader.replace(
			"void main() {",
			`void main() {
				if (lodVisibleRange.y - lodVisibleRange.x < 1.) {
					float pixel = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
					if (pixel < lodVisibleRange.x || pixel >= lodVisibleRange.y) discard;
				}`,
		);
	};
}
