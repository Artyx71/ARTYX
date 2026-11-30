import { test, expect } from "@playwright/test";

test("Локализованные страницы открываются по прямым адресам и сохраняют язык документа", async ({ page }) => {
	for (const [path, lang, title] of [
		["/work", "ru", "Работы — ARTYX"],
		["/work/artyx", "ru", "ARTYX — технический кейс"],
		["/resume", "ru", "Резюме — Андрей Габараев"],
		["/en/work", "en", "Work — ARTYX"],
		["/en/work/artyx", "en", "ARTYX — technical case"],
		["/en/resume", "en", "Résumé — Andrey Gabaraev"],
	] as const) {
		await page.goto(`.${path}`);
		await expect(page.locator("html")).toHaveAttribute("lang", lang);
		await expect(page).toHaveTitle(title);
	}
	await page.getByRole("link", { name: "Русский", exact: true }).click();
	await expect(page.locator("html")).toHaveAttribute("lang", "ru");
	await page.getByRole("link", { name: "English", exact: true }).click();
	await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("Список работ сохраняет исходные внешние ссылки и доступные локальные описания", async ({ page }) => {
	await page.goto("./work");
	await expect(page.locator(".works > ul > li > a")).toHaveCount(3);
	await page.screenshot({ path: "review/HF-11/frontend/work-ru-desktop.png", fullPage: true });
	expect(await page.locator(".works > ul > li > a").evaluateAll((links) => links.map((link) => link.getAttribute("href")))).toEqual([
		"https://github.com/Artyx71/livestylesync",
		"https://github.com/Artyx71/DomVisDiff",
		"https://github.com/Artyx71/vim-odyssey",
	]);
	const details = page.getByRole("navigation", { name: "Подробные описания проектов" });
	await details.getByRole("link", { name: /LiveStyleSync/ }).focus();
	await expect(details.getByRole("link", { name: /LiveStyleSync/ })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\/work\/livestylesync\/?$/);
});

test("Прямые ссылки открывают только подтверждённые описания проектов", async ({ page }) => {
	for (const prefix of ["", "/en"]) {
		for (const [slug, title] of [["livestylesync", "LiveStyleSync"], ["domvisdiff", "DomVisDiff"], ["vimodyssey", "Vim Odyssey"]]) {
			const response = await page.goto(`.${prefix}/work/${slug}`);
			expect(response?.status()).toBe(200);
			await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
		}
		for (const slug of ["unknown-project", "constructor"]) {
			const response = await page.goto(`.${prefix}/work/${slug}`);
			expect(response?.status()).toBe(404);
		}
	}
});

test("Портретная страница кейса открывает видео по запросу пользователя", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const videoRequests: string[] = [];
	page.on("request", (request) => {
		if (request.url().endsWith("artyx-showreel.mp4")) videoRequests.push(request.url());
	});
	await page.goto("./work/artyx");
	await page.screenshot({ path: "review/HF-11/frontend/case-ru-portrait.png", fullPage: true });
	const video = page.locator("video");
	await expect(video).toHaveAttribute("preload", "none");
	await expect(video).toHaveAttribute("controls");
	await expect(video).toHaveAttribute("playsinline");
	await expect(video).toHaveAttribute("aria-describedby", "showreel-description");
	await expect(page.getByText(/поверхность, горбача, рубку, разлом и оба всплытия/)).toBeVisible();
	expect(videoRequests).toEqual([]);
});

test("Длинные названия и контакты помещаются на ширине 320 пикселей", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	for (const prefix of ["", "/en"]) {
		for (const path of ["/work/artyx", "/resume", "/work/livestylesync"]) {
			await page.goto(`.${prefix}${path}`);
			const overflow = await page.evaluate(async () => {
				await document.fonts.ready;
				return document.documentElement.scrollWidth - innerWidth;
			});
			expect(overflow, `${prefix}${path}`).toBe(0);
		}
	}
});

test("Языковые версии кейса ведут к атрибуции лицензированных записей", async ({ page }) => {
	for (const [path, name] of [
		["./work/artyx", "Источники и лицензии звука и материалов"],
		["./en/work/artyx", "Audio and material credits"],
	]) {
		await page.goto(path);
		const href = await page.getByRole("link", { name }).evaluate((link) => (link as HTMLAnchorElement).href);
		const response = await page.request.get(href);
		expect(response.ok()).toBe(true);
		const notices = await response.text();
		expect(notices).toContain("Edda E. Magnúsdóttir and Rangyn Lim");
		expect(notices).toContain("https://doi.org/10.1371/journal.pone.0210057.s001");
		expect(notices).toContain("https://creativecommons.org/licenses/by/4.0/");
	}
});
