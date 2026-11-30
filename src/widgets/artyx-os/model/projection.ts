type Point = readonly [x: number, y: number];
export type ScreenQuad = readonly [topLeft: Point, topRight: Point, bottomRight: Point, bottomLeft: Point];

export function viewportQuad(width: number, height: number): ScreenQuad {
	return [[0, 0], [width, 0], [width, height], [0, height]];
}

export function interpolateQuad(from: ScreenQuad, to: ScreenQuad, progress: number): ScreenQuad {
	const t = Math.max(0, Math.min(1, progress));
	const at = (index: number): Point => [
		from[index][0] + (to[index][0] - from[index][0]) * t,
		from[index][1] + (to[index][1] - from[index][1]) * t,
	];
	return [at(0), at(1), at(2), at(3)];
}

export function desktopProjection(quad: ScreenQuad, width: number, height: number): string | null {
	if (!(width > 0) || !(height > 0) || !quad.flat().every(Number.isFinite)) return null;
	const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
	const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
	const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
	const determinant = dx1 * dy2 - dx2 * dy1;
	if (Math.abs(determinant) < .001) return null;
	const p = (dx3 * dy2 - dx2 * dy3) / determinant;
	const q = (dx1 * dy3 - dx3 * dy1) / determinant;
	if (1 + p <= 0 || 1 + q <= 0 || 1 + p + q <= 0) return null;

	// Гомография переводит четыре угла DOM из CSS-пикселей в четырёхугольник физического дисплея.
	const matrix = [
		(x1 * (1 + p) - x0) / width, (y1 * (1 + p) - y0) / width, 0, p / width,
		(x3 * (1 + q) - x0) / height, (y3 * (1 + q) - y0) / height, 0, q / height,
		0, 0, 1, 0,
		x0, y0, 0, 1,
	];
	return `matrix3d(${matrix.join(",")})`;
}
