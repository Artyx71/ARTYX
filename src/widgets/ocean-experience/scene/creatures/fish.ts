import * as T from "three";

type Point = [number, number, number];
type Section = [number, number, number, number];
const herring: Section[] = [
	[-0.56, 0.037, 0.012, 0.012],
	[-0.51, 0.025, 0.052, 0.036],
	[-0.44, 0.02, 0.094, 0.058],
	[-0.34, 0.018, 0.133, 0.088],
	[-0.25, 0.007, 0.153, 0.096],
	[-0.12, 0.004, 0.165, 0.1],
	[0.02, 0.005, 0.15, 0.089],
	[0.15, 0.004, 0.117, 0.064],
	[0.28, 0.008, 0.069, 0.04],
	[0.39, 0.018, 0.028, 0.021],
	[0.425, 0.018, 0.023, 0.016],
];
const cod: Section[] = [
	[-0.56, -0.012, 0.043, 0.032],
	[-0.49, 0.002, 0.088, 0.076],
	[-0.39, 0.01, 0.128, 0.108],
	[-0.26, 0.013, 0.162, 0.127],
	[-0.12, 0.023, 0.149, 0.114],
	[0.02, 0.03, 0.128, 0.091],
	[0.16, 0.029, 0.105, 0.075],
	[0.28, 0.026, 0.084, 0.058],
	[0.41, 0.026, 0.044, 0.032],
];
const tau = Math.PI * 2;
export function fishGeometry(species: "herring" | "cod", detailed = true) {
	const benthic = species === "cod";
	const sections = benthic ? cod : herring;
	const vertices: number[] = [],
		colors: number[] = [],
		indices: number[] = [],
		marks: number[] = [];
	const pale = new T.Color(benthic ? "#c7be98" : "#e8e8d5");
	const flank = new T.Color(benthic ? "#9b9274" : "#b4c6c4");
	const back = new T.Color(benthic ? "#585747" : "#375963");
	const silver = new T.Color("#e5e3c9"),
		ink = new T.Color("#293735"),
		tissue = new T.Color(benthic ? "#999376" : "#a1b4ae");
	const shade = new T.Color();
	function vertex(x: number, y: number, z: number, color: T.Color, alpha = 1, mark = 0) {
		vertices.push(x, y, z);
		colors.push(color.r, color.g, color.b, alpha);
		marks.push(mark);
		return marks.length - 1;
	}
	function shape(x: number) {
		const after = sections.findIndex((k) => k[0] >= x);
		if (after < 1) return after === 0 ? sections[0] : sections[sections.length - 1];
		const a = sections[after - 1],
			b = sections[after],
			t = (x - a[0]) / (b[0] - a[0]);
		return [x, ...[1, 2, 3].map((k) => T.MathUtils.lerp(a[k], b[k], t))];
	}
	function surface(x: number, y: number) {
		const [, cy, ry, rz] = shape(x);
		return rz * Math.sqrt(Math.max(0.015, 1 - ((y - cy) / ry) ** 2));
	}
	const sides = detailed ? 24 : 12;
	for (let i = 0; i < sections.length; i++) {
		const [x, cy, ry, rz] = sections[i];
		for (let j = 0; j < sides; j++) {
			const a = (tau * j) / sides,
				u = Math.cos(a);
			shade
				.copy(flank)
				.lerp(pale, T.MathUtils.smoothstep(-u, -0.05, 0.9))
				.lerp(back, T.MathUtils.smoothstep(u, 0.22, 0.88));
			if (!benthic) shade.lerp(silver, 0.3 * Math.exp(-((u - 0.15) ** 2) / 0.025));
			vertex(x, cy + ry * u, rz * Math.sin(a), shade, 1, benthic ? 2 : 1);
			const n = i * sides + j,
				m = i * sides + ((j + 1) % sides);
			if (i + 1 < sections.length) indices.push(n, m, n + sides, m, m + sides, n + sides);
		}
	}
	for (let k = 1; k < sides - 1; k++) {
		indices.push(0, k + 1, k);
		const tail = (sections.length - 1) * sides;
		indices.push(tail, tail + k, tail + k + 1);
	}
	// Обводы жаберной крышки, рта и боковой линии следуют выпуклой поверхности рыбы.
	function stripe(side: number, pts: number[][], width: number, c: T.Color, lift = 0.002) {
		const start = marks.length;
		for (let j = 0; j < pts.length; j++) {
			const [x, y] = pts[j],
				next = pts[Math.min(j + 1, pts.length - 1)],
				prev = pts[Math.max(0, j - 1)];
			const dx = next[0] - prev[0],
				dy = next[1] - prev[1],
				len = Math.hypot(dx, dy) || 1;
			for (const k of [-1, 1]) {
				const px = x - (k * width * dy) / len,
					py = y + (k * width * dx) / len;
				vertex(px, py, side * (surface(px, py) + lift), c);
			}
			const n = start + j * 2;
			if (j) indices.push(n - 2, n - 1, n, n - 1, n + 1, n);
		}
	}
	function fin(baseA: Point, baseB: Point, outer: Point[], rays: number) {
		const start = marks.length;
		const across = detailed ? rays * 3 : Math.max(outer.length - 1, 3);
		for (let j = 0; j <= across; j++) {
			const t = j / across,
				p = t * (outer.length - 1),
				i = Math.min(outer.length - 2, Math.floor(p)),
				f = p - i;
			const root = baseA.map((v, k) => T.MathUtils.lerp(v, baseB[k], t));
			const tip = outer[i].map((v, k) => T.MathUtils.lerp(v, outer[i + 1][k], f));
			const ray = detailed && j % 3 === 0;
			for (const s of [0, 0.54, 1]) {
				const q = s * (ray ? 1 : 0.976);
				shade.copy(tissue).multiplyScalar(ray ? 0.68 : 1.04);
				vertex(
					T.MathUtils.lerp(root[0], tip[0], q),
					T.MathUtils.lerp(root[1], tip[1], q),
					T.MathUtils.lerp(root[2], tip[2], q) + 0.006 * Math.sin(Math.PI * q),
					shade,
					ray ? 0.94 : 0.53,
				);
			}
			if (j) {
				const n = start + 3 * j;
				indices.push(
					n - 3,
					n,
					n - 2,
					n - 2,
					n,
					n + 1,
					n - 2,
					n + 1,
					n - 1,
					n - 1,
					n + 1,
					n + 2,
				);
			}
		}
	}
	if (benthic) {
		fin(
			[0.36, 0.05, 0],
			[0.36, -0.008, 0],
			[
				[0.53, 0.107, 0],
				[0.6, 0.077, 0],
				[0.502, 0.019, 0],
				[0.6, -0.063, 0],
				[0.53, -0.084, 0],
			],
			12,
		);
		for (const [a, b, h] of [
			[-0.25, -0.083, 0.235],
			[-0.048, 0.13, 0.217],
			[0.165, 0.34, 0.165],
		]) {
			const ha = shape(a),
				hb = shape(b);
			fin(
				[a, ha[1] + ha[2] - 0.01, 0],
				[b, hb[1] + hb[2] - 0.014, 0],
				[
					[a, ha[1] + ha[2], 0],
					[a + 0.047, h, 0],
					[b - 0.027, h - 0.025, 0],
					[b, hb[1] + hb[2], 0],
				],
				7,
			);
		}
	} else {
		fin(
			[0.375, 0.047, 0],
			[0.375, -0.012, 0],
			[
				[0.604, 0.167, 0],
				[0.558, 0.073, 0],
				[0.499, 0.022, 0],
				[0.566, -0.061, 0],
				[0.6, -0.126, 0],
			],
			16,
		);
		fin(
			[-0.115, 0.158, 0],
			[0.092, 0.125, 0],
			[
				[-0.104, 0.171, 0],
				[-0.045, 0.246, 0],
				[0.02, 0.212, 0],
				[0.115, 0.14, 0],
			],
			9,
		);
	}
	// У сайки два раздельных анальных плавника; корни следуют брюшному профилю.
	for (const [a, b, depth] of benthic
		? [[-0.06, 0.135, 0.038], [0.17, 0.35, 0.038]]
		: [[0.134, 0.325, 0.045]]) {
		const ha = shape(a), hb = shape(b);
		fin(
			[a, ha[1] - ha[2] + 0.004, 0],
			[b, hb[1] - hb[2] + 0.004, 0],
			[
				[a, ha[1] - ha[2], 0],
				[a + 0.036, ha[1] - ha[2] - depth, 0],
				[b - 0.025, hb[1] - hb[2] - depth * 0.7, 0],
				[b, hb[1] - hb[2], 0],
			],
			benthic ? 5 : 8,
		);
	}
	for (const side of [-1, 1]) {
		fin(
			[-0.313, 0.009, side * surface(-0.313, 0.009)],
			[-0.282, -0.056, side * surface(-0.282, -0.056)],
			[
				[-0.183, 0.012, side * 0.131],
				[-0.122, -0.067, side * (benthic ? 0.22 : 0.17)],
				[-0.19, -0.095, side * 0.147],
			],
			8,
		);
		// Брюшные плавники сайки расположены впереди грудных, у горла.
		if (detailed || benthic) {
			const a = benthic ? -0.325 : -0.03;
			const b = benthic ? -0.273 : 0.04;
			const ha = shape(a), hb = shape(b);
			const ya = ha[1] - ha[2] * 0.91, yb = hb[1] - hb[2] * 0.91;
			fin(
				[a, ya, side * surface(a, ya)],
				[b, yb, side * surface(b, yb)],
				[
					[a + 0.012, ya - 0.022, side * 0.061],
					[b + 0.072, yb - (benthic && !detailed ? 0.026 : 0.032), side * 0.081],
					[b + 0.055, yb - 0.019, side * 0.04],
				],
				5,
			);
			if (benthic)
				stripe(
					side,
					[
						[-0.295, 0.05],
						[-0.17, 0.06],
						[-0.05, 0.045],
						[0.1, 0.031],
						[0.31, 0.025],
					],
					0.0018,
					silver,
				);
		}
		const ex = -0.43,
			ey = benthic ? 0.048 : 0.058,
			er = benthic ? 0.037 : 0.029;
		const start = marks.length,
			steps = detailed ? 18 : benthic ? 8 : 6;
		for (const [r, c, depth] of [
			[1.15, flank, 0.002],
			[0.99, new T.Color("#797966"), 0.0035],
			[0.85, new T.Color("#b6b798"), 0.0046],
			[0.54, new T.Color("#303a37"), 0.0058],
			[0.018, ink, 0.0074],
		] as const) {
			// Дальняя сельдь сохраняет радужку и зрачок при упрощённой окружности глаза.
			if (!detailed && !benthic && r === 0.99) continue;
			for (let j = 0; j < steps; j++) {
				const a = (tau * j) / steps,
					x = ex + er * r * Math.cos(a),
					y = ey + er * r * Math.sin(a);
				const n = vertex(x, y, side * (surface(x, y) + depth), c),
					m = n - j + ((j + 1) % steps);
				if (n - start >= steps) indices.push(n - steps, m - steps, n, m - steps, m, n);
			}
		}
		if (detailed) {
			const x = ex - 0.009,
				y = ey + 0.009;
			const n = vertex(x - 0.005, y - 0.002, side * (surface(x, y) + 0.009), silver);
			vertex(x + 0.002, y + 0.005, side * (surface(x, y) + 0.009), silver);
			vertex(x + 0.006, y - 0.002, side * (surface(x, y) + 0.009), silver);
			indices.push(n, n + 1, n + 2);
		}
	}
	const geo = new T.BufferGeometry().setIndex(indices);
	geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
	geo.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
	geo.setAttribute("scaleMask", new T.Float32BufferAttribute(marks, 1));
	geo.computeVertexNormals();
	return geo;
}

