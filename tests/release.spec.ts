import { expect, test } from "@playwright/test";

for (const mobile of [false, true]) {
	test(`После холодного старта обе ветки и всплытие работают без сети, ${mobile ? "портрет" : "десктоп"}`, async ({ page, context }) => {
		await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 });
		const bad: string[] = [];
		const mandatory = /\/(models|textures|audio|posters|intro|afterlight-archive)\//;
		page.on("response", response => {
			if (mandatory.test(response.url()) && response.status() >= 400) bad.push(response.url());
		});
		page.on("requestfailed", request => {
			if (mandatory.test(request.url())) bad.push(request.url());
		});
		await page.goto("./", { waitUntil: "domcontentloaded" });
		const film = page.locator(".buoy-film");
		await expect(film).toHaveAttribute("data-playing", "true", { timeout: 25000 });
		expect(await film.evaluate(node => (node as HTMLVideoElement).currentSrc)).toContain(mobile ? "buoy-tall.mp4" : "buoy-wide.mp4");
		const main = page.locator("main.dive");
		await expect(main).toHaveAttribute("data-boot", "ready", { timeout: 150000 });
		await expect(page.locator("html")).toHaveCSS("scrollbar-width", "none");
		await context.setOffline(true);
		try {
			await page.getByRole("button", { name: "Включить звук" }).click();
			await expect(page.getByRole("button", { name: "Выключить звук" })).toBeVisible();
			for (const id of ["terminal", "rift"]) {
				await page.locator("#hatch").evaluate(el => el.scrollIntoView());
				await expect(page.locator(".return-profile")).toHaveCount(0);
				if (id === "rift") {
					await page.getByRole("link", { name: "Продолжить снаружи" }).click();
					await expect(main).toHaveAttribute("data-chapter", "S9");
				}
				await page.locator("#" + id).evaluate(el => el.scrollIntoView());
				await expect(page.locator("canvas[data-scene-ready=true]")).toHaveAttribute("data-pose", id === "terminal" ? "8.000b" : "9.000e");
				await expect(page.locator("footer .depth")).toHaveText(id === "terminal" ? "049 м" : "115 м");
				if (id === "terminal") await expect(page.locator(".crt a")).toHaveCount(3);
				await page.locator("#" + id).getByRole("button", {name:"Всплыть"}).click();
				await expect(main).toHaveAttribute("data-ascending", "true");
				await expect(main).toHaveAttribute("data-ascending", "false", { timeout: 18000 });
				await expect(main).toHaveAttribute("data-boot", "ready");
				await expect(page.locator("footer .depth")).toHaveText("000 м");
				await expect(page.locator("canvas")).toHaveAttribute("data-pose", "0.000b");
			}
			expect(bad).toEqual([]);
		} finally {
			await context.setOffline(false);
		}
		await page.getByRole("link", {name:"Работы"}).click();
		await page.reload();
		await expect(page.getByRole("heading", {name:"Работы"})).toBeVisible();
		await expect(page.locator("html")).toHaveCSS("scrollbar-width", "auto");
	});
}
