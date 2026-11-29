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
			"uniform float currentTime; attribute vec2 tissue; varying vec3 shellPoint; varying float poreDensity;\n" +
			shader.vertexShader.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
			shellPoint=position; poreDensity=tissue.y;
			float phase=currentTime*.79+dot(instanceMatrix[3].xz,vec2(.41,.33))+position.y*3.7;
			transformed.x+=tissue.x*(.048*sin(phase)+.014*sin(phase*2.6+position.z*8.));
			transformed.z+=tissue.x*.032*cos(phase*.83+position.x*5.);`,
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
	{ name: "coral_31", flex: .24, pores: .28 },
	{ name: "coral_632", flex: .24, pores: .28 },
	{ name: "gorgonian", flex: .43, pores: .25 },
	{ name: "vase_sponge", flex: 0, pores: 1 },
	{ name: "finger_sponge", flex: 0, pores: 1 },
	{ name: "anemone", flex: 1, pores: .13 },
	{ name: "brittle_star", flex: .11, pores: .11 },
];


function colonyField(balanced: boolean, clock: Clock, models: Object3D) {
	models.updateMatrixWorld(true);
	const variants = authoredForms.map(({ name, flex, pores }) => {
		const mesh = faunaPart(models, `${name}_lod0`);
		const geometry = geometryInLocalSpace(mesh);
		geometry.computeBoundingBox();
		const bounds = geometry.boundingBox!.clone().expandByScalar(.10);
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
		return { name, geometry, bounds, material: colonyMaterial(clock, mesh.material) };
	});
	const placements = variants.map(() => [] as Placement[]);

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
			const variant = variants[index];
			const bounds = variant.bounds.clone().applyMatrix4(object.matrix);
			placements[index].push({
				matrix: object.matrix, bounds, center: bounds.getCenter(new Vector3()), localBounds: variant.bounds,
				triangles: (variant.geometry.index?.count ?? 0) / 3,
			});
		}
	}
	const group = new Group();
	group.name = "Cold-water coral gardens";
	const batches = variants.map(({ name, geometry, material }, i) => {
		const mesh = new InstancedMesh(geometry, material, placements[i].length);
		mesh.name = `${name} LOD 0`;
		mesh.userData.lod = 0;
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
				for (const [i, available] of placements.entries()) {
					const visible = inView[i];
					visible.length = 0;
					for (const placement of available) {
						if (placement.center.distanceToSquared(camera.position) > 82 * 82 ||
							!frustum.intersectsBox(placement.bounds)) continue;
						visible.push(placement);
						candidates.push(placement);
						triangles += placement.triangles;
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
	const [close] = useLoader(FaunaLoader, seabedFaunaLodPaths);
	const field = useMemo(() => colonyField(balanced, time, close.scene), [balanced, time, close]);
	useEffect(() => () => field.dispose(), [field]);
	const visible = position > 2.55;
	useFrame(({ camera, gl, scene }) => {
		if (visible) field.update(camera, gl, scene);
		else field.pause();
	});
	return <primitive object={field.group} visible={visible} dispose={null} />;
}
