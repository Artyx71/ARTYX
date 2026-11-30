import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { cpus, release, totalmem } from "node:os";
import { openBrowser } from "../browser.mjs";

const url = new URL(process.env.ARTYX_URL || "http://127.0.0.1:4173/");
const output = process.env.ARTYX_HF_PERF_DIR || "review/HF-00/performance";
const mode = process.argv[2] || "baseline";
assert(["baseline", "profile"].includes(mode), "Режим: baseline или profile");
const benchmark = process.env.ARTYX_CR_BENCHMARK === "1";
const expeditionBenchmark = process.env.ARTYX_WS_BENCHMARK === "1";
assert(!benchmark || mode === "profile", "Профиль эталонных сцен требует режима profile");
assert(!expeditionBenchmark || mode === "profile", "Профиль экспедиции требует режима profile");
const expedition = expeditionBenchmark ? await import("../../src/widgets/ocean-experience/model/expedition.ts") : null;
const shotMs = 3000;
const settleMs = 450;
const cases = [
	{ id: "desktop", width: 1280, height: 720, tier: "desktop" },
	{ id: "portrait", width: 390, height: 844, tier: "balanced" },
];
const profileViewport = process.env.ARTYX_HF_PROFILE_VIEW;
assert(!profileViewport || cases.some(config => config.id === profileViewport), "Размер профиля: desktop или portrait");
const configuredCases = profileViewport ? cases.filter(config => config.id === profileViewport) : cases;
const pinnedDpr = process.env.ARTYX_HF_PROFILE_DPR ? Number(process.env.ARTYX_HF_PROFILE_DPR) : null;
assert(pinnedDpr === null || pinnedDpr >= .5 && pinnedDpr <= 2, "DPR профиля должен быть от 0,5 до 2");
const shots = [
	["surface", "0.000b"], ["waterline", "1.000b"], ["whale", "2.000b"], ["school", "3.000b"],
	["depth", "4.000b"], ["wreck", "5.000b", "vessel"], ["hatch", "6.000b", "interior"],
	["corridor", "7.000b", "interior"], ["terminal", "8.000b", "interior"],
	["exterior", "7.000e", "vessel"], ["shelf", "8.000e", "rift"], ["rift", "9.000e", "rift"],
	["first-hull", "4.620b", "vessel"],
];
if (expedition) {
	for (const [label, second] of [["guardian", 51.5], ["void", 118], ["second-waterline", 172], ["workspace", 206.5], ["dissolution", 222]]) {
		const position = expedition.expeditionStart + second * expedition.expeditionViewportRate;
		shots.push([label, `${position.toFixed(3)}e`, undefined, second]);
	}
}

function summarize(samples) {
	if (!samples.length) return { samples: 0 };
	const sorted = [...samples].sort((a, b) => a - b);
	const at = (p) => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(3);
	return { samples: sorted.length, p50: at(0.50), p95: at(0.95), max: at(1) };
}

async function temperatures() {
	const directory = "/sys/class/hwmon";
	try {
		for (const entry of await readdir(directory)) {
			const path = `${directory}/${entry}`;
			if ((await readFile(`${path}/name`, "utf8")).trim() !== "coretemp") continue;
			const label = (await readFile(`${path}/temp1_label`, "utf8")).trim();
			const celsius = Number(await readFile(`${path}/temp1_input`, "utf8")) / 1000;
			return { label, celsius };
		}
	} catch (error) {
		return { unavailable: error.code };
	}
	return { unavailable: "Датчик coretemp отсутствует" };
}

async function systemSetting(path) {
	return readFile(path, "utf8").then((value) => value.trim(), () => null);
}

