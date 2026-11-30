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

function headContour(x: number, s: number) {
	const rostrum = 1 - T.MathUtils.smoothstep(x, -4.5, -2.5);
	return s > 0 ? T.MathUtils.lerp(s, Math.pow(s, .73), rostrum) : s;
}

// Сечения задают высоту центра, полуоси и характерную плоскую верхнюю челюсть.
function body(sections: Ring[], size: number, whale: boolean) {
	const vertices: number[] = [],
		colors: number[] = [],
		indices: number[] = [];
	const profile = new T.CatmullRomCurve3(sections.map(([x, y, h]) => new T.Vector3(x, y, h)));
	const widths = new T.CatmullRomCurve3(sections.map(([x, y, , w]) => new T.Vector3(x, y, w)));
	const low = new T.Color(whale ? "#c5c6b8" : "#f1f4ec");
	const high = new T.Color(whale ? "#455353" : "#3e6573");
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
			const throat = whale
				? (1 - T.MathUtils.smoothstep(s, -0.16, -0.005)) *
					(1 - T.MathUtils.smoothstep(ring.x, -1.2, 1.8))
				: 0;
			// Восемнадцать вентральных складок разрешаются сеткой и идут вдоль горла к пупку.
			const grooves = (0.5 + 0.5 * Math.cos(a * 36 + 0.12 * Math.sin(3 * u))) ** 3;
			const radius = 1 - 0.038 * throat * grooves;
			const y = ring.y + (whale ? headContour(ring.x, s) : s) * Math.max(0.007, ring.z) * radius;
			vertices.push(ring.x, y, co * Math.max(0.007, width) * radius);
			const mottling = 0.045 * Math.sin(38 * u + 4 * a) * Math.cos(18 * a - 21 * u);
			c.copy(low).lerp(
				high,
				T.MathUtils.smoothstep(s + mottling, whale ? -0.17 : -0.26, whale ? 0.22 : 0.46),
			);
			if (whale) c.multiplyScalar(1 + 2.5 * mottling - throat * (0.52 * grooves + 0.05));
			else
				c.multiplyScalar(
					1 +
						0.25 * Math.exp(-((s - 0.05) ** 2) / 0.002) +
						0.045 * Math.cos(u * 132 + 2 * a),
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

const whaleProfile: Ring[] = [
	[-6.4, 0.45, 0.01, 0.015],
	[-6.2, 0.42, 0.25, 0.60],
	[-5.55, 0.34, 0.52, 1.13],
	[-4.62, 0.20, 0.87, 1.38],
	[-3.25, 0.1, 1.24, 1.55],
	[-1.7, 0.03, 1.48, 1.63],
	[0.08, -0.03, 1.51, 1.5],
	[1.7, -0.065, 1.21, 1.12],
	[3.2, 0.035, 0.88, 0.69],
	[4.7, 0.2, 0.57, 0.31],
	[5.9, 0.24, 0.36, 0.21],
	[6.85, 0.26, 0.18, 0.16],
	[7.28, 0.29, 0.05, 0.07],
];

export function whaleSkin(clock: { value: number }, authored?: T.MeshStandardMaterial, cinematic = false) {
	const material = authored?.clone() ?? new T.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.62,
		metalness: 0.025,
		side: T.DoubleSide,
	});
	material.onBeforeCompile = (shader) => {
		shader.uniforms.wakeTime = clock;
		shader.vertexShader =
			"varying vec3 oceanPoint; varying vec3 skinPoint;\n" +
			shader.vertexShader.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\n skinPoint=position;",
			);
		shader.vertexShader = shader.vertexShader.replace(
			"#include <project_vertex>",
			"#include <project_vertex>\n oceanPoint=(modelMatrix*vec4(transformed,1.)).xyz;",
		);
		shader.fragmentShader =
			`
			uniform float wakeTime;
			varying vec3 oceanPoint;
			varying vec3 skinPoint;
			float skinHash(vec3 p){
				p=fract(p*.3183099+vec3(.12,.27,.37));p+=dot(p,p.yxz+19.31);return fract((p.x+p.y)*p.z);
			}
			float skinNoise(vec3 p){
				vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
				return mix(mix(mix(skinHash(i),skinHash(i+vec3(1,0,0)),f.x),
					mix(skinHash(i+vec3(0,1,0)),skinHash(i+vec3(1,1,0)),f.x),f.y),
					mix(mix(skinHash(i+vec3(0,0,1)),skinHash(i+vec3(1,0,1)),f.x),
					mix(skinHash(i+vec3(0,1,1)),skinHash(i+vec3(1,1,1)),f.x),f.y),f.z);
			}
		` +
			shader.fragmentShader.replace(
				"#include <color_fragment>",
					`#include <color_fragment>
			${authored ? "vec3 bakedSkin=diffuseColor.rgb;" : ""}
			vec3 p=skinPoint; float broad=skinNoise(p*1.75);
			float marbling=skinNoise(p*4.8+broad*1.9);
			float grit=skinNoise(p*49.0);
			float pale=smoothstep(.40,.79,broad*.64+.36*marbling);
			diffuseColor.rgb *= .84+.23*marbling+.17*pale+.16*grit;
			diffuseColor.rgb+=vec3(.024,.030,.027)*pale*pale*(.3+.7*grit);
			float flank=smoothstep(-.65,.58,p.y)*(1.-smoothstep(.45,1.5,p.y));
			float fold=skinNoise(vec3(p.x*1.65,p.y*15.,p.z*8.)+broad*.8);
			float healed=smoothstep(.67,.79,fold)*smoothstep(.51,.72,marbling)*flank;
			diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.35,.33),.27*healed);
			float freckle=smoothstep(.64,.82,grit)*smoothstep(.45,.73,marbling);
			diffuseColor.rgb+=vec3(.065,.072,.064)*freckle;
			${authored ? `diffuseColor.rgb=mix(bakedSkin,diffuseColor.rgb,.63);
			diffuseColor.rgb+=vec3(.014,.023,.027)*smoothstep(-1.1,.28,p.y)*(.72+.28*pale);` : ""}
			vec2 water=oceanPoint.xz*vec2(.64,.81)+vec2(.13,-.095)*wakeTime;
			float swell=skinNoise(vec3(water*.68,wakeTime*.045));
			float folds=skinNoise(vec3(water*1.8+swell*2.1,wakeTime*.08));
			float mottled=smoothstep(.32,.69,swell)*smoothstep(.27,.73,folds);
			float streak=1.-smoothstep(.015,.12,abs(folds-.48));
			float lit=smoothstep(-.2,1.15,p.y)*smoothstep(-32.,-6.,oceanPoint.y);
			diffuseColor.rgb*=1.+.26*(mottled-.26)*lit;
			diffuseColor.rgb+=vec3(.013,.027,.029)*lit*streak*mottled;
			${cinematic ? `
			float wetPatches=smoothstep(.30,.77,marbling*.71+grit*.29);
			float forehead=(1.-smoothstep(-4.68,-2.26,p.x))*smoothstep(-.82,.5,p.y);
			float healedMottle=smoothstep(.56,.78,broad*.6+marbling*.4)*forehead;
			float melanism=skinNoise(p*vec3(1.1,2.8,2.3)+vec3(3.7,0.,1.2));
			float mottling=smoothstep(.23,.79,melanism*.72+marbling*.28);
			vec3 pigment=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.23,.66,.11))),.38);
			pigment*=.72+.40*mottling;
			pigment+=vec3(.030,.024,.018)*healedMottle;
			float oldLesion=healed*smoothstep(.44,.67,melanism)*(.46+.54*forehead);
			pigment=mix(pigment,vec3(.19,.18,.155),.38*oldLesion);
			diffuseColor.rgb=mix(diffuseColor.rgb,pigment,cinematicWater.x);` : ""}
		`,
			);
		if (cinematic) shader.fragmentShader = shader.fragmentShader.replace(
			"#include <roughnessmap_fragment>",
			`#include <roughnessmap_fragment>
			float skinRoughness=clamp(roughnessFactor+.21-.19*wetPatches+.14*oldLesion,.51,.97);
			roughnessFactor=mix(roughnessFactor,skinRoughness,cinematicWater.x);`,
		).replace(
			"#include <normal_fragment_maps>",
			`#include <normal_fragment_maps>
			if(cinematicWater.x>0.){
				// Микрорельеф закреплён в координатах кожи и затухает при недостаточном экранном разрешении.
				vec3 px=dFdx(skinPoint), py=dFdy(skinPoint);
				float pixel=max(length(px),length(py));
				float structure=skinNoise(skinPoint*vec3(20.,32.,26.)+vec3(0.,melanism,3.));
				float height=(structure-.5)*.0027*(.42+.58*mottling);
				vec2 gradient=vec2(dFdx(height),dFdy(height));
				vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
				vec3 gx=cross(sy,normal), gy=cross(normal,sx);
				float det=dot(sx,gx)*faceDirection;
				float micro=(1.-smoothstep(.019,.056,pixel))*cinematicWater.x;
				normal=normalize(normal*max(abs(det),1e-8)-sign(det)*(gradient.x*gx+gradient.y*gy)*micro);
			}`,
		);
	};
	if (authored) material.customProgramCacheKey = () => "whale-skin-authored";
	return material;
}

