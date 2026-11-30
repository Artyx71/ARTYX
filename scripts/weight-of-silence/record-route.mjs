import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { openBrowser } from "../browser.mjs";
import { expeditionDuration, expeditionStart, expeditionViewportRate } from "../../src/widgets/ocean-experience/model/expedition.ts";

const mode = process.argv[2] ?? "route";
assert.ok(["route", "reverse", "portrait", "apps", "reduced"].includes(mode));
const origin = new URL(process.env.ARTYX_URL ?? "http://127.0.0.1:43822/");
const folder = resolve(process.env.ARTYX_RECORD_DIR ?? `review/WS-11/video/${mode}`);
const frameDirectory = `${folder}/frames`;
await mkdir(frameDirectory, { recursive: true });
const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
execFileSync("git", ["diff", "--quiet", "HEAD", "--", "src", "public"]);
const buildId = (await readFile(".next/BUILD_ID", "utf8")).trim();
const portrait = mode === "portrait" || mode === "reduced";
const viewport = portrait ? { width: 390, height: 844 } : { width: 1280, height: 720 };
const reduced = mode === "reduced";
const errors = [];
const frames = [];
const browser = await openBrowser();
const page = await browser.newPage({ viewport, hasTouch: portrait, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference" });
let audioStart = null;
let audioBytes = null;
let startEpoch = 0;
try {
	page.on("pageerror", error => errors.push(error.message));
	page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
	await page.addInitScript(() => {
		const connect = AudioNode.prototype.connect;
		AudioNode.prototype.connect = function (destination, ...indices) {
			const connected = connect.call(this, destination, ...indices);
			if (destination instanceof AudioDestinationNode && !window.artyxRecording) {
				const capture = this.context.createMediaStreamDestination();
				connect.call(this, capture);
				window.artyxRecording = { stream: capture.stream };
			}
			return connected;
		};
	});
	origin.hash = "rift";
	const response = await page.goto(origin.href, { waitUntil: "domcontentloaded" });
	assert.ok(response?.ok() && (await response.text()).includes(buildId));
	await page.locator(`main[data-boot="${reduced ? "light" : "ready"}"]`).waitFor({ timeout: 150_000 });
	if (!reduced) {
		await page.getByRole("button", { name: "Включить звук" }).click();
		await page.getByRole("button", { name: "Выключить звук" }).waitFor();
	}

	const cdp = await page.context().newCDPSession(page);
	let lastFrame = 0;
	cdp.on("Page.screencastFrame", ({ sessionId, metadata, data }) => {
		void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
		const timestamp = metadata.timestamp;
		if (!Number.isFinite(timestamp) || timestamp - lastFrame < 1 / 20) return;
		lastFrame = timestamp;
		const file = `${String(frames.length).padStart(6, "0")}.jpg`;
		frames.push({ timestamp, file, ready: writeFile(`${frameDirectory}/${file}`, Buffer.from(data, "base64")) });
	});
	await cdp.send("Page.startScreencast", { format: "jpeg", quality: 87, maxWidth: viewport.width, maxHeight: viewport.height });
	startEpoch = await page.evaluate(() => performance.timeOrigin + performance.now());
	if (!reduced) {
		audioStart = await page.evaluate(() => {
			const state = window.artyxRecording;
			const recorder = new MediaRecorder(state.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 128000 });
			state.result = new Promise(resolve => {
				const chunks = [];
				recorder.ondataavailable = event => chunks.push(event.data);
				recorder.onstop = () => {
					const reader = new FileReader();
					reader.onloadend = () => resolve(reader.result);
					reader.readAsDataURL(new Blob(chunks, { type: "audio/webm" }));
				};
			});
			state.recorder = recorder;
			recorder.start();
			return performance.timeOrigin + performance.now();
		});
	}

	function scroll(from, to, milliseconds) {
		return page.evaluate(({ from, to, milliseconds, start, rate }) => new Promise(resolve => {
			const height = document.querySelector(".chapter").offsetHeight;
			const begin = performance.now();
			function frame(now) {
				const progress = Math.min(1, (now - begin) / milliseconds);
				const position = start + (from + (to - from) * progress) * rate;
				scrollTo({ top: Math.ceil(position * height), behavior: "instant" });
				if (progress < 1) requestAnimationFrame(frame);
				else resolve();
			}
			requestAnimationFrame(frame);
		}), { from, to, milliseconds, start: expeditionStart, rate: expeditionViewportRate });
	}

	if (reduced) {
		await page.locator("#rift").scrollIntoViewIfNeeded();
		await page.evaluate(() => scrollBy(0, 3));
		for (const name of ["Спуск", "Монолиты", "Страж", "Лицо Стража", "Бездна", "Проводник", "Невозможная поверхность", "Тихий берег", "Растворение", "Рабочий стол"]) {
			const button = page.getByRole("button", { name, exact: true });
			await button.focus();
			await page.keyboard.press("Enter");
			await page.waitForTimeout(540);
		}
	} else if (mode === "reverse") {
		await scroll(0, 225, 22_000);
		await scroll(225, 0, 16_000);
	} else {
		await scroll(0, expeditionDuration, mode === "route" ? 230_000 : mode === "portrait" ? 46_000 : 6_000);
	}
	if (mode !== "reverse") {
		await page.locator('main[data-desktop="desktop"]').waitFor();
		await page.waitForTimeout(1000);
		if (mode === "apps") {
			const dock = page.getByRole("navigation", { name: "Приложения" });
			for (const label of ["GitHub", "Файлы", "Терминал", "Редактор", "Исследования", "Резюме", "Музыка", "Контакты", "Настройки", "Монитор"]) {
				await dock.getByRole("button", { name: label, exact: true }).click();
				await page.locator(".artyx-window.is-focused").waitFor();
				await page.waitForTimeout(740);
			}
		}
		await page.getByRole("button", { name: "На поверхность" }).click();
		await page.locator('main[data-desktop="world"]').waitFor();
	}
	await page.waitForTimeout(1200);
	if (!reduced) {
		const data = await page.evaluate(async () => {
			window.artyxRecording.recorder.stop();
			return window.artyxRecording.result;
		});
		audioBytes = Buffer.from(data.split(",")[1], "base64");
		await writeFile(`${folder}/audio.webm`, audioBytes);
	}
	await cdp.send("Page.stopScreencast");
} finally {
	await browser.close();
	await Promise.all(frames.map(frame => frame.ready));
}

assert.ok(frames.length > 10, "Браузер вернул недостаточно кадров");
const timeline = frames.flatMap(({ file, timestamp }, index) => {
	const duration = frames[index + 1]?.timestamp - timestamp;
	return [`file 'frames/${file}'`, ...(Number.isFinite(duration) ? [`duration ${duration.toFixed(5)}`] : [])];
}).join("\n") + "\n";
await writeFile(`${folder}/timeline.txt`, timeline);
const audioOffset = audioStart === null ? null : audioStart / 1000 - frames[0].timestamp;
if (audioOffset !== null) assert.ok(Math.abs(audioOffset) < 3, "Часы звука и кадров не совпадают");
const audioInput = audioOffset === null ? [] : ["-itsoffset", audioOffset.toFixed(5), "-i", "audio.webm", "-c:a", "aac", "-b:a", "160k"];
execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", "timeline.txt",
	...audioInput, "-fps_mode", "vfr", "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "recording.mp4"], { cwd: folder });
await writeFile(`${folder}/manifest.json`, JSON.stringify({ sha, buildId, mode, viewport, startEpoch, audioOffset, audioBytes: audioBytes?.length ?? 0,
	frames: frames.map(({ timestamp, file }) => ({ timestamp, file })), errors }, null, 2) + "\n");
assert.deepEqual(errors, []);
