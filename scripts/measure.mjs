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
];

async function measure(browser, width, height) {
	const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 760 });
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
		const samples = await page.evaluate(
			() =>
				new Promise((resolve) => {
					const gaps = [];
					requestAnimationFrame((start) => {
						let previous = start;
						function tick(now) {
							gaps.push(now - previous);
							previous = now;
							if (now - start < 20_000) requestAnimationFrame(tick);
							else resolve({ duration: now - start, gaps });
						}
						requestAnimationFrame(tick);
					});
				}),
		);
		const sorted = samples.gaps.sort((a, b) => a - b);
		const quantile = (q) => +sorted[Math.ceil(q * sorted.length) - 1].toFixed(2);
		await page.getByRole("button", { name: "Включить звук" }).click();
		await page.getByRole("button", { name: "Выключить звук" }).waitFor();
		for (const [index, hash] of route.entries()) {
			if (index === 0) continue;
			await page.evaluate((hash) => {
				location.hash = hash;
			}, hash);
			const pose = (index >= 8 ? index - 1 : index).toFixed(3) + (index >= 8 ? "b" : "e");
			await page.waitForFunction(
				(pose) => document.querySelector("canvas")?.dataset.pose === pose,
				pose,
			);
		}
		await page.waitForLoadState("networkidle");
		const entries = [...requests.values()];
		const assets = [
			"iceberg.glb",
			"wreck-exterior.glb",
			"wreck-interior.glb",
			"drone.ogg",
			"metal.ogg",
			"pulse.ogg",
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
			routeBytes: total(),
			frames: sorted.length,
			shot: "S0",
			durationMs: +samples.duration.toFixed(2),
			p50: quantile(0.5),
			p95: quantile(0.95),
			max: quantile(1),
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