function installProbe({ profile, pinnedDpr }) {
	const probe = window.hfPerf = { boot: {}, warmShots: [], filmFrames: [], compileCalls: [], warmDraws: [], renderers: 0 };
	const mark = (field) => probe.boot[field] ??= performance.now();
	const syncObjects = new WeakSet();
	const proto = WebGL2RenderingContext.prototype;
	const originalFence = proto.fenceSync;
	const originalWait = proto.clientWaitSync;
	proto.fenceSync = function (...args) {
		const sync = originalFence.apply(this, args);
		if (sync && Number(this.canvas.dataset.warmShots) > 0 && !this.canvas.dataset.sceneReady) {
			syncObjects.add(sync);
			probe.boot.uploadFenceSubmitted = performance.now();
		}
		return sync;
	};
	proto.clientWaitSync = function (sync, ...args) {
		const status = originalWait.call(this, sync, ...args);
		if (sync && syncObjects.has(sync) && (status === this.ALREADY_SIGNALED || status === this.CONDITION_SATISFIED)) {
			probe.boot.uploadFenceSignaled = performance.now();
		}
		return status;
	};

	const filmObserved = new WeakSet();
	new MutationObserver((changes) => {
		const main = document.querySelector("main.dive");
		const canvas = probe.renderer?.domElement;
		const film = document.querySelector(".buoy-film");
		if (film && !filmObserved.has(film)) {
			filmObserved.add(film);
			function videoFrame(now, frame) {
				mark("filmFrameCallback");
				if (profile) {
					probe.filmFrames.push({ now, expectedDisplayTime: frame.expectedDisplayTime, mediaTime: frame.mediaTime,
						presentationTime: frame.presentationTime, presentedFrames: frame.presentedFrames });
					if (film.isConnected) film.requestVideoFrameCallback(videoFrame);
				}
			}
			film.requestVideoFrameCallback?.(videoFrame);
		}
		if (film?.dataset.playing === "true") mark("filmPlaying");
		if (main?.dataset.boot === "materials") mark("materials");
		if (main?.dataset.boot === "turn") mark("turn");
		if (main?.dataset.boot === "ready" && main.dataset.locked === "false") mark("controlsUnlocked");
		if (canvas?.dataset.buoyReady === "true") mark("firstBuoyRender");
		if (canvas?.dataset.sceneReady === "true") mark("sceneReady");
		if (changes.some((change) => change.attributeName === "data-warm-shots")) {
			probe.warmShots.push({ count: Number(canvas?.dataset.warmShots), time: performance.now() });
		}
	}).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: [
		"data-playing", "data-boot", "data-locked", "data-buoy-ready", "data-scene-ready", "data-warm-shots",
	] });

	window.__THREE_DEVTOOLS__ = new EventTarget();
	window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
		if (!detail.isWebGLRenderer) return;
		probe.renderer = detail;
		probe.renderers++;
		if (pinnedDpr !== null) {
			const setPixelRatio = detail.setPixelRatio.bind(detail);
			detail.setPixelRatio = () => setPixelRatio(pinnedDpr);
			detail.setPixelRatio(pinnedDpr);
		}
		if (!profile) return;
		const gl = detail.getContext();
		const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
		const compileAsync = detail.compileAsync;
		detail.compileAsync = function (...args) {
			if (probe.boot.turn) return compileAsync.apply(this, args);
			const start = performance.now();
			const result = compileAsync.apply(this, args);
			const row = { start, callMs: performance.now() - start };
			probe.compileCalls.push(row);
			return result.then((value) => {
				row.settledMs = performance.now() - start;
				return value;
			});
		};
		const render = detail.render;
		let pending = [];
		let rendering = false;
		function disjoint() {
			if (!timer || !pending.length || !gl.getParameter(timer.GPU_DISJOINT_EXT)) return false;
			for (const { query, sample } of pending) {
				gl.deleteQuery(query);
				sample.gpuMs.length = 0;
				sample.disjoint = true;
			}
			pending = [];
			return true;
		}
		detail.render = function (...args) {
			if (rendering) return render.apply(this, args);
			if (!probe.profileWindow && !pending.length) {
			if (!probe.boot.materials || probe.boot.turn || detail.getRenderTarget() || args[1]?.layers?.mask !== 1) return render.apply(this, args);
				const start = performance.now();
				try {
					return render.apply(this, args);
				} finally {
					probe.warmDraws.push({ start, callMs: performance.now() - start });
				}
			}
			disjoint();
			while (pending[0] && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
				if (disjoint()) break;
				const { query, sample } = pending.shift();
				const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
				gl.deleteQuery(query);
				if (!sample.disjoint && ns > 0) sample.gpuMs.push(ns / 1e6);
			}
			const sample = probe.profileWindow;
			if (!sample || detail.getRenderTarget()) return render.apply(this, args);
			let query;
			sample.renders++;
			// Остальные кадры дают очереди время завершиться без синхронного чтения GPU.
			if (timer && !sample.disjoint && sample.renders % 4 === 1 && pending.length < 8) {
				query = gl.createQuery();
				if (query) {
					gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
					sample.issued++;
				}
			}
			rendering = true;
			performance.mark("hf-perf:render:start");
			const start = performance.now();
			try {
				return render.apply(this, args);
			} finally {
				sample.renderMs.push(performance.now() - start);
				performance.mark("hf-perf:render:end");
				rendering = false;
				if (query) {
					gl.endQuery(timer.TIME_ELAPSED_EXT);
					pending.push({ query, sample });
				}
			}
		};
	});

	probe.snapshot = () => {
		const renderer = probe.renderer;
		const canvas = renderer.domElement;
		const gl = renderer.getContext();
		return {
			pose: canvas.dataset.pose,
			buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
			browserDpr: devicePixelRatio,
			rendererDpr: renderer.getPixelRatio(),
			render: { ...renderer.info.render },
			resources: { ...renderer.info.memory, programs: renderer.info.programs?.length },
			renderers: probe.renderers,
			canvasCount: document.querySelectorAll("canvas").length,
			contextLost: gl.isContextLost(),
		};
	};
}

