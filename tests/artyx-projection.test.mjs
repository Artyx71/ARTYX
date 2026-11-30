import assert from "node:assert/strict";
import test from "node:test";
import { desktopProjection, interpolateQuad, viewportQuad } from "../src/widgets/artyx-os/model/projection.ts";

function project(css, point) {
	const m = css.slice(9, -1).split(",").map(Number);
	const [x, y] = point;
	const w = m[3] * x + m[7] * y + m[15];
	return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
}

test("Один DOM-слой совмещается с четырьмя углами дисплея и рамкой viewport", () => {
	for (const [width, height] of [[1280, 720], [390, 844]]) {
		const viewport = viewportQuad(width, height);
		const screen = [[83, 169], [308, 184], [321, 337], [70, 324]];
		for (const progress of [0, .35, .9, 1]) {
			const target = interpolateQuad(screen, viewport, progress);
			const matrix = desktopProjection(target, width, height);
			assert(matrix);
			for (const [index, corner] of viewport.entries()) {
				const after = project(matrix, corner);
				assert(Math.hypot(after[0] - target[index][0], after[1] - target[index][1]) < 1e-8);
			}
		}
	}
});

test("Вырожденная или повреждённая проекция пропускается", () => {
	assert.equal(desktopProjection([[0, 0], [5, 0], [10, 0], [15, 0]], 390, 844), null);
	assert.equal(desktopProjection([[0, 0], [NaN, 0], [10, 10], [0, 10]], 390, 844), null);
	assert.equal(desktopProjection(viewportQuad(390, 844), 0, 844), null);
});
