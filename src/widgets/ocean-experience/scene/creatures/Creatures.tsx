"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { makeWhale, makeFish, makeGull } from "./anatomy";
import { makeJelly } from "./jelly";
import { advanceSchool, makeSchool, schoolDepth, schoolHeight } from "./school";

export type FaunaCue = {
	kind: "whale" | "gull" | "school";
	x: number;
	y: number;
	z: number;
	pan: number;
	pass: number;
};
const gullCount = 5;
const jellyPos = [
	[-3.4, -32, 5, 1.08],
	[6.5, -33, -3, 0.85],
	[1.7, -37, -8, 0.78],
	[-9, -30, -6, 0.61],
];
function buildAnimals(count: number) {
	const root = new T.Group(),
		whale = makeWhale();
	const gulls = Array.from({ length: gullCount }, makeGull);
	const jellies = jellyPos.map(([x, y, z, scale]) => {
		const jelly = makeJelly();
		jelly.group.position.set(x, y, z);
		jelly.group.scale.setScalar(scale);
		return jelly;
	});
	const fish = makeSchool(count);
	const fishMat = new T.MeshStandardMaterial({
		vertexColors: true,
		metalness: 0.25,
		roughness: 0.34,
		side: T.DoubleSide,
	});
	const swim = { value: 0 };
	fishMat.onBeforeCompile = (shader) => {
		shader.uniforms.uSwim = swim;
		shader.vertexShader =
			"uniform float uSwim;\n" +
			shader.vertexShader.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\n transformed.z += smoothstep(0.05,0.59,position.x)*0.095*sin(uSwim*7.0+instanceMatrix[3].x*2.8);",
			);
	};
	const school = new T.InstancedMesh(makeFish(), fishMat, count);
	school.instanceMatrix.setUsage(T.DynamicDrawUsage);
	school.frustumCulled = false;
	school.position.set(0, schoolHeight, schoolDepth);
	root.add(school, whale.group, ...gulls.map((x) => x.group), ...jellies.map((x) => x.group));
	return { root, whale, gulls, jellies, school, fish, swim };
}

