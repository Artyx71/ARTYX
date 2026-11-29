import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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

// Опахало выгнуто поперёк стержня. Верх и низ сходятся у края и дают толщину на просвет.
function flightFeather(
	base: Point,
	tip: Point,
	width: number,
	color: string,
	primary: number,
	detailed: boolean,
	exposure = 0,
) {
	const distance = Math.hypot(tip[0] - base[0], tip[2] - base[2]) || 1;
	const nx = -(tip[2] - base[2]) / distance,
		nz = (tip[0] - base[0]) / distance;
	// Плотность сохраняется у первостепенных, снижается у перекрытых кроющих.
	const rows = detailed ? (exposure === 2 ? 16 : 8) : (exposure === 2 ? 8 : exposure === 1 ? 6 : 3),
		sides = detailed ? (exposure > 0 ? 8 : 6) : 4;
	const vertices: number[] = [],
		indices: number[] = [],
		colors: number[] = [],
		uv: number[] = [];
	const pigment = new T.Color(color),
		ink = new T.Color("#242b32"),
		mirror = new T.Color("#f6f4e9"),
		shade = new T.Color();
	for (let j = 0; j <= rows; j++) {
		const t = j / rows;
		const arch = Math.sin(Math.PI * t);
		const vane = width * (0.024 + 0.976 * Math.pow(arch, 0.62)) * (1.23 - 0.44 * t);
		for (let k = 0; k < sides; k++) {
			const a = (k * tau) / sides,
				across = Math.cos(a),
				upper = Math.sin(a);
			const asymmetry = across < 0 ? 0.77 : 1.12;
			const lateral = across * vane * asymmetry;
			const camber = vane * (0.19 * (1 - across * across) + upper * 0.064);
			vertices.push(
				base[0] + (tip[0] - base[0]) * t + nx * lateral,
				base[1] + (tip[1] - base[1]) * t + 0.026 * arch + camber,
				base[2] + (tip[2] - base[2]) * t + nz * lateral,
			);
			shade.copy(pigment).lerp(mirror, Math.max(0, -upper) * 0.63);
			if (primary >= 0) {
				const blackStart = 0.83 - 0.38 * primary;
				shade.lerp(
					ink,
					T.MathUtils.smoothstep(
						t + across * 0.035,
						blackStart - 0.12,
						blackStart + 0.07,
					),
				);
				const whiten = primary > 0.82 ? Math.exp(-((t - 0.861) ** 2) / 0.00075) : 0;
				shade.lerp(mirror, Math.max(whiten, T.MathUtils.smoothstep(t, 0.98, 1)) * 0.93);
			}
			shade.multiplyScalar(0.85 + 0.13 * (1 - Math.abs(across)) + 0.1 * Math.sin(a) * arch);
			colors.push(shade.r, shade.g, shade.b);
			uv.push(0.5 + across * 0.5, t);
			if (j < rows) {
				const v = j * sides + k,
					m = j * sides + ((k + 1) % sides);
				indices.push(v, v + sides, m, m, v + sides, m + sides);
			}
		}
	}
	const g = mesh(vertices, indices, colors);
	g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	return g;
}

function gullContour(rings: Ring[], tone: string, lateral: number, steps: number) {
	const vertices: number[] = [],
		colors: number[] = [],
		indices: number[] = [];
	const spine = new T.CatmullRomCurve3(rings.map((r) => new T.Vector3(r[0], r[1], r[2])));
	const width = new T.CatmullRomCurve3(rings.map((r) => new T.Vector3(r[0], r[1], r[3])));
	const color = new T.Color(tone),
		n = steps + 4;
	for (let j = 0; j <= n; j++) {
		const p = spine.getPoint(j / n),
			radius = width.getPoint(j / n).z;
		for (let k = 0; k < steps; k++) {
			const a = (k / steps) * tau;
			vertices.push(
				p.x,
				p.y + Math.max(0.001, p.z) * Math.sin(a),
				lateral + Math.max(0.001, radius) * Math.cos(a),
			);
			const shade = 0.93 + 0.12 * Math.sin(a);
			colors.push(color.r * shade, color.g * shade, color.b * shade);
			const v = j * steps + k,
				m = j * steps + ((k + 1) % steps);
			if (j < n) indices.push(v, v + steps, m, m, v + steps, m + steps);
		}
	}
	return mesh(vertices, indices, colors);
}

