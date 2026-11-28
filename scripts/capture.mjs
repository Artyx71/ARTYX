import { openBrowser } from "./browser.mjs";
import { mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const url = process.env.ARTYX_URL || "http://127.0.0.1:4173";
const posters = process.argv.includes("--posters");
const browser = await openBrowser();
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
];
try {
	for (const [mode, width, height] of posters
		? [
				["posters", 1280, 720],
				["portrait", 390, 844],
			]
		: [
				["desktop", 1440, 900],
				["portrait", 390, 844],
				["static", 390, 844],
			]) {
		const page = await browser.newPage({
			viewport: { width, height },
			reducedMotion: mode === "static" ? "reduce" : "no-preference",
			hasTouch: mode === "portrait",
		});
		const folder = posters
			? mode === "portrait"
				? "public/posters/portrait"
				: "public/posters"
			: "review/P08/" + mode;
		await mkdir(folder, { recursive: true });
		await page.goto(url);
		if (mode !== "static")
			await page.locator("canvas[data-scene-ready=true]").waitFor({ timeout: 60000 });
		if (posters)
			await page.addStyleTag({
				content: "header,footer,.chapter>*,.scrim{visibility:hidden!important}",
			});
		for (const [i, id] of keys.entries()) {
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
					[i === 9 ? 7 : i, i === 7 || i === 8 ? "b" : "e"],
				);
			if (i >= 5 && mode !== "static") await page.waitForLoadState("networkidle");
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
				type: "jpeg",
				quality: 88,
			});
			if (posters)
				execFileSync("magick", ["jpeg:-", "-quality", "85", file + ".webp"], {
					input: shot,
				});
			console.log(mode, id);
		}
		await page.close();
	}
} finally {
	await browser.close();
}
