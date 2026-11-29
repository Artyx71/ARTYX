import {
	type Camera,
	type Material,
	MathUtils,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	PerspectiveCamera,
	Vector2,
} from "three";
import { type makeWhale, setWhaleBodyMorphs, setWhaleFlukeMorph, whaleSkin } from "./anatomy";
import { geometryInLocalSpace } from "../assets/fauna-loader";

type Lod = 0 | 1 | 2;
type Whale = ReturnType<typeof makeWhale>;
type Look = Pick<Mesh, "geometry" | "material">;
const transitionSeconds = .24;

function bindVisibility(material: Material, range: { value: Vector2 }) {
	const compile = material.onBeforeCompile.bind(material);
	const program = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `${program}:whale-lod`;
	material.onBeforeCompile = (shader, renderer) => {
		compile(shader, renderer);
		shader.uniforms.whaleLodRange = range;
		shader.fragmentShader = "uniform vec2 whaleLodRange;\n" + shader.fragmentShader.replace(
			"void main() {",
			`void main() {
				if (whaleLodRange.y - whaleLodRange.x < 1.) {
					float pixel = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
					if (pixel < whaleLodRange.x || pixel >= whaleLodRange.y) discard;
				}`,
		);
	};
}

export function bindWhaleLods(whale: Whale, close: Object3D, distant: Object3D, clock: { value: number }) {
	whale.group.updateMatrixWorld(true);
	close.updateMatrixWorld(true);
	distant.updateMatrixWorld(true);
	const authoredMaterials = [new Map<Material, Material>(), new Map<Material, Material>()];
	const ranges = ([0, 1, 2] as const).map(() => ({ value: new Vector2(0, 1) }));
	const legacyMaterials = new Set<Material>();
	function materials(source: Mesh["material"], lod: Lod): Mesh["material"] {
		const bind = (material: Material) => {
			if (lod === 1) {
				if (!legacyMaterials.has(material)) bindVisibility(material, ranges[1]);
				legacyMaterials.add(material);
				return material;
			}
			const cache = authoredMaterials[lod === 0 ? 0 : 1];
			const cached = cache.get(material);
			if (cached) return cached;
			const owned = lod === 0 && material instanceof MeshStandardMaterial
				? whaleSkin(clock, material) : material.clone();
			bindVisibility(owned, ranges[lod]);
			cache.set(material, owned);
			return owned;
		};
		return Array.isArray(source) ? source.map(bind) : bind(source);
	}
	const targets: [string, Mesh][] = [
		["humpback_body", whale.hull],
		["dorsal_fin", whale.dorsalFin],
		["pectoral_0_mesh", whale.flippers[0].children[0] as Mesh],
		["pectoral_1_mesh", whale.flippers[1].children[0] as Mesh],
		["fluke_blade_0", whale.lobes[0]],
		["fluke_blade_1", whale.lobes[1]],
		["head_details", whale.headDetails],
	];
	const parts = [
		...targets,
		...whale.mouthCreases.map((crease): [null, Mesh] => [null, crease]),
	].map(([name, target]) => {
		const tiers: [Look | null, Look, Look | null] = [null, {
			geometry: target.geometry, material: materials(target.material, 1),
		}, null];
		for (const lod of [0, 2] as const) {
			if (name === null) continue;
			const source = (lod === 0 ? close : distant).getObjectByName(name);
			if (!(source instanceof Mesh)) {
				if (name === "head_details") continue;
				throw new Error(`Горбач LOD ${lod}: отсутствует часть ${name}`);
			}
			const geometry = geometryInLocalSpace(source, target);
			if (target === whale.hull) setWhaleBodyMorphs(geometry);
			if (whale.lobes.includes(target)) setWhaleFlukeMorph(geometry);
			geometry.computeBoundingSphere();
			tiers[lod] = { geometry, material: materials(source.material, lod) };
		}
		const outgoing = new Mesh(target.geometry, target.material);
		outgoing.visible = false;
		outgoing.receiveShadow = target.receiveShadow;
		outgoing.layers.mask = target.layers.mask;
		target.parent?.add(outgoing);
		return { target, outgoing, tiers };
	});

	let current: Lod = 1;
	let transition: { from: Lod; elapsed: number } | null = null;
	whale.group.userData.lod = current;
	function finish() {
		if (!transition) return;
		ranges[current].value.set(0, 1);
		ranges[transition.from].value.set(0, 1);
		for (const { outgoing } of parts) outgoing.visible = false;
		transition = null;
		delete whale.group.userData.lodOpacity;
	}

	function assign(mesh: Mesh, look: Look | null) {
		mesh.visible = look !== null;
		if (!look) return;
		mesh.geometry = look.geometry;
		mesh.material = look.material;
		mesh.updateMorphTargets();
	}

	function activate(lod: Lod) {
		if (lod === current) return;
		current = lod;
		whale.group.userData.lod = lod;
		for (const { target, tiers } of parts) assign(target, tiers[lod]);
	}

	return {
		select(camera: Camera, closeWater: boolean, animate: boolean) {
			if (!(camera instanceof PerspectiveCamera)) return;
			if (!animate || !whale.group.visible) finish();
			if (transition || !whale.group.visible) return;
			const distance = whale.group.position.distanceTo(camera.position);
			// На портрете ширина кадра определяет, сколько пикселей займёт проход поперёк камеры.
			const projectedWidth = 14.5 / (2 * distance * Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect));
			const next = closeWater && projectedWidth >= (current === 0 ? .73 : .82)
				? 0 : projectedWidth < (current === 2 ? .48 : .39) ? 2 : 1;
			if (next === current) return;
			if (animate) {
				transition = { from: current, elapsed: 0 };
				for (const { outgoing, tiers } of parts) assign(outgoing, tiers[current]);
			}
			activate(next);
		},
		updateTransition(delta: number) {
			if (!transition) return;
			transition.elapsed += delta;
			if (transition.elapsed >= transitionSeconds) {
				finish();
				return;
			}
			const progress = MathUtils.smoothstep(transition.elapsed, 0, transitionSeconds);
			// Две сетки делят пиксели непрозрачного кадра и двигаются теми же суставами.
			ranges[current].value.set(0, progress);
			ranges[transition.from].value.set(progress, 1);
			whale.group.userData.lodOpacity = progress;
			for (const { target, outgoing } of parts) {
				if (!outgoing.visible) continue;
				outgoing.position.copy(target.position);
				outgoing.quaternion.copy(target.quaternion);
				outgoing.scale.copy(target.scale);
				const oldMorphs = outgoing.morphTargetInfluences;
				const newMorphs = target.morphTargetInfluences;
				if (oldMorphs && newMorphs)
					for (let i = 0; i < oldMorphs.length; i++) oldMorphs[i] = newMorphs[i];
			}
		},
		dispose() {
			finish();
			activate(1);
			for (const { tiers, outgoing } of parts) {
				outgoing.removeFromParent();
				tiers[0]?.geometry.dispose();
				tiers[2]?.geometry.dispose();
			}
			for (const cache of authoredMaterials)
				for (const material of cache.values()) material.dispose();
		},
	};
}
