import { useEffect, useMemo } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	Box3,
	BufferGeometry,
	Camera,
	Color,
	DynamicDrawUsage,
	Float32BufferAttribute,
	Frustum,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	MathUtils,
	Matrix4,
	MeshStandardMaterial,
	Object3D,
	Vector3,
} from "three";
import { floorHeight } from "./layout";
import { FaunaLoader, faunaPart, geometryInLocalSpace, seabedFaunaLodPaths } from "../assets/fauna-loader";

type Clock = { value: number };
type Random = () => number;
const tau = Math.PI * 2;
const up = new Vector3(0, 1, 0);
const vec = (x: number, y: number, z: number) => new Vector3(x, y, z);

function random(seed: number): Random {
	return () => {
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
}

type Section = {
	point: Vector3;
	radius: number;
	color: string;
	bend?: number;
};
const ring = (point: Vector3, radius: number, color: string, bend = 0): Section => ({
	point,
	radius,
	color,
	bend,
});

class Surface {
	private points: number[] = [];
	private indices: number[] = [];
	private colors: number[] = [];
	private details: number[] = [];
	private color = new Color();
	constructor(private coarse = false) {}

	// У открытой полости внутреннюю стенку продолжают те же кольца в обратном направлении.
	tube(sections: Section[], sides: number, porous = 0, axis?: Vector3, lobes = 0) {
		if (this.coarse) {
			if (sections.every((section) => section.radius < 0.013)) return;
			sides = Math.max(3, Math.ceil(sides * 0.55));
			sections = sections.filter((_, i) => i === 0 || i === sections.length - 1 || i % 2 === 0);
		}
		const start = this.points.length / 3;
		const direction = axis ?? sections.at(-1)!.point.clone().sub(sections[0].point).normalize();
		const u = direction
			.clone()
			.cross(Math.abs(direction.z) < 0.85 ? vec(0, 0, 1) : up)
			.normalize();
		const v = direction.clone().cross(u).normalize();
		const phase = sections[0].point.x * 19 + sections[0].point.z * 17;
		for (let row = 0; row < sections.length; row++) {
			const section = sections[row];
			this.color.set(section.color);
			for (let j = 0; j < sides; j++) {
				const angle = (tau * j) / sides;
				const radius =
					section.radius *
					(1 + lobes * (Math.sin(3 * angle + phase) + 0.46 * Math.sin(5 * angle - phase)));
				const a = Math.cos(angle) * radius,
					b = Math.sin(angle) * radius;
				this.points.push(
					section.point.x + u.x * a + v.x * b,
					section.point.y +
						u.y * a +
						v.y * b +
						(porous > 0.9
							? radius * 0.23 * Math.sin(angle * 4 + phase) +
								radius * 0.1 * Math.sin(angle * 7 - phase)
							: 0),
					section.point.z + u.z * a + v.z * b,
				);
				const multiplier = 0.94 + 0.06 * Math.sin(angle * 3 + phase + 0.43 * row);
				this.colors.push(
					this.color.r * multiplier,
					this.color.g * multiplier,
					this.color.b * multiplier,
				);
				this.details.push(section.bend ?? 0, porous);
				if (!row) continue;
				const previous = start + (row - 1) * sides,
					next = (j + 1) % sides;
				this.indices.push(
					previous + j,
					previous + next,
					previous + j + sides,
					previous + next,
					previous + next + sides,
					previous + j + sides,
				);
			}
		}
	}

	finish() {
		const geo = new BufferGeometry();
		geo.setAttribute("position", new Float32BufferAttribute(this.points, 3));
		geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
		geo.setAttribute("tissue", new Float32BufferAttribute(this.details, 2));
		geo.setIndex(this.indices);
		geo.computeVertexNormals();
		geo.computeBoundingSphere();
		return geo;
	}
}

function rubble(mesh: Surface, rng: Random, radius: number) {
	for (let i = 0; i < 7; i++) {
		const angle = i * 2.4,
			distance = Math.sqrt(i / 7) * radius;
		const center = vec(Math.cos(angle) * distance, -0.055, Math.sin(angle) * distance);
		const width = (0.19 + 0.24 * rng()) * radius;
		mesh.tube(
			[
				ring(center, width * 0.85, "#343e3b"),
				ring(center.clone().add(vec(0.025, width * 0.34, 0.006)), width, "#52605a"),
				ring(center.clone().add(vec(-0.014, width * 0.69, 0.02)), width * 0.54, "#666b60"),
				ring(center.clone().add(vec(-0.036, width * 0.73, 0.02)), 0.001, "#697064"),
			],
			9,
			0.16,
			up,
			0.14,
		);
	}
}

function calyx(mesh: Surface, start: Vector3, axis: Vector3, scale: number, extended: boolean) {
	const point = (h: number) => start.clone().addScaledVector(axis, h * scale);
	mesh.tube(
		[
			ring(start, 0.021 * scale, "#8f8a77"),
			ring(point(0.062), 0.031 * scale, "#a79f87"),
			ring(point(0.109), 0.048 * scale, "#c9bfab"),
			ring(point(0.132), 0.052 * scale, "#e1d8c3"),
			ring(point(0.128), 0.042 * scale, "#b2a78d"),
			ring(point(0.103), 0.024 * scale, "#7d7664"),
			ring(point(0.095), 0.001 * scale, "#635e51"),
		],
		7,
		0.11,
		axis,
		0.085,
	);
	if (!extended) return;
	const u = axis
		.clone()
		.cross(vec(1, 0, 0))
		.normalize();
	const v = axis.clone().cross(u);
	for (let i = 0; i < 6; i++) {
		const angle = (i * tau) / 6;
		const offset = u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle));
		const middle = point(0.172).addScaledVector(offset, 0.057 * scale);
		mesh.tube(
			[
				ring(point(0.122).addScaledVector(offset, 0.035 * scale), 0.007 * scale, "#c7b6a0"),
				ring(middle, 0.006 * scale, "#e2d1bb", 0.16),
				ring(point(0.178).addScaledVector(offset, 0.088 * scale), 0.0005, "#e8d9c5", 0.4),
			],
			3,
		);
	}
}

