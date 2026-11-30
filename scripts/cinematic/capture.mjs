import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "../browser.mjs";

const origin = process.env.ARTYX_URL || "http://127.0.0.1:4180";
const folder = process.env.ARTYX_CAPTURE_DIR || "review/CR-00/baseline";
const benchmark = process.argv.includes("--benchmark");
const extra = process.argv.includes("--extra");
const composition = process.argv.includes("--composition");
const skipLoader = process.argv.includes("--skip-loader");
const matchedCamera = process.argv.includes("--matched-camera");
const unoccludedVolume = process.argv.includes("--unoccluded-volume");
assert(!(composition && matchedCamera), "Кадр новой постановки требует рабочей камеры");
const [width, height] = (process.env.ARTYX_VIEWPORT || "1280x720").split("x").map(Number);
const viewport = { width, height };
const time = Number(process.env.ARTYX_SCENE_TIME || 4.7);
const buildId = (await readFile(".next/BUILD_ID", "utf8")).trim();
const baseline = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const diff = execFileSync("git", ["diff", "HEAD", "--", "src", "public"], { encoding: "utf8" });
assert(!diff, "Для съёмки следует собрать зафиксированный исходный код и ассеты");
await mkdir(folder, { recursive: true });
const browser = await openBrowser();
const errors = new Set();
const shots = [];
try {
	const page = await browser.newPage({ viewport, deviceScaleFactor: 1, hasTouch: width < 760 });
	page.setDefaultTimeout(90_000);
	page.on("pageerror", (error) => errors.add(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.add(message.text());
	});
	page.on("response", (response) => {
		if (response.status() >= 400) errors.add(`HTTP ${response.status()} ${response.url()}`);
	});

	await page.addInitScript(() => {
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: renderer }) => {
			if (!renderer.isWebGLRenderer) return;
			const context = renderer.getContext();
			const debug = context.getExtension("WEBGL_debug_renderer_info");
			window.crRenderer = {
				gpu: debug && context.getParameter(debug.UNMASKED_RENDERER_WEBGL),
				colorSpace: renderer.outputColorSpace, toneMapping: renderer.toneMapping,
				exposure: renderer.toneMappingExposure, samples: context.getParameter(context.SAMPLES),
			};
			let onShaderError = renderer.debug.onShaderError;
			const reportShaderError = (gl, program, vertex, fragment) => {
				console.error(gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
				onShaderError?.(gl, program, vertex, fragment);
			};
			Object.defineProperty(renderer.debug, "onShaderError", {
				get: () => reportShaderError,
				set: (report) => { onShaderError = report; },
			});
			const render = renderer.render;
			renderer.render = function (scene, camera) {
				if (camera.layers.mask === 1 && !this.getRenderTarget() && this.domElement.dataset.sceneReady) {
					window.crRenderer.toneMapping = this.toneMapping;
					window.crRenderer.colorSpace = this.outputColorSpace;
					window.crRenderer.exposure = this.toneMappingExposure;
					window.crPose = {
						eye: camera.position.toArray(), quaternion: camera.quaternion.toArray(),
						fov: camera.fov, pose: this.domElement.dataset.pose,
						ascentDepth: this.domElement.dataset.ascentDepth,
						fog: scene.fog && { density: scene.fog.density, linearRgb: scene.fog.color.toArray() },
						envIntensity: scene.environmentIntensity,
					};
				}
				return render.call(this, scene, camera);
			};
		});
	});
	const captureUrl = new URL("/", origin);
	captureUrl.searchParams.set("time", String(time));
	if (matchedCamera) captureUrl.searchParams.set("camera", "matched");
	if (unoccludedVolume) captureUrl.searchParams.set("volume", "unoccluded");
	const response = await page.goto(captureUrl.href, { waitUntil: "domcontentloaded" });
	assert(response?.ok() && (await response.text()).includes(buildId), "Сервер должен запустить текущую production-сборку");
	const snapshot = () => page.evaluate(() => {
		const main = document.querySelector("main.dive");
		const canvas = main.querySelector("canvas");
		const video = main.querySelector("video");
		return {
			...window.crPose, boot: main.dataset.boot, chapter: main.dataset.chapter,
			scroll: scrollY, depth: main.querySelector("footer .depth")?.textContent,
			buffer: canvas ? [canvas.width, canvas.height] : null,
			volumeDepth: canvas?.dataset.volumeDepth, volumeSamples: canvas?.dataset.volumeSamples,
			volumeVisibility: canvas?.dataset.volumeVisibility,
			dpr: devicePixelRatio, videoTime: video?.currentTime, videoPlaying: video?.dataset.playing,
		};
	});
	async function save(id, validate) {
		const before = await snapshot();
		await page.screenshot({ path: join(folder, id + ".png"), scale: "css" });
		const after = await snapshot();
		validate?.(before, after);
		shots.push({ id, file: id + ".png", before, after });
		console.log(id, before.pose, before.depth);
	}
	if (!benchmark && !composition && !skipLoader) {
		await page.locator(".buoy-film[data-playing=true]").waitFor();
		await page.waitForFunction(() => {
			const film = document.querySelector(".buoy-film");
			return film && film.currentTime >= 1.05 && film.currentTime < 1.55;
		});
		await save("loader", (a, b) => {
			assert.equal(a.videoPlaying, "true");
			assert.equal(b.videoPlaying, "true");
			assert.ok(b.videoTime < 1.8);
		});
	}
	await page.locator('main[data-boot="ready"] canvas[data-scene-ready=true], main[data-boot="failed"]').waitFor();
	assert.equal(await page.locator("main").getAttribute("data-boot"), "ready", [...errors].join("\n"));

	async function take(id, progress, branch = "b") {
		await page.evaluate((p) => {
			scrollTo({ top: Math.round(p * document.querySelector(".chapter").offsetHeight), behavior: "instant" });
		}, progress);
		const atPose = (key) => key?.endsWith(branch) && Math.abs(Number.parseFloat(key) - progress) < .003;
		await page.waitForFunction(([p, suffix]) => {
			const pose = window.crPose?.pose;
			return pose?.endsWith(suffix) && Math.abs(Number.parseFloat(pose) - p) < .003 && !window.crPose.ascentDepth;
		}, [progress, branch]);
		await page.waitForTimeout(420);
		await save(id, (a, b) => {
			assert.ok(atPose(a.pose) && atPose(b.pose));
			assert.deepEqual(a.eye, b.eye);
			assert.deepEqual(a.quaternion, b.quaternion);
		});
	}
	async function rise(endpoint, depth) {
		await page.locator("footer .depth").filter({ hasText: depth }).waitFor();
		await page.locator(`#${endpoint}`).getByRole("button", { name: "Всплыть" }).click();
		await page.waitForFunction(() => Number(window.crPose?.ascentDepth) <= 23 && Number(window.crPose?.ascentDepth) >= 14);
		await save(endpoint + "-ascent", (a, b) => {
			assert.ok(Number(a.ascentDepth) >= 14 && Number(b.ascentDepth) > 0);
		});
		await page.locator('main[data-ascending="false"] canvas[data-pose="0.000b"]').waitFor();
		await take(endpoint + "-returned", 0);
	}

	if (composition) {
		await take("ship-composition", 4.62);
	} else if (benchmark) {
		await take("whale", 2);
		await take("ship-reveal", 4.62);
	} else {
		for (const [id, p] of [
			["surface", 0], ["waterline", 1], ["under-ice", 1.48], ["whale", 2], ["school", 3],
			["jellyfish", 4], ["ship-reveal", 4.62], ["ship-exterior", 5], ["hatch", 6],
			["corridor", 7], ["bridge", 7.64], ["crt", 8],
		]) await take(id, p);
		await rise("terminal", "049 м");
		await take("repeat-hatch", 6);
		await page.getByRole("link", { name: "Продолжить снаружи" }).click();
		await take("stern", 7, "e");
		await take("seafloor", 8, "e");
		await take("rift", 9, "e");
		await rise("rift", "115 м");
	}
	if (extra) {
		await take("whale-approach", 1.78);
		await take("ship-along-rail", 5.28);
	}
	await writeFile(join(folder, "manifest.json"), JSON.stringify({
		sha: baseline, buildId, viewport, time, matchedCamera, unoccludedVolume, browser: browser.version(),
		renderer: await page.evaluate(() => window.crRenderer), shots, errors: [...errors],
	}, null, 2) + "\n");
	assert.deepEqual([...errors], [], "Ошибки при браузерной съёмке");
} finally {
	await browser.close();
}
