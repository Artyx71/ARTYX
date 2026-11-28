import * as T from "three";

export function makeJelly() {
	const group = new T.Group();
	const bell = new T.Group();
	const shell = new T.SphereGeometry(1, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.56);
	const pos = shell.attributes.position,
		color: number[] = [];
	const inner = new T.Color("#246575"),
		outer = new T.Color("#8dd8db"),
		shade = new T.Color();
	for (let i = 0; i < pos.count; i++) {
		const a = Math.atan2(pos.getZ(i), pos.getX(i)),
			y = pos.getY(i);
		const edge = 1 - T.MathUtils.smoothstep(y, -0.2, 0.28);
		pos.setY(i, y * 0.66 + edge * 0.045 * Math.cos(a * 28));
		shade.copy(inner).lerp(outer, Math.max(edge * 0.78, 0.3 * Math.cos(a * 8) ** 8));
		color.push(shade.r, shade.g, shade.b);
	}
	shell.setAttribute("color", new T.Float32BufferAttribute(color, 3));
	shell.computeVertexNormals();
	bell.add(
		new T.Mesh(
			shell,
			new T.MeshBasicMaterial({
				vertexColors: true,
				transparent: true,
				opacity: 0.47,
				side: T.DoubleSide,
				depthWrite: false,
			}),
		),
	);
	group.add(bell);
	const strips = new T.Group();
	const positions: number[] = [];
	for (let i = 0; i < 37; i++) {
		const a = i * 2.39996,
			len = 0.87 + (1 + Math.sin(i * 37)) * 0.42,
			radius = 0.54 + 0.4 * Math.cos(i * 41) ** 2;
		const strand = (n: number) => {
			const t = n / 16;
			return [
				Math.cos(a) * radius + 0.19 * t * Math.sin(a * 4 + t * 6) + 0.15 * t * t,
				-0.06 - t * len,
				Math.sin(a) * radius + 0.12 * t * Math.sin(t * 5 + a * 4),
			];
		};
		for (let j = 0; j < 16; j++) positions.push(...strand(j), ...strand(j + 1));
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
	strips.add(
		new T.LineSegments(
			geometry,
			new T.LineBasicMaterial({
				color: "#84c2c4",
				transparent: true,
				opacity: 0.45,
				depthWrite: false,
			}),
		),
	);
	for (let i = 0; i < 4; i++) {
		const a = i * Math.PI * 0.5;
		const points = Array.from(
			{ length: 12 },
			(_, j) =>
				new T.Vector3(
					Math.cos(a) * 0.29 + 0.09 * Math.sin(j * 0.7),
					-j * 0.107,
					Math.sin(a) * 0.23 + 0.1 * Math.sin(a + j * 0.64),
				),
		);
		strips.add(
			new T.Mesh(
				new T.TubeGeometry(new T.CatmullRomCurve3(points), 20, 0.05, 5, false),
				new T.MeshBasicMaterial({
					color: "#769f9e",
					transparent: true,
					opacity: 0.38,
					depthWrite: false,
				}),
			),
		);
	}
	group.add(strips);
	return { group, bell, strips };
}
