import { openBrowser } from "./browser.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { cpus, release } from "node:os";

const url = process.env.ARTYX_URL || "http://127.0.0.1:4173";
const output = process.env.ARTYX_MEASURE_FILE || "review/P07/measurements.json";
const build = (await readFile(".next/BUILD_ID", "utf8")).trim();
const route = [
	"surface",
	"waterline",
	"whale",
	"school",
	"depth",
	"wreck",
	"hatch",
	"exterior",
	"corridor",
	"terminal",
	"shelf",
	"rift",
];
const checkpoints = {
	school: { shot: "S3" },
	wreck: { shot: "S5", ready: "vessel-ready" },
	rift: { shot: "S11", ready: "rift-ready" },
};

async function measureHold(page, shot, duration) {
	const snapshot = () => page.evaluate(() => {
		const renderer = window.perfRenderer;
		const canvas = renderer.domElement;
		const gl = renderer.getContext();
		const scene = window.perfScenes.find((scene) => scene.children.some((o) => o.isHemisphereLight));
		const objects = {};
		for (const name of ["Herring gull", "Atlantic herring", "Polar cod", "Suspended_hook", "Coastal shelf", "Rift cliffs", "Rift moon jelly"]) {
			const object = scene.getObjectByName(name) ?? scene.getObjectByName(name + " LOD 0");
			if (!object?.visible) continue;
			let visible = true;
			object.traverseAncestors((ancestor) => { if (!ancestor.visible) visible = false; });
			if (!visible) continue;
			objects[name] = {
				matrix: Array.from(object.instanceMatrix ? object.instanceMatrix.array.slice(0, 16) : object.matrixWorld.elements),
				instances: object.count ?? 1,
			};
		}
		if (canvas.dataset.sceneReady !== "true" || gl.isContextLost() ||
			gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
			throw new Error("Буфер сцены недоступен при удержании камеры");
		}
		return { pose: canvas.dataset.pose, objects, calls: renderer.info.render.calls,
			triangles: renderer.info.render.triangles, buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight] };
	});
	const viewport = page.viewportSize();
	const clip = { x: Math.floor((viewport.width - 224) / 2), y: Math.floor((viewport.height - 128) / 2), width: 224, height: 128 };
	const image = async () => (await page.screenshot({clip})).toString("base64");
	const before = await snapshot();
	const first = await image();
	const samples = await page.evaluate((duration) => new Promise((resolve) => {
		const gaps = [], rendered = [];
		requestAnimationFrame((start) => {
			let previous = start, lastRender = start, frame = window.perfRenderer.info.render.frame;
			function tick(now) {
				gaps.push(now - previous);
				previous = now;
				const current = window.perfRenderer.info.render.frame;
				if (current !== frame) {
					rendered.push(now - lastRender);
					lastRender = now;
					frame = current;
				}
				if (now - start < duration) requestAnimationFrame(tick);
				else resolve({ duration: now - start, gaps, rendered });
			}
			requestAnimationFrame(tick);
		});
	}), duration);
	const after = await snapshot();
	const imageDifference = await page.evaluate(async (shots) => {
		const frames = await Promise.all(shots.map(async (shot) => {
			const img = new Image();
			img.src = "data:image/png;base64," + shot;
			await img.decode();
			const ctx = new OffscreenCanvas(img.width, img.height).getContext("2d");
			ctx.drawImage(img, 0, 0);
			return ctx.getImageData(0, 0, img.width, img.height).data;
		}));
		let changed = 0;
		for (let k = 0; k < frames[0].length; k += 4) {
			const rgb = Math.abs(frames[0][k]-frames[1][k]) +
				Math.abs(frames[0][k+1]-frames[1][k+1]) + Math.abs(frames[0][k+2]-frames[1][k+2]);
			if (rgb >= 5) changed++;
		}
		return +(400 * changed / frames[0].length).toFixed(2);
	}, [first, await image()]);
	if (before.pose !== after.pose || after.triangles === 0 || samples.rendered.length < 2) {
		throw Error("Сцена не удержала позу или прекратила рендер на " + shot);
	}
	const motion = {};
	for (const [name, state] of Object.entries(after.objects)) {
		const prior = before.objects[name];
		if (prior) motion[name] = { instances: state.instances,
			matrixDelta: +Math.max(...state.matrix.map((v, i) => Math.abs(v - prior.matrix[i]))).toFixed(5) };
	}
	if (shot === "S5" && !motion["Coastal shelf"]?.instances) throw Error("Скан скалы отсутствует на S5");
	if (shot === "S11" && !motion["Rift cliffs"]?.instances) throw Error("Скальная кромка отсутствует на S11");
	const expectedMotion = { S0: ["Herring gull"], S3: ["Atlantic herring"], S5: ["Suspended_hook", "Polar cod"], S11: ["Rift moon jelly"] };
	for (const name of expectedMotion[shot]) {
		if (!(motion[name]?.matrixDelta > 0)) throw Error("Отсутствует движение " + name + " на " + shot);
	}
	const timing = (gaps) => {
		gaps.sort((a,b) => a-b);
		const percentile = (p) => +gaps[Math.ceil(p * gaps.length)-1].toFixed(2);
		return {frames: gaps.length, p50: percentile(.5), p95: percentile(.95), max: percentile(1)};
	};
	// Прежний прогон снимал S3 и S5 восемь секунд. Сохраняем такой же интервал из текущего замера.
	let elapsed = 0;
	const previousWindow = samples.gaps.filter(gap => {
		const include = elapsed < 8000;
		elapsed += gap;
		return include;
	});
	return { shot, durationMs: +samples.duration.toFixed(2), ...timing(samples.gaps),
		observedRenders: timing(samples.rendered), pose: after.pose, buffer: after.buffer,
		firstEightSeconds: timing(previousWindow),
		drawCalls: after.calls, triangles: after.triangles, motion, imageChangedPercent: imageDifference };
}