async function networkLog(cdp) {
	await cdp.send("Network.enable");
	const requests = [];
	const active = new Map();
	let phase = "cold";
	cdp.on("Network.requestWillBeSent", ({ requestId, request, type }) => {
		const location = new URL(request.url);
		if (location.origin !== url.origin) return;
		const row = { phase, path: location.pathname, type, decodedReceived: 0, encodedChunksReceived: 0 };
		if (request.headers.Range) row.range = request.headers.Range;
		requests.push(row);
		active.set(requestId, row);
	});
	cdp.on("Network.responseReceived", ({ requestId, response, type }) => {
		const row = active.get(requestId);
		if (!row) return;
		Object.assign(row, { type, status: response.status, fromDiskCache: response.fromDiskCache, fromServiceWorker: response.fromServiceWorker });
	});
	cdp.on("Network.requestServedFromCache", ({ requestId }) => {
		const row = active.get(requestId);
		if (row) row.servedFromCache = true;
	});
	cdp.on("Network.dataReceived", ({ requestId, dataLength, encodedDataLength }) => {
		const row = active.get(requestId);
		if (!row) return;
		row.decodedReceived += dataLength;
		row.encodedChunksReceived += encodedDataLength;
	});
	cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
		const row = active.get(requestId);
		if (row) row.transferred = encodedDataLength;
	});
	cdp.on("Network.loadingFailed", ({ requestId, errorText, canceled }) => {
		const row = active.get(requestId);
		if (row) Object.assign(row, { error: errorText, canceled });
	});
	return { requests, setPhase: (name) => { phase = name; } };
}

async function waitReady(page) {
	await page.waitForFunction(() => {
		const boot = document.querySelector("main.dive")?.dataset.boot;
		return boot === "ready" || boot === "failed";
	}, null, { timeout: 150_000 });
	const data = await page.evaluate(() => {
		const probe = window.hfPerf;
		return {
			bootState: document.querySelector("main.dive")?.dataset.boot,
			timers: probe.boot,
			firstPaints: performance.getEntriesByType("paint").map(({ name, startTime }) => ({ name, startTime })),
			warmShots: probe.warmShots,
			filmFrames: probe.filmFrames,
			compileCalls: probe.compileCalls,
			warmDraws: probe.warmDraws,
		};
	});
	if (data.bootState !== "ready") throw new Error(`Сцена завершила прогрев со статусом ${data.bootState}: ${JSON.stringify(data)}`);
	assert(data.warmShots.at(-1)?.count > 0);
	assert(data.timers.uploadFenceSignaled >= data.timers.uploadFenceSubmitted);
	return data;
}

async function hardware(page) {
	return page.evaluate(() => {
		const gl = window.hfPerf.renderer.getContext();
		const debug = gl.getExtension("WEBGL_debug_renderer_info");
		return {
			userAgent: navigator.userAgent,
			version: gl.getParameter(gl.VERSION),
			vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
			renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
			gpuTimerQuery: Boolean(gl.getExtension("EXT_disjoint_timer_query_webgl2")),
		};
	});
}