function coral(seed: number, detailed: boolean, coarse: boolean) {
	const mesh = new Surface(coarse),
		rng = random(seed);
	rubble(mesh, rng, 0.53);
	const branch = (start: Vector3, axis: Vector3, length: number, radius: number, depth: number) => {
		const middle = start.clone().addScaledVector(axis, length * 0.47);
		middle.x += length * (rng() - 0.5) * 0.19;
		const end = start.clone().addScaledVector(axis, length);
		end.z += length * (rng() - 0.5) * 0.29;
		const branched = depth > 0;
		mesh.tube(
			[
				ring(start, radius, depth > 1 ? "#626959" : "#a69f89"),
				ring(middle, radius * 0.85, depth > 1 ? "#93927c" : "#beb59d"),
				ring(end, radius * 0.61, branched ? "#aaa18b" : "#d8ccb2"),
			],
			6,
			0.13,
		);
		const facing = rng() * tau;
		const opening = vec(Math.cos(facing) * 0.7, 0.82, Math.sin(facing) * 0.7).normalize();
		if (!coarse) calyx(mesh, middle, opening, 0.65 + rng() * 0.26, false);
		if (!branched) {
			calyx(mesh, end, axis, 0.8 + rng() * 0.3, detailed && rng() > 0.7);
			return;
		}
		const yaw = Math.atan2(axis.z, axis.x);
		for (const hand of [-1, 1]) {
			const angle = yaw + hand * (0.45 + rng() * 1.05);
			const spread = 0.32 + rng() * 0.88;
			const next = vec(
				axis.x * 0.38 + Math.cos(angle) * spread,
				0.49 + 0.59 * rng(),
				axis.z * 0.38 + Math.sin(angle) * spread,
			).normalize();
			branch(
				hand === 1 ? end : middle.clone().lerp(end, 0.53),
				next,
				length * (0.56 + rng() * 0.29),
				radius * 0.72,
				depth - 1,
			);
		}
	};
	for (let i = 0; i < (detailed ? 6 : 5); i++) {
		const angle = i * 2.4 + rng() * 0.5,
			reach = 0.38 + 0.67 * rng();
		const start = vec(0.19 * Math.cos(angle), 0.055, 0.19 * Math.sin(angle));
		const axis = vec(
			reach * Math.cos(angle),
			0.75 + rng() * 0.37,
			reach * Math.sin(angle),
		).normalize();
		branch(start, axis, 0.31 + rng() * 0.23, 0.051 + rng() * 0.018, 2);
	}
	return mesh.finish();
}

