import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, MathUtils, Mesh, MeshBasicMaterial } from "three";

// Рыба длиной 34 см пересекает плоскость маски. Одна сетка с раздвоенным хвостовым плавником.
function makeFish() {
	const points: number[] = [];
	const colours: number[] = [];
	const indices: number[] = [];
	const rings = [[.17,.003],[.135,.024],[.072,.037],[.012,.035],[-.051,.023],[-.102,.008]];
	rings.forEach(([x, radius], i) => {
		for (let j = 0; j < 8; j++) {
			const phase = j * Math.PI / 4;
			points.push(x, Math.cos(phase) * radius, Math.sin(phase) * radius * .57);
			const brightness = (.38 - .29 * Math.cos(phase)) * (i === 1 ? .7 : 1);
			colours.push(.64 * brightness, .81 * brightness, brightness);
			if (i === 0) continue;
			const a = i * 8 + j;
			const b = i * 8 + (j + 1) % 8;
			indices.push(a - 8, a, b, b, b - 8, a - 8);
		}
	});
	for (const side of [-1, 1]) {
		const start = points.length / 3;
		points.push(-.17,.045 * side,0, -.143,0,0, -.088,0,0);
		colours.push(.067,.093,.1, .14,.21,.23, .14,.19,.2);
		indices.push(start, start + 1, start + 2);
	}
	const geometry = new BufferGeometry();
	geometry.setIndex(indices);
	geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
	const position = new Float32BufferAttribute(points, 3);
	geometry.setAttribute("position", position);
	const material = new MeshBasicMaterial({ side: DoubleSide, vertexColors: true });
	return { geometry, position, points, material };
}

export function GuardianFish({ elapsed, clock, reducedMotion }: {
	elapsed: { readonly current: number };
	clock: { readonly value: number };
	reducedMotion: boolean;
}) {
	const fish = useMemo(makeFish, []);
	const ref = useRef<Mesh>(null);
	useEffect(() => () => {
		fish.geometry.dispose();
		fish.material.dispose();
	}, [fish]);
	useFrame(() => {
		const body = ref.current;
		if (!body) return;
		const s = elapsed.current;
		body.visible = s > 63 && s < 88;
		if (!body.visible) return;
		const t = reducedMotion ? 0 : clock.value;
		const p = s - 75;
		const shimmer = Math.sin(.68 * t + .34 * p);
		body.position.set(48 + p * 1.06 + shimmer * .51, -208.61 + p * .084 + .17 * Math.cos(t * .93), -97.15 + .35 * shimmer);
		body.rotation.set(.16 * shimmer, .39 * Math.sin(.99 * t), .08 + .1 * shimmer);
		const light = .12 + .59 * Math.pow(.5 + .5 * shimmer, 3);
		const fade = MathUtils.smoothstep(s, 63, 69) * (1 - MathUtils.smoothstep(s, 82, 88));
		body.scale.setScalar(fade);
		fish.material.color.setRGB(light, light, light);
		for (let i = 0; i < fish.position.count; i++) {
			const x = fish.points[i * 3];
			const bend = Math.max(0, .066 - x);
			fish.position.setZ(i, fish.points[i * 3 + 2] + .98 * bend * bend * Math.sin(t * 15 + x * 25));
		}
		fish.position.needsUpdate = true;
	});
	return <mesh name="Guardian silver fish" visible={false} ref={ref} geometry={fish.geometry} material={fish.material} />;
}