async function checkpoint(page, index) {
	const [id, pose, ready, second] = shots[index];
	await page.waitForFunction(({ pose, ready, close }) => {
		const canvas = window.hfPerf.renderer.domElement;
		const actual = canvas.dataset.pose;
		const atPose = close
			? actual?.endsWith(pose.slice(-1)) && Math.abs(Number.parseFloat(actual) - Number.parseFloat(pose)) < .003
			: actual === pose;
		return atPose && (!ready || canvas.getAttribute(`data-${ready}-ready`) === "true");
	}, { pose, ready, close: pose === "4.620b" || second !== undefined });
	if (index === 8 || index === 11) {
		const depth = await page.locator("footer .depth").textContent();
		assert.equal(depth.trim(), index === 8 ? "049 м" : "115 м");
	}
	return id;
}

async function sampleShot(page, index, samples = 2) {
	await checkpoint(page, index);
	await page.waitForTimeout(settleMs);
	const id = `S${index}`;
	console.log(id, shots[index][0]);
	const take = await page.evaluate(({ id, samples, duration, profile }) => {
		const probe = window.hfPerf;
		const measure = async (index) => {
			const label = `hf-perf:${id}:${index}`;
			const windowStats = { renders: 0, issued: 0, disjoint: false, renderMs: [], gpuMs: [] };
			const start = probe.snapshot();
			performance.mark(`${label}:start`);
			if (profile) probe.profileWindow = windowStats;
			const raf = await new Promise((resolve) => requestAnimationFrame((first) => {
				const gaps = [];
				const frames = [];
				let previous = first;
				let lastRender = first;
				let oldFrame = probe.renderer.info.render.frame;
				function tick(now) {
					gaps.push(now - previous);
					previous = now;
					const frame = probe.renderer.info.render.frame;
					if (frame !== oldFrame) {
						frames.push(now - lastRender);
						oldFrame = frame;
						lastRender = now;
					}
					if (now - first < duration) requestAnimationFrame(tick);
					else resolve({ gaps, frames, durationMs: now - first });
				}
				requestAnimationFrame(tick);
			}));
			probe.profileWindow = null;
			performance.mark(`${label}:end`);
			const end = probe.snapshot();
			if (profile) await new Promise((resolve) => setTimeout(resolve, 400));
			return { label, start, end, raf, profile: profile ? windowStats : null };
		};
		return (async () => {
			const result = [];
			for (let index = 1; index <= samples; index++) result.push(await measure(index));
			return result;
		})();
	}, { id, samples, duration: shotMs, profile: mode === "profile" });
	return take.map((row) => {
		if (shots[index][1] !== "4.620b" && shots[index][3] === undefined) assert.equal(row.start.pose, shots[index][1]);
		assert.equal(row.end.pose, row.start.pose);
		assert.equal(row.end.contextLost, false);
		assert(row.end.render.triangles > 0 && row.raf.frames.length > 1);
		return { ...row, raf: { ...row.raf, intervals: summarize(row.raf.gaps), renderIntervals: summarize(row.raf.frames) } };
	});
}

async function scroll(page, id) {
	return page.locator(`#${id}`).evaluate((target) => new Promise((resolve) => {
		const gaps = [];
		const startY = window.scrollY;
		const endY = startY + target.getBoundingClientRect().top;
		const duration = 1200;
		requestAnimationFrame((start) => {
			let previous = start;
			function frame(now) {
				const phase = Math.min((now - start) / duration, 1);
				window.scrollTo({ top: Math.round(startY + (endY - startY) * phase), behavior: "instant" });
				gaps.push(now - previous);
				previous = now;
				if (phase < 1) requestAnimationFrame(frame);
				else resolve({ to: target.id, durationMs: now - start, gaps });
			}
			requestAnimationFrame(frame);
		});
	}));
}

