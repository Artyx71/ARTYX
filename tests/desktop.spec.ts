import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const evidence = new URL(`../review/WS-07/desktop-qa/${sha.slice(0, 7)}/`, import.meta.url);
const stops = ["Спуск", "Монолиты", "Страж", "Лицо Стража", "Бездна", "Проводник", "Невозможная поверхность", "Тихий берег", "Растворение", "Рабочий стол"];
const dockApps = ["GitHub", "Файлы", "Терминал", "Редактор", "Исследования", "Резюме", "Музыка", "Контакты", "Настройки", "Монитор"];
const appContent: Record<string, string> = {
	GitHub: ".artyx-github",
	"Файлы": ".os-files-shell",
	"Терминал": ".artyx-terminal",
	"Редактор": ".os-editor-shell",
	"Исследования": ".artyx-lab",
	"Резюме": ".artyx-portfolio-app article",
	"Музыка": ".artyx-music",
	"Контакты": ".artyx-contacts-list",
	"Настройки": ".artyx-system-app",
	"Монитор": ".artyx-monitor-apps",
};

test.beforeEach(async ({ page }) => {
	await mkdir(evidence, { recursive: true });
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	const errors: string[] = [];
	page.on("pageerror", error => errors.push(error.message));
	page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
	page.on("requestfailed", request => errors.push(`${request.method()} ${request.url()} · ${request.failure()?.errorText ?? "request failed"}`));
	Object.assign(page, { desktopQaErrors: errors });
});

test.afterEach(async ({ page }, info) => {
	const folder = resolve(evidence.pathname, safeName(info.title));
	await mkdir(folder, { recursive: true });
	const errors = (page as Page & { desktopQaErrors?: string[] }).desktopQaErrors ?? [];
	let screenshot: string | null = null;
	try {
		const path = resolve(folder, "final-state.png");
		await page.screenshot({ path, fullPage: false });
		screenshot = path;
	} catch (error) { errors.push(`Снимок страницы: ${String(error)}`); }
	await writeFile(resolve(folder, "result.json"), JSON.stringify({
		test: info.title, status: info.status, retry: info.retry, sha,
		browser: page.context().browser()?.version() ?? "unknown",
		viewport: page.viewportSize(), screenshot, errors,
	}, null, 2) + "\n");
});

function safeName(value: string) {
	return value.normalize("NFKD").replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-|-$/gu, "");
}

async function advanceByKeyboard(page: Page, destination: string) {
	const button = page.getByRole("button", { name: destination, exact: true });
	await expect(button).toBeVisible();
	await button.focus();
	await page.keyboard.press("Enter");
}

async function enterDesktop(page: Page) {
	await page.goto("./#rift", { waitUntil: "domcontentloaded" });
	const main = page.locator("main.dive");
	await expect(main).toHaveAttribute("data-boot", "light");
	await page.locator("#rift").scrollIntoViewIfNeeded();
	await page.evaluate(() => scrollBy(0, 3));
	await expect(page.locator(".expedition-navigation")).toBeVisible();
	for (const stop of stops) await advanceByKeyboard(page, stop);
	await expect(main).toHaveAttribute("data-expedition", "dissolution");
	await expect(main).toHaveAttribute("data-desktop", "desktop", { timeout: 20000 });
	await expect(page.locator(".artyx-desktop")).toBeVisible();
	return main;
}

async function openDockApp(page: Page, label: string) {
	const dock = page.getByRole("navigation", { name: "Приложения" });
	await dock.getByRole("button", { name: label, exact: true }).click();
	return page.locator(".artyx-window.is-focused");
}

test("Клавиатура проводит по экспедиции к ARTYX OS и возвращает к бую", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const main = await enterDesktop(page);
	await expect(page.locator(".artyx-terminal-opening")).toContainText("Still becoming");
	await page.screenshot({ path: new URL("entry-mobile.png", evidence).pathname, fullPage: false });
	await page.getByRole("button", { name: "На поверхность" }).click();
	await expect(main).toHaveAttribute("data-desktop", "world", { timeout: 3000 });
	await expect(main).not.toHaveAttribute("data-expedition");
	await expect(main.locator("footer .depth")).toHaveText("000 м");
	await page.reload({ waitUntil: "domcontentloaded" });
	await expect(page.locator(".artyx-desktop")).toHaveCount(0);
	await expect(page.locator("main.dive")).toHaveAttribute("data-boot", "light");
});

