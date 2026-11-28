import { openBrowser } from "./browser.mjs";
import { writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const folder = "review/P06",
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
	await page.waitForTimeout(3000);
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
	await scroll(2, 3000);
	await page.waitForTimeout(2200);
	await scroll(3, 1500);
	await page.mouse.move(510, 260);
	await page.waitForTimeout(1000);
	await scroll(4, 1400);
	await scroll(5, 1700);
	await scroll(6, 1700);
	await page.locator("#entry").click();
	await page.waitForTimeout(1100);
	marks.push({ position: 7, seconds: Date.now() / 1000 - start });
	await scroll(8, 2000);
	await page.waitForTimeout(1300);
	const end = await page.evaluate(() => {
		window.rec.stop();
		return Date.now() / 1000;
	});
	await cdp.send("Page.stopScreencast");
	await Promise.all(writes);
	const audio = await page.evaluate(() => window.recorded);
	await writeFile(join(tmp, "mix.webm"), Buffer.from(audio, "base64"));
	if (frames.length < 8) throw Error("Недостаточно кадров записи");
	const selected = frames.filter((f, i) => i === 0 || f.ts >= start);
	let list = "";
	selected.forEach((f, i) => {
		list +=
			"file " +
			f.name +
			"\nduration " +
			Math.max(0.001, (selected[i + 1]?.ts ?? end) - (i === 0 ? start : f.ts)) +
			"\n";
	});
	await writeFile(join(tmp, "frames.txt"), list + "file " + selected.at(-1).name + "\n");
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-f",
		"concat",
		"-safe",
		"0",
		"-i",
		join(tmp, "frames.txt"),
		"-i",
		join(tmp, "mix.webm"),
		"-vf",
		"fps=24",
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
				duration: end - start,
				marks,
				cues: (await page.evaluate(() => window.audioCues)).map(({ clock, ...cue }) => ({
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
