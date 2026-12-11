import { useEffect, useMemo } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	type Box3, type Camera, DynamicDrawUsage, Float32BufferAttribute, Frustum, Group, InstancedMesh,
	MathUtils, Matrix4, type MeshStandardMaterial, Object3D, type Scene, Vector3, type WebGLRenderer,
} from "three";
import { floorHeight } from "./layout";
import { FaunaLoader, faunaPart, geometryInLocalSpace, seabedFaunaLodPaths } from "../assets/fauna-loader";
import { createBenthosOcclusion, type OcclusionColony } from "./benthos-occlusion";

type Clock = { value: number };
type Placement = OcclusionColony & { bounds: Box3; center: Vector3 };
const tau = Math.PI * 2;

function random(seed: number) {
	return () => {
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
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

function colonyMaterial(clock: Clock, source: MeshStandardMaterial) {
	const material = source.clone();
	material.onBeforeCompile = (shader) => {
		shader.uniforms.currentTime = clock;
		shader.vertexShader =
			"uniform float currentTime; attribute vec3 tissue; attribute vec3 _polyp; varying vec3 shellPoint; varying float poreDensity;\n" +
			shader.vertexShader.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
			shellPoint=position; poreDensity=tissue.y;
			float offset=dot(instanceMatrix[3].xz,vec2(.41,.33));
			float phase=currentTime*.79+offset;
			if (tissue.z > 2.5) {
				// У офиуры боковые лучи гребут парами, край луча изгибается с задержкой.
				float span=length(position.xz);
				vec2 ray=position.xz/max(.001,span);
				float stroke=sin(phase*1.63-span*9.);
				float side=ray.y;
				transformed.xz+=tissue.x*vec2(.026*stroke*side*side,-.032*stroke*side);
				transformed.y+=tissue.x*.015*smoothstep(-.3,.9,-stroke)*abs(side);
				transformed.x+=.028*sin(phase*.36);
			} else if (tissue.z > 1.5) {
				// Актиния стягивает щупальца вокруг рта, удерживая основание на субстрате.
				float close=smoothstep(.58,.99,sin(phase*.38));
				transformed.xz-=.35*close*tissue.x*(position.xz-vec2(.014,.012));
				transformed.y-=.065*close*tissue.x;
				transformed.x+=.035*tissue.x*sin(phase+position.y*5.);
			} else if (tissue.z > .5) {
				float bend=phase-position.y*2.2;
				transformed.xz+=tissue.x*vec2(.064*sin(bend),.032*cos(bend+.6));
			}
			if (_polyp.y > .001) {
				float pulse=smoothstep(.48,1.,sin(phase*.91+dot(_polyp,vec3(7.1,4.1,8.3))));
				transformed-=.53*pulse*(position-_polyp);
			}`,
			);
		shader.fragmentShader =
			"varying vec3 shellPoint; varying float poreDensity;\n" +
			shader.fragmentShader.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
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
	{ name: "coral_31", motion: 0, pores: .28 },
	{ name: "coral_632", motion: 0, pores: .28 },
	{ name: "gorgonian", motion: 1, pores: .25 },
	{ name: "vase_sponge", motion: 0, pores: 1 },
	{ name: "finger_sponge", motion: 0, pores: 1 },
	{ name: "anemone", motion: 2, pores: .13 },
	{ name: "brittle_star", motion: 3, pores: .11 },
];


function colonyField(balanced: boolean, clock: Clock, models: Object3D, fieldModels: Object3D, scans?: Object3D) {
	models.updateMatrixWorld(true);
	fieldModels.updateMatrixWorld(true);
	scans?.updateMatrixWorld(true);
	const variants = [models, fieldModels].flatMap((model, tier) => authoredForms.map(({ name, motion, pores }) => {
		const part = `${name}_${tier === 0 ? "lod0" : "field"}`;
		const source = scans?.getObjectByName(part) ? scans : undefined;
		const paragorgia = source && name === "coral_632";
		const mesh = faunaPart(source ?? model, part);
		const geometry = geometryInLocalSpace(mesh);
		geometry.computeBoundingBox();
		const bounds = geometry.boundingBox!.clone().expandByScalar(.10);
		const maxY = geometry.boundingBox!.max.y;
		const positions = geometry.getAttribute("position");
		const tissue = new Float32Array(positions.count * 3);
		if (!geometry.hasAttribute("_polyp"))
			geometry.setAttribute("_polyp", new Float32BufferAttribute(new Float32Array(positions.count * 3), 3));
		for (let i = 0; i < positions.count; i++) {
			const y = positions.getY(i);
			const span = name === "brittle_star"
				? MathUtils.smoothstep(Math.hypot(positions.getX(i), positions.getZ(i)), .07, .43)
				: MathUtils.smoothstep(y, name === "anemone" ? .34 : .04, maxY);
			tissue[3 * i] = span;
			tissue[3 * i + 1] = source ? 0 : pores;
			tissue[3 * i + 2] = paragorgia ? 1 : motion;
		}
		geometry.setAttribute("tissue", new Float32BufferAttribute(tissue, 3));
		const material = colonyMaterial(clock, mesh.material);
		if (source && name === "gorgonian") material.color.setRGB(.82, .62, .48);
		if (paragorgia) material.color.setRGB(.63, .71, .74);
		return { name, geometry, bounds, material };
	}));
	const placements = variants.map(() => [] as Placement[]);

	const rng = random(9873);
	for (const [gardenIndex, [cx, cz, size]] of gardens.entries()) {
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
					: Math.floor(rng() * authoredForms.length);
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
			// Выбор фиксирован для каждого растения и сохраняется на всём маршруте.
			const hero = i === 0 || (gardenIndex < 3 && i < 5);
			const variantIndex = index + (hero ? 0 : authoredForms.length);
			const variant = variants[variantIndex];
			const bounds = variant.bounds.clone().applyMatrix4(object.matrix);
			placements[variantIndex].push({
				matrix: object.matrix, bounds, center: bounds.getCenter(new Vector3()), localBounds: variant.bounds,
				triangles: (variant.geometry.index?.count ?? 0) / 3,
			});
		}
	}
	const group = new Group();
	group.name = "Cold-water coral gardens";
	const batches = variants.map(({ name, geometry, material }, i) => {
		const extra = i >= authoredForms.length ? placements[i - authoredForms.length].length : 0;
		const mesh = new InstancedMesh(geometry, material, placements[i].length + extra);
		mesh.name = `${name} fixed-${i < authoredForms.length ? "hero" : "field"}`;
		mesh.userData.lod = 0;
		mesh.userData.detailRole = i < authoredForms.length ? "hero" : "field";
		mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		mesh.frustumCulled = false;
		mesh.receiveShadow = true;
		mesh.count = 0;
		group.add(mesh);
		return mesh;
	});
	const frustum = new Frustum();
	const viewProjection = new Matrix4();
	const previous = new Matrix4();
	const inView = batches.map(() => [] as Placement[]);
	const candidates: Placement[] = [];
	const occlusion = createBenthosOcclusion();
	let triangles = 0;
	let applied: ReadonlySet<OcclusionColony> | undefined;

	return {
		group,
		update(camera: Camera, renderer: WebGLRenderer, scene: Scene) {
			camera.updateMatrixWorld();
			viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
			const moved = !previous.equals(viewProjection);
			if (moved) {
				previous.copy(viewProjection);
				frustum.setFromProjectionMatrix(viewProjection);
				candidates.length = 0;
				triangles = 0;
				for (const list of inView) list.length = 0;
				for (const [i, available] of placements.entries()) {
					for (const placement of available) {
						const distance = placement.center.distanceToSquared(camera.position);
						if (distance > 51 * 51 ||
							!frustum.intersectsBox(placement.bounds)) continue;
						// Дальние экземпляры используют компактный скан того же вида.
						const lod = i < authoredForms.length && distance > 9 * 9 ? i + authoredForms.length : i;
						inView[lod].push(placement);
						candidates.push(placement);
						triangles += (variants[lod].geometry.index?.count ?? 0) / 3;
					}
				}
			}
			const hidden = occlusion.update(renderer, scene, camera, group, candidates, triangles);
			group.userData.benthosOcclusion = occlusion.status;
			if (!moved && applied === hidden) return;
			applied = hidden;
			group.userData.benthosOccludedCount = hidden.size;
			for (const [i, mesh] of batches.entries()) {
				mesh.count = 0;
				for (const placement of inView[i]) {
					if (!hidden.has(placement)) mesh.setMatrixAt(mesh.count++, placement.matrix);
				}
				mesh.visible = mesh.count > 0;
				mesh.instanceMatrix.needsUpdate = mesh.visible;
			}
		},
		pause() {
			occlusion.invalidate();
			group.userData.benthosOcclusion = "open";
		},
		dispose() {
			occlusion.dispose();
			for (const mesh of batches) {
				mesh.dispose();
				mesh.geometry.dispose();
				mesh.material.dispose();
			}
		},
	};
}

export default function Benthos({ balanced, time, position }: { balanced: boolean; time: Clock; position: number }) {
	const [close, compact, scans] = useLoader(FaunaLoader, seabedFaunaLodPaths);
	const field = useMemo(() => colonyField(balanced, time, close.scene, compact.scene, scans?.scene), [balanced, time, close, compact, scans]);
	useEffect(() => () => field.dispose(), [field]);
	const visible = position > 2.55;
	useFrame(({ camera, gl, scene }) => {
		if (visible) field.update(camera, gl, scene);
		else field.pause();
	});
	return <primitive object={field.group} visible={visible} dispose={null} />;
}
