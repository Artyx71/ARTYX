import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { openBrowser } from "../browser.mjs";
import { expeditionDuration, expeditionStart, expeditionViewportRate } from "../../src/widgets/ocean-experience/model/expedition.ts";

const target = process.env.ARTYX_CAPTURE_DIR ?? "review/WS-05/workspace";
const origin = process.env.ARTYX_URL ?? "http://127.0.0.1:43822/";
const workspace = [0, 172, 181, 190, 199, 205, 206.5, 210, 214, 218, 222, 226, 229.5, 230];
const route = [6, 14, 17.75, 29, 38, 45, 51.5, 59, 77, 95, 102, 118, 125, 145, 158, 168, 170.5];
const moments = process.env.ARTYX_FULL_CAPTURE === "1" ? [...workspace, ...route].sort((a, b) => a - b) : workspace;
const formats = [["desktop", 1280, 720], ["portrait", 390, 844]];
const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const buildId = (await readFile(".next/BUILD_ID", "utf8")).trim();
execFileSync("git", ["diff", "--quiet", "HEAD", "--", "src", "public"]);

const browser = await openBrowser();
try {
	for (const [label, width, height] of formats) {
		const folder = `${target}/${label}`;
		await mkdir(folder, { recursive: true });
		const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 760, deviceScaleFactor: 1 });
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
		const url = new URL(origin);
		url.searchParams.set("time", "4.7");
		url.hash = "rift";
		const response = await page.goto(url.href, { waitUntil: "domcontentloaded" });
		assert.ok(response?.ok() && (await response.text()).includes(buildId));
		await page.locator('main:is([data-boot="ready"],[data-boot="failed"])').waitFor({ timeout: 150_000 });
		assert.equal(await page.locator("main").getAttribute("data-boot"), "ready", errors.join("\n"));
		await page.locator('canvas[data-pose="9.000e"]').waitFor().catch(async error => {
			const entry = await page.locator("main").evaluate(main => ({
				scrollY, hash: location.hash, pose: main.querySelector("canvas")?.dataset.pose,
				rift: document.getElementById("rift")?.getBoundingClientRect().top,
			}));
			throw new Error(JSON.stringify(entry), { cause: error });
		});
		const shots = [];
		for (const second of moments) {
			const progress = expeditionStart + second * expeditionViewportRate;
			await page.evaluate(position => scrollTo({ top: position * document.querySelector(".chapter").offsetHeight, behavior: "instant" }), progress);
			if (second === expeditionDuration) await page.locator('main[data-desktop="desktop"]').waitFor();
			else await page.waitForFunction(position => Math.abs(Number.parseFloat(document.querySelector("canvas")?.dataset.pose) - position) < .02, progress);
			await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
			const frame = await page.evaluate(() => {
				const screen = document.querySelector(".artyx-desktop-projection");
				const canvas = document.querySelector(".stage canvas");
				const { left, top, width, height } = screen.getBoundingClientRect();
				const { visibility, opacity, transform } = getComputedStyle(screen);
				return {
					mode: document.querySelector("main")?.dataset.desktop, pose: canvas?.dataset.pose,
					sceneRenderCount: document.querySelectorAll(".stage canvas").length,
					projected: { left, top, width, height, visibility, opacity, transform },
					scrollY, windowCount: document.querySelectorAll(".artyx-window:not([hidden])").length,
					appInputInert: document.querySelector(".artyx-desktop-interaction")?.inert,
				};
			});
			const file = `${String(second).padStart(3, "0")}.png`;
			await page.screenshot({ path: `${folder}/${file}` });
			shots.push({ second, file, ...frame });
			console.log(label, second, frame.mode, frame.pose, frame.projected.visibility, frame.projected.width.toFixed(1));
			assert.equal(frame.sceneRenderCount, 1);
			assert.equal(frame.appInputInert, second !== expeditionDuration);
		}
		const phrase = page.locator(".artyx-terminal-opening");
		await phrase.waitFor();
		assert.match(await phrase.innerText(), /^Still becoming/u);
		assert.equal(await page.locator(".artyx-window:not([hidden])").count(), 1);
		const pageIdentity = await page.evaluate(() => performance.timeOrigin);
		const entryScroll = await page.evaluate(() => scrollY);
		await page.mouse.wheel(0, -1800);
		await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
		assert.equal(await page.evaluate(() => scrollY), entryScroll);
		const result = { sha, buildId, browser: browser.version(), width, height, origin, shots, errors };
		const persist = () => writeFile(`${folder}/manifest.json`, JSON.stringify(result, null, 2) + "\n");
		await persist();
		await page.getByRole("button", { name: "На поверхность" }).click();
		await page.locator('main[data-desktop="returning"]').waitFor();
		await page.screenshot({ path: `${folder}/return-start.png` });
		await page.locator('main[data-desktop="world"]').waitFor();
		await page.locator('canvas[data-pose="0.000b"]').waitFor();
		assert.equal(await page.evaluate(() => performance.timeOrigin), pageIdentity);
		assert.equal(await page.evaluate(() => scrollY), 0);
		await page.screenshot({ path: `${folder}/return.png` });
		result.return = { sameDocument: true, finalPose: "0.000b", finalScroll: 0 };
		await persist();
		assert.deepEqual(errors, []);
		await page.close();
	}
} finally {
	await browser.close();
}
