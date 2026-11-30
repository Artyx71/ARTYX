import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "../browser.mjs";

const output = process.env.ARTYX_CAPTURE_DIR || "review/CR-01/browser-preview";
const baseline = { origin: process.env.ARTYX_BASELINE_URL || "http://127.0.0.1:4191", buildId: process.env.ARTYX_BASELINE_BUILD_ID };
const preview = { origin: process.env.ARTYX_URL || "http://127.0.0.1:4192", buildId: process.env.ARTYX_PREVIEW_BUILD_ID };
const viewport = { width: 1280, height: 720 };
const time = 4.7;
const scenes = [
	["surface", 0, "Ледник над водой"],
	["under-ice", 1.48, "Ледник под водой"],
	["whale", 2, "Горбач"],
	["school", 3, "Косяк рыб"],
	["ship-reveal", 4.62, "Первое обнаружение судна"],
];
const mode = process.argv[2] || "all";
assert.ok(["all", "baseline", "preview", "extras", "video", "gull-video", "compare"].includes(mode), "Неизвестный режим съёмки");

function installProbe() {
	window.__THREE_DEVTOOLS__ = new EventTarget();
	const mounted = new WeakSet();
	const probe = window.artyxAssetCapture = { last: null, renderer: null, rig: null, ice: null, ship: [], poses: [] };
	const map = (texture) => texture && [texture.image.width, texture.image.height, texture.colorSpace];
	window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: renderer }) => {
		if (!renderer.isWebGLRenderer || mounted.has(renderer)) return;
		mounted.add(renderer);
		const gl = renderer.getContext();
		const debug = gl.getExtension("WEBGL_debug_renderer_info");
		probe.renderer = { gpu: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL), webgl: gl.getParameter(gl.VERSION) };
		let shaderError = renderer.debug.onShaderError;
		Object.defineProperty(renderer.debug, "onShaderError", {
			get: () => (context, program, vertex, fragment) => {
				console.error(context.getProgramInfoLog(program), context.getShaderInfoLog(vertex), context.getShaderInfoLog(fragment));
				shaderError?.(context, program, vertex, fragment);
			},
			set: (report) => { shaderError = report; },
		});
		const draw = renderer.render;
		let skin;
		let animatedBones;
		let skinnedSamples;
		let nextBoneSample = 0;
		renderer.render = function (scene, camera) {
			const result = draw.call(this, scene, camera);
			const canvas = this.domElement;
			if (camera.layers.mask !== 1 || this.getRenderTarget() || canvas.dataset.sceneReady !== "true") return result;
			const { pose, ascentDepth, volumeDepth } = canvas.dataset;
			probe.last = {
				pose, ascentDepth, volumeDepth, eye: camera.position.toArray(), quaternion: camera.quaternion.toArray(),
				fov: camera.fov, near: camera.near, far: camera.far, buffer: [canvas.width, canvas.height],
				dpr: devicePixelRatio, calls: this.info.render.calls, triangles: this.info.render.triangles,
				timestamp: (performance.timeOrigin + performance.now()) / 1000,
			};
			if (skin === undefined) {
				skin = scene.getObjectByName("Humpback_Skin") ?? null;
				if (skin?.isSkinnedMesh) {
					const material = skin.material;
					const indices = skin.geometry.getAttribute("skinIndex");
					const weights = skin.geometry.getAttribute("skinWeight");
					probe.rig = {
						mesh: skin.name, bones: skin.skeleton.bones.map((bone) => bone.name),
						vertices: skin.geometry.getAttribute("position").count,
						skinIndexSize: indices.itemSize, skinWeightSize: weights.itemSize,
						material: material.name, materialType: material.type,
						baseColor: map(material.map), normal: map(material.normalMap), roughness: map(material.roughnessMap),
					};
					animatedBones = skin.skeleton.bones.filter(({ name }) => /FLUKE_ROOT|PECTORAL_[LR]/.test(name));
					const jointIndices = animatedBones.map((bone) => skin.skeleton.bones.indexOf(bone));
					const samples = new Map();
					for (let point = 0; point < indices.count && samples.size < jointIndices.length; point++) {
						for (let influence = 0; influence < indices.itemSize; influence++) {
							const joint = indices.getComponent(point, influence);
							if (jointIndices.includes(joint) && !samples.has(joint) && weights.getComponent(point, influence) > .7)
								samples.set(joint, point);
						}
					}
					skinnedSamples = Array.from(samples.values());
				}
				const iceberg = scene.getObjectByName("Iceberg");
				const uniforms = iceberg?.material?.uniforms;
				if (uniforms?.studioIceColor) probe.ice = {
					triangles: iceberg.geometry.index.count / 3, uvVertices: iceberg.geometry.getAttribute("uv").count,
					baseColor: map(uniforms.studioIceColor.value), normal: map(uniforms.studioIceNormal.value),
					roughness: map(uniforms.studioIceRoughness.value), ior: uniforms.studioIceIor.value,
					transmission: uniforms.studioIceTransmission.value,
				};
				const materials = new Set();
				scene.traverse(({ material }) => {
					if (Array.isArray(material)) for (const slot of material) materials.add(slot);
					else if (material) materials.add(material);
				});
				probe.ship = [...materials].flatMap((material) => {
					const key = material.customProgramCacheKey();
					return /\/port-light-v4\/[01]{4}1(?:\/|$)|\/port-light-v5\/[01]11[01]{2}(?:\/|$)/.test(key)
						? [{ name: material.name, key }]
						: [];
				});
			}
			if (probe.record === "gull" && probe.last.timestamp >= nextBoneSample) {
				nextBoneSample = probe.last.timestamp + .15;
				const bones = [];
				scene.getObjectByName("Herring gull")?.traverse(node => {
					if (node.isBone) bones.push([node.name, node.quaternion.toArray()]);
				});
				probe.poses.push({ pose, timestamp: probe.last.timestamp, bones });
			}
			if (animatedBones && probe.record === "whale" && probe.last.timestamp >= nextBoneSample) {
				nextBoneSample = probe.last.timestamp + .15;
				probe.poses.push({
					pose, timestamp: probe.last.timestamp,
					bones: animatedBones.map((bone) => [bone.name, bone.quaternion.toArray()]),
					vertices: skinnedSamples.map((index) => [index, skin.getVertexPosition(index, skin.position.clone()).toArray()]),
				});
			}
			return result;
		};
	});
}

