"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { makeWhale, makeGull, swimPose } from "./anatomy";
import { fishGeometry, fishMaterial } from "./fish";
import { floorHeight } from "../environment/layout";
import { whaleRoutePose, strokeEffort } from "./whale-route";
import { makeJelly, pulseJelly } from "./jelly";
import {
	advanceSchool,
	makeSchool,
	schoolDepth,
	schoolHeight,
	foregroundCount,
	nearestToRay,
} from "./school";

export type FaunaCue = {
	kind: "whale" | "gull" | "school";
	x: number;
	y: number;
	z: number;
	pan: number;
	pass: number;
};
const gullFlight = new T.CatmullRomCurve3(
	[
		[1.15, 3.85, 9.35],
		[2.18, 3.82, 11.55],
		[4.55, 4.05, 10.6],
		[6.9, 4.55, 4.2],
		[5.75, 5.01, -5.5],
		[-1.38, 5.6, -13.4],
		[-9.6, 4.92, -8.2],
		[-7.7, 4.53, -0.8],
		[-2.45, 4.16, 5.45],
	].map((p) => new T.Vector3(...p)),
	true,
);
const gullDistance = gullFlight.getLength();
const gullCount = 5;
const jellyPos = [
	[-2.75, -33.25, 14.15, 1.01],
	[6.5, -33, -3, 0.85],
	[1.7, -37, -8, 0.78],
	[-9, -30, -6, 0.61],
];
function buildAnimals(count: number) {
	const swim = { value: 0 };
	const root = new T.Group(),
		whale = makeWhale(swim);
	const gulls = Array.from({ length: gullCount }, (_, i) => makeGull(i === 0));
	const jellies = jellyPos.map(([x, y, z, scale], i) => {
		const jelly = makeJelly(i === 0);
		jelly.group.position.set(x, y, z);
		jelly.group.scale.setScalar(scale);
		return jelly;
	});
	const fish = makeSchool(count);
	const fishMat = fishMaterial(swim);
	const school = new T.InstancedMesh(
		fishGeometry("herring", false),
		fishMat,
		count - foregroundCount(count),
	);
	const closeFish = new T.InstancedMesh(fishGeometry("herring"), fishMat, foregroundCount(count));
	closeFish.name = "Atlantic herring";
	closeFish.frustumCulled = false;
	closeFish.instanceMatrix.setUsage(T.DynamicDrawUsage);
	closeFish.position.set(0, schoolHeight, schoolDepth);
	const bottomFish = new T.InstancedMesh(
		fishGeometry("cod"),
		fishMaterial(swim, true),
		count < 100 ? 4 : 7,
	);
	bottomFish.name = "Polar cod";
	bottomFish.frustumCulled = false;
	bottomFish.instanceMatrix.setUsage(T.DynamicDrawUsage);
	school.instanceMatrix.setUsage(T.DynamicDrawUsage);
	school.frustumCulled = false;
	school.position.set(0, schoolHeight, schoolDepth);
	const distant = new T.InstancedMesh(school.geometry, fishMat, count);
	distant.instanceMatrix.setUsage(T.DynamicDrawUsage);
	distant.position.set(-2, schoolHeight + 1.7, schoolDepth - 10);
	distant.frustumCulled = false;
	const wreckFish = new T.InstancedMesh(school.geometry, fishMat, count < 100 ? 30 : 54);
	wreckFish.frustumCulled = false;
	wreckFish.instanceMatrix.setUsage(T.DynamicDrawUsage);
	for (const shoal of [school, closeFish, distant, wreckFish, bottomFish])
		shoal.receiveShadow = true;
	root.add(
		closeFish,
		bottomFish,
		distant,
		wreckFish,
		school,
		whale.group,
		...gulls.map((x) => x.group),
		...jellies.map((x) => x.group),
	);
	return {
		root,
		closeFish,
		bottomFish,
		distant,
		whale,
		gulls,
		jellies,
		school,
		wreckFish,
		fish,
		swim,
	};
}