async function ascent(page, endpoint) {
	const [, pose] = shots[endpoint];
	const selector = `#${shots[endpoint][0]}`;
	await page.evaluate(({ pose, selector }) => {
		const probe = window.hfPerf;
		probe.ascentWindow = new Promise((resolve) => {
			const main = document.querySelector("main.dive");
			const button = [...document.querySelectorAll(`${selector} button`)].find((node) => node.textContent === "Всплыть");
			button.addEventListener("click", () => {
				let previous = performance.now();
				const start = previous;
				const gaps = [];
				function tick(now) {
					const canvas = probe.renderer.domElement;
					if (now >= previous) gaps.push({ ms: now - previous, emerging: main.dataset.emerging === "true", depth: canvas.dataset.ascentDepth });
					previous = now;
					if (main.dataset.ascending === "false" && canvas.dataset.pose === "0.000b") {
						resolve({ from: pose, durationMs: now - start, gaps });
						return;
					}
					requestAnimationFrame(tick);
				}
				requestAnimationFrame(tick);
			}, { once: true });
		});
	}, { pose, selector });
	await page.locator(selector).getByRole("button", { name: "Всплыть" }).click();
	const sample = await page.evaluate(() => Promise.race([
		window.hfPerf.ascentWindow,
		new Promise((_, reject) => setTimeout(() => reject(Error("Всплытие не завершилось")), 30_000)),
	]));
	assert.equal((await page.locator("footer .depth").textContent()).trim(), "000 м");
	assert.equal(await page.evaluate(() => location.hash), "#surface");
	const waterCrossing = sample.gaps.findIndex(({ emerging }) => emerging);
	assert(waterCrossing >= 0, "Не отмечено пересечение ватерлинии");
	return { ...sample, intervals: summarize(sample.gaps.map(({ ms }) => ms)),
		waterlineIntervals: summarize(sample.gaps.slice(Math.max(0, waterCrossing - 15), waterCrossing + 16).map(({ ms }) => ms)) };
}

async function memory(page, cdp) {
	await cdp.send("HeapProfiler.collectGarbage");
	const heap = await cdp.send("Runtime.getHeapUsage");
	const dom = await cdp.send("Memory.getDOMCounters");
	const webgl = await page.evaluate(() => ({
		canvasCount: document.querySelectorAll("canvas").length,
		state: window.hfPerf?.renderer ? window.hfPerf.snapshot() : null,
		returnProfile: Boolean(document.querySelector(".return-profile")),
	}));
	return { heap, dom, webgl, temperature: await temperatures() };
}

async function scrollExpedition(page, second) {
	const progress = expedition.expeditionStart + expedition.expeditionViewportRate * second;
	await page.evaluate(position => {
		const chapter = document.querySelector(".chapter");
		scrollTo({ top: Math.ceil(position * chapter.offsetHeight), behavior: "instant" });
	}, progress);
}

async function expeditionCycles(page, context, cdp) {
	const main = page.locator("main.dive");
	const surface = page.locator('.stage canvas[data-pose="0.000b"]');
	const timeOrigin = await page.evaluate(() => performance.timeOrigin);
	const initial = await memory(page, cdp);
	const cycles = [];
	await context.setOffline(true);
	try {
		for (let cycle = 0; cycle < 3; cycle++) {
			if (cycle) {
				await page.locator("#hatch").evaluate(chapter => chapter.scrollIntoView({ behavior: "instant" }));
				await page.getByRole("link", { name: "Продолжить снаружи" }).click();
				await checkpoint(page, 9);
			}
			await scrollExpedition(page, expedition.expeditionDuration);
			await main.locator('.artyx-expedition-desktop[data-mode="desktop"]').waitFor();
			const desktop = await memory(page, cdp);
			const frame = desktop.webgl.state.render.frame;
			await page.waitForTimeout(330);
			assert.equal(await page.evaluate(() => window.hfPerf.renderer.info.render.frame), frame);
			if (cycle === 0) {
				await main.locator(".artyx-dock").getByRole("button", { name: "GitHub" }).click();
				await main.getByRole("link", { name: "Профиль на GitHub" }).waitFor();
				await page.waitForFunction(() => {
					const image = document.querySelector(".artyx-github-profile img");
					return image?.complete && image.naturalWidth > 0;
				});
				await main.getByRole("button", { name: "Закрыть: GitHub" }).click();
				await main.locator(".artyx-dock").getByRole("button", { name: "Монитор" }).click();
				const monitor = main.locator(".artyx-window.is-focused .artyx-system-app");
				assert.equal(await monitor.getByRole("status").textContent(), "Приостановлен");
				assert.ok(await monitor.locator("time").getAttribute("datetime"));
				await main.getByRole("button", { name: "Закрыть: Монитор" }).click();
			}
			await main.getByRole("button", { name: "На поверхность" }).click();
			await surface.waitFor();
			await page.locator('main[data-desktop="world"]').waitFor();
			assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
			assert.equal(await page.evaluate(() => scrollY), 0);
			const after = await memory(page, cdp);
			assert.equal(after.webgl.state.renderers, 1);
			assert.equal(after.webgl.canvasCount, 1);
			cycles.push({ desktop, after, sameDocument: true, stoppedRendererFrame: frame });
		}
	} finally {
		await context.setOffline(false);
	}
	return { initial, cycles };
}

