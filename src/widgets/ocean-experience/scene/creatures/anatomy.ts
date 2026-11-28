import * as T from "three";

type Ring = readonly [number, number, number, number];
type Point = [number, number, number];
const tau = Math.PI * 2;

function mesh(vertices: number[], triangles: number[], colors: number[]) {
	const g = new T.BufferGeometry();
	g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
	g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
	g.setIndex(triangles);
	g.computeVertexNormals();
	return g;
}

// Сечения задают высоту центра, полуоси и характерную плоскую верхнюю челюсть.
function body(sections: Ring[], size: number, whale: boolean) {
	const vertices: number[] = [],
		colors: number[] = [],
		indices: number[] = [];
	const profile = new T.CatmullRomCurve3(sections.map(([x, y, h]) => new T.Vector3(x, y, h)));
	const widths = new T.CatmullRomCurve3(sections.map(([x, y, , w]) => new T.Vector3(x, y, w)));
	const low = new T.Color(whale ? "#93a4a2" : "#d8e6e7");
	const high = new T.Color(whale ? "#44595f" : "#66808a");
	const c = new T.Color();
	const steps = whale ? 126 : 16;
	for (let j = 0; j <= steps; j++) {
		const u = j / steps,
			ring = profile.getPoint(u),
			width = widths.getPoint(u).z;
		for (let k = 0; k < size; k++) {
			const a = (k * tau) / size,
				s = Math.sin(a),
				co = Math.cos(a);
			const folds =
				whale && ring.x < 0 && s < -0.12 ? Math.cos(co * 51) * 0.026 * (1 - u) : 0;
			const y = ring.y + s * (Math.max(0.007, ring.z) + folds);
			vertices.push(ring.x, y, co * Math.max(0.007, width));
			const mottle = Math.sin(54 * u + 4 * a) * Math.cos(72 * a - 29 * u) * 0.045;
			c.copy(low).lerp(high, T.MathUtils.smoothstep(s + 0.16 + mottle, -0.43, 0.29));
			const pleat = whale && s < -0.13 && ring.x < -0.6 ? Math.cos(co * 51) * 0.115 : 0;
			const salt = whale
				? Math.max(
						0,
						Math.sin(63 * u + 4 * Math.sin(19 * a)) *
							Math.sin(39 * a + 8 * Math.sin(11 * u)) -
							0.81,
					) * 0.9
				: 0;
			c.multiplyScalar(
				1 + mottle * 4.5 + pleat + salt + (s > 0.1 ? 0.06 * Math.sin(22 * a + 91 * u) : 0),
			);
			colors.push(c.r, c.g, c.b);
			if (j < steps) {
				const n = j * size + k,
					m = j * size + ((k + 1) % size);
				indices.push(n, n + size, m, m, n + size, m + size);
			}
		}
	}
	return mesh(vertices, indices, colors);
}

function blade(outline: Point[], center: Point, top: string, bottom: string, thickness: number) {
	const points = outline.flat(),
		indices: number[] = [],
		colors: number[] = [];
	const c = new T.Color(top),
		d = new T.Color(bottom);
	for (const p of outline) {
		const shade = c.clone().lerp(d, 0.35 + 0.25 * Math.sin(p[0] * 3));
		colors.push(shade.r, shade.g, shade.b);
	}
	const n = outline.length;
	points.push(
		center[0],
		center[1] + thickness,
		center[2],
		center[0],
		center[1] - thickness,
		center[2],
	);
	colors.push(c.r, c.g, c.b, d.r, d.g, d.b);
	for (let i = 0; i < n; i++) {
		const next = (i + 1) % n;
		indices.push(i, n, next, i, next, n + 1);
	}
	return mesh(points, indices, colors);
}