async function openScene(browser, source, query) {
	const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
	page.setDefaultTimeout(90_000);
	const errors = new Set();
	const resources = [];
	const pending = [];
	page.on("pageerror", (error) => errors.add(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.add(message.text());
	});
	page.on("response", (response) => {
		if (response.status() >= 400) errors.add(`HTTP ${response.status()} ${response.url()}`);
		if (response.ok() && new URL(response.url()).pathname.endsWith(".glb")) {
			pending.push(response.body().then((body) => resources.push({
				path: new URL(response.url()).pathname, bytes: body.length,
				sha256: createHash("sha256").update(body).digest("hex"),
			})).catch((error) => errors.add(error.message)));
		}
	});
	await page.addInitScript(installProbe);
	const url = new URL("/", source.origin);
	url.search = new URLSearchParams(query).toString();
	try {
		const response = await page.goto(url.href, { waitUntil: "domcontentloaded" });
		assert.ok(response?.ok(), `Не открылась ${url.href}`);
		if (source.buildId) assert.ok((await response.text()).includes(source.buildId), `Другой build ID на ${url.origin}`);
		await page.locator('main[data-boot="ready"] canvas[data-scene-ready="true"], main[data-boot="failed"]').waitFor();
		assert.equal(await page.locator("main").getAttribute("data-boot"), "ready", [...errors].join("\n"));
		await page.waitForFunction(() => window.artyxAssetCapture?.last);
		return {
			page,
			async evidence() {
				await Promise.all(pending);
			const { renderer, rig, ice, ship } = await page.evaluate(() => window.artyxAssetCapture);
			return { url: url.href, buildId: source.buildId ?? null, renderer, rig, ice, ship, resources, errors: [...errors] };
			},
		};
	} catch (error) {
		await page.close();
		throw error;
	}
}

async function positionCamera(page, progress) {
	await page.evaluate((position) => {
		scrollTo({ top: Math.round(position * document.querySelector(".chapter").offsetHeight), behavior: "instant" });
	}, progress);
	await page.waitForFunction((position) => {
		const frame = window.artyxAssetCapture?.last;
		return frame?.pose?.endsWith("b") && Math.abs(Number.parseFloat(frame.pose) - position) < .003 && !frame.ascentDepth;
	}, progress);
}

