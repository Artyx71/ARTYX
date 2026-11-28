import { test, expect } from "@playwright/test";
test("Погружение ведёт к люку, а обе ветки возвращают фокус", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("link", { name: "Начать погружение" }).click();
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S1");
	await page.locator("#hatch").scrollIntoViewIfNeeded();
	await page.locator("#entry").click();
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S7");
	await page.locator("#terminal").scrollIntoViewIfNeeded();
	await expect(page.locator(".crt a")).toHaveCount(3);
	await page.goBack();
	await expect(page.locator("#entry")).toBeFocused();
	await page.locator("#exterior").scrollIntoViewIfNeeded();
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S9");
	await page.getByRole("link", { name: "К люку" }).click();
	await expect(page.locator("#entry")).toBeFocused();
});
test("Меню контактов доступно с клавиатуры, копирование подтверждается", async ({
	page,
	context,
}) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto("/");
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
	await page.goto("/#terminal");
	await page.reload();
	await expect(page.locator(".crt")).toBeInViewport();
	await expect(page.locator("canvas")).toHaveCount(0);
	await page.locator(".exit").last().click();
	await expect(page.locator("#entry")).toBeFocused();
});
test("Звук запускается жестом и выдерживает повторное включение", async ({ page }) => {
	await page.goto("/#terminal");
	await page.getByRole("button", { name: "Включить звук" }).click();
	await page.getByRole("button", { name: "Выключить звук" }).click();
	await page.getByRole("button", { name: "Включить звук" }).click();
	await expect(page.getByRole("button", { name: "Выключить звук" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
});
test("Отказ загрузки льда оставляет рабочий HTML и контакты", async ({ page }) => {
	await page.route("**/models/iceberg.glb", (r) => r.abort());
	await page.goto("/#whale");
	await expect(page.locator("main")).toHaveAttribute("data-chapter", "S2");
	await page.getByRole("button", { name: "Контакты" }).click();
	await expect(page.getByRole("dialog").locator("a")).toHaveCount(3);
});
test("Страница работ содержит три проекта", async ({ page }) => {
	await page.goto("/work");
	await expect(page.locator("li a")).toHaveCount(3);
	await page.getByRole("link", { name: /ARTYX/ }).click();
	await expect(page.locator("h1")).toHaveText("ARTYX");
});
test("Потеря контекста сохраняет главу, постер и контакты", async ({ page }) => {
	await page.goto("/#whale");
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
	await page.goto("/#terminal");
	await expect(page.locator(".crt")).toBeInViewport();
	await expect(page.locator('.crt a[href^="mailto:"]')).toHaveAttribute(
		"href",
		"mailto:gabaraev.andrey@gmail.com",
	);
});

test("Изменение размера окна сохраняет положение камеры у ватерлинии", async ({page}) => {
	await page.goto("/#waterline");
	const canvas = page.locator("canvas[data-scene-ready]");
	await expect(canvas).toHaveAttribute("data-pose", "1.000e");
	await page.setViewportSize({width: 1120, height: 660});
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(660);
	await expect(canvas).toHaveAttribute("data-pose", "1.000e");
});