export default function Creatures({ position }: { position: number; bridge: boolean }) {
	const width = useThree((s) => s.size.width);
	const count = width < 700 ? 76 : 156;
	const animals = useMemo(() => buildAnimals(count), [count]);
	const input = useMemo(
		() => ({ x: 0, y: 0, remaining: 0, downX: 0, downY: 0, downAt: 0, downId: -1 }),
		[],
	);
	const fixture = useMemo(() => {
		if (process.env.NEXT_PUBLIC_SCENE_TEST !== "1") return null;
		const raw = new URLSearchParams(window.location.search).get("time");
		return raw !== null && Number.isFinite(Number(raw)) ? Math.max(0, Number(raw)) : null;
	}, []);
	const state = useRef({
		time: 0,
		fishTime: 0,
		accumulator: 0,
		lastGull: -10,
		lastSchool: -4,
		pass: 0,
		passTime: 0,
		called: false,
		inWhale: false,
	});
	const tmp = useMemo(
		() => ({
			m: new T.Object3D(),
			r: new T.Raycaster(),
			ndc: new T.Vector2(),
			hit: new T.Vector3(),
			pan: new T.Vector3(),
			plane: new T.Plane(new T.Vector3(0, 0, 1), -schoolDepth),
		}),
		[],
	);
	useEffect(() => {
		const interactive = (target: EventTarget | null) =>
			target instanceof Element &&
			!!target.closest('button,a,dialog,nav,input,[role="dialog"]');
		const point = (e: PointerEvent, duration: number) => {
			input.x = e.clientX;
			input.y = e.clientY;
			input.remaining = duration;
		};
		const move = (e: PointerEvent) => {
			if (interactive(e.target)) {
				input.remaining = 0;
				return;
			}
			if (e.pointerType === "mouse") point(e, Infinity);
			if (
				e.pointerId === input.downId &&
				Math.hypot(e.clientX - input.downX, e.clientY - input.downY) > 9
			)
				input.downId = -1;
		};
		const down = (e: PointerEvent) => {
			if (interactive(e.target)) return;
			input.downX = e.clientX;
			input.downY = e.clientY;
			input.downId = e.pointerId;
			input.downAt = performance.now();
		};
		const up = (e: PointerEvent) => {
			if (
				e.pointerId === input.downId &&
				!interactive(e.target) &&
				performance.now() - input.downAt < 450 &&
				Math.hypot(e.clientX - input.downX, e.clientY - input.downY) < 9
			)
				point(e, 0.35);
			input.downId = -1;
		};
		const clear = () => {
			input.remaining = 0;
			input.downId = -1;
		};
		const leave = (e: PointerEvent) => {
			if (e.pointerType === "mouse" && !e.relatedTarget) clear();
		};
		window.addEventListener("pointermove", move, { passive: true });
		window.addEventListener("pointerdown", down, { passive: true });
		window.addEventListener("pointerup", up, { passive: true });
		window.addEventListener("pointercancel", clear);
		window.addEventListener("pointerout", leave);
		window.addEventListener("blur", clear);
		window.addEventListener("scroll", clear, { passive: true });
		return () => {
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerdown", down);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", clear);
			window.removeEventListener("pointerout", leave);
			window.removeEventListener("blur", clear);
			window.removeEventListener("scroll", clear);
		};
	}, [input]);
	useEffect(
		() => () => {
			animals.root.traverse((obj) => {
				if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
					obj.geometry.dispose();
					const material = obj.material;
					for (const m of Array.isArray(material) ? material : [material]) m.dispose();
				}
			});
			animals.school.dispose();
		},
		[animals],
	);
	useFrame(({ camera, gl }, delta) => {
		if (document.hidden) return;
		const dt = fixture === null ? Math.min(delta, 0.08) : 0,
			s = state.current;
		s.time = fixture ?? s.time + dt;
		const emit = (kind: FaunaCue["kind"], p: T.Vector3) => {
			tmp.pan.copy(p).project(camera);
			window.dispatchEvent(
				new CustomEvent<FaunaCue>("artyx:fauna", {
					detail: {
						kind,
						x: p.x,
						y: p.y,
						z: p.z,
						pan: T.MathUtils.clamp(tmp.pan.x, -1, 1),
						pass: s.pass,
					},
				}),
			);
		};
		const { whale, gulls, jellies, school, fish } = animals;
		gulls.forEach(({ group, wings }, i) => {
			group.visible = position < 1.3;
			if (!group.visible) return;
			const a = s.time * (0.075 + i * 0.009) + i * 1.57 + 0.5;
			group.position.set(
				-4 + Math.cos(a) * 12,
				5 + i * 0.88 + 0.5 * Math.sin(1.9 * a),
				-19 + 7 * Math.sin(a) - i * 1.18,
			);
			group.rotation.set(
				0.14 * Math.cos(a),
				Math.atan2(7 * Math.cos(a), 12 * Math.sin(a)),
				0.05 * Math.sin(a),
			);
			const flap =
				0.08 +
				Math.max(0, Math.sin(s.time * 0.61 + i) - 0.35) * 0.75 * Math.sin(s.time * 6.1 + i);
			wings[0].rotation.x = flap;
			wings[1].rotation.x = -flap;
		});
		if (position < 0.75 && s.time - s.lastGull > 12) {
			emit("gull", gulls[s.pass % gulls.length].group.position);
			s.lastGull = s.time;
		}
		const active = position >= 1.45 && position <= 2.58;
		if (active && !s.inWhale) {
			s.pass++;
			s.called = false;
			s.passTime = 0;
		}
		if (active) s.passTime = fixture ?? s.passTime + dt;
		s.inWhale = active;
		const surface = position < 1.45;
		whale.group.visible = surface || active;
		if (whale.group.visible) {
			const t = surface ? s.time * 0.26 : s.passTime;
			const x = surface ? 2 + Math.sin(t * 0.3) * 6 : 2.75 - 0.72 * t,
				swim = t * 1.05;
			whale.group.position.set(
				x,
				surface ? -6.8 : -10 + 0.36 * Math.sin(t * 0.23),
				surface ? -6 : -2.2 + 1.3 * Math.sin(t * 0.13),
			);
			whale.group.rotation.set(
				0.13 * Math.sin(t * 0.24) + 0.29,
				0.21 + Math.atan2(0.169 * Math.cos(t * 0.13), 0.72),
				-0.12 - 0.045 * Math.cos(t * 0.23),
			);
			whale.hull.morphTargetInfluences![0] = Math.sin(swim);
			whale.flukes.position.y = 0.24 + 0.66 * Math.sin(swim);
			whale.flukes.rotation.z = 0.246 * Math.sin(swim);
			whale.flippers.forEach(
				(fin, i) => (fin.rotation.x = (i === 0 ? 1 : -1) * 0.13 * Math.cos(swim - 0.7)),
			);
			if (fixture === null && active && !s.called && s.passTime >= 1.05) {
				emit("whale", whale.group.position);
				s.called = true;
			}
		}
		jellies.forEach(({ group, bell, strips }, i) => {
			group.visible = position > 2.9 && position < 5.25;
			if (!group.visible) return;
			const a = s.time * 0.9 + i * 1.8;
			group.position.y = jellyPos[i][1] + 0.31 * Math.sin(a * 0.4);
			group.position.x = jellyPos[i][0] + 0.29 * Math.sin(a * 0.32);
			group.rotation.z = 0.14 * Math.sin(a * 0.25) + 0.12;
			bell.scale.set(1 + 0.09 * Math.sin(a), 1 - 0.07 * Math.sin(a), 1 + 0.09 * Math.sin(a));
			strips.rotation.z = 0.12 * Math.sin(a - 0.7);
		});
		school.visible = position > 1.9 && position < 4.65;
		if (!school.visible) {
			input.remaining = 0;
			return;
		}
		let threat: T.Vector3 | null = null;
		if (position > 2.55 && position < 3.5 && input.remaining > 0) {
			const rect = gl.domElement.getBoundingClientRect();
			tmp.ndc.set(
				((input.x - rect.left) / rect.width) * 2 - 1,
				1 - ((input.y - rect.top) / rect.height) * 2,
			);
			tmp.r.setFromCamera(tmp.ndc, camera);
			if (tmp.r.ray.intersectPlane(tmp.plane, tmp.hit)) {
				tmp.hit.sub(school.position);
				threat = tmp.hit;
			}
		}
		input.remaining = Math.max(0, input.remaining - dt);
		if (
			threat &&
			s.time - s.lastSchool > 2.4 &&
			fish.some(
				(f) =>
					Math.hypot(f.p.x - threat!.x, f.p.y - threat!.y, (f.p.z - threat!.z) * 0.35) <
					2.65,
			)
		) {
			tmp.pan.copy(school.position).add(threat);
			emit("school", tmp.pan.clone());
			s.lastSchool = s.time;
		}
		if (fixture !== null && s.fishTime !== fixture) {
			for (let step = 1; step <= 90; step++)
				advanceSchool(fish, fixture - 3 + step / 30, 1 / 30, null);
			s.fishTime = fixture;
		}
		s.accumulator += dt;
		while (s.accumulator >= 1 / 30) {
			s.fishTime += 1 / 30;
			advanceSchool(fish, s.fishTime, 1 / 30, threat);
			s.accumulator -= 1 / 30;
		}
		animals.swim.value = s.time;
		fish.forEach((f, i) => {
			tmp.m.position.copy(f.p);
			const a = f.phase + s.fishTime * 0.145;
			const vx = f.v.x - 0.5 * Math.sin(a),
				vz = f.v.z + 0.34 * Math.cos(a);
			tmp.m.rotation.set(
				0.17 * Math.sin(a * 1.85 + f.noise),
				Math.atan2(vz, -vx),
				-f.v.y * 0.16,
			);
			tmp.m.scale.setScalar(f.size);
			tmp.m.updateMatrix();
			school.setMatrixAt(i, tmp.m.matrix);
		});
		school.instanceMatrix.needsUpdate = true;
	});
	return <primitive object={animals.root} />;
}