async function capture(browser, source, scenesToCapture, folder, camera) {
	await mkdir(folder, { recursive: true });
	const { page, evidence } = await openScene(browser, source, { time, ...(camera && { camera }) });
	try {
		const shots = [];
		for (const [id, progress] of scenesToCapture) {
			await positionCamera(page, progress);
			await page.waitForTimeout(420);
			const before = await page.evaluate(() => window.artyxAssetCapture.last);
			const file = id + ".png";
			await page.screenshot({ path: join(folder, file), scale: "css" });
			const after = await page.evaluate(() => window.artyxAssetCapture.last);
			for (const key of ["eye", "quaternion", "fov", "pose", "buffer", "dpr"]) assert.deepEqual(after[key], before[key], `${id}/${key}`);
			shots.push({ id, progress, file, before, after });
			console.log(file, before.pose, before.triangles);
		}
		const summary = { ...await evidence(), browser: browser.version(), viewport, time, camera: camera ?? null, shots };
		const manifest = camera ? `${camera}-manifest.json` : "manifest.json";
		await writeFile(join(folder, manifest), JSON.stringify(summary, null, 2) + "\n");
		assert.deepEqual(summary.errors, [], `Ошибки при браузерной съёмке ${summary.url}`);
		return summary;
	} finally {
		await page.close();
	}
}

async function recordMotion(browser, folder, species) {
	const gull = species === "gull";
	const name = gull ? "gull-flight" : "whale-swim";
	const pose = gull ? "0.000b" : "2.000b";
	const query = gull ? { camera: "gull-flight" } : { camera: "whale-close", swim: 1 };
	const { page, evidence } = await openScene(browser, preview, query);
	const rawName = name + "-cast";
	const raw = join(folder, rawName);
	await mkdir(raw, { recursive: true });
	const cdp = await page.context().newCDPSession(page);
	const frames = [];
	const writes = [];
	try {
		cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
			void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
			if (!Number.isFinite(metadata.timestamp)) return;
			const file = `frame-${String(frames.length).padStart(5, "0")}.jpg`;
			frames.push({ file, time: metadata.timestamp });
			writes.push(writeFile(join(raw, file), Buffer.from(data, "base64")));
		});
		await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: viewport.width, maxHeight: viewport.height });
		await page.evaluate(animal => { window.artyxAssetCapture.record = animal; }, species);
		await positionCamera(page, gull ? 0 : 2);
		const start = await page.evaluate(() => window.artyxAssetCapture.last.timestamp);
		await page.waitForTimeout(7900);
		await cdp.send("Page.stopScreencast");
		await Promise.all(writes);
		const ordered = frames.filter((frame) => frame.time >= start).sort((a, b) => a.time - b.time);
		assert.ok(ordered.length >= 24, `Недостаточно браузерных кадров: ${ordered.length}`);
		const duration = ordered.at(-1).time - ordered[0].time;
		assert.ok(duration >= 6, `Браузерная запись слишком короткая: ${duration}`);
		const lastFrame = `file '${rawName}/${ordered.at(-1).file}'`;
		const concat = ordered.slice(0, -1).flatMap(({ file, time }, index) => [
			`file '${rawName}/${file}'`, `duration ${Math.max(.001, ordered[index + 1].time - time).toFixed(6)}`,
		]);
		const concatFile = join(folder, name + ".ffconcat");
		await writeFile(concatFile, `ffconcat version 1.0\n${[...concat, lastFrame].join("\n")}\n`);
		execFileSync("ffmpeg", ["-v", "error", "-y", "-i", concatFile, "-vf", "fps=24,format=yuv420p", "-c:v", "libx264", "-crf", "19", "-movflags", "+faststart", join(folder, name + ".mp4")]);
		const poses = await page.evaluate(key => window.artyxAssetCapture.poses.filter(sample => sample.pose === key), pose);
		const summary = { ...await evidence(), duration, capturedFrames: ordered.length, outputFps: 24, poses };
		await writeFile(join(folder, gull ? "gull-flight-manifest.json" : "swim-manifest.json"), JSON.stringify(summary, null, 2) + "\n");
		if (gull) {
			assert.ok(poses.every(sample => sample.bones.length === 12), "Ожидаются 12 костей чайки");
		} else {
			assert.equal(summary.rig?.bones.length, 17, "Ожидаются 17 костей из GLB");
			assert.ok(summary.rig.baseColor && summary.rig.normal && summary.rig.roughness, "В материале потери карт");
			assert.ok(new Set(poses.map(sample => JSON.stringify(sample.vertices))).size > 3, "Скиннинг не деформирует вершины");
		}
		assert.ok(new Set(poses.map((pose) => JSON.stringify(pose.bones))).size > 3, "Риг не меняет позу в реальном времени");
		assert.deepEqual(summary.errors, [], "Ошибки при записи анимации");
		console.log(`${name}.mp4 · ${ordered.length} кадров Chromium · ${duration.toFixed(2)} с`);
	} finally {
		await page.close();
	}
}