// Плавник собран из аэродинамических сечений с выпуклой спинкой и тонкой задней кромкой.
function foil(pectoral: boolean, side: number) {
	const positions: number[] = [],
		colors: number[] = [],
		idx: number[] = [];
	const dark = new T.Color("#33474b"),
		light = new T.Color("#c1ccc4"),
		shade = new T.Color();
	const rows = 56,
		ring = 18;
	for (let row = 0; row <= rows; row++) {
		const t = row / rows,
			taper = Math.sqrt(Math.max(0.00001, 1 - t * t));
		const width = pectoral
			? (1.26 + 0.73 * Math.sin(Math.PI * t)) * taper
			: (1.13 + 0.47 * Math.sin(Math.PI * t)) * taper;
		const axis = pectoral ? -0.23 + 0.42 * t + 2.54 * t * t : -0.34 + 0.42 * t + 1.81 * t * t;
		const lobes = pectoral
			? 0.125 * (0.5 + 0.5 * Math.cos(47 * t + 3 * t * t)) * Math.sin(t * Math.PI) ** 0.6
			: 0;
		const y = pectoral
			? -0.18 - 2.0 * t + 0.28 * Math.sin(Math.PI * 2 * t)
			: 0.08 + 0.25 * t * t - 0.15 * Math.sin(Math.PI * t);
		for (let k = 0; k < ring; k++) {
			const a = (k / ring) * tau,
				chord = (1 + Math.cos(a)) / 2;
			const leading = axis - lobes;
			const trailing =
				axis + width + (pectoral ? 0 : 0.08 * Math.sin(50 * t) * Math.sin(t * Math.PI));
			positions.push(
				T.MathUtils.lerp(leading, trailing, chord),
				y +
					Math.sin(a) * width * (0.1 + 0.08 * (1 - chord)) +
					0.08 * width * Math.sin(chord * Math.PI),
				side * t * (pectoral ? 4.3 : 3.15),
			);
			const mottle =
				Math.sin(t * 37 + 1.7 * Math.sin(chord * 20)) * Math.cos(chord * 15 + t * 9);
			const ivory = pectoral
				? 0.44 + 0.36 * t + 0.22 * (1 - chord) + 0.24 * mottle - 0.32 * Math.exp(-t * 8)
				: 0.13 + 0.18 * (1 - Math.sin(a)) + 0.15 * t + 0.12 * mottle;
			shade.copy(dark).lerp(light, T.MathUtils.clamp(ivory, 0, 1));
			colors.push(shade.r, shade.g, shade.b);
			if (row < rows) {
				const n = row * ring + k,
					m = row * ring + ((k + 1) % ring);
				if (side > 0) idx.push(n, m, n + ring, m, m + ring, n + ring);
				else idx.push(n, n + ring, m, m, n + ring, m + ring);
			}
		}
	}
	return mesh(positions, idx, colors);
}