function gorgonian(coarse: boolean) {
	const mesh = new Surface(coarse),
		rng = random(927);
	rubble(mesh, rng, 0.39);
	for (let branch = 0; branch < 7; branch++) {
		const s = (branch - 3) / 3,
			length = 1.05 + 0.63 * (1 - s * s) + rng() * 0.35;
		const path = (t: number) =>
			vec(
				s * (0.15 * t + 0.98 * Math.pow(t, 1.46)) +
					0.08 * Math.sin(t * 4 + branch) * t + 0.07 * Math.sin(branch * 1.2 + t * 3) * t * t,
				length * t + 0.05,
				0.16 * Math.sin(branch * 2 + t * 4) * t,
			);
		mesh.tube(
			[
				ring(path(0), 0.04, "#655349"),
				ring(path(0.22), 0.035, "#806a59", 0.02),
				ring(path(0.5), 0.023, "#9a7963", 0.09),
				ring(path(0.77), 0.014, "#b19176", 0.19),
				ring(path(1), 0.002, "#bea28a", 0.3),
			],
			6,
		);
		// Тонкие перемычки связывают соседние лучи колонии в неровную сетку.
		if (branch > 0) {
			for (let j = 2; j < 8; j++) {
				const t = j * 0.115,
					base = path(t);
				const end = base
					.clone()
					.add(vec(-(0.045 + 0.31 * Math.pow(t, 1.46)), 0.09 + 0.1 * rng(), 0.025));
				const middle = base
					.clone()
					.lerp(end, 0.48)
					.add(vec(0.01, 0.045, -0.014));
				mesh.tube(
					[
						ring(base, 0.009, "#ab8b71", 0.15 * t),
						ring(middle, 0.007, "#bd9d81", 0.3 * t),
						ring(end, 0.004, "#bda48e", 0.32 * t),
					],
					4,
				);
			}
		}
		for (let j = 0; j < 9; j++) {
			const t = 0.16 + j * 0.09,
				side = j % 2 === 0 ? 1 : -1;
			const base = path(t),
				dx = side * (0.05 + 0.14 * Math.sin(Math.PI * t)),
				dy = 0.12 + 0.11 * rng();
			const elbow = base.clone().add(vec(dx * 0.57, dy * 0.33, 0.029 * side));
			const tip = base.clone().add(vec(dx, dy, 0.055 * (rng() - 0.5)));
			mesh.tube(
				[
					ring(base, 0.013, "#90745e", 0.13 * t),
					ring(elbow, 0.0085, "#b48f74", 0.29 * t),
					ring(tip, 0.001, "#cbb195", 0.43 * t),
				],
				5,
			);
			for (let n = 1; n < 4; n++) {
				const point = elbow.clone().lerp(tip, n / 4);
				mesh.tube(
					[
						ring(point, 0.005, "#b29576", 0.27 * t),
						ring(
							point.clone().add(vec(side * 0.03, 0.035, 0.012)),
							0.001,
							"#d3bba1",
							0.43 * t,
						),
					],
					4,
				);
			}
		}
	}
	return mesh.finish();
}