test("Все десять приложений открываются из Dock и показывают собственный интерфейс", async ({ page }) => {
	await enterDesktop(page);
	await page.setViewportSize({ width: 390, height: 844 });
	const dock = page.getByRole("navigation", { name: "Приложения" });
	await expect(dock.getByRole("button")).toHaveCount(10);
	const dockBounds = await dock.getByRole("button").evaluateAll(buttons => buttons.map(button => {
		const { left, right, width } = button.getBoundingClientRect();
		return { left, right, width };
	}));
	for (const bounds of dockBounds) {
		expect(bounds.width).toBeGreaterThan(0);
		expect(bounds.left).toBeGreaterThanOrEqual(0);
		expect(bounds.right).toBeLessThanOrEqual(390);
	}
	const terminal = page.locator(".artyx-window[aria-label='Терминал']");
	await expect(terminal.getByRole("textbox", { name: "Ввод команд" })).toBeVisible();
	await expect(terminal.getByRole("textbox", { name: "Ввод команд" })).toBeFocused();
	await expect(terminal.locator(".artyx-terminal-opening")).toContainText("Still becoming");

	for (const label of dockApps) {
		const window = await openDockApp(page, label);
		await expect(window).toHaveAttribute("aria-label", label);
		await expect(window.locator(".artyx-window-content")).toBeVisible();
		await expect(window.locator(appContent[label])).toBeVisible();
		await expect.poll(() => page.evaluate(expected =>
			document.activeElement?.closest(".artyx-window")?.getAttribute("aria-label") === expected, label,
		)).toBe(true);
	}
});

test("Управление окном мышью сохраняет границы при перемещении и восстановлении", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await enterDesktop(page);
	const window = page.locator(".artyx-window[aria-label='Терминал']");
	const workArea = page.locator(".artyx-work-area");
	const states: Array<{ stage: string; window: { x: number; y: number; width: number; height: number }; workArea?: { x: number; y: number; width: number; height: number } }> = [];
	const bounds = async () => window.evaluate(element => {
		const rect = element.getBoundingClientRect();
		return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
	});
	const capture = async (stage: string) => {
		const current = await bounds();
		states.push({ stage, window: current });
		return current;
	};
	const original = await capture("исходное окно");

	const titlebar = window.locator(".artyx-window-titlebar");
	const titleRect = await titlebar.boundingBox();
	expect(titleRect).not.toBeNull();
	const dragStart = { x: titleRect!.x + titleRect!.width * .9, y: titleRect!.y + titleRect!.height / 2 };
	await page.mouse.move(dragStart.x, dragStart.y);
	await page.mouse.down();
	await page.mouse.move(dragStart.x + 64, dragStart.y + 36, { steps: 4 });
	await page.mouse.up();
	const moved = await capture("после перетаскивания пустого места заголовка");
	expect(moved.x).toBeGreaterThan(original.x + 20);
	expect(moved.y).toBeGreaterThan(original.y + 10);

	const handle = window.locator("[data-resize='true']");
	const handleRect = await handle.boundingBox();
	expect(handleRect).not.toBeNull();
	await page.mouse.move(handleRect!.x + handleRect!.width / 2, handleRect!.y + handleRect!.height / 2);
	await page.mouse.down();
	await page.mouse.move(handleRect!.x + handleRect!.width / 2 + 56, handleRect!.y + handleRect!.height / 2 + 42, { steps: 4 });
	await page.mouse.up();
	const resized = await capture("после изменения размера за ручку");
	expect(resized.width).toBeGreaterThan(moved.width + 30);
	expect(resized.height).toBeGreaterThan(moved.height + 20);

	await window.getByRole("button", { name: "Изменить размер: Терминал" }).click();
	await expect(window).toHaveClass(/is-maximized/);
	const maximized = await bounds();
	const areaRect = await workArea.boundingBox();
	expect(areaRect).not.toBeNull();
	states.push({ stage: "развёрнутое окно", window: maximized, workArea: { x: areaRect!.x, y: areaRect!.y, width: areaRect!.width, height: areaRect!.height } });
	expect(maximized.x).toBeCloseTo(areaRect!.x, 0);
	expect(maximized.y).toBeCloseTo(areaRect!.y, 0);
	expect(maximized.width).toBeCloseTo(areaRect!.width, 0);
	expect(maximized.height).toBeCloseTo(areaRect!.height, 0);

	await window.getByRole("button", { name: "Изменить размер: Терминал" }).click();
	await expect(window).not.toHaveClass(/is-maximized/);
	const restoredFromMaximize = await capture("после возврата из развёрнутого состояния");
	for (const key of ["x", "y", "width", "height"] as const) expect(restoredFromMaximize[key]).toBeCloseTo(resized[key], 0);

	await window.getByRole("button", { name: "Свернуть: Терминал" }).click();
	await expect(window).toBeHidden();
	await page.getByRole("navigation", { name: "Приложения" }).getByRole("button", { name: "Терминал" }).click();
	await expect(window).toBeVisible();
	const restoredFromMinimize = await capture("после возврата из свёрнутого состояния");
	for (const key of ["x", "y", "width", "height"] as const) expect(restoredFromMinimize[key]).toBeCloseTo(resized[key], 0);

	await writeFile(new URL("window-pointer-bounds.json", evidence), JSON.stringify({ sha, viewport: page.viewportSize(), states }, null, 2) + "\n");
});