export function makeWhale(clock = { value: 0 }) {
	const material = whaleSkin(clock);
	const group = new T.Group();
	group.name = "Humpback whale";
	const hull = new T.Mesh(body(whaleProfile, 104, true), material);
	group.add(hull);
	const dorsal = blade(
		[
			[0.48, 1.2, 0],
			[1.12, 1.33, 0],
			[1.87, 1.59, 0],
			[2.31, 1.78, 0],
			[2.66, 1.67, 0],
			[2.49, 1.49, 0],
			[2.48, 1.22, 0],
			[2.65, 1.06, 0],
			[3.28, 0.83, 0],
		],
		[2.1, 1.28, 0],
		"#36494d",
		"#46565c",
		0,
	);
	const dorsalPos = dorsal.attributes.position;
	dorsalPos.setZ(dorsalPos.count - 2, 0.14);
	dorsalPos.setZ(dorsalPos.count - 1, -0.14);
	dorsal.computeVertexNormals();
	dorsal.translate(-2.16, 0, 0);
	const dorsalFin = new T.Mesh(dorsal, material);
	dorsalFin.position.x = 2.16;
	group.add(dorsalFin);
	const flukes = new T.Group();
	flukes.position.set(6.36, 0.24, 0);
	const flippers: T.Group[] = [];
	for (const side of [-1, 1]) {
		flukes.add(new T.Mesh(foil(false, side), material));
		const fin = new T.Group();
		fin.position.set(-2.6, -0.32, 1.17 * side);
		fin.add(new T.Mesh(foil(true, side), material));
		flippers.push(fin);
		group.add(fin);
	}
	group.add(flukes);

	const headSpine = new T.CatmullRomCurve3(whaleProfile.map(([x, y, h]) => new T.Vector3(x, y, h)));
	const headWidth = new T.CatmullRomCurve3(whaleProfile.map(([x, y, , w]) => new T.Vector3(x, y, w)));
	// Бугорки, глаза и губа следуют той же сплайн-поверхности, что и корпус.
	const surface = (x: number, angle: number) => {
		let low = 0, high = 1;
		for (let i = 0; i < 24; i++) {
			const u = (low + high) / 2;
			if (headSpine.getPoint(u).x < x) low = u;
			else high = u;
		}
		const u = (low + high) / 2,
			ring = headSpine.getPoint(u),
			width = headWidth.getPoint(u).z;
		return new T.Vector3(x, ring.y + headContour(x, Math.sin(angle)) * ring.z, Math.cos(angle) * width);
	};
	const features: T.BufferGeometry[] = [];
	const mouthCreases: T.Mesh[] = [];
	const form = new T.Object3D();
	const detail = (p: T.Vector3, scale: Point, pigment: string, angle = 0) => {
		const geo = new T.SphereGeometry(1, 14, 9);
		form.position.copy(p);
		form.scale.fromArray(scale);
		form.rotation.set(0, 0, angle);
		form.updateMatrix();
		geo.applyMatrix4(form.matrix);
		const color = new T.Color(pigment),
			data = [];
		for (let v = 0; v < geo.attributes.position.count; v++)
			data.push(color.r, color.g, color.b);
		geo.setAttribute("color", new T.Float32BufferAttribute(data, 3));
		features.push(geo);
	};
	for (const side of [-1, 1]) {
		const at = (x: number, a: number) => {
			const p = surface(x, a);
			p.z *= side;
			return p;
		};
		for (let i = 0; i < 9; i++) {
			const t = i / 8,
				angle = 0.29 + 0.25 * t + 0.11 * Math.sin(i * 2.6);
			const p = at(-6.22 + 3.31 * t, angle);
			detail(p, [0.105 + 0.045 * t, 0.085 + 0.027 * t, 0.085 + 0.024 * t], "#475657");
			if (i % 3 !== 2) {
				for (let j = 0; j < 3; j++) {
					const pos = p
						.clone()
						.add(
							new T.Vector3(
								0.063 * Math.cos(j * 2.4),
								0.04 * Math.sin(j * 2.4),
								side * 0.071,
							),
						);
					detail(pos, [0.028, 0.025, 0.018], j === 1 ? "#797b6a" : "#a49d88");
				}
			}
		}
		// Две овальные створки дыхала утоплены в невысоких валиках темени.
		const crown = at(-3.03, 1.39);
		detail(crown, [.244, .065, .092], "#536064", .07);
		crown.y += .047;
		detail(crown, [.168, .023, .048], "#202e32", .07);
		const eye = at(-2.85, 0.21);
		eye.z += side * 0.018;
		detail(eye, [0.21, 0.115, 0.058], "#3b4a4e", -0.08);
		eye.z += side * 0.044;
		detail(eye, [0.087, 0.068, 0.032], "#101e20");
		eye.z += side * 0.027;
		eye.y += 0.019;
		detail(eye, [0.02, 0.015, 0.008], "#b0cac6");
		const lip = Array.from({ length: 32 }, (_, i) => {
			const t = i / 31;
			const p = at(-6.35 + 3.47 * t, 0.075 - 0.15 * Math.sin(t * Math.PI));
			p.z += side * 0.032;
			return p;
		});
		const crease = new T.Mesh(
			new T.TubeGeometry(new T.CatmullRomCurve3(lip), 48, 0.018, 7, false),
			new T.MeshStandardMaterial({ color: "#172729", roughness: 0.7 }),
		);
		group.add(crease);
		mouthCreases.push(crease);
		for (let i = 0; i < 4; i++) {
			const p = at(-5.94 + i * 0.41, Math.PI * 0.455 + Math.sin(i * 5) * 0.04);
			p.z += side * 0.035;
			detail(p, [0.094, 0.066, 0.097], "#66716d");
		}
	}
	const details = mergeGeometries(features);
	for (const part of features) part.dispose();
	const headDetails = new T.Mesh(details, material);
	group.add(headDetails);
	setWhaleBodyMorphs(hull.geometry);
	hull.updateMorphTargets();
	const lobes = flukes.children as T.Mesh[];
	for (const lobe of lobes) {
		setWhaleFlukeMorph(lobe.geometry);
		lobe.updateMorphTargets();
	}
	group.traverse((part) => {
		if (part instanceof T.Mesh) part.receiveShadow = true;
	});
	hull.name = "humpback_body";
	flukes.name = "flukes";
	return { group, hull, flukes, flippers, lobes, dorsalFin, headDetails, mouthCreases };
}

