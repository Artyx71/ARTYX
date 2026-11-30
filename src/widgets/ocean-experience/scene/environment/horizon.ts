import { BufferGeometry, Float32BufferAttribute, MathUtils } from "three";
import { waves } from "../water/waves";
import { cinematicPreview } from "../assets/cinematic-preview";
import arcticHorizon from "./arctic-horizon.json";

type IceShelf = {
	x: number; z: number; length: number; width: number; height: number; tilt: number;
};

const shelves: IceShelf[] = [
	{ x: -32, z: -81, length: 18, width: 7, height: 3.1, tilt: -.17 },
	{ x: -13, z: -102, length: 10, width: 4, height: 2.45, tilt: .12 },
	{ x: -53, z: -128, length: 27, width: 9, height: 3.65, tilt: .27 },
	{ x: -5.4, z: -61, length: 7.7, width: 4.4, height: 1.55, tilt: -.36 },
	{ x: -71, z: -93, length: 11, width: 4, height: 2.8, tilt: -.32 },
];

// Дальние столовые глыбы имеют разные линии откола и общую сетку для одного вызова отрисовки.
export function horizonIce() {
	const positions: number[] = [];
	const indices: number[] = [];
	for (const [index, shelf] of shelves.entries()) {
		const base = positions.length / 3;
		const columns = 41;
		for (let level = 0; level <= 4; level++) {
			for (let j = 0; j < columns; j++) {
				const a = j / columns * Math.PI * 2;
				const cos = Math.cos(a), sin = Math.sin(a);
				const fracture = .78 + .14 * Math.cos(3 * a + index) + .09 * Math.sin(7 * a - index);
				const tip = Math.max(0, .8 * cos - .3 * sin);
				const taper = [0.78, 1, .96, .85, .47][level];
				const u = shelf.length * .5 * Math.sign(cos) * Math.abs(cos) ** .69 * fracture * taper;
				const v = shelf.width * .5 * Math.sign(sin) * Math.abs(sin) ** .8 * fracture * taper;
				const y = [-1.7, -.13, .33, .79, 1][level] * shelf.height
					* (.72 + .45 * tip + .19 * Math.sin(2 * a + index) + .11 * Math.cos(5 * a));
				positions.push(shelf.x + u * Math.cos(shelf.tilt) - v * Math.sin(shelf.tilt), y,
					shelf.z + u * Math.sin(shelf.tilt) + v * Math.cos(shelf.tilt));
				if (level > 0) {
					const top = base + level * columns + j, next = base + level * columns + (j + 1) % columns;
					indices.push(top, next - columns, top - columns, top, next, next - columns);
				}
			}
		}
		const top = base + 4 * columns;
		for (let j = 1; j < columns - 1; j++) indices.push(top, top + j + 1, top + j);
	}
	const mesh = new BufferGeometry();
	mesh.setAttribute("position", new Float32BufferAttribute(positions, 3));
	mesh.setIndex(indices);
	mesh.computeVertexNormals();
	return mesh;
}

// Один непрерывный участок модели высот образует ближние мысы и хребты за ними.
export function coastline() {
	const points: number[] = [], indices: number[] = [];
	const elevations = arcticHorizon.elevationAboveReference;
	const width = cinematicPreview ? elevations[0].length - 1 : 172;
	const rows = cinematicPreview ? elevations.length - 1 : 10;
	for (let row = 0; row <= rows; row++) {
		for (let j = 0; j <= width; j++) {
			const y = row / rows;
			if (cinematicPreview) {
				const x = (j / width - .57) * 410;
				const edge = MathUtils.smoothstep(Math.min(j, width - j), 0, 8)
					* MathUtils.smoothstep(Math.min(row, rows - row), 0, 5);
				points.push(x, -.65 + elevations[row][j] * edge * .023, -111 - y * 125);
			} else {
				const x = (j / width - .5) * 330;
				const z = -126 - y * 39 + 3.1 * Math.sin(.059 * x + y * 1.1);
				const tooth = .65 * Math.sin(.27*x + row*.31) + .31 * Math.sin(.73*x + row*.21);
				const north = 11.7 * Math.exp(-(((x + 92) / 27) ** 2));
				const sound = 5.4 * Math.exp(-(((x + 39) / 15) ** 2));
				const heights = 2.1 + north + sound + 1.5 * Math.sin(.065 * x + 1.2);
				const ridge = 1 - Math.abs(y - .68) * 1.6;
				points.push(x, -2.6 + Math.max(0, ridge) * (heights + tooth), z);
			}
			if (row && j) {
				const k = row * (width + 1) + j;
				indices.push(k,k-1,k-width-1,k-width-1,k-1,k-width-2);
			}
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(points,3));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

export const horizonFragment = `
#include <fog_pars_fragment>
uniform float time;
${waves}
varying vec3 world;
varying vec3 smoothNormal;
void main() {
	// Дальний берег виден в воздухе. Гребень перекрывает его при погружении объектива.
	if (cameraPosition.y < 1.4 && sightlineThroughSurface(normalize(world-cameraPosition),time) < .035) discard;
	vec3 normal=normalize(smoothNormal);
	#ifdef ARTYX_ARCTIC_COAST
	// На склонах сохраняются выходы тёмной породы и снежные чаши между гребнями.
	float snowCover=smoothstep(.36,.88,normal.y-.11*exp(-.12*max(0.,world.y)));
	snowCover*=smoothstep(-.35,4.8,world.y);
	float sunlight=.64+.36*max(0.,dot(normal,normalize(vec3(-.67,.44,.59))));
	vec3 rock=vec3(.232,.296,.33);
	vec3 snow=vec3(.60,.68,.72);
	vec3 albedo=mix(rock,snow,snowCover)*sunlight;
	#else
	float lee=smoothstep(-.3,.84,normal.y);
	float ridges=.5+.5*sin(world.x*.37-world.z*.45+sin(world.y*.93+world.z*.18));
	float front=dot(world.xz,vec2(.027,-.024))+.22*sin(time*.057)+.011*time;
	float sunlight=smoothstep(.03,.96,cos(front))*.78+.16;
	vec3 salt=mix(vec3(.28,.42,.49),vec3(.58,.68,.70),ridges*.45+.3);
	vec3 snow=mix(vec3(.49,.60,.64),vec3(.86,.89,.88),sunlight);
	vec3 albedo=mix(salt,snow,lee)*(.84+.16*sunlight);
	#endif
	gl_FragColor=vec4(albedo,1.);
	#include <fog_fragment>
}
`;
