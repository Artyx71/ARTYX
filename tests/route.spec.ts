import { test, expect } from "@playwright/test";
test("Прокрутка ведёт через люк в рубку, снаружи доступны возврат и навигация браузера", async ({ page }) => {
	await page.goto("./");
	await page.locator('main[data-boot="ready"]').waitFor({ timeout: 150000 });
	await page.getByRole("link", { name: "Начать погружение" }).click();
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S1");
	await page.locator("#hatch").evaluate((el) => el.scrollIntoView());
	await expect(page.locator("#hatch").getByRole("link", { name: "Войти" })).toBeInViewport();
	const height = await page.locator("#hatch").evaluate((el) => el.clientHeight);
	await page.mouse.wheel(0, height);
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S7");
	await page.mouse.wheel(0, height);
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S8");
	await expect(page.locator(".crt a")).toHaveCount(3);
	await page.getByRole("link", { name: /Вид снаружи/ }).click();
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S9");
	await page.goBack();
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S8");
	await page.locator("#terminal").getByRole("link", { name: /К люку/ }).click();
	await expect(page.locator("#hatch")).toBeFocused();
});
test("Меню контактов доступно с клавиатуры, копирование подтверждается", async ({
	page,
	context,
}) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto("./");
	const trigger = page.getByRole("button", { name: "Контакты" });
	await trigger.focus();
	await page.keyboard.press("Enter");
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	expect(
		await dialog.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
	).toEqual([
		"https://t.me/Artyx71",
		"mailto:gabaraev.andrey@gmail.com",
		"https://github.com/Artyx71",
	]);
	await dialog.getByText("Скопировать почту").click();
	await expect(dialog.getByRole("status")).toHaveText("Адрес скопирован");
	await page.keyboard.press("Escape");
	await expect(trigger).toBeFocused();
});
test("Портрет и reduced motion сохраняют прямой переход в рубку", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("./#terminal");
	await page.reload();
	await expect(page.locator(".crt")).toBeInViewport();
	await expect(page.locator("canvas")).toHaveCount(0);
	await page.locator("#terminal").getByRole("link", {name: /К люку/}).click();
	await expect(page.locator("#hatch")).toBeFocused();
});
test("Звук запускается жестом и выдерживает повторное включение", async ({ page }) => {
	await page.goto("./#terminal");
	await page.getByRole("button", { name: "Включить звук" }).click();
	await page.getByRole("button", { name: "Выключить звук" }).click();
	await page.getByRole("button", { name: "Включить звук" }).click();
	await expect(page.getByRole("button", { name: "Выключить звук" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
});
test("Отказ загрузки льда оставляет рабочий HTML и контакты", async ({ page }) => {
	const iceberg = /\/models\/(?:asset-redesign\/iceberg|cinematic\/iceberg-v3|iceberg)\.glb$/;
	await page.route(iceberg, (request) => request.abort());
	const interrupted = page.waitForEvent("requestfailed", { predicate: request => iceberg.test(request.url()) });
	await page.goto("./#whale");
	await interrupted;
	await expect(page.locator("main")).toHaveAttribute("data-boot", "failed");
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S2");
	await page.getByRole("button", { name: "Контакты" }).click();
	await expect(page.getByRole("dialog").locator("a")).toHaveCount(3);
});
test("Страница работ содержит три проекта", async ({ page }) => {
	await page.goto("./work");
	await expect(page.locator("li a")).toHaveCount(3);
	await page.getByRole("link", { name: /ARTYX/ }).click();
	await expect(page.locator("h1")).toHaveText("ARTYX");
});
test("Потеря контекста сохраняет главу, постер и контакты", async ({ page }) => {
	await page.goto("./#whale");
	await page.locator('main[data-boot="ready"]').waitFor({ timeout: 150000 });
	const canvas = page.locator("canvas[data-scene-ready]");
	await canvas.waitFor();
	await canvas.evaluate((el) => {
		const gl = (el as HTMLCanvasElement).getContext("webgl2");
		gl?.getExtension("WEBGL_lose_context")?.loseContext();
	});
	await expect(page.locator("canvas")).toHaveCount(0);
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S2");
	await expect(page.locator(".stage")).toHaveCSS("background-image", /s2\.webp/);
	await page.getByRole("button", { name: "Контакты" }).click();
	await expect(page.getByRole("dialog")).toBeVisible();
});
test("При отсутствии WebGL глубокая ссылка и почта остаются доступны", async ({ page }) => {
	await page.addInitScript(() => {
		const get = HTMLCanvasElement.prototype.getContext;
		Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
			value: function (type: string, ...args: unknown[]) {
				return type.startsWith("webgl") ? null : Reflect.apply(get, this, [type, ...args]);
			},
		});
	});
	await page.goto("./#terminal");
	await expect(page.locator(".crt")).toBeInViewport();
	await expect(page.locator('.crt a[href^="mailto:"]')).toHaveAttribute(
		"href",
		"mailto:gabaraev.andrey@gmail.com",
	);
});

test("Изменение размера окна сохраняет положение камеры у ватерлинии", async ({page}) => {
	await page.goto("./#waterline");
	await page.locator('main[data-boot="ready"]').waitFor({ timeout: 150000 });
	const canvas = page.locator("canvas[data-scene-ready]");
	await expect(canvas).toHaveAttribute("data-pose", "1.000b");
	await page.setViewportSize({width: 1120, height: 660});
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(660);
	await expect(canvas).toHaveAttribute("data-pose", "1.000b");
});

test("Волны продолжают проходить через передний план при остановке на поверхности", async ({ page }) => {
	await page.goto("./#surface");
	await page.locator('main[data-boot="ready"]').waitFor({ timeout: 150000 });
	await expect(page.locator("canvas[data-scene-ready]")).toHaveAttribute("data-pose", "0.000b");
	const viewport = page.viewportSize()!;
	const clip = { x: Math.round(viewport.width / 2), y: Math.round(viewport.height * .82), width: 180, height: 64 };
	const sample = async () => (await page.screenshot({clip})).toString("base64");
	const first = await sample();
	await page.waitForTimeout(1500);
	const difference = await page.evaluate(async (frames) => {
		const pixels = await Promise.all(frames.map(async (encoded) => {
			const img = new Image();
			img.src = "data:image/png;base64," + encoded;
			await img.decode();
			const ctx = new OffscreenCanvas(img.width, img.height).getContext("2d")!;
			ctx.drawImage(img, 0, 0);
			return ctx.getImageData(0, 0, img.width, img.height).data;
		}));
		let sum = 0;
		for (let i = 0; i < pixels[0].length; i += 4) sum += Math.abs(pixels[0][i+1] - pixels[1][i+1]);
		return sum / (pixels[0].length / 4);
	}, [first, await sample()]);
	expect(difference).toBeGreaterThan(2);
	await expect(page.locator("canvas")).toHaveAttribute("data-pose", "0.000b");
});

test("При подходе и отходе текст остаётся на проекции экрана CRT", async ({ page }) => {
	await page.goto("./#terminal");
	await page.locator('main[data-boot="ready"]').waitFor({ timeout: 150000 });
	const canvas = page.locator("canvas[data-scene-ready]");
	for (const progress of [8, 7.75, 7.55, 7.875]) {
		await page.evaluate((p) => scrollTo(0, p * document.querySelector("#terminal")!.clientHeight), progress);
		await expect(canvas).toHaveAttribute("data-pose", progress.toFixed(3) + "b");
		const error = await page.locator(".crt").evaluate((el) => {
			const rect = el.getBoundingClientRect();
			const projected = parseFloat(getComputedStyle(el).getPropertyValue("--crt-y")) * innerHeight / 100;
			return Math.abs(rect.top + rect.height / 2 - projected);
		});
		expect(error).toBeLessThan(1);
	}
	for (const [width, height] of [[1280, 720], [390, 844], [375, 667]]) {
		await page.setViewportSize({ width, height });
		await page.locator("#terminal").evaluate(el => el.scrollIntoView());
		await expect(canvas).toHaveAttribute("data-pose", "8.000b");
		// Внутренняя кромка сонара начинается на 70% ширины стекла.
		await expect.poll(() => page.locator(".crt").evaluate(el => {
			const rect = el.getBoundingClientRect();
			const mail = el.querySelector("a[href^='mailto:']")!.getBoundingClientRect();
			return (mail.right - rect.left) / rect.width;
		})).toBeLessThan(.70);
	}
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.locator(".crt").getByRole("button", { name: "Скопировать почту" }).click();
	await expect(page.locator(".crt [role=status]")).toHaveText("Адрес скопирован");
});

test("От люка можно спуститься к разлому и вернуться по обеим веткам", async ({ page }) => {
	await page.goto("./#hatch");
	await page.locator('main[data-boot="ready"]').waitFor({ timeout: 150000 });
	await page.getByRole("link", {name:"Продолжить снаружи"}).click();
	await expect(page.locator("canvas")).toHaveAttribute("data-pose","7.000e");
	await page.locator("#rift").evaluate(el=>el.scrollIntoView());
	await expect(page.locator("footer .depth")).toHaveText(/115 м/);
	await page.locator("#rift").getByRole("button",{name:"Контакты"}).click();
	await expect(page.locator("dialog a")).toHaveCount(3);
	await page.keyboard.press("Escape");
	await page.locator("#rift").getByRole("link",{name:"К кораблю"}).click();
	await expect(page.locator("#hatch")).toBeFocused();
	await page.locator("#hatch").getByRole("link",{name:"Войти"}).click();
	await expect(page.locator("canvas")).toHaveAttribute("data-pose","7.000b");
});