function sponges(vase: boolean, seed: number, coarse: boolean) {
	const mesh = new Surface(coarse),
		rng = random(seed);
	rubble(mesh, rng, vase ? 0.4 : 0.55);
	const count = vase ? 2 : 7;
	for (let i = 0; i < count; i++) {
		const angle = i * 2.4,
			distance = i === 0 ? 0 : 0.21 + 0.11 * rng();
		const start = vec(Math.cos(angle) * distance, 0.016, Math.sin(angle) * distance);
		const axis = vec(0.15 * Math.cos(angle), 0.95, 0.22 * Math.sin(angle)).normalize();
		const height = (vase ? 1.13 : 0.81) * (1 - (0.49 * i) / count) * (0.68 + 0.38 * rng());
		const width = (vase ? 0.27 : 0.135) * (0.7 + 0.35 * rng());
		const p = (h: number) =>
			start
				.clone()
				.addScaledVector(axis, h * height)
				.add(vec(0.08 * h * h * Math.cos(angle), 0, 0.02 * h * h));
		mesh.tube(
			[
				ring(p(0), width * 0.55, "#5a583e"),
				ring(p(0.18), width * (vase ? 0.63 : 0.81), "#7e7254"),
				ring(p(0.44), width * (vase ? 0.93 : 1.06), "#9d8d69"),
				ring(p(0.69), width * (vase ? 1.15 : 0.93), "#b2a37e"),
				ring(p(0.93), width * (vase ? 1.12 : 0.72), "#c1b18d"),
				ring(p(1), width * (vase ? 1.15 : 0.70), "#d5c9a5"),
				ring(p(1), width * (vase ? 0.98 : 0.51), "#ae9f7c"),
				ring(p(0.92), width * (vase ? 0.92 : 0.46), "#7f7357"),
				ring(p(0.64), width * (vase ? 0.72 : 0.34), "#544935"),
				ring(p(0.45), 0.003, "#3e382d"),
			],
			vase ? 22 : 13,
			0.96,
			axis,
			vase ? 0.155 : 0.11,
		);
	}
	return mesh.finish();
}

function anemone(detailed: boolean, coarse: boolean) {
	const mesh = new Surface(coarse),
		rng = random(418);
	rubble(mesh, rng, 0.29);
	mesh.tube(
		[
			ring(vec(0, 0, 0), 0.16, "#615451"),
			ring(vec(-0.014, 0.14, 0), 0.119, "#916f65"),
			ring(vec(0.008, 0.27, 0.013), 0.105, "#92786e"),
			ring(vec(0.015, 0.319, 0.01), 0.144, "#a28175"),
			ring(vec(0.014, 0.347, 0.01), 0.183, "#baa294"),
			ring(vec(0.01, 0.348, 0), 0.017, "#815d56"),
		],
		16,
		0.17,
		up,
		0.065,
	);
	const count = coarse ? 17 : detailed ? 66 : 36;
	for (let i = 0; i < count; i++) {
		// Щупальца образуют четыре венца на ротовом диске.
		const tier = Math.floor((4 * i) / count) / 3,
			a = i * 2.39996 + rng() * 0.13;
		const radius = 0.172 - 0.106 * tier,
			h = 0.103 + 0.088 * tier + 0.050 * rng();
		const x = Math.cos(a),
			z = Math.sin(a);
		const p = (r: number, y: number) => vec(0.015 + x * r, y, 0.01 + z * r);
		mesh.tube(
			[
				ring(p(radius, 0.346), 0.0125, "#a58679"),
				ring(p(radius + 0.02, 0.35 + h * 0.30), 0.009, "#c2a797", 0.25),
				ring(p(radius + 0.038 + 0.048 * (1 - tier), 0.35 + h * 0.77), 0.0055, "#d3bdad", 0.6),
				ring(p(radius + 0.049 + 0.078 * (1 - tier), 0.344 + h), 0.0005, "#e0d1bd", 1),
			],
			4,
		);
	}
	return mesh.finish();
}

