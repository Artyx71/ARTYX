import { openBrowser } from "./browser.mjs";
import { writeFile, mkdir, mkdtemp, rm, link } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const folder = process.env.ARTYX_RECORD_DIR || "review/P06",
	tmp = await mkdtemp(join(tmpdir(), "artyx-record-"));
await mkdir(folder, { recursive: true });
const browser = await openBrowser();
try {
	const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
	await page.addInitScript(() => {
		window.audioCues = [];
		const mark = (kind, details) =>
			window.audioCues.push({ kind, ...details, clock: Date.now() / 1000 });
		window.addEventListener("artyx:fauna", (event) => mark("fauna", event.detail));
		const Native = window.AudioContext;
		window.AudioContext = class extends Native {
			createBufferSource() {
				const source = super.createBufferSource(),
					start = source.start.bind(source);
				source.start = (...args) => {
					mark("buffer", {
						loop: source.loop,
						duration: source.buffer.duration,
						scheduled: args[0] ?? null,
					});
					start(...args);
				};
				return source;
			}
			createOscillator() {
				const osc = super.createOscillator(),
					start = osc.start.bind(osc);
				osc.start = (...args) => {
					mark("tone", { hz: osc.frequency.value });
					start(...args);
				};
				return osc;
			}
			createDynamicsCompressor() {
				const compressor = super.createDynamicsCompressor();
				const sink = this.createMediaStreamDestination();
				compressor.connect(sink);
				const recorder = new MediaRecorder(sink.stream, {
					mimeType: "audio/webm;codecs=opus",
				});
				const chunks = [];
				recorder.ondataavailable = (e) => chunks.push(e.data);
				window.recorded = new Promise((resolve) => {
					recorder.onstop = async () => {
						const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
						let str = "";
						for (const b of bytes) str += String.fromCharCode(b);
						resolve(btoa(str));
					};
				});
				window.rec = recorder;
				return compressor;
			}
		};
	});
	await page.goto(process.env.ARTYX_URL || "http://127.0.0.1:4173");
	await page.locator('[data-scene-ready="true"]').waitFor();
	await page.getByRole("button", { name: "Включить звук" }).click();
	await page.getByRole("button", { name: "Выключить звук" }).waitFor();
	const cdp = await page.context().newCDPSession(page),
		frames = [],
		writes = [],
		marks = [];
	cdp.on("Page.screencastFrame", (frame) => {
		void cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
		const name = join(tmp, frames.length + ".jpg");
		frames.push({ name, ts: frame.metadata.timestamp });
		writes.push(writeFile(name, Buffer.from(frame.data, "base64")));
	});
	await cdp.send("Page.startScreencast", {
		format: "jpeg",
		quality: 80,
		maxWidth: 960,
		maxHeight: 540,
	});
	const start = await page.evaluate(() => {
		window.rec.start();
		return Date.now() / 1000;
	});
	await page.waitForTimeout(8500);
	const scroll = async (p, ms) => {
		await page.evaluate(
			([p, ms]) =>
				new Promise((resolve) => {
					const initial = scrollY,
						goal = p * document.querySelector("section").offsetHeight,
						started = performance.now();
					function tick(now) {
						const t = Math.min(1, (now - started) / ms);
						scrollTo(0, initial + (goal - initial) * t * t * (3 - 2 * t));
						if (t < 1) requestAnimationFrame(tick);
						else resolve();
					}
					requestAnimationFrame(tick);
				}),
			[p, ms],
		);
		marks.push({ position: p, seconds: Date.now() / 1000 - start });
	};
	await scroll(1.12, 2600);
	await scroll(0.4, 900);
	await scroll(1.53, 1800);
	await scroll(1.36, 850);
	await scroll(2, 2200);
	await page.waitForTimeout(6200);
	await scroll(3, 1500);
	await page.locator('canvas[data-pose="3.000b"]').waitFor();
	for (const [x, y] of [
		[180, 240],
		[740, 255],
		[590, 355],
		[250, 300],
	]) {
		await page.mouse.move(x, y, { steps: 10 });
		await page.waitForTimeout(130);
		if (await page.evaluate(() => window.audioCues.some((cue) => cue.kind === "school"))) break;
	}
	await page.waitForTimeout(1000);
	if (!process.argv.includes("--school")) {
		await scroll(4, 1400);
		await scroll(5, 1700);
		await scroll(6, 1700);
		await scroll(7, 1900);
		await page.waitForTimeout(700);
		await scroll(8, 2000);
		await page.locator('main[data-chapter="S8"] canvas[data-pose="8.000b"]').waitFor();
		await page.waitForTimeout(1300);
	}
	const end = await page.evaluate(() => {
		window.rec.stop();
		return Date.now() / 1000;
	});
	await cdp.send("Page.stopScreencast");
	await Promise.all(writes);
	const audio = await page.evaluate(() => window.recorded);
	const cues = await page.evaluate(() => window.audioCues);
	const surf = cues.find((cue) => cue.kind === "buffer" && cue.loop && cue.duration > 30);
	if (!surf) throw Error("Отсутствует метка запуска прибоя");
	await writeFile(join(tmp, "mix.webm"), Buffer.from(audio, "base64"));
	if (frames.length < 8) throw Error("Недостаточно кадров записи");
	const ordered = frames.sort((a, b) => a.ts - b.ts);
	let index = 0;
	// Выбираем видимый кадр на каждый такт выходного видео по часам записи звука.
	for (let n = 0; n < Math.ceil((end - start) * 24); n++) {
		const timestamp = start + n / 24;
		while (index + 1 < ordered.length && ordered[index + 1].ts <= timestamp) index++;
		await link(ordered[index].name, join(tmp, `frame-${String(n).padStart(5, "0")}.jpg`));
	}
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-framerate",
		"24",
		"-i",
		join(tmp, "frame-%05d.jpg"),
		"-i",
		join(tmp, "mix.webm"),
		"-c:v",
		"libx264",
		"-preset",
		"fast",
		"-crf",
		"22",
		"-pix_fmt",
		"yuv420p",
		"-c:a",
		"aac",
		"-shortest",
		folder + "/voyage.mp4",
	]);
	await writeFile(
		folder + "/timeline.json",
		JSON.stringify(
			{
				browser: browser.version(),
				frames: frames.length,
				lastFrameSeconds: ordered[index].ts - start,
				surfStartSeconds: surf.clock - start,
				duration: end - start,
				marks,
				cues: cues.filter(({clock}) => clock >= start && clock <= end).map(({ clock, ...cue }) => ({
					...cue,
					seconds: clock - start,
				})),
			},
			null,
			2,
		),
	);
} finally {
	await browser.close();
	await rm(tmp, { recursive: true, force: true });
}
