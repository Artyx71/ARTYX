import { expect, test } from "@playwright/test";
import { expeditionStart, expeditionViewportRate } from "../src/widgets/ocean-experience/model/expedition";

test("Прокрутка продолжает путь от разлома и восстанавливает глубиномер при возвращении", async ({ page }) => {
	await page.goto("./#rift", { waitUntil: "domcontentloaded" });
	const main = page.locator("main.dive");
	const canvas = main.locator("canvas");
	const depth = main.locator("footer .depth");
	await expect(main).toHaveAttribute("data-boot", "ready", { timeout: 150_000 });
	await expect(canvas).toHaveAttribute("data-pose", "9.000e");
	await expect(depth).toHaveText("115 м");

	async function go(seconds: number) {
		const position = expeditionStart + seconds * expeditionViewportRate;
		await page.evaluate((position) => {
			const chapter = document.querySelector<HTMLElement>(".chapter");
			if (chapter) scrollTo({ top: position * chapter.offsetHeight, behavior: "instant" });
		}, position);
	}

	await page.mouse.wheel(0, 130);
	await expect(main).toHaveAttribute("data-expedition", "descent");
	await go(77);
	await expect(main).toHaveAttribute("data-expedition", "guardian-face");
	await expect(depth).toHaveCount(0);
	await go(145);
	await expect(main).toHaveAttribute("data-expedition", "unknown");
	await expect(depth).toHaveText("Сигнал потерян");
	await go(178);
	await expect(main).toHaveAttribute("data-expedition", "impossible-surface");
	await expect(depth).toHaveText("0 м");
	await go(225);
	await expect(main).toHaveAttribute("data-expedition", "dissolution");
	await expect(depth).toHaveCount(0);
	await expect(canvas).toHaveCount(1);
	await go(167);
	await expect(depth).toHaveText("Сигнал потерян");
	await go(0);
	await expect(main).not.toHaveAttribute("data-expedition");
	await expect(canvas).toHaveAttribute("data-pose", "9.000e");
	await expect(depth).toHaveText("115 м");
});