function brittleStar(coarse: boolean) {
	const mesh = new Surface(coarse),
		rng = random(7752);
	mesh.tube(
		[
			ring(vec(0, 0.008, 0), 0.047, "#845d4c"),
			ring(vec(0, 0.039, 0), 0.061, "#a57c64"),
			ring(vec(0, 0.049, 0), 0.003, "#c39b7a"),
		],
		10,
		0.27,
		up,
		0.09,
	);
	for (let arm = 0; arm < 5; arm++) {
		const axis = (arm * tau) / 5 + 0.12 * rng(),
			phase = rng() * tau;
		const shield = (r: number, y: number) => vec(r * Math.cos(axis), y, r * Math.sin(axis));
		mesh.tube(
			[
				ring(shield(0.023, 0.046), 0.006, "#bb997c"),
				ring(shield(0.044, 0.045), 0.0115, "#caa68a"),
				ring(shield(0.068, 0.037), 0.003, "#966b56"),
			],
			4,
		);
		const spine: Section[] = [];
		for (let j = 0; j <= 17; j++) {
			const t = j / 17,
				a = axis + 0.33 * Math.sin(t * 5 + phase) * t;
			const point = vec(
				Math.cos(a) * (0.045 + t * 0.39),
				0.025 + 0.012 * Math.sin(t * 7 + phase),
				Math.sin(a) * (0.045 + t * 0.39),
			);
			const radius = 0.025 * (1 - t) + 0.001;
			spine.push(
				ring(point, radius * (j % 2 ? 0.85 : 1), j % 2 ? "#976f5b" : "#b89372", t * 0.11),
			);
			if (coarse || j % 4 !== 2) continue;
			for (const side of [-1, 1]) {
				const length = side * radius * 1.88;
				const tip = point.clone()
					.add(vec(-Math.sin(a) * length, radius * 0.67, Math.cos(a) * length));
				mesh.tube(
					[ring(point, radius * 0.36, "#a58061", t * 0.11), ring(tip, 0.001, "#c2a483", t * 0.11)],
					3,
				);
			}
		}
		mesh.tube(spine, 5, 0.25);
	}
	return mesh.finish();
}

const gardens = [
	[3.2, 13.5, 1.23],
	[16.1, 8.9, 0.96],
	[-7.8, 5.0, 1.03],
	[10.4, 0.95, 0.93],
	[-5.3, -15.4, 0.95],
	[3.2, -12.9, 1.29],
	[-15.3, -4.6, 1.09],
	[16.6, -14.1, 0.89],
	[-9.5, -27.8, 0.98],
	[11.3, -26.1, 0.9],
	[-21.3, -35.7, 1.1],
	[-17.8, -47.6, 0.9],
	[20.5, -47.1, 1.19],
	[1.7, -51.8, 0.95],
	[-3, 3.1, 0.82],
];

