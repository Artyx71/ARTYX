import { openBrowser } from "./browser.mjs";
import { mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const url = process.env.ARTYX_URL || "http://127.0.0.1:4173";
const posters = process.argv.includes("--posters");
const selected = process.env.ARTYX_CHAPTERS?.split(",");
const evidenceDir = process.env.ARTYX_CAPTURE_DIR || "review/P08";
const strict = process.env.ARTYX_CAPTURE_STRICT === "1";
const keys = [
	"surface",
	"waterline",
	"whale",
	"school",
	"depth",
	"wreck",
	"hatch",
	"corridor",
	"terminal",
	"exterior",
	"shelf",
	"rift",
];
for (const [mode, width, height] of posters
		? [
				["posters", 1920, 1080],
				["portrait", 390, 844],
			]
		: [
				["desktop", 1440, 900],
				["portrait", 390, 844],
				["static", 390, 844],
			]) {
	if (process.env.ARTYX_CAPTURE_MODE && process.env.ARTYX_CAPTURE_MODE !== mode) continue;
	const browser = await openBrowser();
	try {
		const page = await browser.newPage({
			viewport: { width, height },
			deviceScaleFactor: posters ? 2 : 1,
			reducedMotion: mode === "static" ? "reduce" : "no-preference",
			hasTouch: mode === "portrait",
		});
		const failures = new Set();
		if (strict) {
			page.on("pageerror", error => failures.add(error.message));
			page.on("console", message => {
				if (message.type() === "error") failures.add(message.text());
			});
			page.on("response", response => {
				if (response.status() >= 400) failures.add(`HTTP ${response.status()} ${response.url()}`);
			});
			page.on("requestfailed", request => {
				const error = request.failure()?.errorText;
				if (error !== "net::ERR_ABORTED") failures.add(`${error} ${request.url()}`);
			});
		}
		const folder = posters
			? mode === "portrait"
				? "public/posters/portrait"
				: "public/posters"
			: evidenceDir + "/" + mode;
		await mkdir(folder, { recursive: true });
		if (mode === "posters") await mkdir(folder+"/uhd", {recursive:true});
		await page.goto(url);
		if (mode !== "static")
			await page.locator("canvas[data-scene-ready=true]").waitFor({ timeout: 60000 });
		if (posters)
			await page.addStyleTag({
				content: ".dive > :not(.stage),nextjs-portal{opacity:0!important}",
			});
		for (const [i, id] of keys.entries()) {
			if (selected && !selected.includes(id)) continue;
			if (mode === "static" && ![0, 8].includes(i)) continue;
			await page.evaluate((hash) => {
				location.hash = hash;
			}, id);
			await page.waitForFunction(
				(i) => document.querySelector("main").dataset.chapter === "S" + i,
				i,
			);
			if (mode !== "static")
				await page.waitForFunction(
					([n, branch]) =>
						document.querySelector("canvas")?.dataset.pose === n.toFixed(3) + branch,
					[i >= 9 ? i - 2 : i, i >= 9 ? "e" : "b"],
				);
			if (i >= 5 && mode !== "static") {
				if (i >= 10) await page.locator("canvas[data-rift-ready]").waitFor({timeout:60000});
				if (i <= 9) await page.locator(i>=6&&i<=8?"canvas[data-interior-ready]":"canvas[data-vessel-ready]").waitFor({timeout:60000});
				await page.waitForLoadState("networkidle");
			}
			await page.waitForTimeout(i === 2 ? 1800 : 500);
			await page.evaluate(
				() =>
					new Promise((resolve) =>
						requestAnimationFrame(() => requestAnimationFrame(resolve)),
					),
			);
			const file = folder + "/s" + i;
			const shot = await page.screenshot({
				path: posters ? undefined : file + ".jpg",
				...(posters ? { type: "png" } : { type: "jpeg", quality: 88 }),
			});
			if (mode !== "static") {
				const pose = (i >= 9 ? i - 2 : i).toFixed(3) + (i >= 9 ? "e" : "b");
				const capturedPose = await page.locator("canvas[data-scene-ready]").getAttribute("data-pose");
				if (capturedPose !== pose) throw Error("Камера сменила положение во время захвата "+id);
			}
			if (posters) {
				if (mode === "posters") {
					execFileSync("magick", ["png:-", "-quality", "87", folder+"/uhd/s"+i+".webp"], {input:shot});
				}
				const scale = mode === "posters" ? ["-resize", "1280x720"] : [];
				execFileSync("magick", ["png:-", ...scale, "-quality", "86", file+".webp"], {input:shot});
			}
			console.log(mode, id);
		}
		if (failures.size) {
			throw new Error(`Ошибки браузера (${failures.size}):\n${[...failures].slice(0, 12).join("\n")}`);
		}
		await page.close();
	} finally {
		await browser.close();
	}
}