async function compare(baselineDir, previewDir) {
	const original = JSON.parse(await readFile(join(baselineDir, "manifest.json")));
	const candidate = JSON.parse(await readFile(join(previewDir, "manifest.json")));
	assert.deepEqual(original.viewport, candidate.viewport);
	assert.equal(original.time, candidate.time);
	const inputs = [];
	const cameraDifferences = [];
	for (const [id, , label] of scenes) {
		const a = original.shots.find((shot) => shot.id === id).before;
		const b = candidate.shots.find((shot) => shot.id === id).before;
		for (const key of ["eye", "quaternion", "pose", "buffer", "dpr"]) assert.deepEqual(a[key], b[key], `${id}/${key}`);
		// Камера сохраняет последнюю проекцию поворота буя в пределах штатного порога 0,005°.
		const fovDeltaDegrees = Math.abs(a.fov - b.fov);
		assert.ok(fovDeltaDegrees <= (id === "surface" ? .005 : 0), `${id}/fov: ${fovDeltaDegrees}`);
		cameraDifferences.push({ id, fovDeltaDegrees });
		inputs.push("-label", `До · ${label}`, join(baselineDir, `${id}.png`), "-label", `После · ${label}`, join(previewDir, `${id}.png`));
	}
	await writeFile(join(output, "comparison-camera.json"), JSON.stringify(cameraDifferences, null, 2) + "\n");
	const font = execFileSync("fc-match", ["-f", "%{file}\n", "Noto Sans"], { encoding: "utf8" }).trim();
	execFileSync("magick", [
		"montage", "-font", font, "-pointsize", "16", "-fill", "#e8eff3", ...inputs,
		"-thumbnail", "608x342", "-tile", "2x", "-geometry", "+10+8", "-background", "#10161b", "-quality", "93", join(output, "comparison.jpg"),
	]);
}

const baselineDir = join(output, "baseline");
const previewDir = join(output, "preview");
if (mode === "compare") await compare(baselineDir, previewDir);
else {
	const browser = await openBrowser();
	try {
		if (["all", "baseline"].includes(mode)) await capture(browser, baseline, scenes, baselineDir);
		if (["all", "preview"].includes(mode)) {
			const result = await capture(browser, preview, scenes, previewDir);
			assert.equal(result.rig?.bones.length, 17, "Ожидается новый риг горбача");
		assert.equal(result.ice?.triangles, Number(process.env.ARTYX_EXPECT_ICE_TRIANGLES || 228868), "Съёмка использует другую сетку ледника");
			assert.ok(result.ice.baseColor && result.ice.normal && result.ice.roughness, "В шейдере ледника отсутствуют карты GLB");
			const treated = new Set(result.ship.map(({ name }) => name));
			for (const name of ["Chequer deck", "Edges", "Hull", "Marine paint", "Plate", "Red lead"])
				assert(treated.has(name), `Не найден материал корпуса ${name}`);
			await compare(baselineDir, previewDir);
		}
		if (["all", "extras"].includes(mode)) {
			await capture(browser, preview, [["whale-close", 2]], previewDir, "whale-close");
			await capture(browser, preview, [["ship-keel", 4.62]], previewDir, "ship-keel");
		}
		if (["all", "video"].includes(mode)) await recordMotion(browser, previewDir, "whale");
		if (mode === "gull-video") await recordMotion(browser, previewDir, "gull");
	} finally {
		await browser.close();
	}
}