function colonyMaterial(clock: Clock, source?: MeshStandardMaterial) {
	const material = source?.clone() ?? new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
	material.onBeforeCompile = (shader) => {
		shader.uniforms.currentTime = clock;
		shader.vertexShader =
			"uniform float currentTime; attribute vec2 tissue, colonyVisibility; varying vec3 shellPoint; varying float poreDensity; varying vec2 vColonyVisibility;\n" +
			shader.vertexShader.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
			shellPoint=position; poreDensity=tissue.y; vColonyVisibility=colonyVisibility;
			float phase=currentTime*.79+dot(instanceMatrix[3].xz,vec2(.41,.33))+position.y*3.7;
			transformed.x+=tissue.x*(.048*sin(phase)+.014*sin(phase*2.6+position.z*8.));
			transformed.z+=tissue.x*.032*cos(phase*.83+position.x*5.);`,
			);
		shader.fragmentShader =
			"varying vec3 shellPoint; varying float poreDensity; varying vec2 vColonyVisibility;\n" +
			shader.fragmentShader.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
			if (vColonyVisibility.y - vColonyVisibility.x < 1.) {
				float pixel = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
				if (pixel < vColonyVisibility.x || pixel >= vColonyVisibility.y) discard;
			}
			vec3 cell=shellPoint*44.;
			vec3 tile=floor(cell);
			vec3 seed=fract(sin(vec3(dot(tile,vec3(17.1,71.7,11.5)),dot(tile,vec3(51.3,43.7,8.1)),dot(tile,vec3(64.5,9.9,27.3))))*4346.74);
			float pore=length(fract(cell)-(.3+.4*seed));
			float resolved=1.-smoothstep(.25,1.2,length(fwidth(cell)));
			vec2 tissueFold=vec2(atan(shellPoint.z+.009,shellPoint.x+.001),shellPoint.y);
			float poreMask=resolved*(1.-smoothstep(.13,.36,pore));
			float pleat=.5+.5*cos(tissueFold.x*23.+2.4*sin(8.*tissueFold.y));
			float ribs=pleat*pleat*pleat*(1.-smoothstep(.03,.26,fwidth(tissueFold.x)));
			diffuseColor.rgb*=1.-poreDensity*(poreMask*.58+.11*ribs);
			diffuseColor.rgb*=.88+.12*smoothstep(.1,.7,shellPoint.y);`,
			);
	};
	return material;
}

const authoredForms = [
	{ name: "coral_31", flex: .24, pores: .28, matched: true },
	{ name: "coral_632", flex: .24, pores: .28, matched: true },
	{ name: "gorgonian", flex: .43, pores: .25 },
	{ name: "vase_sponge", flex: 0, pores: 1, matched: true, portraitRange: 14 },
	{ name: "finger_sponge", flex: 0, pores: 1, matched: true, portraitRange: 14 },
	{ name: "anemone", flex: 1, pores: .13 },
	{ name: "brittle_star", flex: .11, pores: .11 },
];

type ColonyLod = 0 | 1 | 2;
type ColonyPlacement = {
	matrix: Matrix4;
	center: Vector3;
	bounds: Box3;
	detailScale: number;
	target: ColonyLod | null;
	current: ColonyLod | null;
	outgoing: ColonyLod | null;
	elapsed: number;
};