async function measure(browser, width, height) {
	const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 760 });
	await page.addInitScript(() => {
		window.perfScenes = [];
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({detail}) => {
			if (detail.isScene) window.perfScenes.push(detail);
			if (detail.isWebGLRenderer) window.perfRenderer = detail;
		});
	});
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Network.enable");
	await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
	const requests = new Map();
	const failures = [];
	cdp.on("Network.responseReceived", ({ requestId, response }) => {
		const location = new URL(response.url);
		if (location.origin === new URL(url).origin) {
			requests.set(requestId, { path: location.pathname, status: response.status });
		}
	});
	cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
		const request = requests.get(requestId);
		if (request) request.bytes = encodedDataLength;
	});
	cdp.on("Network.loadingFailed", ({ requestId, errorText }) => {
		failures.push({ path: requests.get(requestId)?.path, errorText });
	});
	const total = () =>
		[...requests.values()].reduce((sum, request) => sum + (request.bytes || 0), 0);

	try {
		await page.goto(url);
		await page.locator('canvas[data-scene-ready="true"]').waitFor();
		const surfaceReadyMs = await page.evaluate(() => performance.now());
		await page.waitForLoadState("networkidle");
		const coldBytes = total();
		const coldRequests = [...requests.values()].map((request) => ({ ...request }));
		const gpu = await page.evaluate(() => {
			const canvas = document.querySelector("canvas");
			const gl = canvas.getContext("webgl2");
			return {
				renderer: gl.getParameter(
					gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
				),
				buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
				dpr: devicePixelRatio,
			};
		});
		const surface = await measureHold(page, "S0", 20_000);
		const holds = [surface];
		let previousPathBytes;
		await page.getByRole("button", { name: "Включить звук" }).click();
		await page.getByRole("button", { name: "Выключить звук" }).waitFor();
		for (const [index, hash] of route.entries()) {
			if (index === 0) continue;
			await page.evaluate((hash) => {
				location.hash = hash;
			}, hash);
			const outer = ["exterior", "shelf", "rift"].includes(hash);
			const position = {corridor: 7, terminal: 8, shelf: 8, rift: 9}[hash] ?? index;
			const pose = position.toFixed(3) + (outer ? "e" : "b");
			await page.waitForFunction(
				(pose) => document.querySelector("canvas")?.dataset.pose === pose,
				pose,
			);
			const checkpoint = checkpoints[hash];
			if (checkpoint) {
				if (checkpoint.ready) await page.locator(`canvas[data-${checkpoint.ready}="true"]`).waitFor();
				await page.waitForLoadState("networkidle");
				holds.push(await measureHold(page, checkpoint.shot, 20_000));
			}
			if (hash === "terminal") {
				await page.locator('canvas[data-interior-ready="true"]').waitFor();
				await page.waitForLoadState("networkidle");
				previousPathBytes = total();
			}
		}
		await page.waitForLoadState("networkidle");
		const entries = [...requests.values()];
		const assets = [
			"iceberg.glb",
			"coastal-shelf.glb",
			"rift.glb",
			"wreck-exterior.glb",
			"wreck-interior.glb",
			"drone.ogg",
			"metal.ogg",
			"pulse.ogg",
			"surface-swell.ogg",
		];
		for (const file of assets) {
			if (
				!entries.some((r) => r.path.endsWith("/" + file) && r.status === 200 && r.bytes > 0)
			)
				throw Error("Отсутствует " + file);
		}
		return {
			width,
			height,
			tier: width < 760 ? "balanced" : "desktop",
			...gpu,
			surfaceReadyMs: +surfaceReadyMs.toFixed(1),
			coldBytes,
			previousPathBytes,
			routeBytes: total(),
			shot: surface.shot,
			durationMs: surface.durationMs,
			frames: surface.frames,
			p50: surface.p50,
			p95: surface.p95,
			max: surface.max,
			holds,
			failures,
			coldRequests,
			requests: entries,
		};
	} finally {
		await page.close();
	}
}

const browser = await openBrowser();
try {
	const measurements = [];
	for (const [w, h] of [
		[1280, 720],
		[390, 844],
	]) {
		const row = await measure(browser, w, h);
		measurements.push(row);
		console.log(w, h, row.p95, row.coldBytes, row.routeBytes);
	}
	await writeFile(
		output,
		JSON.stringify(
			{
				build,
				browser: browser.version(),
				cpu: cpus()[0].model,
				kernel: release(),
				cacheDisabled: true,
				network: "loopback",
				headless: true,
				measurements,
			},
			null,
			2,
		) + "\n",
	);
} finally {
	await browser.close();
}
