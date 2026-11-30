import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const evidence = new URL(`../review/WS-07/desktop-qa/${sha.slice(0, 7)}/`, import.meta.url);
const researchEvidence = new URL("../../../WS-09/browser/", evidence);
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
	const observations: unknown[] = [];
	const openProject = async (attempt: string) => {
		const files = await openDockApp(page, "Файлы");
		await files.getByRole("button", { name: "Проекты", exact: true }).click();
		await files.getByRole("button", { name: "Файл: livestylesync.md", exact: true }).dblclick();
		await expect(page.locator(".artyx-window.is-focused")).toHaveAttribute("aria-label", "GitHub");
		const state = await github.evaluate(element => {
		type Fiber = { type?: { name?: string; displayName?: string } | ((...args: never[]) => unknown) | string; key?: string | null; memoizedProps?: Record<string, unknown>; return?: Fiber | null };
			const reactFiberKey = Object.keys(element).find(key => key.startsWith("__reactFiber$"));
			let fiber = reactFiberKey ? (element as unknown as Record<string, Fiber>)[reactFiberKey] : undefined;
			let component: Fiber | undefined;
			while (fiber) {
				const typeName = typeof fiber.type === "function" ? fiber.type.name : typeof fiber.type === "object" ? fiber.type?.name ?? fiber.type?.displayName : fiber.type;
				if (typeName === "GitHub") { component = fiber; break; }
				fiber = fiber.return ?? undefined;
			}
			return {
				requestPath: component?.memoizedProps?.path ?? null,
				requestKey: component?.key ?? null,
				searchValue: element.querySelector<HTMLInputElement>("input[type='search']")?.value ?? null,
				repositoryButtons: [...element.querySelectorAll<HTMLButtonElement>("nav[aria-label='Репозитории'] button")].map(button => ({ name: button.textContent, pressed: button.getAttribute("aria-pressed") })),
				heading: element.querySelector("section h3")?.textContent ?? null,
				status: element.querySelector("[role='status']")?.textContent ?? null,
			};
		});
		observations.push({ attempt, ...state });
	};
	await openProject("первая заявка из Finder");
	await github.getByRole("button", { name: "DomVisDiff", exact: true }).click();
	await openProject("повторная заявка из Finder");
	await writeFile(new URL("github-finder-request-probe.json", evidence), JSON.stringify({ sha, observations }, null, 2) + "\n");
	for (const state of observations as Array<{ searchValue: string | null; repositoryButtons: Array<{ name: string | null; pressed: string | null }>; heading: string | null }>) {
		expect(state.searchValue).toBe("");
		expect(state.repositoryButtons).toContainEqual({ name: "livestylesync", pressed: "true" });
		expect(state.heading).toBe("LiveStyleSync");
	}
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
	const github = await openDockApp(page, "GitHub");
	const avatar = github.locator(".artyx-github-profile img");
	await expect.poll(() => avatar.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
	await github.getByRole("button", { name: "Закрыть: GitHub" }).click();
	const credits = await openDockApp(page, "Настройки");
	const [notices] = await Promise.all([
		page.context().waitForEvent("page"),
		credits.getByRole("link", { name: "Авторы и лицензии" }).click(),
	]);
	await expect(notices.locator("pre")).toContainText("Edda E. Magnúsdóttir");
	await notices.close();
	const monitor = await openDockApp(page, "Монитор");
	await expect(monitor.locator(".artyx-system-app")).toContainText("WebGL недоступен");
	await expect(monitor.locator(".artyx-system-app")).not.toContainText("Кадров/с");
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

test("Research Lab обновляет Canvas, сохраняет паузу и воспроизводит косяк по seed", async ({ page }) => {
	await page.addInitScript(() => {
		type Trace = Array<[string, ...number[]]>;
		const prototype = CanvasRenderingContext2D.prototype as unknown as Record<string, (this: CanvasRenderingContext2D, ...args: number[]) => void>;
		let current: Trace = [];
		let previous: Trace = [];
		let pixelBaseline: Uint8ClampedArray | null = null;
		for (const name of ["fillRect", "moveTo", "lineTo", "translate", "rotate"] as const) {
			const original = prototype[name];
			if (!original) continue;
			prototype[name] = function (this: CanvasRenderingContext2D, ...args: number[]) {
				if (this.canvas.matches(".artyx-lab canvas")) {
					if (name === "fillRect" && current.length) { previous = current; current = []; }
					current.push([name, ...args]);
				}
				return original.apply(this, args);
			};
		}
		const probe = {
			commands: () => structuredClone(current.length ? current : previous),
			setPixelBaseline: (canvas: HTMLCanvasElement) => { pixelBaseline = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data.slice() ?? null; },
			pixelDiff: (canvas: HTMLCanvasElement) => {
				const pixels = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
				if (!pixels || !pixelBaseline || pixels.length !== pixelBaseline.length) return null;
				const difference = new Uint8Array(pixels.length);
				let changed = 0, oneLevel = 0, over16 = 0, max = 0;
				for (let index = 0; index < difference.length; index++) {
					const delta = Math.abs(pixels[index]! - pixelBaseline[index]!);
					difference[index] = delta;
					if (delta) changed++;
					if (delta === 1) oneLevel++;
					if (delta > 16) over16++;
					if (delta > max) max = delta;
				}
				let binary = "";
				for (let offset = 0; offset < difference.length; offset += 0x8000) binary += String.fromCharCode(...difference.subarray(offset, Math.min(offset + 0x8000, difference.length)));
				return { base64: btoa(binary), bytes: difference.length, changed, oneLevel, over16, max };
			},
		};
		Object.defineProperty(window, "__artyxLabCanvasProbe", { value: probe });
	});
	await enterDesktop(page);
	await mkdir(researchEvidence, { recursive: true });
	const labWindow = await openDockApp(page, "Исследования");
	const lab = labWindow.locator(".artyx-lab");
	const canvas = lab.locator("canvas");
	const canvasFrame = () => canvas.evaluate(element => {
		const node = element as HTMLCanvasElement;
		return { dataUrl: node.toDataURL(), width: node.width, height: node.height };
	});
	const commands = () => canvas.evaluate(() => {
		const probe = (window as unknown as { __artyxLabCanvasProbe: { commands: () => Array<[string, ...number[]]> } }).__artyxLabCanvasProbe;
		return probe.commands();
	});
	const commandDigest = (frame: Array<[string, ...number[]]>) => {
		const serialized = JSON.stringify(frame);
		let hash = 2166136261;
		for (let index = 0; index < serialized.length; index++) hash = Math.imul(hash ^ serialized.charCodeAt(index), 16777619);
		return hash >>> 0;
	};
	await expect(canvas).toHaveAttribute("aria-label", "Волны");
	await expect(lab.getByRole("button", { name: "Продолжить" })).toBeVisible();
	await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).width)).toBeGreaterThan(300);
	await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).height)).toBeGreaterThan(150);
	await lab.getByRole("button", { name: "Сброс" }).click();
	await page.waitForTimeout(100);
	const waveFrame = await canvasFrame();
	const waveCommands = await commands();
	const waveDigest = commandDigest(waveCommands);
	await canvas.evaluate(element => {
		const probe = (window as unknown as { __artyxLabCanvasProbe: { setPixelBaseline: (canvas: HTMLCanvasElement) => void } }).__artyxLabCanvasProbe;
		probe.setPixelBaseline(element as HTMLCanvasElement);
	});
	await writeFile(new URL("research-lab-waves-initial-native.png", researchEvidence), Buffer.from(waveFrame.dataUrl.split(",")[1]!, "base64"));
	await canvas.screenshot({ path: new URL("research-lab-waves-initial.png", researchEvidence).pathname });
	await lab.getByRole("button", { name: "Продолжить" }).click();
	let runningCommands = waveCommands;
	await expect.poll(async () => {
		runningCommands = await commands();
		return commandDigest(runningCommands);
	}, { timeout: 3000 }).not.toBe(waveDigest);
	await canvas.screenshot({ path: new URL("research-lab-waves-running.png", researchEvidence).pathname });
	await lab.getByRole("button", { name: "Пауза" }).click();
	await expect(lab.getByRole("button", { name: "Продолжить" })).toBeVisible();
	await page.waitForTimeout(100);
	const pausedCommands = await commands();
	const pausedDigest = commandDigest(pausedCommands);
	await canvas.screenshot({ path: new URL("research-lab-waves-paused.png", researchEvidence).pathname });
	await page.waitForTimeout(300);
	const settledPausedDigest = commandDigest(await commands());
	expect(settledPausedDigest).toBe(pausedDigest);

	await lab.getByRole("button", { name: "Сброс" }).click();
	await page.waitForTimeout(100);
	const resetWaveFrame = await canvasFrame();
	const resetWaveCommands = await commands();
	const resetWaveDigest = commandDigest(resetWaveCommands);
	const wavePixelDiff = await canvas.evaluate(element => {
		const probe = (window as unknown as { __artyxLabCanvasProbe: { pixelDiff: (canvas: HTMLCanvasElement) => { base64: string; bytes: number; changed: number; oneLevel: number; over16: number; max: number } | null } }).__artyxLabCanvasProbe;
		return probe.pixelDiff(element as HTMLCanvasElement);
	});
	if (wavePixelDiff) await writeFile(new URL("research-lab-wave-pixel-diff.bin", researchEvidence), Buffer.from(wavePixelDiff.base64, "base64"));
	await writeFile(new URL("research-lab-waves-reset-native.png", researchEvidence), Buffer.from(resetWaveFrame.dataUrl.split(",")[1]!, "base64"));
	await canvas.screenshot({ path: new URL("research-lab-waves-reset.png", researchEvidence).pathname });
	await writeFile(new URL("research-lab-wave-frame-probe.json", researchEvidence), JSON.stringify({
		sha, size: { width: waveFrame.width, height: waveFrame.height },
		initialDigest: waveDigest, runningDigest: commandDigest(runningCommands),
		pausedDigest, settledPausedDigest, resetDigest: resetWaveDigest,
		resetMatchesInitial: resetWaveDigest === waveDigest,
		pixelDiff: wavePixelDiff && { bytes: wavePixelDiff.bytes, changed: wavePixelDiff.changed, oneLevel: wavePixelDiff.oneLevel, over16: wavePixelDiff.over16, max: wavePixelDiff.max },
	}, null, 2) + "\n");
	await writeFile(new URL("research-lab-wave-commands.json", researchEvidence), JSON.stringify({ initial: waveCommands, running: runningCommands, paused: pausedCommands, reset: resetWaveCommands }, null, 2) + "\n");

	await lab.getByRole("button", { name: "Косяк" }).click();
	await expect(canvas).toHaveAttribute("aria-label", "Косяк");
	const seedInput = lab.getByRole("spinbutton", { name: "Seed" });
	await seedInput.fill("7319");
	const countInput = lab.locator("label.artyx-lab-control").filter({ hasText: "Число особей" }).locator("input[type='range']");
	await expect(countInput).toBeVisible();
	await countInput.focus();
	await countInput.press("Home", { timeout: 5000 });
	for (let step = 0; step < 4; step++) await countInput.press("ArrowRight", { timeout: 5000 });
	await expect(seedInput).toHaveValue("7319");
	await expect(countInput).toHaveValue("24");
	await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).width)).toBeGreaterThan(300);
	await lab.getByRole("button", { name: "Сброс" }).click();
	await page.waitForTimeout(100);
	await canvasFrame();
	const swarmCommands = await commands();
	const swarmDigest = commandDigest(swarmCommands);
	await canvas.screenshot({ path: new URL("research-lab-swarm-initial.png", researchEvidence).pathname });
	await lab.getByRole("button", { name: "Продолжить" }).click();
	let swarmRunCommands = swarmCommands;
	await expect.poll(async () => {
		swarmRunCommands = await commands();
		return commandDigest(swarmRunCommands);
	}, { timeout: 3000 }).not.toBe(swarmDigest);
	await canvas.screenshot({ path: new URL("research-lab-swarm-running.png", researchEvidence).pathname });
	await lab.getByRole("button", { name: "Пауза" }).click();
	await lab.getByRole("button", { name: "Сброс" }).click();
	await page.waitForTimeout(100);
	const swarmResetDigest = commandDigest(await commands());
	await canvas.screenshot({ path: new URL("research-lab-swarm-reset.png", researchEvidence).pathname });
	await writeFile(new URL("research-lab-swarm-commands.json", researchEvidence), JSON.stringify({
		seed: 7319, count: 24, initial: swarmCommands, running: swarmRunCommands,
		reset: await commands(),
	}, null, 2) + "\n");

	await lab.getByRole("button", { name: "Оптика" }).click();
	const distance = lab.locator("label.artyx-lab-control").filter({ hasText: "Длина пути, м" }).locator("input[type='range']");
	await distance.focus();
	await distance.press("Home", { timeout: 5000 });
	await expect(distance).toHaveValue("0");
	const rgb = lab.locator(".artyx-lab-samples");
	await expect(rgb).toHaveText("R 100% · G 100% · B 100%");
	await expect(canvas).toHaveAttribute("aria-label", "Оптика");
	await canvas.screenshot({ path: new URL("research-lab-optics-zero-meters.png", researchEvidence).pathname });
	const contract = {
		sha, browser: page.context().browser()?.version(), viewport: page.viewportSize(), reducedMotion: true,
		waves: {
			size: { width: waveFrame.width, height: waveFrame.height },
			initialDigest: waveDigest, runningDigest: commandDigest(runningCommands),
			changedWhileRunning: commandDigest(runningCommands) !== waveDigest,
			stableWhilePaused: settledPausedDigest === pausedDigest,
			reproducedOnReset: resetWaveDigest === waveDigest,
			pixelDiff: wavePixelDiff && { bytes: wavePixelDiff.bytes, changed: wavePixelDiff.changed, oneLevel: wavePixelDiff.oneLevel, over16: wavePixelDiff.over16, max: wavePixelDiff.max },
		},
		swarm: {
			seed: 7319, count: 24, initialDigest: swarmDigest, runningDigest: commandDigest(swarmRunCommands),
			changedWhileRunning: commandDigest(swarmRunCommands) !== swarmDigest,
			reproducedOnReset: swarmResetDigest === swarmDigest,
		},
		optics: { distanceMeters: 0, rgb: await rgb.innerText() },
	};
	await writeFile(new URL("research-lab-contract.json", researchEvidence), JSON.stringify(contract, null, 2) + "\n");
	expect(contract.waves.reproducedOnReset).toBe(true);
	expect(contract.swarm.reproducedOnReset).toBe(true);
	expect(contract.optics.rgb).toBe("R 100% · G 100% · B 100%");
});