function colonyField(balanced: boolean, clock: Clock, closeModels: Object3D, farModels: Object3D, middleModels: Object3D) {
	const material = colonyMaterial(clock);
	const variants = [
		coral(31, !balanced, false),
		coral(632, false, false),
		gorgonian(false),
		sponges(true, 143, false),
		sponges(false, 255, false),
		anemone(!balanced, false),
		brittleStar(false),
	];
	function authored(root: Object3D, level: ColonyLod, index: number) {
		const { name, flex, pores } = authoredForms[index];
		const mesh = faunaPart(root, `${name}_lod${level}`);
		const geometry = geometryInLocalSpace(mesh);
		geometry.computeBoundingBox();
		const maxY = geometry.boundingBox!.max.y;
		const positions = geometry.getAttribute("position");
		const tissue = new Float32Array(positions.count * 2);
		for (let i = 0; i < positions.count; i++) {
			const y = positions.getY(i);
			const span = name === "brittle_star"
				? MathUtils.smoothstep(Math.hypot(positions.getX(i), positions.getZ(i)), .07, .43)
				: MathUtils.smoothstep(y, name === "anemone" ? .34 : .04, maxY);
			tissue[2 * i] = flex * span;
			tissue[2 * i + 1] = pores;
		}
		geometry.setAttribute("tissue", new Float32BufferAttribute(tissue, 2));
		return { geometry, material: colonyMaterial(clock, mesh.material) };
	}
	for (const model of [closeModels, farModels, middleModels]) model.updateMatrixWorld(true);
	const close = variants.map((_, i) => authored(closeModels, 0, i));
	const far = variants.map((_, i) => authored(farModels, 2, i));
	const middle = variants.map((geometry, i) => authoredForms[i].matched
		? authored(middleModels, 1, i) : { geometry, material });
	const localBounds = variants.map((geometry, index) => {
		geometry.computeBoundingBox();
		return geometry.boundingBox!.clone()
			.union(close[index].geometry.boundingBox!)
			.union(middle[index].geometry.boundingBox!)
			.union(far[index].geometry.boundingBox!).expandByScalar(.10);
	});
	const placements = variants.map(() => [] as ColonyPlacement[]);
	const rng = random(9873);
	for (const [cx, cz, size] of gardens) {
		const count = balanced ? 9 : 15;
		const rotation = rng() * tau;
		for (let i = 0; i < count; i++) {
			const a = i * 2.39996 + rotation,
				scatter = i === 0 ? 0 : (0.75 + Math.sqrt(i / count) * 2.7) * (0.8 + 0.4 * rng());
			const x = cx + Math.cos(a) * scatter,
				z = cz + Math.sin(a) * scatter * 0.72;
			const index =
				i < 3
					? i === 0
						? Math.abs(Math.round(cx)) % 3
						: i - 1
					: Math.floor(rng() * variants.length);
			const object = new Object3D();
			const scale = size * (i === 0 ? 1.49 : 0.44 + rng() * 0.86);
			object.position.set(x, floorHeight(x, z) - 0.055 + (index === 6 ? 0.075 : 0), z);
			object.rotation.set((rng() - 0.5) * 0.085, rng() * tau, (rng() - 0.5) * 0.12);
			object.scale.set(
				scale * (0.9 + 0.23 * rng()),
				scale * (0.85 + 0.42 * rng()),
				scale * (0.85 + 0.27 * rng()),
			);
			object.updateMatrix();
			const geometry = variants[index];
			const bounds = localBounds[index].clone().applyMatrix4(object.matrix);
			const center = geometry.boundingSphere!.center.clone().applyMatrix4(object.matrix);
			placements[index].push({
				matrix: object.matrix, center, bounds,
				detailScale: Math.min(1, Math.max(object.scale.x, object.scale.y, object.scale.z)),
				target: null, current: null, outgoing: null, elapsed: 0,
			});
		}
	}
	const group = new Group();
	group.name = "Cold-water coral gardens";
	const batch = (index: number, level: 0 | 1 | 2, appearance: { geometry: BufferGeometry; material: MeshStandardMaterial }) => {
		const count = placements[index].length;
		const ranges = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
		ranges.setUsage(DynamicDrawUsage);
		appearance.geometry.setAttribute("colonyVisibility", ranges);
		const mesh = new InstancedMesh(appearance.geometry, appearance.material, count);
		mesh.name = `${authoredForms[index].name} LOD ${level}`;
		mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		mesh.frustumCulled = false;
		mesh.receiveShadow = true;
		group.add(mesh);
		return { mesh, ranges };
	};
	const instances = variants.map((_, i) => [
		batch(i, 0, close[i]),
		batch(i, 1, middle[i]),
		batch(i, 2, far[i]),
	]);
	const batches = instances.flat();
	const frustum = new Frustum(),
		viewProjection = new Matrix4(),
		previous = new Matrix4();
	const middleDistance = balanced ? 15 : 20;
	const closeDistance = balanced ? 8 : 11;
	const closeBudget = balanced ? 32000 : 58000;
	const transitionSeconds = .24;
	let transitioning = false;
	function append(index: number, lod: ColonyLod, matrix: Matrix4, min: number, max: number) {
		const { mesh, ranges } = instances[index][lod];
		const slot = mesh.count++;
		mesh.setMatrixAt(slot, matrix);
		ranges.setXY(slot, min, max);
	}
	function select(camera: Camera) {
		const candidates: { index: number; distance: number; specimen: ColonyPlacement }[] = [];
		frustum.setFromProjectionMatrix(viewProjection);
		for (const [i, slots] of placements.entries()) {
			// У общего люка полости губок хорошо читаются даже с более дальнего портретного ракурса.
			const range = balanced ? authoredForms[i].portraitRange ?? closeDistance : closeDistance;
			for (const specimen of slots) {
				specimen.target = null;
				if (!frustum.intersectsBox(specimen.bounds)) continue;
				const distanceSquared = specimen.center.distanceToSquared(camera.position);
				if (distanceSquared > 82 * 82) continue;
				// На мелком экземпляре полипы занимают долю пикселя раньше, чем на метровом.
				const distance = Math.sqrt(distanceSquared) / specimen.detailScale;
				specimen.target = distance < middleDistance ? 1 : 2;
				if (distance < range + (specimen.current === 0 ? .65 : 0))
					candidates.push({ index: i, distance, specimen });
			}
		}
		let triangles = 0;
		candidates.sort((a, b) => a.distance - b.distance);
		for (const { index, specimen } of candidates) {
			const cost = instances[index][0].mesh.geometry.index!.count / 3;
			if (triangles + cost > closeBudget) continue;
			specimen.target = 0;
			triangles += cost;
		}
	}

	function update(camera: Camera, delta: number, animate: boolean) {
		camera.updateMatrixWorld();
		viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		const moved = !previous.equals(viewProjection);
		if (!moved && !transitioning) return;
		if (moved) {
			previous.copy(viewProjection);
			select(camera);
		}
		transitioning = false;
		for (const { mesh } of batches) mesh.count = 0;
		for (const [i, slots] of placements.entries()) {
			for (const specimen of slots) {
				if (!animate || specimen.target === null || specimen.current === null) {
					specimen.current = specimen.target;
					specimen.outgoing = null;
				} else if (specimen.outgoing !== null) {
					specimen.elapsed += delta;
					if (specimen.elapsed >= transitionSeconds) specimen.outgoing = null;
				} else if (specimen.current !== specimen.target) {
					specimen.outgoing = specimen.current;
					specimen.current = specimen.target;
					specimen.elapsed = 0;
				}
				if (specimen.current === null) continue;
				if (specimen.outgoing !== null) {
					const progress = MathUtils.smoothstep(specimen.elapsed, 0, transitionSeconds);
					append(i, specimen.outgoing, specimen.matrix, progress, 1);
					append(i, specimen.current, specimen.matrix, 0, progress);
				} else {
					// Камера может остановиться в середине смены уровня: завершить переход и перепроверить цель.
					append(i, specimen.current, specimen.matrix, 0, 1);
				}
				transitioning ||= specimen.outgoing !== null || specimen.current !== specimen.target;
			}
		}
		for (const { mesh, ranges } of batches) {
			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = mesh.visible;
			ranges.needsUpdate = mesh.visible;
		}
	}
	return {
		group,
		update,
		dispose: () => {
			batches.forEach(({ mesh }) => { mesh.dispose(); mesh.geometry.dispose(); });
			[...close, ...far].forEach(({ material: owned }) => owned.dispose());
			middle.forEach((look, i) => {
				if (look.material === material) return;
				look.material.dispose();
				variants[i].dispose();
			});
			material.dispose();
		},
	};
}

function Gardens({ balanced, time, visible }: { balanced: boolean; time: Clock; visible: boolean }) {
	const [close, far, middle] = useLoader(FaunaLoader, seabedFaunaLodPaths);
	const field = useMemo(
		() => colonyField(balanced, time, close.scene, far.scene, middle.scene),
		[balanced, time, close, far, middle],
	);
	useEffect(() => () => field.dispose(), [field]);
	useFrame(({ camera, gl }, delta) => {
		if (visible) field.update(camera, Math.min(delta, .08), gl.domElement.dataset.sceneReady === "true");
	});
	return <primitive object={field.group} visible={visible} dispose={null} />;
}

export default function Benthos({
	balanced,
	time,
	position,
}: {
	balanced: boolean;
	time: Clock;
	position: number;
}) {
	return <Gardens balanced={balanced} time={time} visible={position > 2.55} />;
}