function tailWave(x: number, phase: number) {
	const u = Math.max(0, (x + 1.95) / 8.31);
	return 1.29 * u ** 1.65 * Math.sin(phase - 1.38 * u);
}

export function setWhaleBodyMorphs(geometry: T.BufferGeometry) {
	const { position, normal } = geometry.attributes;
	const offsets = [];
	const normalOffsets = [];
	// Синусная и косинусная формы задают общий гребок для геометрии любого LOD.
	for (const phase of [Math.PI / 2, 0]) {
		const offset = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
		const normalOffset = new T.BufferAttribute(new Float32Array(normal.count * 3), 3);
		for (let i = 0; i < position.count; i++) {
			const x = position.getX(i);
			const dy = tailWave(x, phase);
			const slope = (tailWave(x + 0.002, phase) - dy) / 0.002;
			offset.setXYZ(i, 0, dy, 0);
			normalOffset.setXYZ(i, -slope * normal.getY(i), 0, 0);
		}
		offsets.push(offset);
		normalOffsets.push(normalOffset);
	}
	geometry.morphTargetsRelative = true;
	geometry.morphAttributes.position = offsets;
	geometry.morphAttributes.normal = normalOffsets;
}

export function setWhaleFlukeMorph(geometry: T.BufferGeometry) {
	const position = geometry.attributes.position;
	const bent = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
	for (let i = 0; i < position.count; i++) {
		bent.setXYZ(i, 0, 0.35 * (Math.abs(position.getZ(i)) / 3.15) ** 1.6, 0);
	}
	geometry.morphTargetsRelative = true;
	geometry.morphAttributes.position = [bent];
}

