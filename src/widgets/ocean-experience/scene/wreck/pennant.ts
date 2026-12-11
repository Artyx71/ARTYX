import { Float32BufferAttribute, PlaneGeometry } from "three";

// Вытертая сигнальная лента у кольца. Узел остаётся натянут, разрыв расширяется у свободного края.
export function makePennant() {
	const cloth = new PlaneGeometry(1, 1, 10, 18);
	const points = cloth.getAttribute("position");
	const colors = [];
	for (let i = 0; i < points.count; i++) {
		const x = points.getX(i);
		const t = .5 - points.getY(i);
		const cut = x < -.04 ? .009 : -.008;
		const hem = Math.max(0, .079 - .34 * Math.abs(x + .1));
		const drop = t * (.30 - hem - .014 * Math.sin(121 * x));
		const width = x * (.024 + .092 * Math.min(1, t * 5));
		const fold = .012 * Math.sin(9 * x + 3 * t) + .008 * Math.cos(5 * t + x);
		points.setXYZ(i, width + .085 * t - cut * Math.pow(t, 6), -drop, .05 * t + t * fold);
		const stripe = t > .38 && t < .51;
		const wear = .73 + .24 * Math.sin(29 * x + 13 * t);
		colors.push(...(stripe ? [.56, .47, .30] : [.42, .089, .028]).map(c => c * wear));
	}
	cloth.setAttribute("color", new Float32BufferAttribute(colors, 3));
	cloth.computeVertexNormals();
	return cloth;
}