type FishMaterialOptions = {
	authored?: T.MeshStandardMaterial;
	stableIndex?: boolean;
	variant?: boolean;
};

export function fishMaterial(swim: { value: number }, cod = false, options?: FishMaterialOptions) {
	const material = options?.authored?.clone() ?? new T.MeshStandardMaterial({
		vertexColors: true,
		metalness: cod ? 0.03 : 0.19,
		roughness: cod ? 0.63 : 0.37,
		side: T.DoubleSide,
		transparent: true,
		forceSinglePass: true,
	});
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uSwim = swim;
		const instanceIndex = options?.stableIndex ? "faunaIndex" : "float(gl_InstanceID)";
		const cadence = cod ? "6.15" : "9.65";
		const bendStart = cod ? "-.21" : ".012";
		const amplitude = cod ? ".127" : ".098";
		shader.vertexShader =
			"uniform float uSwim; attribute float scaleMask; varying vec3 vFishSkin; varying float vScaleMask;\n" +
			(options?.stableIndex ? "attribute float faunaIndex;\n" : "") +
			(options?.variant ? "varying float vFishVariant;\n" : "") +
			shader.vertexShader.replace(
				"#include <beginnormal_vertex>",
				`#include <beginnormal_vertex>
				// Боковая волна идёт от оси корпуса к стеблю и только затем к хвостовому плавнику.
				float phase=fract(sin(${instanceIndex}*45.71+1.3)*1918.41)*6.2832;
				${options?.variant ? `
				vFishVariant=fract(sin(${instanceIndex}*31.79+.31)*1194.13);
				vec2 fishProfile=mix(vec2(.91,.88),vec2(1.07,1.12),vFishVariant);
				objectNormal.yz/=fishProfile;` : ""}
				float effort=.82+.18*sin(.67*uSwim+phase);
				float stroke=uSwim*(${cadence}+.53*cos(phase))+phase;
				float wave=stroke-position.x*4.6;
				float reach=.616-(${bendStart});
				float t=clamp((position.x-(${bendStart}))/reach,0.,1.);
				float taper=${amplitude}*effort*pow(t,.8);
				float envelope=t*taper;
				float waveSin=sin(wave);
				float slope=1.8*taper*waveSin/reach-4.6*envelope*cos(wave);
				float c=inversesqrt(1.+slope*slope), s=slope*c;
				mat2 tailTurn=mat2(c,s,-s,c);
				objectNormal.xz=tailTurn*objectNormal.xz;
				#ifdef USE_TANGENT
					objectTangent.xz=tailTurn*objectTangent.xz;
				#endif`,
			).replace("#include <begin_vertex>", `#include <begin_vertex>
				vFishSkin=position; vScaleMask=scaleMask;
				${options?.variant ? "transformed.yz*=fishProfile;" : ""}
				// Угол локального сечения сохраняет толщину тела, хвост слегка укорачивает проекцию оси.
				transformed.xz+=tailTurn*vec2(0.,transformed.z)-vec2(0.,transformed.z);
				transformed.z+=envelope*waveSin;
				transformed.x-=t*.016*waveSin*waveSin;`);
		if (options?.authored) {
			if (options.variant) {
				shader.fragmentShader = "varying float vFishVariant; varying vec3 vFishSkin;\n" + shader.fragmentShader
					.replace("#include <map_fragment>", `#include <map_fragment>
						// Вариант закреплён за индексом рыбы, включая смену порядка видимых экземпляров.
						float flank=(1.-smoothstep(.041,.095,abs(vFishSkin.y+.005)))
							*smoothstep(-.31,-.23,vFishSkin.x)*(1.-smoothstep(.26,.41,vFishSkin.x));
						diffuseColor.rgb*=mix(vec3(.72,.83,.90),vec3(.91,.91,.85),vFishVariant);
					`)
					.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
						// Чешуя отражает направленный свет узко на боку, плавники сохраняют свою карту.
						roughnessFactor=clamp(mix(roughnessFactor,roughnessFactor*.72,flank)
							+flank*(vFishVariant-.5)*.1,.23,1.);
					`);
			}
			return;
		}
		shader.fragmentShader =
			"varying vec3 vFishSkin; varying float vScaleMask;\n" +
			shader.fragmentShader
				.replace(
					"#include <color_fragment>",
					`#include <color_fragment>
			vec2 uv=vFishSkin.xy*vec2(45.,54.);
			uv.x+=.5*mod(floor(uv.y),2.);
			vec2 cell=fract(uv)-.5;
			float dist=length((cell+vec2(.26,0.))*vec2(1.,1.28));
			float aa=max(.024,fwidth(dist));
			float scaleEdge=(1.-smoothstep(.02,.02+aa,abs(dist-.52)))*(1.-smoothstep(.18,.65,max(fwidth(uv.x),fwidth(uv.y))));
			float onSkin=smoothstep(.1,.95,vScaleMask);
			float sidePigment=onSkin*smoothstep(-.329,-.302,vFishSkin.x);
			float y=vFishSkin.y;
			float gill=vFishSkin.x-(-.303-3.65*pow(abs(y-.012),2.)-.10*y);
			float border=1.-smoothstep(.001,.005+fwidth(gill),abs(gill));
			float window=smoothstep(-.104,-.072,y)*(1.-smoothstep(.083,.117,y))*onSkin;
			diffuseColor.rgb*=1.-.34*border*window;
			diffuseColor.rgb+=vec3(.06,.076,.066)*exp(-pow(abs(gill+.015)*53.,2.))*window;
			float gape=y-(.011-.47*(vFishSkin.x+.518)+3.*pow(abs(vFishSkin.x+.485),2.));
			float mouth=(1.-smoothstep(.0007,.0035+fwidth(gape),abs(gape)))*(1.-smoothstep(-.481,-.455,vFishSkin.x));
			diffuseColor.rgb*=1.-.39*mouth*onSkin;
			diffuseColor.rgb*=1.-sidePigment*scaleEdge*.145;
			${
				cod
					? `float mottle=sin(vFishSkin.x*33.+sin(vFishSkin.y*47.)*1.5)*cos(vFishSkin.y*57.+vFishSkin.x*6.);
			diffuseColor.rgb*=1.-sidePigment*smoothstep(-.21,.75,mottle)*smoothstep(-.089,.085,vFishSkin.y)*.35;`
					: ""
			}
		`,
				)
				.replace(
					"#include <lights_fragment_end>",
					`#include <lights_fragment_end>
			reflectedLight.directSpecular *= vec3(.92,.98,1.)*(1.+sidePigment*(.80+.69*scaleEdge)*${cod ? ".21" : "1."});`,
				);
	};
	material.customProgramCacheKey = () =>
		options?.authored ? `authored-fish-material-v4-${cod ? "cod" : "herring"}-${Number(Boolean(options.variant))}` :
			`${cod ? "cod" : "herring"}-scales${options?.stableIndex ? "-index" : ""}`;
	return material;
}