export function swimPose(whale: ReturnType<typeof makeWhale>, phase: number, effort = 1, bank = 0) {
	const stroke = phase + 0.12 * Math.sin(phase + 0.34);
	whale.hull.morphTargetInfluences![0] = effort * Math.sin(stroke);
	whale.hull.morphTargetInfluences![1] = effort * Math.cos(stroke);
	const y = tailWave(6.36, stroke),
		slope = (tailWave(6.361, stroke) - y) * 1000;
	whale.flukes.position.y = 0.24 + effort * y;
	whale.flukes.rotation.z = Math.atan(effort * slope);
	const dorsalY = tailWave(2.16, stroke);
	whale.dorsalFin.position.y = effort * dorsalY;
	whale.dorsalFin.rotation.z = Math.atan(effort * (tailWave(2.161, stroke) - dorsalY) * 1000);
	for (const lobe of whale.lobes)
		lobe.morphTargetInfluences![0] = effort * Math.sin(stroke - 2.37);
	whale.flippers.forEach((fin, i) => {
		const side = i === 0 ? -1 : 1;
		fin.rotation.set(
			bank * .42 + side *
				(0.085 +
					0.11 * (1 - effort) +
					(0.07 + effort * 0.17) * Math.sin(stroke - 0.74 + i * 0.27)),
			side * (0.04 + effort * 0.095) * Math.cos(stroke - 0.9),
			(0.025 + effort * 0.06) * Math.sin(stroke - 0.61),
		);
	});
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
