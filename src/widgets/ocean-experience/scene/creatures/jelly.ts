import * as T from "three";

const tau = 2 * Math.PI;
export function makeJelly(detailed = true, shallowSkylight = false) {
	const group = new T.Group(),
		bell = new T.Group(),
		strips = new T.Group();
	const profile = [
		[0.002, 0.627],
		[0.16, 0.623],
		[0.34, 0.601],
		[0.53, 0.549],
		[0.71, 0.466],
		[0.86, 0.339],
		[0.956, 0.195],
		[0.996, 0.059],
		[1, -0.036],
		[0.984, -0.105],
		[0.964, -0.147],
		[0.945, -0.127],
		[0.957, -0.055],
		[0.96, 0.047],
		[0.923, 0.17],
		[0.82, 0.286],
		[0.681, 0.373],
		[0.52, 0.418],
		[0.34, 0.443],
		[0.16, 0.451],
		[0.002, 0.453],
	];
	const shell = new T.LatheGeometry(
		profile.map(([r, y]) => new T.Vector2(r, y)),
		detailed ? 160 : 64,
	);
	const pos = shell.attributes.position,
		colors: number[] = [];
	const core = new T.Color("#bda9a4"),
		rim = new T.Color("#d5e9dc"),
		shade = new T.Color();
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i),
			z = pos.getZ(i),
			y = pos.getY(i),
			r = Math.hypot(x, z),
			a = Math.atan2(z, x);
		const hem = 1 - T.MathUtils.smoothstep(y, -0.12, 0.29);
		const arc = 8 * a + 0.12 * Math.sin(4 * a);
		const fringe = hem * (0.029 * Math.cos(arc) + 0.018 * Math.cos(2 * arc + 0.4));
		const ridge = 0.012 * Math.cos(arc) * r + 0.009 * Math.sin(3 * a + 0.2) * r;
		pos.setXYZ(i, x * (1 + ridge), y + fringe, z * (1 + ridge));
		shade.copy(core).lerp(rim, 0.47 + 0.31 * hem + 0.16 * r * Math.cos(arc) ** 8);
		colors.push(shade.r, shade.g, shade.b);
	}
	shell.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
	shell.computeVertexNormals();
	const glass = new T.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.25,
		metalness: 0,
		transparent: true,
		opacity: 0.44,
		side: T.DoubleSide,
		depthWrite: false,
		forceSinglePass: true,
	});
	if (shallowSkylight) glass.defines = { ...glass.defines, SHALLOW_JELLY_SKYLIGHT: 1 };
	glass.onBeforeCompile = (s) => {
		s.vertexShader =
			"varying vec3 jLocal;\n" +
			s.vertexShader.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\n jLocal=position;",
			);
		s.fragmentShader =
			"varying vec3 jLocal;\n" +
			s.fragmentShader.replace(
				"#include <opaque_fragment>",
				`
			float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.0);
			float r=length(jLocal.xz);
			float a=atan(jLocal.x,jLocal.z);
			float ribs=pow(.5+.5*cos(16.*a+.6*sin(3.*a)+.8*r),12.)*r;
			float granular=sin(jLocal.x*183.+sin(jLocal.z*78.))*sin(jLocal.z*149.+jLocal.y*137.);
			granular*=clamp(1.-fwidth(jLocal.x)*100.,0.,1.);
			diffuseColor.a = .115+.33*edge+.08*(1.-r)+.045*ribs;
			outgoingLight += vec3(.105,.149,.13)*(.21+.79*edge+.25*ribs)+.018*granular;
			#ifdef SHALLOW_JELLY_SKYLIGHT
				// Рассеяние от просвета за левой стеной подчёркивает край купола и внутренние каналы.
				vec3 key=normalize(mat3(viewMatrix)*normalize(vec3(-.55,.89,-.37)));
				float lit=.20+.80*max(dot(normal,key),0.);
				float crest=smoothstep(-.12,.20,jLocal.y);
				outgoingLight+=vec3(.36,.61,.69)*lit*(.29*crest+.95*edge+.27*ribs);
				diffuseColor.a += .06*crest + .10*edge*lit;
			#endif
			#include <opaque_fragment>
		`,
			);
	};
	const dome = new T.Mesh(shell, glass);
	dome.name = "gelatinous_umbrella";
	dome.renderOrder = 2;
	bell.add(dome);
	const anatomy: number[] = [];
	function line(points: T.Vector3[], output: number[]) {
		for (let n = 1; n < points.length; n++)
			output.push(...points[n - 1].toArray(), ...points[n].toArray());
	}
	// Каналы лежат в мезоглее: восемь прямых чередуются с восемью разветвлёнными.
	function canalPoint(r: number, angle: number) {
		const inner = profile.slice(12).toReversed();
		const index = Math.max(1, inner.findIndex(([radius]) => radius >= r));
		const [ra, ya] = inner[index - 1], [rb, yb] = inner[index];
		const y = T.MathUtils.lerp(ya, yb, T.MathUtils.clamp((r - ra) / (rb - ra), 0, 1));
		return new T.Vector3(r * Math.cos(angle), y + 0.018, r * Math.sin(angle));
	}
	for (let i = 0; i < 16; i++) {
		const a = (i * tau) / 16;
		line(Array.from({ length: 15 }, (_, j) => canalPoint(0.18 + j / 14 * 0.75, a)), anatomy);
		if (i % 2 === 0) for (const branch of [-1, 1]) {
			line(Array.from({ length: 8 }, (_, j) => {
				const t = j / 7;
				return canalPoint(0.57 + t * 0.36, a + branch * t * 0.11);
			}), anatomy);
		}
	}
	line(Array.from({ length: detailed ? 97 : 49 }, (_, j) =>
		canalPoint(0.93, j / (detailed ? 96 : 48) * tau)), anatomy);
	// Четыре подковообразных органа видны через объёмный купол.
	for (let i = 0; i < 4; i++) {
		const a = (i * Math.PI) / 2,
			center = 0.29;
		const loop = Array.from({ length: 24 }, (_, j) => {
			const p = 0.55 + (j / 23) * (tau - 1.1);
			return new T.Vector3(
				center * Math.cos(a) + 0.16 * Math.cos(p + a),
				0.485 + 0.018 * Math.sin(p),
				center * Math.sin(a) + 0.16 * Math.sin(p + a),
			);
		});
		const curve = new T.CatmullRomCurve3(loop);
		const along = detailed ? 40 : 32, around = detailed ? 10 : 8;
		const organ = new T.TubeGeometry(curve, along, 0.04, around, false),
			vertices = organ.attributes.position;
		const c = new T.Vector3(),
			v = new T.Vector3(),
			colors: number[] = [];
		for (let j = 0; j <= along; j++) {
			const t = j / along,
				thickness = 0.08 + 0.92 * Math.pow(Math.sin(Math.PI * t), 0.52);
			curve.getPointAt(t, c);
			for (let k = 0; k <= around; k++) {
				const index = j * (around + 1) + k;
				v.fromBufferAttribute(vertices, index)
					.sub(c)
					.multiplyScalar(thickness * (1 + 0.13 * Math.sin(16 * Math.PI * t)));
				v.y *= 0.69;
				v.add(c);
				vertices.setXYZ(index, v.x, v.y, v.z);
				shade.set("#c7a993").lerp(rim, 0.16 + 0.11 * Math.cos(t * 65 + i));
				colors.push(shade.r, shade.g, shade.b);
			}
		}
		organ.computeVertexNormals();
		organ.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
		bell.add(
			new T.Mesh(
				organ,
				new T.MeshStandardMaterial({
					vertexColors: true,
					transparent: true,
					opacity: 0.47,
					depthWrite: false,
				}),
			),
		);
	}
	const canalGeo = new T.BufferGeometry().setAttribute(
		"position",
		new T.Float32BufferAttribute(anatomy, 3),
	);
	bell.add(
		new T.LineSegments(
			canalGeo,
			new T.LineBasicMaterial({
				color: "#d5d9bd",
				transparent: true,
				opacity: 0.3,
				depthWrite: false,
			}),
		),
	);
	const threads: number[] = [],
		threadIndices: number[] = [],
		threadColors: number[] = [];
	const silk = new T.Color("#bcafa0");
	const tentacleCount = detailed ? 84 : 40,
		segments = detailed ? 27 : 13;
	for (let i = 0; i < tentacleCount; i++) {
		const a = (i * tau) / tentacleCount + 0.01 * Math.sin(i * 3.7),
			q = Math.sin(i * 37.7);
		const long = i % 7 === 0,
			len = long ? 1.7 + 0.54 * q : 0.36 + 0.32 * (1 + q);
		const offset = threads.length / 3;
		for (let j = 0; j <= segments; j++) {
			const t = j / segments,
				r = 0.954 + t * (0.082 * Math.sin(i + 4 * t) - 0.13 * t);
			const x = r * Math.cos(a) + t * (0.13 * Math.sin(i + 7 * t) + 0.25 * t);
			const y = -0.105 - len * t + 0.029 * Math.cos(16 * a);
			const z = r * Math.sin(a) + t * (0.12 * Math.cos(i * 0.61 + 5 * t) - 0.073 * t);
			const w = (long ? 0.009 : 0.0057) * (1 - 0.84 * t);
			for (let k = 0; k < 3; k++) {
				const angle = (k * tau) / 3;
				threads.push(x + w * Math.cos(angle), y, z + w * Math.sin(angle));
				threadColors.push(silk.r, silk.g, silk.b, 0.35 + 0.42 * (1 - t));
				if (j) {
					const n = offset + j * 3 + k,
						m = offset + j * 3 + ((k + 1) % 3);
					threadIndices.push(n - 3, m - 3, n, m - 3, m, n);
				}
			}
		}
	}
	const filaments = new T.BufferGeometry().setIndex(threadIndices);
	filaments.setAttribute("position", new T.Float32BufferAttribute(threads, 3));
	filaments.setAttribute("color", new T.Float32BufferAttribute(threadColors, 4));
	filaments.computeVertexNormals();
	const veil = new T.Mesh(
		filaments,
		new T.MeshBasicMaterial({
			vertexColors: true,
			transparent: true,
			opacity: 0.61,
			depthWrite: false,
			side: T.DoubleSide,
			forceSinglePass: true,
		}),
	);
	veil.name = "marginal_tentacles";
	const arms: number[] = [],
		indices: number[] = [],
		armColors: number[] = [];
	for (let i = 0; i < 4; i++) {
		const a = (i * tau) / 4;
		const offset = arms.length / 3;
		for (let j = 0; j <= 38; j++) {
			const t = j / 38,
				width = (0.135 + 0.235 * Math.sin(t * Math.PI)) * (1 - 0.88 * t);
			const angle = a + t * 1.15 + 0.12 * Math.sin(t * 15 + i),
				curl = t * (0.13 * Math.sin(t * 6 + i) + 0.23 * t);
			for (let u = 0; u <= 5; u++) {
				const k = (u / 5 - 0.5) * 2,
					ruffle = 0.057 * Math.sin(38 * t + i + Math.abs(k) * 2.6) * k * k;
				// Центральный желоб и складчатые губы читаются при обеих фазах пульса.
				const r = 0.144 + 0.16 * Math.sin(Math.PI * t) + width * k;
				const fringe = Math.abs(k) ** 2,
					fleck = 0.5 + 0.5 * Math.sin(t * 49 + i + 4 * k);
				shade.set("#c2a897").lerp(rim, 0.31 + 0.49 * fringe);
				armColors.push(shade.r, shade.g, shade.b, 0.47 + 0.29 * fringe + 0.09 * fleck);
				arms.push(
					r * Math.cos(angle) + curl,
					-0.04 - (1.65 + 0.27 * Math.sin(3 * i)) * t + ruffle + 0.055 * (1 - k * k) * Math.sin(Math.PI * t),
					r * Math.sin(angle) + 0.06 * Math.sin(t * 8 + i),
				);
				if (j < 38 && u < 5) {
					const n = offset + j * 6 + u;
					indices.push(n, n + 1, n + 6, n + 1, n + 7, n + 6);
				}
			}
		}
	}
	const ribbons = new T.BufferGeometry();
	ribbons.setAttribute("position", new T.Float32BufferAttribute(arms, 3));
	ribbons.setIndex(indices);
	ribbons.computeVertexNormals();
	ribbons.setAttribute("color", new T.Float32BufferAttribute(armColors, 4));
	const oral = new T.Mesh(
		ribbons,
		new T.MeshStandardMaterial({
			vertexColors: true,
			side: T.DoubleSide,
			transparent: true,
			depthWrite: false,
			roughness: 0.49,
			forceSinglePass: true,
		}),
	);
	oral.name = "oral_arms";
	for (const part of [oral, veil]) {
		const geometry = part.geometry;
		const vertex = geometry.attributes.position;
		const forms = [0, Math.PI / 2].map((offset) => {
			const positions: number[] = [];
			for (let i = 0; i < vertex.count; i++) {
				const x = vertex.getX(i),
					y = vertex.getY(i),
					z = vertex.getZ(i);
				const d = Math.max(0, -y - 0.1),
					phase = 0.61 * Math.atan2(z, x) - 1.75 * d + offset;
				positions.push(
					d * (0.135 * Math.cos(phase) + 0.037 * Math.sin(2.3 * d + phase)),
					0.043 * d * Math.sin(phase),
					0.092 * d * Math.sin(phase + 0.85),
				);
			}
			return new T.Float32BufferAttribute(positions, 3);
		});
		geometry.morphAttributes.position = forms;
		geometry.morphTargetsRelative = true;
		part.updateMorphTargets();
		part.renderOrder = 1;
	}
	strips.add(oral, veil);
	bell.name = "mesoglea";
	strips.name = "trailing_tissues";
	group.add(bell, strips);
	return { group, bell, strips, oral, veil };
}

export function jellyStroke(phase: number) {
	const cycle = phase / (2 * Math.PI);
	const t = cycle - Math.floor(cycle);
	// Короткий силовой ход, медленное наполнение купола и пауза между толчками.
	return T.MathUtils.smootherstep(t, 0, .23) * (1 - T.MathUtils.smootherstep(t, .23, .70));
}

export function pulseJelly(jelly: {
	bell: T.Object3D; strips: T.Object3D; oral: T.Mesh; veil: T.Mesh;
}, a: number) {
	const stroke = jellyStroke(a);
	const width = 1 - .108 * stroke;
	jelly.bell.scale.set(width, 1 + .132 * stroke, width);
	jelly.strips.scale.set(width, 1 + .027 * jellyStroke(a - .43), width);
	const oral = jelly.oral.morphTargetInfluences;
	const veil = jelly.veil.morphTargetInfluences;
	if (oral) {
		oral[0] = Math.cos(a - .48);
		oral[1] = Math.sin(a - .48);
	}
	if (veil) {
		veil[0] = Math.cos(a - 1.02);
		veil[1] = Math.sin(a - 1.02);
	}
}