// Сплошной плечевой профиль соединяет оперение: отдельные опахала выступают за заднюю кромку.
function foldedWingProfile(rings: number[][], side: number, detailed: boolean) {
	const points: number[] = [],
		indices: number[] = [],
		colors: number[] = [],
		uv: number[] = [];
	const top = new T.Color("#a9b1ba"),
		under = new T.Color("#cbd1cd"),
		shade = new T.Color();
	const sections = detailed ? 12 : 6;
	for (let i = 0; i < rings.length; i++) {
		const [z, front, back, y, thickness] = rings[i];
		for (let j = 0; j < sections; j++) {
			const a = (tau * j) / sections,
				c = (1 + Math.cos(a)) / 2,
				upper = Math.sin(a);
			points.push(
				front + (back - front) * c,
				y + Math.sin(Math.PI * c) * thickness * 0.35 + upper * thickness,
				side * z,
			);
			shade.copy(under).lerp(top, T.MathUtils.smoothstep(upper, -0.2, 0.3));
			shade.multiplyScalar(0.92 + 0.09 * Math.sin(Math.PI * c));
			colors.push(shade.r, shade.g, shade.b);
			uv.push(-2 - c, i / (rings.length - 1));
			if (i < rings.length - 1) {
				const n = i * sections + j,
					m = i * sections + ((j + 1) % sections);
				if (side > 0) indices.push(n, m, n + sections, m, m + sections, n + sections);
				else indices.push(n, n + sections, m, m, n + sections, m + sections);
			}
		}
	}
	const geometry = mesh(points, indices, colors);
	geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	return geometry;
}