async function startTrace(cdp) {
	const data = [];
	cdp.on("Tracing.dataCollected", ({ value }) => data.push(...value));
	await cdp.send("Tracing.start", {
		categories: "devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing",
		transferMode: "ReportEvents",
	});
	return async () => {
		const finished = new Promise((resolve) => cdp.once("Tracing.tracingComplete", resolve));
		await cdp.send("Tracing.end");
		return { events: data, complete: await finished };
	};
}

function timeline(trace, label) {
	const start = trace.events.find((event) => event.name === `${label}:start`);
	const end = trace.events.find((event) => event.name === `${label}:end`);
	if (!start || !end || trace.complete.dataLossOccurred) return { unavailable: "Отсутствуют метки или потеряны события trace" };
	const windowEvents = trace.events.filter((event) => event.pid === start.pid && event.tid === start.tid &&
		event.ts >= start.ts && event.ts <= end.ts).sort((a, b) => a.ts - b.ts);
	const renderBegins = windowEvents.filter(({ name }) => name === "hf-perf:render:start");
	const renderEnds = windowEvents.filter(({ name }) => name === "hf-perf:render:end");
	const renderBounds = renderBegins.map((begin, index) => [begin.ts, renderEnds[index]?.ts]);
	const frames = windowEvents.filter(({ name, ph }) => name === "FireAnimationFrame" && ph === "X");
	const measured = renderBounds.flatMap(([begin, finish]) => {
		if (!finish || finish < begin) return [];
		const frame = frames.find(({ ts, dur }) => ts <= begin && ts + dur >= finish);
		return frame ? [{ wallMs: frame.dur / 1000,
			threadMs: Number.isFinite(frame.tdur) ? frame.tdur / 1000 : null,
			outsideMainRenderMs: (frame.dur - (finish - begin)) / 1000 }] : [];
	});
	return { pid: start.pid, tid: start.tid, renderMarks: renderBounds.length,
		wallMs: summarize(measured.map(({ wallMs }) => wallMs)),
		threadMs: summarize(measured.flatMap(({ threadMs }) => threadMs === null ? [] : [threadMs])),
		outsideMainRenderMs: summarize(measured.map((row) => row.outsideMainRenderMs)) };
}

