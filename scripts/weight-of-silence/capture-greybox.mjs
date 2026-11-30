import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { openBrowser } from "../browser.mjs";
import { expeditionStart, expeditionViewportRate } from "../../src/widgets/ocean-experience/model/expedition.ts";

const output = process.env.ARTYX_CAPTURE_DIR ?? "review/WS-01/browser";
const origin = process.env.ARTYX_URL ?? "http://127.0.0.1:4266/";
const seconds = [0, 3, 10, 25, 34.8, 35.2, 38, 45, 59, 77, 95, 116, 145, 150.8, 151.2, 161, 168, 172, 186, 200, 219, 230];
const sizes = [["desktop", 1280, 720], ["portrait", 390, 844]];
const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const buildId = (await readFile(".next/BUILD_ID", "utf8")).trim();
execFileSync("git", ["diff", "--quiet", "HEAD", "--", "src", "public"]);
const browser = await openBrowser();
try {
	for (const [label, width, height] of sizes) {
		const folder = `${output}/${label}`;
		await mkdir(folder, { recursive: true });
		const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 760, deviceScaleFactor: 1 });
		page.setDefaultTimeout(25000);
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		page.on("console", message => {
			if (message.type() === "error") errors.push(message.text());
		});
		try {
			const url = new URL(origin);
			url.searchParams.set("time", "4.7");
			url.hash = "rift";
			const response = await page.goto(url.href, { waitUntil: "domcontentloaded" });
			if (!response?.ok() || !(await response.text()).includes(buildId)) {
				throw new Error("Сервер должен использовать текущую production-сборку");
			}
			await page.locator('main[data-boot="ready"]').waitFor({ timeout: 150_000 }).catch(async error => {
				console.error(label, await page.locator("main").evaluate(main => ({ boot: main.dataset.boot, pose: main.querySelector("canvas")?.dataset.pose, scroll: scrollY })), errors);
				throw error;
			});
			console.log(label, "готовность", await page.locator("canvas").getAttribute("data-pose"), await page.evaluate(() => scrollY));
			await page.locator('canvas[data-pose="9.000e"]').waitFor();
			const shots = [];
			for (const second of seconds) {
				const position = expeditionStart + second * expeditionViewportRate;
				await page.evaluate(position => {
					scrollTo({ top: position * document.querySelector(".chapter").offsetHeight, behavior: "instant" });
				}, position);
				await page.waitForFunction(p => Math.abs(Number.parseFloat(document.querySelector("canvas")?.dataset.pose) - p) < .02, position);
				await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
				const id = String(second).padStart(3, "0");
				await page.screenshot({ path: `${folder}/${id}.png`, scale: "css" });
				const state = await page.evaluate(() => ({
					cue: document.querySelector("main")?.dataset.expedition,
					pose: document.querySelector("canvas")?.dataset.pose,
					depth: document.querySelector("footer .depth")?.textContent?.trim() ?? null,
					canvas: document.querySelectorAll("canvas").length,
				}));
				shots.push({ second, file: `${id}.png`, ...state });
			}
			await writeFile(`${folder}/manifest.json`, JSON.stringify({ sha, buildId, width, height, browser: browser.version(), origin, shots, errors }, null, 2) + "\n");
			console.log(label, "снято", shots.length, "ошибок", errors.length);
			if (errors.length) throw new Error(errors.join("\n"));
		} finally {
			await page.close();
		}
	}
} finally {
	await browser.close();
}
