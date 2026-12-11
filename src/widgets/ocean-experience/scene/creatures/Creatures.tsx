"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as T from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { companionWhale } from "./companion";
import { riggedWhale } from "./whale-rig";
import { cinematicPreview } from "../assets/cinematic-preview";
import { makeFishBatch } from "./fish-lod";
import { gullLodPaths, makeGulls } from "./gull-lod";
import { FaunaLoader, fishLodPaths, whaleLodPaths } from "../assets/fauna-loader";
import { surfaceGust } from "../water/wind";
import { SHIP_ORIGIN, SHIP_ROTATION } from "../wreck/Wreck";
import { hatchFishPose } from "./hatch-course";
import { floorHeight } from "../environment/layout";
import type { CinematicWater } from "../environment/cinematic-water";
import { whaleRoutePose, strokeEffort, whaleSteering } from "./whale-route";
import { jellyLodFactory, jellyLodPaths } from "./jelly-lod";
import { jellyStroke } from "./jelly";
import {
	advanceSchool,
	makeSchool,
	schoolDepth,
	schoolHeight,
	foregroundCount,
	nearestToRay,
} from "./school";

export type FaunaCue = {
	kind: "whale" | "reply" | "gull" | "school";
	x: number;
	y: number;
	z: number;
	point?: Readonly<{ x: number; y: number; z: number }>;
	pan: number;
	pass: number;
};
const gullFlight = new T.CatmullRomCurve3(
	[
		[.48, 3.05, 12.35],
		[1.88, 3.28, 12.77],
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
const shipRotation = new T.Quaternion().setFromEuler(new T.Euler(...SHIP_ROTATION));
const shipOrigin = new T.Vector3(...SHIP_ORIGIN);
const gullCount = 5;
const schoolOrigin = new T.Vector3(0, schoolHeight, schoolDepth);
const distantOrigin = new T.Vector3(-2, schoolHeight + 1.7, schoolDepth - 10);
const jellyPos = [
	[-1.71, -33.17, 16.15, .96],
	[6.5, -33, -3, 0.85],
	[1.7, -37, -8, 0.78],
	[-9, -30, -6, 0.61],
];
function buildAnimals(
	count: number,
	whaleModel: GLTF, companionModel: GLTF,
	fishModels: [T.Object3D, T.Object3D, T.Object3D],
	gullModel: GLTF,
	gullField: GLTF | undefined,
	jellyModel: T.Object3D,
	cinematicWater: CinematicWater,
) {
	const swim = { value: 0 };
	const root = new T.Group();
	const companion = companionWhale(companionModel.scene);
	const whale = riggedWhale(whaleModel, cinematicWater);
	const gulls = makeGulls(gullCount, gullModel, gullField);
	const litJellies = jellyLodFactory(jellyModel, "shallow");
	const dimJellies = jellyLodFactory(jellyModel, "water");
	const jellies = jellyPos.map(([x, y, z, scale], i) => {
		const jelly = (i === 0 ? litJellies : dimJellies).create();
		jelly.group.name = i === 0 ? "Moon jelly" : `Moon jelly ${i}`;
		jelly.group.position.set(x, y, z);
		jelly.group.scale.setScalar(scale);
		return jelly;
	});
	const fish = makeSchool(count);
	const wreckCount = count < 100 ? 30 : 54;
	const bottomCount = count < 100 ? 4 : 7;
	const herring = makeFishBatch(fishModels[0], swim, false, foregroundCount(count) + 5);
	const herringField = makeFishBatch(fishModels[2], swim, false, count * 2 + wreckCount, 1);
	const cod = makeFishBatch(fishModels[1], swim, true, bottomCount);
	root.add(
		herring.mesh,
		herringField.mesh,
		cod.mesh,
		whale.group, companion.mesh,
		...gulls.map((x) => x.group),
		...jellies.map((x) => x.group),
	);
	return {
		root,
		herring,
		herringField,
		cod,
		wreckCount,
		bottomCount,
		foregroundStart: count - foregroundCount(count),
		whale, companion,
		gulls,
		jellies,
		disposeJellies() {
			litJellies.dispose();
			dimJellies.dispose();
		},
		fish,
		swim,
	};
}

export default function Creatures({ position, bridge, clock, balanced, warming, rising, cinematicWater }: {
	balanced: boolean; warming: boolean; rising: boolean; position: number; bridge: boolean;
	clock?: { value: number }; cinematicWater: CinematicWater;
}) {
	const count = balanced ? 76 : 156;
	const [closeWhale, companionModel] = useLoader(FaunaLoader, whaleLodPaths);
	const [herring, cod, fieldHerring] = useLoader(FaunaLoader, fishLodPaths);
	const [closeGull, fieldGull] = useLoader(FaunaLoader, gullLodPaths);
	const [closeJelly] = useLoader(FaunaLoader, jellyLodPaths);
	const animals = useMemo(
		() => buildAnimals(
			count, closeWhale, companionModel, [herring.scene, cod.scene, fieldHerring.scene],
			closeGull, fieldGull, closeJelly.scene, cinematicWater,
		),
		[count, closeWhale, companionModel, herring, cod, fieldHerring, closeGull, fieldGull, closeJelly, cinematicWater],
	);
	const input = useMemo(
		() => ({ x: 0, y: 0, remaining: 0, downX: 0, downY: 0, downAt: 0, downId: -1 }),
		[],
	);
	const { fixture, previewSwim } = useMemo(() => {
		if (process.env.NEXT_PUBLIC_SCENE_TEST !== "1") return { fixture: null, previewSwim: false };
		const params = new URLSearchParams(window.location.search);
		const raw = params.get("time");
		return {
			fixture: raw !== null && Number.isFinite(Number(raw)) ? Math.max(0, Number(raw)) : null,
			previewSwim: cinematicPreview && params.get("swim") === "1",
		};
	}, []);
	const state = useRef({
		time: 0,
		fishTime: 0,
		accumulator: 0,
		nextGull: 2,
		gullCalls: 0,
		lastSchool: -4,
		pass: 0,
		passTime: 0,
		whaleEpoch: null as number | null,
		called: false, answered: false,
		inWhale: false,
	});
	const tmp = useMemo(
		() => ({
			m: new T.Object3D(),
			r: new T.Raycaster(),
			tangent: new T.Vector3(),
		ahead: new T.Vector3(),
		predator: new T.Vector3(),
			ndc: new T.Vector2(),
			schoolRay: new T.Ray(),
			frustum: new T.Frustum(),
			whaleBounds: new T.Sphere(new T.Vector3(), 9.5),
			viewProjection: new T.Matrix4(),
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
			animals.whale.dispose();
			animals.companion.dispose();
			for (const bird of animals.gulls) bird.dispose();
			animals.disposeJellies();
			animals.herring.dispose();
			animals.herringField.dispose();
			animals.cod.dispose();
		},
		[animals],
	);
	useFrame(({ camera, gl }, delta) => {
		if (document.hidden) return;
		const s = state.current;
		const now = fixture ?? clock?.value ?? s.time + Math.min(delta, .08);
		const dt = fixture === null ? T.MathUtils.clamp(now - s.time, 0, .08) : 0;
		s.time = now;
		const suppressCues = warming || rising;
		const emit = (kind: FaunaCue["kind"], p: T.Vector3) => {
			if (suppressCues) return;
			tmp.pan.copy(p).project(camera);
			window.dispatchEvent(
				new CustomEvent<FaunaCue>("artyx:fauna", {
					detail: {
						kind,
						x: p.x,
						y: p.y,
						z: p.z,
						// Голос следует за источником, пока движется животное.
						point: kind === "school" ? undefined : p,
						pan: T.MathUtils.clamp(tmp.pan.x, -1, 1),
						pass: s.pass,
					},
				}),
			);
		};
		const { whale, gulls, jellies, fish, herring, herringField, cod } = animals;
		camera.updateMatrixWorld();
		tmp.frustum.setFromProjectionMatrix(tmp.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
		herring.clear();
		herringField.clear();
		cod.clear();
		const wind = surfaceGust(s.time);
		gulls.forEach((gull, i) => {
			const { group } = gull;
			group.visible = position < 1.3;
			if (!group.visible) return;
			const a = s.time * (0.075 + i * 0.009) + i * 1.57 + 0.5;
			const lift = wind * (.57 + .43 * Math.sin(.13 * s.time + i * 1.97));
			if (i === 0) {
				const arc = ((s.time * 1.42) / gullDistance) % 1;
				gullFlight.getPointAt(arc, group.position);
				gullFlight.getTangentAt(arc, tmp.tangent);
				gullFlight.getTangentAt((arc + .013) % 1, tmp.ahead);
				const turn = tmp.tangent.z * tmp.ahead.x - tmp.tangent.x * tmp.ahead.z;
				group.rotation.set(
					T.MathUtils.clamp(-1.26 * turn, -.68, .68) + .095 * lift,
					Math.atan2(tmp.tangent.z, -tmp.tangent.x),
					-Math.asin(tmp.tangent.y),
					"YXZ",
				);
			} else {
				group.position.set(
					-4 + Math.cos(a) * 12,
					(i === 1 ? 1.35 : 3.8 + i * .84) + .46 * Math.sin(1.9 * a),
					-19 + 7 * Math.sin(a) - i * 1.18,
				);
				group.rotation.set(
					0.14 * Math.cos(a),
					Math.atan2(7 * Math.cos(a), 12 * Math.sin(a)),
					0.05 * Math.sin(a),
					"YXZ",
				);
			}
			group.position.x += (i === 0 ? .68 : 1.48) * lift;
			group.position.z -= .39 * lift;
			group.position.y += (i === 1 ? .14 : i === 2 ? 2.61 : .54) * lift;
			gull.animate(s.time, i, lift, group.rotation.x);
		});
		if (fixture === null && position < .75 && s.time >= s.nextGull) {
			emit("gull", gulls[(3 * s.gullCalls) % gulls.length].group.position);
			s.gullCalls++;
			s.nextGull = s.time + 13.5 + 8.4 * (.5 + .5 * Math.sin(s.gullCalls * 2.399));
		}
		const active = !suppressCues && (s.inWhale
			? position > 1.38 && position < 2.67
			: position >= 1.55 && position <= 2.58);
		if (active && !s.inWhale) {
			s.pass++;
			s.called = false;
			s.answered = false;
			s.passTime = 0;
		}
		if (active) s.passTime = fixture ?? s.passTime + dt;
		s.inWhale = active;
		// Смена главы перевзводит только зов. Положение и фаза гребка зависят от общих часов.
		const throughWindow = bridge && position > 6.05;
		// Единый мировой путь проходит к окнам в дальней части оборота, смена главы его не переносит.
		// Первый спуск открывает проход. Курс продолжается по собственным часам при любой дальнейшей прокрутке.
		if (!suppressCues && s.whaleEpoch === null && position > (previewSwim ? 1.9 : .42))
			s.whaleEpoch = now + (previewSwim ? 0 : 3.8);
		const whaleTime = fixture ?? (warming ? 2.45 : s.whaleEpoch === null ? -3.8 : now - s.whaleEpoch);
		animals.companion.update(whaleTime,position);
		if (fixture === null && active && s.called && !s.answered && s.passTime >= 4.65) {
			emit("reply", animals.companion.mesh.position);
			s.answered = true;
		}
		const phase = whaleRoutePose(whaleTime, whale.group.position, tmp.tangent);
		tmp.whaleBounds.center.copy(whale.group.position);
		whale.group.visible = whale.group.position.distanceToSquared(camera.position) < 55 * 55 &&
			tmp.frustum.intersectsSphere(tmp.whaleBounds);
		if (whale.group.visible || active || warming) {
			const steering = whaleSteering(whaleTime);
			whale.group.rotation.set(
				-.39 * steering + .025 * strokeEffort(whaleTime) * Math.cos(phase - .5),
				Math.atan2(tmp.tangent.z, -tmp.tangent.x),
				-Math.asin(tmp.tangent.y) - 0.047 * Math.cos(phase - 0.38),
				"YXZ",
			);
			whale.pose(phase, strokeEffort(whaleTime), steering, tmp.tangent.y);
			if (fixture === null && active && !s.called && s.passTime >= 1.05) {
				emit("whale", whale.group.position);
				s.called = true;
			}
		}
		jellies.forEach((jelly, i) => {
			const { group } = jelly;
			group.visible = position > 2.9 && position < 5.25;
			const a = s.time * 0.9 + i * 1.8;
			if (group.visible) {
				group.position.y = jellyPos[i][1] + 0.27 * Math.sin(a * 0.4) + .14 * jellyStroke(a - .32);
				group.position.x = jellyPos[i][0] + 0.29 * Math.sin(a * 0.32);
				group.rotation.z = 0.14 * Math.sin(a * 0.25) + 0.12;
			}
			jelly.update({ phase: a });
		});
		if (position > 3.45 && !throughWindow) {
			for (let i = 0; i < animals.bottomCount; i++) {
				// Треска держится внешней подводной банки и периодически подбирает корм у грунта.
				const t = s.time * 0.23 + i * 2.38;
				const x = 3.25 + (i % 3) * .85 + Math.sin(t) * .74;
				const z = 4.1 + (i % 4) * .94 + Math.cos(t) * .69;
				tmp.m.position.set(x, floorHeight(x, z) + 0.96 + 0.29 * Math.cos(t * 0.72 + i), z);
				tmp.m.rotation.set(
					0.09 * Math.sin(t),
					Math.atan2(-0.71 * Math.sin(t), -0.95 * Math.cos(t)),
					0.14 - 0.19 * Math.sin(t * 0.72 + i),
					"YXZ",
				);
				tmp.m.scale.setScalar(0.61 + 0.07 * (i % 4));
				tmp.m.updateMatrix();
				cod.place(tmp.m.matrix, i, tmp.frustum);
			}
		}
		cod.flush();
		animals.swim.value = s.time;
		if (position > 2.8) {
			// Косяки обходят мидель снаружи обоих бортов; за передним остеклением видна дальняя дуга.
			for (let i = 0; i < animals.wreckCount; i++) {
				if (i < 5) {
					hatchFishPose(s.time, i, tmp.m.position, tmp.tangent);
					tmp.m.position.applyQuaternion(shipRotation).add(shipOrigin);
					tmp.tangent.applyQuaternion(shipRotation);
					tmp.m.rotation.set(.11 * Math.sin(s.time * .7 + i), Math.atan2(tmp.tangent.z, -tmp.tangent.x),
						-Math.asin(tmp.tangent.y), "YXZ");
					tmp.m.scale.setScalar(.25 + .021 * i);
					tmp.m.updateMatrix();
					herring.place(tmp.m.matrix, i, tmp.frustum);
					continue;
				}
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
				herringField.place(tmp.m.matrix, i, tmp.frustum);
			}
		}
		if (position <= 1.9 || position >= 4.65) {
			herring.flush();
			herringField.flush();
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
			threat.origin.sub(schoolOrigin);
		}
		input.remaining = Math.max(0, input.remaining - dt);
		if (threat && s.time - s.lastSchool > 2.4) {
			const responding = nearestToRay(fish, threat);
			if (responding) {
				emit("school", responding.p.clone().add(schoolOrigin));
				s.lastSchool = s.time;
			}
		}
		tmp.predator.copy(whale.group.position).sub(schoolOrigin);
		// Конец рострума проходит над ближней частью косяка.
		tmp.ahead.set(-4.6, -.22, 0).applyQuaternion(whale.group.quaternion);
		tmp.predator.add(tmp.ahead);
		if (fixture !== null && s.fishTime !== fixture) {
			for (let step = 1; step <= 90; step++)
				advanceSchool(fish, fixture - 3 + step / 30, 1 / 30, null, tmp.predator);
			s.fishTime = fixture;
		}
		// После долгого отсутствия подводим форму стаи к текущему времени до нового кадра.
		if (fixture === null && s.time - s.fishTime > 1.5) {
			for (let step = 1; step <= 45; step++)
				advanceSchool(fish, s.time - 1.5 + step / 30, 1 / 30, null, tmp.predator);
			s.fishTime = s.time;
			s.accumulator = 0;
		}
		s.accumulator += dt;
		while (s.accumulator >= 1 / 30) {
			s.fishTime += 1 / 30;
			advanceSchool(fish, s.fishTime, 1 / 30, threat, tmp.predator);
			s.accumulator -= 1 / 30;
		}
		fish.forEach((f, i) => {
			tmp.m.position.copy(f.p).add(schoolOrigin);
			const a = f.phase + s.fishTime * 0.145;
			const vx = f.v.x - 0.045 * Math.sin(a),
				vz = f.v.z + 0.035 * Math.cos(a);
			tmp.m.rotation.set(
				0.42 * Math.sin(a * 1.85 + f.noise + s.fishTime * 0.63),
				Math.atan2(vz, -vx),
				-Math.atan2(f.v.y, Math.max(.16, Math.hypot(vx, vz))),
				"YXZ",
			);
			tmp.m.scale.setScalar(f.size);
			tmp.m.updateMatrix();
			// Роль рыбы постоянна, анимированная сетка не меняется при приближении.
			(f.near ? herring : herringField).place(tmp.m.matrix, f.near ? i - animals.foregroundStart : i, tmp.frustum);
			const arc = f.phase + s.time * 0.111;
			tmp.m.position.set(
				Math.cos(arc) * (12 + 1.6 * Math.cos(f.noise)),
				2.9 * Math.sin(arc * 2) + 1.6 * Math.sin(f.noise),
				5.4 * Math.sin(arc) + 2 * Math.cos(f.noise),
			);
			tmp.m.position.add(distantOrigin);
			tmp.m.rotation.y = Math.atan2(5.4 * Math.cos(arc), 12 * Math.sin(arc));
			tmp.m.scale.setScalar(f.size * 0.78);
			tmp.m.updateMatrix();
			herringField.place(tmp.m.matrix, i, tmp.frustum);
		});
		herring.flush();
		herringField.flush();
	});
	return <primitive object={animals.root} />;
}