async function measure(browser, metadata, config) {
	const context = await browser.newContext({ viewport: { width: config.width, height: config.height },
		deviceScaleFactor: 1, hasTouch: config.id === "portrait", reducedMotion: "no-preference" });
	const page = await context.newPage();
	page.setDefaultTimeout(35_000);
	const cdp = await context.newCDPSession(page);
	const network = await networkLog(cdp);
	const errors = [];
	page.on("pageerror", (error) => errors.push({ type: "pageerror", message: error.message }));
	page.on("console", (message) => {
		if (["error", "warning"].includes(message.type())) errors.push({ type: message.type(), message: message.text() });
	});
	const data = { ...metadata, config, mode, scenarioStartedAt: new Date().toISOString(), beforeTemperature: await temperatures(),
		requests: network.requests, errors, shots: {}, cycles: [] };
	try {
		await page.addInitScript(installProbe, { profile: mode === "profile", pinnedDpr });
		await page.goto(url.href, { waitUntil: "domcontentloaded" });
		data.cold = await waitReady(page);
		data.webgl = await hardware(page);
		console.log(config.id, mode, data.cold.timers, data.webgl.renderer);
		network.setPhase("afterReady");
		await page.getByRole("button", { name: "Включить звук" }).click();
		await page.getByRole("button", { name: "Выключить звук" }).waitFor();

		if (mode === "baseline") {
			data.memory = { surface: await memory(page, cdp) };
			data.shots.S0 = await sampleShot(page, 0);
			for (const [endpoint, indices] of [[8, [1, 2, 3, 4, 5, 6, 7, 8]], [11, [6, 9, 10, 11]]]) {
				const cycle = { destination: shots[endpoint][0], descents: [] };
				data.cycles.push(cycle);
				for (const index of indices) {
					if (index === 7 || index === 9) {
						await page.getByRole("link", { name: index === 7 ? "Войти" : "Продолжить снаружи" }).click();
					} else {
						const path = await scroll(page, shots[index][0]);
						cycle.descents.push({ ...path, intervals: summarize(path.gaps) });
					}
					const hold = await sampleShot(page, index, index === 6 && endpoint === 11 ? 1 : 2);
					(data.shots[`S${index}`] ??= []).push(...hold);
				}
				cycle.ascent = await ascent(page, endpoint);
				await page.locator(".return-profile").waitFor({ state: "detached", timeout: 10_000 });
				cycle.surfaceMemory = await memory(page, cdp);
				assert.equal(cycle.surfaceMemory.webgl.state.renderers, 1);
				assert.equal(cycle.surfaceMemory.webgl.canvasCount, 1);
				cycle.surfaceHold = (await sampleShot(page, 0, 1))[0];
			}
			network.setPhase("warmReload");
			await page.reload({ waitUntil: "domcontentloaded" });
			data.warm = await waitReady(page);
			network.setPhase("release");
			await page.goto(new URL("work/", url).href, { waitUntil: "networkidle" });
			data.memory.afterLeaving = await memory(page, cdp);
			assert.equal(data.memory.afterLeaving.webgl.canvasCount, 0);
		} else {
			const traceStop = await startTrace(cdp);
			try {
				const profileShots = benchmark || expeditionBenchmark ? [0, 2, 12, 5, 11] : [0, 1, 3, 5, 6, 7, 8, 11];
				if (expeditionBenchmark) profileShots.push(...shots.flatMap((shot, index) => shot[3] === undefined ? [] : [index]));
				for (const index of profileShots) {
					const second = shots[index][3];
					if (second !== undefined) await scrollExpedition(page, second);
					else if (index === 12) {
						await page.evaluate(() => scrollTo({
							top: Math.round(4.62 * document.querySelector("section.chapter").offsetHeight),
							behavior: "instant",
						}));
					} else if (index) await page.evaluate((hash) => { location.hash = hash; }, shots[index][0]);
					data.shots[`S${index}`] = await sampleShot(page, index, benchmark || expeditionBenchmark ? 2 : 1);
				}
			} finally {
				const trace = await traceStop();
				const tracePath = `${output}/${config.id}-trace.json`;
				await writeFile(tracePath, JSON.stringify({ traceEvents: trace.events, complete: trace.complete }));
				for (const rows of Object.values(data.shots)) {
					for (const row of rows) Object.assign(row.profile, {
						renderSubmitMs: summarize(row.profile.renderMs), gpuElapsedMs: summarize(row.profile.gpuMs),
						timeline: timeline(trace, row.label),
					});
				}
			}
			if (expeditionBenchmark) {
				network.setPhase("expeditionOffline");
				data.expedition = await expeditionCycles(page, context, cdp);
			}
		}
		console.log(config.id, mode, "готово");
	} catch (error) {
		data.failure = error.stack;
		data.failureState = await page.evaluate(() => ({ boot: document.querySelector("main.dive")?.dataset.boot,
			timers: window.hfPerf?.boot, shots: window.hfPerf?.warmShots, canvas: window.hfPerf?.snapshot?.() })).catch(() => null);
		throw error;
	} finally {
		data.afterTemperature = await temperatures();
		await writeFile(`${output}/${config.id}-${mode}.json`, JSON.stringify(data, null, 2) + "\n");
		await context.close();
	}
}

async function launch(configs) {
	const browser = await openBrowser();
	try {
		const rootCdp = await browser.newBrowserCDPSession();
		const { gpu, modelName } = await rootCdp.send("SystemInfo.getInfo");
		const servedHtml = await (await fetch(url)).text();
		const build = (await readFile(".next/BUILD_ID", "utf8")).trim();
		assert(servedHtml.includes(build), "Рабочая production-сборка не совпадает с .next/BUILD_ID");
		const metadata = {
			sha: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), build, date: new Date().toISOString(),
			url: url.href, browser: browser.version(), cpu: cpus()[0].model, modelName, kernel: release(), totalMemoryBytes: totalmem(),
			product: await systemSetting("/sys/devices/virtual/dmi/id/product_name"),
			cpuGovernor: await systemSetting("/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor"),
			cpusOnline: await systemSetting("/sys/devices/system/cpu/online"),
			acOnline: await systemSetting("/sys/class/power_supply/ADP1/online"),
			headless: true, deviceScaleFactor: 1, pinnedDpr, cacheDisabled: false, network: "loopback", gpu,
		};
		for (const config of configs) await measure(browser, metadata, config);
	} finally {
		await browser.close();
	}
}

await mkdir(output, { recursive: true });
if (mode === "baseline") await launch(configuredCases);
else for (const config of configuredCases) await launch([config]);