test("Finder и Terminal изменяют один локальный каталог, Editor показывает опубликованный код", async ({ page }) => {
	await enterDesktop(page);
	const finderWindow = await openDockApp(page, "Файлы");
	const finder = finderWindow.locator(".os-files-shell");
	await finder.getByRole("button", { name: "Мои файлы" }).click();
	await finder.getByRole("button", { name: "Новый файл" }).click();
	const create = finder.getByRole("dialog", { name: "Создать текстовый файл" });
	await create.getByLabel("Имя").fill("проверка.txt");
	await create.getByRole("button", { name: "Создать" }).click();
	await expect(finder.getByRole("button", { name: "Файл: проверка.txt" })).toBeVisible();

	const terminalWindow = await openDockApp(page, "Терминал");
	const input = terminalWindow.getByRole("textbox", { name: "Ввод команд" });
	await input.fill("ls ~/ ");
	await input.press("Enter");
	await expect(terminalWindow.getByRole("log")).toContainText("проверка.txt");

	const researchWindow = await openDockApp(page, "Исследования");
	await researchWindow.getByRole("button", { name: "Исходник" }).click();
	const editorWindow = page.locator(".artyx-window.is-focused");
	await expect(editorWindow).toHaveAttribute("aria-label", "Редактор");
	await expect(editorWindow.locator(".editor-code")).toContainText("swell");
	await expect(editorWindow.getByRole("tab", { name: "waves.glsl" })).toBeVisible();
});

test("Файл проекта открывает назначенный репозиторий в уже работающем GitHub", async ({ page }) => {
	await enterDesktop(page);
	const github = page.locator(".artyx-github");
	await openDockApp(page, "GitHub");
	await github.getByRole("button", { name: "DomVisDiff", exact: true }).click();
	await github.getByRole("searchbox", { name: "Поиск репозитория" }).fill("DomVisDiff");
	const openProject = async () => {
		const files = await openDockApp(page, "Файлы");
		await files.getByRole("button", { name: "Проекты", exact: true }).click();
		await files.getByRole("button", { name: "Файл: LiveStyleSync.md" }).dblclick();
		await expect(page.locator(".artyx-window.is-focused")).toHaveAttribute("aria-label", "GitHub");
		await expect(github.getByRole("button", { name: "LiveStyleSync", exact: true })).toHaveAttribute("aria-pressed", "true");
	};
	await openProject();
	await github.getByRole("button", { name: "DomVisDiff", exact: true }).click();
	await openProject();
});

test("Настройки применяются к общему звуку и сохраняются после выхода и повтора входа", async ({ page }) => {
	await enterDesktop(page);
	const settingsWindow = await openDockApp(page, "Настройки");
	const settings = settingsWindow.locator(".artyx-system-app");
	await settings.getByRole("combobox", { name: "Язык рабочего стола" }).selectOption("en");
	await expect(page.getByRole("navigation", { name: "Applications" })).toBeVisible();
	await settings.getByRole("combobox", { name: "Desktop language" }).selectOption("ru");
	await settings.getByRole("checkbox", { name: "Без звука" }).check();

	const music = await openDockApp(page, "Музыка");
	await expect(music.locator(".artyx-music")).toBeVisible();
	await expect(music.getByRole("button", { name: "Включить звук" })).toBeVisible();
	await music.getByRole("button", { name: "Включить звук" }).click();
	await expect(music.getByRole("button", { name: "Приглушить" })).toBeVisible();
	await music.getByRole("button", { name: "Приглушить" }).click();
	await expect(music.getByRole("button", { name: "Включить звук" })).toBeVisible();
	await music.getByRole("slider", { name: "Громкость музыки" }).fill("0.42");

	await page.context().setOffline(true);
	const monitor = await openDockApp(page, "Монитор");
	await expect(monitor.locator(".artyx-system-app")).toContainText("WebGL недоступен");
	await expect(monitor.locator(".artyx-monitor-grid")).not.toContainText("Кадров/с");
	await expect(monitor.locator(".artyx-monitor-apps")).toContainText("Настройки");
	const research = await openDockApp(page, "Исследования");
	await expect(research.locator(".artyx-lab")).toBeVisible();
	await expect(research.locator("canvas[aria-label='Волны']")).toBeVisible();
	await page.context().setOffline(false);

	await page.getByRole("button", { name: "На поверхность" }).click();
	await page.reload({ waitUntil: "domcontentloaded" });
	await enterDesktop(page);
	const restored = page.getByRole("navigation", { name: "Приложения" });
	await expect(restored.getByRole("button", { name: "Исследования" })).toHaveAttribute("aria-current", "page");
	await expect(page.locator(".artyx-window[aria-label='Настройки']")).toBeVisible();
	await expect(page.getByRole("button", { name: "ARTYX" })).toBeVisible();
	await expect(page.locator(".artyx-brand img")).toHaveAttribute("src", /mark\.svg/);
	const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("artyx.os.workspace") ?? "{}"));
	expect(stored.preferences.audio.muted).toBe(true);
	expect(stored.preferences.audio.music).toBe(.42);
});