export function makeWhale() {
	const material = new T.MeshStandardMaterial({
		vertexColors: true,
		side: T.DoubleSide,
		roughness: 0.5,
		metalness: 0.06,
	});
	const group = new T.Group();
	material.onBeforeCompile = (shader) => {
		shader.vertexShader =
			"varying vec3 whaleLocal;\n" +
			shader.vertexShader.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\n whaleLocal=position;",
			);
		shader.fragmentShader =
			"varying vec3 whaleLocal;\n" +
			shader.fragmentShader.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
      vec3 p=whaleLocal;
      float skinMask=sin(2.7*p.x+3.5*sin(p.z*2.2)+p.y)*sin(3.2*p.y+2.8*sin(p.x*1.1));
      float grain=fract(sin(dot(floor(p*78.),vec3(127.1,311.7,74.7)))*43758.5);
      float spots=smoothstep(.89,.97,grain)*smoothstep(.37,.8,skinMask);
      diffuseColor.rgb=diffuseColor.rgb*(.9+.13*skinMask+.08*grain)+vec3(.18,.2,.19)*spots;
      float pattern=sin(p.x*3.+4.*sin(p.z*2.6)+2.*sin(p.x*.95+p.z))+.48*sin(p.z*6.+p.x*1.24);
      diffuseColor.rgb+=vec3(.055,.085,.088)*(1.-smoothstep(.006,.062,abs(pattern)))*smoothstep(.45,1.35,p.y);
    `,
			);
	};
	const hull = new T.Mesh(
		body(
			[
				[-6.4, 0.42, 0.035, 0.025],
				[-6.18, 0.4, 0.43, 0.6],
				[-5.55, 0.38, 0.68, 1.02],
				[-4.62, 0.26, 0.94, 1.32],
				[-3.25, 0.12, 1.26, 1.55],
				[-1.7, 0.06, 1.49, 1.63],
				[0.08, 0.03, 1.46, 1.53],
				[1.7, 0.04, 1.17, 1.12],
				[3.2, 0.12, 0.82, 0.72],
				[4.7, 0.18, 0.49, 0.43],
				[5.9, 0.23, 0.31, 0.28],
				[6.85, 0.26, 0.18, 0.17],
				[7.28, 0.29, 0.05, 0.07],
			],
			64,
			true,
		),
		material,
	);
	group.add(hull);
	const dorsal = blade(
		[
			[0.8, 1.01, 0],
			[1.75, 1.19, 0],
			[2.56, 1.73, 0],
			[2.98, 1.72, 0],
			[2.77, 1.39, 0],
			[2.77, 1.05, 0],
			[3.25, 0.83, 0],
		],
		[2.45, 1.16, 0],
		"#354b50",
		"#273a41",
		0.08,
	);
	group.add(new T.Mesh(dorsal, material));
	const flukes = new T.Group();
	flukes.position.set(6.36, 0.24, 0);
	const flippers: T.Group[] = [];
	for (const side of [-1, 1]) {
		const reflect = (pts: Point[]): Point[] => pts.map(([x, y, z]) => [x, y, z * side]);
		const tail = blade(
			reflect([
				[-0.25, 0, 0.04],
				[0.03, 0.02, 0.96],
				[0.56, 0.06, 1.97],
				[1.5, 0.14, 2.96],
				[1.78, 0.2, 3.19],
				[1.58, 0.14, 2.42],
				[1.29, 0.06, 1.73],
				[1.24, 0.03, 0.83],
				[1.37, 0, 0.22],
				[0.96, 0, 0.03],
			]),
			[0.7, 0.05, 1.45 * side],
			"#435c62",
			"#748992",
			0.12,
		);
		flukes.add(new T.Mesh(tail, material));
		const pectoral = new T.Group();
		pectoral.position.set(-2.63, -0.12, 1.17 * side);
		pectoral.add(
			new T.Mesh(
				blade(
					reflect([
						[-0.42, 0, 0],
						[-0.35, -0.23, 0.58],
						[-0.21, -0.32, 0.73],
						[-0.22, -0.43, 0.96],
						[0.02, -0.53, 1.13],
						[0.04, -0.7, 1.4],
						[0.28, -0.79, 1.56],
						[0.29, -0.91, 1.77],
						[0.55, -1, 1.97],
						[0.58, -1.13, 2.18],
						[1.4, -1.71, 3.04],
						[2.25, -2.16, 3.91],
						[2.66, -2.18, 4.35],
						[2.78, -2.07, 4.22],
						[2.53, -1.67, 3.5],
						[2.22, -1.2, 2.84],
						[1.94, -0.65, 1.92],
						[1.65, -0.22, 0.9],
						[1.03, 0.08, 0],
					]),
					[1.1, -0.85, 1.85 * side],
					"#719096",
					"#c6d0c8",
					0.16,
				),
				material,
			),
		);
		flippers.push(pectoral);
		group.add(pectoral);
	}
	group.add(flukes);
	const skin = new T.MeshStandardMaterial({ color: "#52676c", roughness: 0.7 });
	const bead = new T.SphereGeometry(1, 10, 8);
	for (const side of [-1, 1]) {
		for (let i = 0; i < 8; i++) {
			const u = i / 8;
			const knob = new T.Mesh(bead, skin);
			knob.scale.set(0.1 + Math.sin(i * 4.8) * 0.023, 0.058, 0.073);
			knob.position.set(
				-6.19 + 2.9 * u + 0.05 * Math.sin(i * 3.6),
				0.69 + 0.37 * u + 0.035 * Math.sin(i * 4.8),
				side * (0.35 + 1.02 * Math.sqrt(u)),
			);
			group.add(knob);
		}
		const eye = new T.Mesh(
			bead,
			new T.MeshStandardMaterial({ color: "#09151a", roughness: 0.18 }),
		);
		eye.position.set(-3.5, 0.36, side * 1.48);
		eye.scale.set(0.102, 0.087, 0.044);
		group.add(eye);
		const jaw = new T.CatmullRomCurve3(
			[
				[-6.3, 0.32, 0.37],
				[-5.5, 0.29, 1.02],
				[-4.6, 0.25, 1.32],
				[-3.52, 0.16, 1.49],
				[-3.05, 0.25, 1.55],
			].map(([x, y, z]) => new T.Vector3(x, y, z * side)),
		);
		group.add(
			new T.Mesh(
				new T.TubeGeometry(jaw, 28, 0.025, 5, false),
				new T.MeshStandardMaterial({ color: "#20363d" }),
			),
		);
	}
	// Хвостовой стебель изгибается вместе с лопастями, без шва у основания.
	const base = hull.geometry.attributes.position;
	const normals = hull.geometry.attributes.normal;
	const morph = base.clone(),
		morphN = normals.clone();
	for (let i = 0; i < base.count; i++) {
		const x = base.getX(i),
			weight = Math.max(0, (x - 1) / 5.36);
		morph.setY(i, base.getY(i) + weight * weight * 0.66);
		morphN.setX(i, normals.getX(i) - 0.246 * weight * normals.getY(i));
	}
	hull.geometry.morphAttributes.position = [morph];
	hull.geometry.morphAttributes.normal = [morphN];
	hull.updateMorphTargets();
	return { group, hull, flukes, flippers };
}

export function makeFish() {
	const hull = body(
		[
			[-0.58, 0.01, 0.008, 0.01],
			[-0.43, 0.03, 0.108, 0.077],
			[-0.21, 0.025, 0.154, 0.095],
			[0.06, 0, 0.126, 0.077],
			[0.31, 0, 0.057, 0.034],
			[0.42, 0.005, 0.026, 0.016],
		],
		12,
		false,
	);
	// Хвост и корпус хранятся в одном буфере для одного вызова draw.
	const b = hull.toNonIndexed();
	const positions = Array.from(b.attributes.position.array);
	const colors = Array.from(b.attributes.color.array);
	for (const [x, y] of [
		[0.36, 0],
		[0.59, 0.15],
		[0.53, 0.016],
		[0.36, 0],
		[0.53, 0.016],
		[0.59, -0.147],
		[0, 0.114],
		[0.18, 0.225],
		[0.22, 0.06],
	]) {
		positions.push(x, y, 0);
		colors.push(0.23, 0.36, 0.39);
	}
	b.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
	b.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
	b.deleteAttribute("normal");
	b.computeVertexNormals();
	hull.dispose();
	return b;
}

export function makeGull() {
	const mat = new T.MeshStandardMaterial({
		vertexColors: true,
		side: T.DoubleSide,
		roughness: 0.8,
	});
	const group = new T.Group(),
		wings: T.Group[] = [];
	for (const side of [-1, 1]) {
		const wing = new T.Group();
		const shape: Point[] = [
			[0, 0, 0],
			[-0.1, 0.16, 0.34],
			[-0.17, 0.19, 0.48],
			[-0.1, 0.12, 0.71],
			[0.14, -0.01, 1.03],
			[0.22, -0.06, 1.14],
			[0.22, 0.02, 0.93],
			[0.17, 0.08, 0.7],
			[0.18, 0.13, 0.48],
			[0.24, 0.06, 0.18],
			[0.22, 0, 0],
		];
		const geo = blade(
			shape.map(([x, y, z]) => [x, y, z * side]),
			[0.035, 0.13, 0.52 * side],
			"#c6d0cf",
			"#62747d",
			0.033,
		);
		for (let i = 0; i < geo.attributes.color.count; i++)
			if (Math.abs(geo.attributes.position.getZ(i)) > 0.78)
				geo.attributes.color.setXYZ(i, 0.047, 0.062, 0.071);
		wing.add(new T.Mesh(geo, mat));
		wings.push(wing);
		group.add(wing);
	}
	const torso = new T.Mesh(
		new T.SphereGeometry(1, 12, 8),
		new T.MeshStandardMaterial({ color: "#bdc7c5" }),
	);
	torso.scale.set(0.32, 0.08, 0.08);
	group.add(torso);
	return { group, wings };
}
