import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "../browser.mjs";

const origin = process.env.ARTYX_URL || "http://127.0.0.1:4173";
const folder = process.env.ARTYX_RECORD_DIR || "review/HF-00/voyage";
const buildId = (await readFile(".next/BUILD_ID", "utf8")).trim();
const { baselineCommit } = JSON.parse(await readFile(".orchestration/STATE.json", "utf8"));
const [width, height] = (process.env.ARTYX_VIEWPORT || "960x540").split("x").map(Number);
const viewport = { width, height };
const fps = 24;
const frames = [];
const writes = [];
const marks = [];
const errors = new Set();
const rawFrames = join(folder, "raw");
await mkdir(rawFrames, { recursive: true });

const browser = await openBrowser();
try {
	const page = await browser.newPage({ viewport, hasTouch: width < 760 });
	page.setDefaultTimeout(90_000);
	page.on("pageerror", error => errors.add(error.message));
	page.on("console", message => {
		if (message.type() === "error") errors.add(message.text());
	});
	page.on("response", response => {
		if (response.status() >= 400) errors.add(`HTTP ${response.status()} ${response.url()}`);
	});
	page.on("requestfailed", request => {
		if (request.failure()?.errorText !== "net::ERR_ABORTED") {
			errors.add(`${request.failure()?.errorText} ${request.url()}`);
		}
	});

	const cdp = await page.context().newCDPSession(page);
	cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
		void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
		if (!Number.isFinite(metadata.timestamp)) return;
		const file = `frame-${String(frames.length).padStart(6, "0")}.jpg`;
		frames.push({ file, time: metadata.timestamp });
		writes.push(writeFile(join(rawFrames, file), Buffer.from(data, "base64")));
	});
	await cdp.send("Page.startScreencast", { format: "jpeg", quality: 82, maxWidth: width, maxHeight: height });

	async function mark(label, capture = false) {
		const info = await page.evaluate(() => {
			const main = document.querySelector("main.dive");
			const canvas = main.querySelector("canvas");
			const film = main.querySelector("video");
			return {
				time: (performance.timeOrigin + performance.now()) / 1000,
				chapter: main.dataset.chapter,
				boot: main.dataset.boot,
				pose: canvas?.dataset.pose,
				ascentDepth: canvas?.dataset.ascentDepth,
				depth: main.querySelector("footer .depth")?.textContent,
				buffer: canvas ? [canvas.width, canvas.height] : null,
				videoTime: film?.currentTime,
			};
		});
		const frame = capture ? `${label}.jpg` : undefined;
		marks.push({ label, ...info, frame });
		if (frame) await page.screenshot({ path: join(folder, frame), type: "jpeg", quality: 90 });
		console.log(label, info.chapter, info.pose, info.depth);
	}

	async function sweep(position, label, duration = 1600, branch = "b", frame = false) {
		await page.evaluate(([position, duration]) => new Promise(resolve => {
			const from = scrollY;
			const to = position * document.querySelector("section.chapter").offsetHeight;
			const start = performance.now();
			function tick(now) {
				const progress = Math.min(1, (now - start) / duration);
				scrollTo({ top: from + (to - from) * progress * progress * (3 - 2 * progress), behavior: "instant" });
				if (progress < 1) requestAnimationFrame(tick);
				else resolve();
			}
			requestAnimationFrame(tick);
		}), [position, duration]);
		await page.waitForFunction(([position, branch]) => {
			const pose = document.querySelector("canvas[data-scene-ready]")?.dataset.pose;
			return pose?.endsWith(branch) && Math.abs(parseFloat(pose) - position) <= 0.003;
		}, [position, branch]);
		await mark(label, frame);
	}

	async function rise(id, meters) {
		const endpoint = page.locator(`#${id}`);
		await page.locator("footer .depth").filter({ hasText: meters }).waitFor();
		await endpoint.getByRole("button", { name: "Всплыть" }).click();
		await page.locator('main[data-ascending="true"]').waitFor();
		await mark(`${id}-ascent-start`);
		await page.locator('canvas[data-ascent-depth]').waitFor();
		await page.waitForFunction(() => {
			const depth = document.querySelector("canvas")?.dataset.ascentDepth;
			return depth !== undefined && Number(depth) > 0 && Number(depth) <= 24;
		});
		await mark(`${id}-ascent`, true);
		await page.locator('main[data-emerging="true"]').waitFor();
		await mark(`${id}-emerge`, true);
		await page.locator('main[data-ascending="false"] canvas[data-pose="0.000b"]').waitFor();
		await page.locator("footer .depth").filter({ hasText: "000 м" }).waitFor();
		await mark(`${id}-returned`, true);
	}

	const response = await page.goto(origin, { waitUntil: "domcontentloaded" });
	if (!response || !(await response.text()).includes(buildId)) throw Error(`Ожидалась локальная сборка ${buildId}`);
	await page.locator('.buoy-film[data-playing="true"]').waitFor();
	await mark("loader", true);
	await page.locator('main[data-boot="turn"]').waitFor();
	await mark("loader-turn", true);
	await page.locator('main[data-boot="ready"] canvas[data-scene-ready="true"]').waitFor();
	await mark("surface", true);

	for (const [position, label, duration, frame] of [
		[1, "waterline", 2500, false],
		[1.48, "under-ice", 1500, true],
		[2, "whale", 1800, false],
		[3, "school", 2100, false],
		[4, "depth", 2200, false],
		[4.62, "first-hull", 2300, true],
		[5, "wreck", 1300, false],
		[5.52, "along-rail", 2100, true],
		[6, "hatch", 1600, false],
		[7, "corridor", 2100, false],
		[8, "terminal", 2200, true],
	]) {
		await sweep(position, label, duration, "b", frame);
	}
	await rise("terminal", "049 м");

	for (let position = 1; position <= 6; position++) {
		await sweep(position, `repeat-${position}`, 1400);
	}
	await page.getByRole("link", { name: "Продолжить снаружи" }).click();
	await page.locator('canvas[data-pose="7.000e"]').waitFor();
	await mark("exterior", true);
	await sweep(8, "shelf", 2600, "e", true);
	await sweep(9, "rift", 3600, "e", true);
	await rise("rift", "115 м");
	await page.waitForTimeout(750);
	await cdp.send("Page.stopScreencast");
	await Promise.all(writes);

	const ordered = frames.sort((a, b) => a.time - b.time);
	if (ordered.length < fps) throw Error("Недостаточно кадров для непрерывной записи");
	const first = ordered[0].time;
	const concat = ordered.flatMap((frame, index) => [
		`file 'raw/${frame.file}'`,
		`duration ${Math.max(0.001, (ordered[index + 1]?.time || frame.time + 1 / fps) - frame.time).toFixed(6)}`,
	]);
	concat.push(`file 'raw/${ordered.at(-1).file}'`);
	await writeFile(join(folder, "frames.ffconcat"), `ffconcat version 1.0\n${concat.join("\n")}\n`);
	execFileSync("ffmpeg", [
		"-v", "error", "-y", "-i", join(folder, "frames.ffconcat"),
		"-vf", `fps=${fps},format=yuv420p`, "-c:v", "libx264", "-crf", "21",
		"-preset", "fast", "-movflags", "+faststart", join(folder, "voyage.mp4"),
	]);
	const timeline = marks.map(({ time, ...info }) => ({ ...info, seconds: +(time - first).toFixed(3) }));
	const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
	const scriptSha256 = createHash("sha256").update(await readFile(new URL(import.meta.url))).digest("hex");
	await writeFile(join(folder, "timeline.json"), JSON.stringify({
		baseline: baselineCommit,
		head: commit,
		buildId,
		scriptSha256,
		browser: browser.version(),
		viewport,
		dpr: await page.evaluate(() => devicePixelRatio),
		frames: ordered.length,
		maxFrameGapSeconds: Math.max(...ordered.slice(1).map((frame, index) => frame.time - ordered[index].time)),
		timeline,
		errors: [...errors],
	}, null, 2) + "\n");
	if (errors.size) throw Error(`Ошибки браузера:\n${[...errors].join("\n")}`);
} finally {
	await browser.close();
}