export default function Creatures({ position, bridge }: { position: number; bridge: boolean }) {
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
			tangent: new T.Vector3(),
			ndc: new T.Vector2(),
			schoolRay: new T.Ray(),
			pan: new T.Vector3(),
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
			animals.closeFish.dispose();
			animals.bottomFish.dispose();
			animals.distant.dispose();
			animals.wreckFish.dispose();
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
		gulls.forEach(({ group, wings, hands, tail }, i) => {
			group.visible = position < 1.3;
			if (!group.visible) return;
			const a = s.time * (0.075 + i * 0.009) + i * 1.57 + 0.5;
			if (i === 0) {
				const arc = ((s.time * 1.42) / gullDistance) % 1;
				gullFlight.getPointAt(arc, group.position);
				gullFlight.getTangentAt(arc, tmp.tangent);
				group.rotation.set(
					-0.23 + 0.28 * Math.sin(arc * Math.PI * 2 + 0.3),
					Math.atan2(tmp.tangent.z, -tmp.tangent.x),
					-Math.asin(tmp.tangent.y),
					"YXZ",
				);
			} else {
				group.position.set(
					-4 + Math.cos(a) * 12,
					5 + i * 0.88 + 0.5 * Math.sin(1.9 * a),
					-19 + 7 * Math.sin(a) - i * 1.18,
				);
				group.rotation.set(
					0.14 * Math.cos(a),
					Math.atan2(7 * Math.cos(a), 12 * Math.sin(a)),
					0.05 * Math.sin(a),
					"YXZ",
				);
			}
			const beat = s.time * 5.7 + i * 0.71;
			const burst = T.MathUtils.smoothstep(Math.sin(s.time * 0.61 + i), 0.06, 0.66);
			for (let n = 0; n < 2; n++) {
				const side = n === 0 ? -1 : 1;
				wings[n].rotation.x = side * (-0.15 + 0.52 * burst * Math.sin(beat));
				hands[n].rotation.x = side * (0.14 + 0.34 * burst * Math.sin(beat - 0.86));
				hands[n].rotation.y = side * (0.015 + 0.17 * burst * (0.5 + 0.5 * Math.cos(beat)));
			}
			tail.rotation.z = 0.055 * Math.sin(a) + 0.06 * burst * Math.cos(beat - 0.7);
		});
		if (position < 0.75 && s.time - s.lastGull > 12) {
			emit("gull", gulls[s.pass % gulls.length].group.position);
			s.lastGull = s.time;
		}
		const active = s.inWhale
			? position > 1.38 && position < 2.67
			: position >= 1.55 && position <= 2.58;
		if (active && !s.inWhale) {
			s.pass++;
			s.called = false;
			s.passTime = 0;
		}
		if (active) s.passTime = fixture ?? s.passTime + dt;
		s.inWhale = active;
		// Смена главы перевзводит только зов. Положение и фаза гребка зависят от общих часов.
		const throughWindow = bridge && position > 6.05;
		whale.group.visible = position < 4.6 || throughWindow;
		if (whale.group.visible) {
			const phase = whaleRoutePose(s.time, whale.group.position, tmp.tangent);
			if (throughWindow) {
				whale.group.position.x += 6;
				whale.group.position.y -= 36.8;
				whale.group.position.z -= 23;
			}
			whale.group.rotation.set(
				0.06 + 0.12 * Math.sin(s.time * 0.23) + 0.045 * Math.cos(phase - 0.5),
				Math.atan2(tmp.tangent.z, -tmp.tangent.x),
				-Math.asin(tmp.tangent.y) - 0.047 * Math.cos(phase - 0.38),
				"YXZ",
			);
			swimPose(whale, phase, strokeEffort(s.time));
			if (fixture === null && active && !s.called && s.passTime >= 1.05) {
				emit("whale", whale.group.position);
				s.called = true;
			}
		}
		jellies.forEach((jelly, i) => {
			const { group } = jelly;
			group.visible = position > 2.9 && position < 5.25;
			if (!group.visible) return;
			const a = s.time * 0.9 + i * 1.8;
			group.position.y = jellyPos[i][1] + 0.31 * Math.sin(a * 0.4);
			group.position.x = jellyPos[i][0] + 0.29 * Math.sin(a * 0.32);
			group.rotation.z = 0.14 * Math.sin(a * 0.25) + 0.12;
			pulseJelly(jelly, a);
		});
		const { bottomFish, wreckFish } = animals;
		bottomFish.visible = position > 3.45 && !throughWindow;
		if (bottomFish.visible) {
			for (let i = 0; i < bottomFish.count; i++) {
				// Треска держится внешней подводной банки и периодически подбирает корм у грунта.
				const t = s.time * 0.23 + i * 2.38;
				const x = 10.8 + (i % 3) * 1.78 + Math.sin(t) * 0.95;
				const z = 8.2 + (i % 4) * 1.44 + Math.cos(t) * 0.71;
				tmp.m.position.set(x, floorHeight(x, z) + 0.96 + 0.29 * Math.cos(t * 0.72 + i), z);
				tmp.m.rotation.set(
					0.09 * Math.sin(t),
					Math.atan2(-0.71 * Math.sin(t), -0.95 * Math.cos(t)),
					0.14 - 0.19 * Math.sin(t * 0.72 + i),
					"YXZ",
				);
				tmp.m.scale.setScalar(0.61 + 0.07 * (i % 4));
				tmp.m.updateMatrix();
				bottomFish.setMatrixAt(i, tmp.m.matrix);
			}
			bottomFish.instanceMatrix.needsUpdate = true;
		}
		wreckFish.visible = position > 2.8;
		animals.swim.value = s.time;
		if (wreckFish.visible) {
			// Косяки обходят мидель снаружи обоих бортов; за передним остеклением видна дальняя дуга.
			for (let i = 0; i < wreckFish.count; i++) {
				const t = 0.063 * s.time + (i % 3) * 2.094 + Math.sin(i * 47.2) * 0.58;
				const spread = Math.sin(i * 34.3);
				const x = (16.4 + 0.8 * spread) * Math.cos(t);
				const z = (8.1 + 0.83 * Math.sin(i * 6.77)) * Math.sin(t);
				tmp.m.position.set(
					x,
					-47.08 - 0.12 * z + 0.6 * spread + 0.3 * Math.sin(s.time * 0.29 + i),
					-6 + z,
				);
				tmp.m.rotation.set(
					0.22 * Math.sin(s.time * 0.81 + i),
					Math.atan2(8.1 * Math.cos(t), 16.4 * Math.sin(t)),
					0.04 * Math.sin(t + i),
				);
				tmp.m.scale.setScalar(0.4 + 0.18 * (0.5 + 0.5 * spread));
				tmp.m.updateMatrix();
				wreckFish.setMatrixAt(i, tmp.m.matrix);
			}
			wreckFish.instanceMatrix.needsUpdate = true;
		}
		school.visible = position > 1.9 && position < 4.65;
		animals.distant.visible = school.visible;
		animals.closeFish.visible = school.visible;
		if (!school.visible) {
			input.remaining = 0;
			return;
		}
		let threat: T.Ray | null = null;
		if (position > 2.55 && position < 3.5 && input.remaining > 0) {
			const rect = gl.domElement.getBoundingClientRect();
			tmp.ndc.set(
				((input.x - rect.left) / rect.width) * 2 - 1,
				1 - ((input.y - rect.top) / rect.height) * 2,
			);
			tmp.r.setFromCamera(tmp.ndc, camera);
			threat = tmp.schoolRay.copy(tmp.r.ray);
			threat.origin.sub(school.position);
		}
		input.remaining = Math.max(0, input.remaining - dt);
		if (threat && s.time - s.lastSchool > 2.4) {
			const responding = nearestToRay(fish, threat);
			if (responding) {
				emit("school", responding.p.clone().add(school.position));
				s.lastSchool = s.time;
			}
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
		fish.forEach((f, i) => {
			tmp.m.position.copy(f.p);
			const a = f.phase + s.fishTime * 0.145;
			const vx = f.v.x - 0.5 * Math.sin(a),
				vz = f.v.z + 0.34 * Math.cos(a);
			tmp.m.rotation.set(
				0.42 * Math.sin(a * 1.85 + f.noise + s.fishTime * 0.63),
				Math.atan2(vz, -vx),
				-f.v.y * 0.16,
				"YXZ",
			);
			tmp.m.scale.setScalar(f.size);
			tmp.m.updateMatrix();
			if (f.near) animals.closeFish.setMatrixAt(i - school.count, tmp.m.matrix);
			else school.setMatrixAt(i, tmp.m.matrix);
			const arc = f.phase + s.time * 0.111;
			tmp.m.position.set(
				Math.cos(arc) * (12 + 1.6 * Math.cos(f.noise)),
				2.9 * Math.sin(arc * 2) + 1.6 * Math.sin(f.noise),
				5.4 * Math.sin(arc) + 2 * Math.cos(f.noise),
			);
			tmp.m.rotation.y = Math.atan2(5.4 * Math.cos(arc), 12 * Math.sin(arc));
			tmp.m.scale.setScalar(f.size * 0.78);
			tmp.m.updateMatrix();
			animals.distant.setMatrixAt(i, tmp.m.matrix);
		});
		school.instanceMatrix.needsUpdate = true;
		animals.closeFish.instanceMatrix.needsUpdate = true;
		animals.distant.instanceMatrix.needsUpdate = true;
	});
	return <primitive object={animals.root} />;
}