export function makeGull(detailed = true) {
	const mat = new T.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.83,
		side: T.DoubleSide,
	});
	mat.onBeforeCompile = (shader) => {
		shader.vertexShader =
			"varying vec2 featherUv; varying vec3 plumageP;\n" +
			shader.vertexShader.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\n featherUv=uv; plumageP=position;",
			);
		shader.fragmentShader =
			"varying vec2 featherUv; varying vec3 plumageP;\n" +
			shader.fragmentShader.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
			if(featherUv.x>=0.){
				float vane=abs(2.*featherUv.x-1.);
				float row=(featherUv.y-.25*vane+.03*vane*vane)*66.;
				float barb=cos(row*6.283)*clamp(1.-fwidth(row)*1.2,0.,1.);
				float shaft=1.-smoothstep(.015,.052+fwidth(vane),vane);
				diffuseColor.rgb*=.94+.05*barb*vane+.15*shaft;
			}else if(featherUv.x<-1.5){
				float chord=-2.-featherUv.x;
				float cover=featherUv.y*13.-.78*chord+.13*sin(chord*6.);
				float seam=1.-smoothstep(.015,.11+fwidth(cover),abs(fract(cover)-.47));
				float silk=cos((cover-chord*2.3)*27.)*clamp(1.-fwidth(cover)*10.,0.,1.);
				diffuseColor.rgb*=1.-(.048+.073*chord)*seam+.022*silk;
			}else if(diffuseColor.r>.48 && diffuseColor.b>.43){
				float angle=atan(plumageP.z,plumageP.y+.008);
				float head=1.-smoothstep(-.25,-.08,plumageP.x);
				vec2 downUv=vec2(plumageP.x*(111.+75.*head),angle*(9.+8.*head));
				downUv.x+=.36*sin(downUv.y*1.57)+.62*sin(downUv.y*.83+downUv.x*.19);
				downUv.y+=.53*sin(downUv.x*.34+downUv.y*.59);
				vec2 cell=fract(downUv)-.5;
				float grain=fract(sin(dot(floor(downUv),vec2(32.17,11.71)))*21971.7);
				float splay=cell.y+(grain-.5)*.27;
				float fleck=exp(-pow(abs(cell.x-.07+.3*splay*splay)*4.5,2.)-splay*splay*25.);
				float nape=smoothstep(-.37,-.26,plumageP.x)*(1.-smoothstep(-.13,-.02,plumageP.x));
				float soft=clamp(1.-.56*max(fwidth(downUv.x),fwidth(downUv.y)),0.,1.);
				diffuseColor.rgb*=1.-soft*fleck*(.052+.10*nape)*(.27+.73*grain);
				float fibre=sin(139.*plumageP.x+3.*sin(3.*angle))*sin(95.*angle+351.*plumageP.x);
				diffuseColor.rgb+=.014*fibre*soft;
			}
		`,
			);
	};
	const group = new T.Group(),
		wings: T.Group[] = [],
		hands: T.Group[] = [];
	group.name = detailed ? "Herring gull" : "Distant gull";
	const fuselage: T.BufferGeometry[] = [],
		tailParts: T.BufferGeometry[] = [];
	const attach = (parent: T.Group, parts: T.BufferGeometry[]) => {
		for (const part of parts)
			if (!part.attributes.uv) {
				part.setAttribute(
					"uv",
					new T.Float32BufferAttribute(
						new Float32Array(part.attributes.position.count * 2).fill(-1),
						2,
					),
				);
			}
		const g = mergeGeometries(parts);
		for (const part of parts) part.dispose();
		parent.add(new T.Mesh(g, mat));
	};
	const solid = (g: T.BufferGeometry, tone: string, target: T.BufferGeometry[] = fuselage) => {
		g.deleteAttribute("uv");
		const tint = new T.Color(tone),
			v = [];
		for (let i = 0; i < g.attributes.position.count; i++) v.push(tint.r, tint.g, tint.b);
		g.setAttribute("color", new T.Float32BufferAttribute(v, 3));
		target.push(g);
	};
	const oval = (p: Point, r: Point, tone: string, target = fuselage) => {
		solid(
			new T.SphereGeometry(1, detailed ? 12 : 8, detailed ? 8 : 4)
				.scale(...r)
				.translate(...p),
			tone,
			target,
		);
	};
	const count = detailed ? 28 : 12;
	// У зимней серебристой чайки невысокий лоб и плавно сходящий к плечам затылок.
	const head: Ring[] = [
		[-0.442, 0.061, 0.019, 0.034],
		[-0.404, 0.077, 0.05, 0.056],
		[-0.374, 0.09, 0.077, 0.077],
		[-0.337, 0.098, 0.091, 0.093],
		[-0.293, 0.098, 0.096, 0.099],
		[-0.243, 0.079, 0.099, 0.099],
		[-0.199, 0.055, 0.107, 0.1],
		[-0.152, 0.023, 0.117, 0.111],
		[-0.096, -0.003, 0.135, 0.127],
		[-0.03, -0.014, 0.151, 0.143],
		[0.047, -0.015, 0.157, 0.151],
		[0.18, -0.003, 0.126, 0.119],
		[0.304, 0.017, 0.076, 0.081],
		[0.37, 0.025, 0.019, 0.026],
	];
	fuselage.push(gullContour(head, "#edece3", 0, count));
	fuselage.push(
		gullContour(
			[
				[-0.625, 0.047, 0.0014, 0.0015],
				[-0.601, 0.06, 0.007, 0.008],
				[-0.571, 0.067, 0.013, 0.013],
				[-0.523, 0.071, 0.016, 0.018],
				[-0.467, 0.074, 0.019, 0.025],
				[-0.422, 0.077, 0.023, 0.034],
				[-0.383, 0.074, 0.025, 0.041],
			],
			"#e0b04e",
			0,
			detailed ? 12 : 8,
		),
	);
	fuselage.push(
		gullContour(
			[
				[-0.604, 0.047, 0.0015, 0.002],
				[-0.57, 0.049, 0.006, 0.012],
				[-0.529, 0.046, 0.011, 0.016],
				[-0.494, 0.046, 0.013, 0.02],
				[-0.448, 0.048, 0.013, 0.026],
				[-0.395, 0.052, 0.016, 0.036],
			],
			"#c99b47",
			0,
			detailed ? 10 : 8,
		),
	);
	for (const side of [-1, 1]) {
		const eye: T.BufferGeometry = new T.BufferGeometry(),
			patch: number[] = [],
			colors: number[] = [],
			indices: number[] = [];
		const ex = -0.333,
			ey = 0.103,
			seg = detailed ? 24 : 8;
		// Кольцо и веки лежат по поверхности щеки, радужка видна между сомкнутыми уголками.
		for (const [rx, ry, height, tone] of [
			[0.027, 0.018, 0.0005, "#dad8c8"],
			[0.019, 0.013, 0.0025, "#7d7662"],
			[0.0158, 0.012, 0.003, "#bcb791"],
			[0.013, 0.01, 0.0035, "#d5c99b"],
			[0.0064, 0.0068, 0.0039, "#272822"],
			[0.0001, 0.0001, 0.004, "#151a19"],
		] as const) {
			const pigment = new T.Color(tone);
			for (let j = 0; j < seg; j++) {
				const a = (tau * j) / seg,
					x = ex + rx * Math.cos(a),
					y = ey + ry * Math.sin(a) - 0.1 * (x - ex);
				const k = head.findIndex((r) => r[0] >= x),
					before = head[k - 1],
					after = head[k],
					t = (x - before[0]) / (after[0] - before[0]);
				const cy = T.MathUtils.lerp(before[1], after[1], t),
					radius = T.MathUtils.lerp(before[2], after[2], t),
					width = T.MathUtils.lerp(before[3], after[3], t);
				const z = width * Math.sqrt(1 - ((y - cy) / radius) ** 2);
				const n = patch.length / 3,
					m = n - j + ((j + 1) % seg);
				patch.push(x, y, (z + height) * side);
				colors.push(pigment.r, pigment.g, pigment.b);
				if (n >= seg) indices.push(n - seg, m - seg, n, m - seg, m, n);
			}
		}
		eye.setAttribute("position", new T.Float32BufferAttribute(patch, 3));
		eye.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
		eye.setIndex(indices);
		eye.computeVertexNormals();
		fuselage.push(eye);
		if (detailed) {
			oval([-0.337, 0.106, 0.098 * side], [0.0026, 0.0017, 0.0007], "#fff4dc");
			oval([-0.449, 0.076, 0.029 * side], [0.013, 0.0026, 0.0015], "#706045");
			oval([-0.521, 0.041, 0.017 * side], [0.013, 0.006, 0.002], "#a4573e");
		}
		// Лапы прижаты к хвосту, снаружи видны плюсны и сложенные пальцы.
		oval([0.205, -0.087, 0.073 * side], [0.069, 0.024, 0.023], "#d5ab99");
		oval([0.291, -0.102, 0.077 * side], [0.09, 0.014, 0.018], "#b99588");
		for (let toe = -1; toe <= 1; toe++)
			oval(
				[0.355, -0.1 - toe * 0.003, (0.077 + toe * 0.012) * side],
				[0.044, 0.007, 0.008],
				"#c39b89",
			);
	}
	const tail = new T.Group();
	tail.position.set(0.24, 0.014, 0);
	for (let i = -5; i <= 5; i++) {
		const t = i / 5;
		tailParts.push(
			flightFeather(
				[0, 0.019 * (1 - t * t), 0.045 * t],
				[0.33 - 0.036 * Math.abs(t), 0.044 - 0.027 * t * t, 0.176 * t],
				0.028,
				"#c7cbd0",
				-1,
				detailed,
				1,
			),
		);
	}
	attach(tail, tailParts);
	group.add(tail);
	for (const side of [-1, 1]) {
		const wing = new T.Group(),
			hand = new T.Group(),
			inner: T.BufferGeometry[] = [],
			outer: T.BufferGeometry[] = [];
		const b = (x: number, y: number, z: number): Point => [x, y, z * side];
		const feather = (
			target: T.BufferGeometry[],
			from: Point,
			to: Point,
			width: number,
			tone: string,
			primary = -1,
			exposure = 0,
		) => target.push(flightFeather(from, to, width, tone, primary, detailed, exposure));
		wing.position.set(-0.055, 0.047, side * 0.087);
		hand.position.set(-0.128, 0.105, side * 0.51);
		inner.push(
			foldedWingProfile(
				[
					[-0.052, -0.07, 0.213, 0.035, 0.059],
					[0.055, -0.076, 0.272, 0.038, 0.056],
					[0.19, -0.095, 0.282, 0.065, 0.052],
					[0.34, -0.147, 0.258, 0.088, 0.043],
					[0.5, -0.166, 0.226, 0.108, 0.033],
					[0.555, -0.137, 0.168, 0.108, 0.022],
					[0.59, -0.093, 0.094, 0.101, 0.009],
				],
				side,
				detailed,
			),
		);
		outer.push(
			foldedWingProfile(
				[
					[-0.07, -0.01, 0.221, -0.006, 0.028],
					[0.025, -0.038, 0.214, 0.008, 0.031],
					[0.12, -0.036, 0.274, 0.015, 0.03],
					[0.24, 0.017, 0.324, -0.006, 0.025],
					[0.34, 0.072, 0.175, -0.036, 0.019],
					[0.46, 0.159, 0.21, -0.066, 0.012],
					[0.53, 0.227, 0.25, -0.096, 0.007],
					[0.557, 0.258, 0.273, -0.104, 0.003],
				],
				side,
				detailed,
			),
		);
		// Второстепенные маховые накрывают друг друга от локтя к запястью.
		for (let i = 0; i < 10; i++) {
			const t = i / 9;
			feather(
				inner,
				b(-0.008 - 0.125 * t, 0.023 + 0.079 * t, 0.03 + 0.465 * t),
				b(0.303 - 0.085 * t, 0.009 + 0.065 * t, 0.105 + 0.55 * t),
				0.081 - 0.022 * t,
				i % 2 ? "#aab1b7" : "#b9c0c6",
				-1,
				1,
			);
		}
		for (let row = 0; row < 2; row++)
			for (let i = 0; i < (detailed ? 13 : 7); i++) {
				const t = i / (detailed ? 12 : 6);
				feather(
					inner,
					b(-0.061 - 0.12 * t, 0.039 + 0.087 * t + row * 0.013, 0.505 * t),
					b(0.115 + 0.095 * (1 - row) - 0.077 * t, 0.044 + 0.085 * t, 0.04 + 0.54 * t),
					0.046 + 0.012 * (1 - row),
					row ? "#9ca6af" : "#a5b0b9",
				);
			}
		// Кисть раскрывает веер первостепенных: наружные имеют чёрное поле и белое зеркало.
		for (let i = 0; i < 10; i++) {
			const t = i / 9;
			feather(
				outer,
				b(0.118 - 0.17 * t, 0.005 + 0.022 * t, 0.018 + 0.17 * t),
				b(
					0.399 - 0.08 * t - 0.065 * Math.sin(Math.PI * t),
					-0.026 - 0.115 * t,
					0.205 + 0.439 * t - 0.032 * T.MathUtils.smoothstep(t, 0.85, 1),
				),
				0.064 - 0.033 * t,
				"#a0aab1",
				t,
				2,
			);
		}
		for (let i = 0; i < (detailed ? 11 : 6); i++) {
			const t = i / (detailed ? 10 : 5);
			feather(
				outer,
				b(-0.045 + 0.055 * t, 0.019 + 0.012 * t, 0.1 * t),
				b(0.231 + 0.057 * t, 0.004 - 0.055 * t, 0.142 + 0.26 * t),
				0.047 - 0.011 * t,
				"#929ea9",
				t * 0.58,
			);
		}
		// Плечевой край и прикрывающие спину лопаточные перья задают ширину корня крыла.
		oval([0.022, 0.071, 0.083 * side], [0.2, 0.074, 0.105], "#a6b1b6");
		for (let i = 0; i < 7; i++) {
			const t = i / 6;
			feather(
				fuselage,
				b(-0.058, 0.135 - 0.044 * t, 0.035 + 0.082 * t),
				b(0.277 - 0.018 * t, 0.079 - 0.039 * t, 0.047 + 0.085 * t),
				0.045,
				"#a5afb5",
			);
		}
		attach(wing, inner);
		attach(hand, outer);
		wing.add(hand);
		group.add(wing);
		wings.push(wing);
		hands.push(hand);
	}
	attach(group, fuselage);
	return { group, wings, hands, tail };
}
