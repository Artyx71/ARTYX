import { expect, test } from "@playwright/test";
import type { Camera, Object3D, WebGLRenderer } from "three";
import { expeditionDuration, expeditionStart, expeditionViewportRate } from "../src/widgets/ocean-experience/model/expedition";

type ViewSample = { eye: number[]; rotation: number[] };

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

test("Движение мыши ограниченно поворачивает взгляд и сохраняет позу маршрута", async ({ page }) => {
	await page.addInitScript(() => {
		const events = new EventTarget();
		Object.assign(window, { __THREE_DEVTOOLS__: events });
		events.addEventListener("observe", event => {
			const renderer = (event as CustomEvent<WebGLRenderer & { isWebGLRenderer?: boolean }>).detail;
			if (!renderer.isWebGLRenderer) return;
			const render = renderer.render;
			renderer.render = function (scene: Object3D, camera: Camera) {
				if (camera.layers.mask === 1 && !this.getRenderTarget() && this.domElement.dataset.sceneReady) {
					const sample = { eye: camera.position.toArray(), rotation: camera.quaternion.toArray() };
					Object.assign(window, { expeditionView: sample });
				}
				return render.call(this, scene, camera);
			};
		});
	});

	await page.goto("./#rift", { waitUntil: "domcontentloaded" });
	await expect(page.locator("main.dive")).toHaveAttribute("data-boot", "ready", { timeout: 150_000 });
	const position = expeditionStart + 35 * expeditionViewportRate;
	await page.evaluate(value => {
		const chapter = document.querySelector<HTMLElement>(".chapter")!;
		scrollTo({ top: value * chapter.offsetHeight, behavior: "instant" });
	}, position);
	await expect(page.locator("main.dive")).toHaveAttribute("data-expedition", "monoliths");
	await expect(page.locator("canvas")).toHaveAttribute("data-pose", "14.950e");
	const readView = () => page.evaluate(() => {
		const view = (window as Window & { expeditionView?: ViewSample }).expeditionView;
		if (!view) throw new Error("Поза камеры недоступна");
		return view;
	});
	const base = await readView();
	const angle = (view: ViewSample) => {
		const alignment = view.rotation.reduce((sum, component, index) => sum + component * base.rotation[index], 0);
		return 360 * Math.acos(Math.min(1, Math.abs(alignment))) / Math.PI;
	};

	await page.mouse.move(1150, 605);
	await expect.poll(async () => angle(await readView())).toBeGreaterThan(1.0);
	const changed = await readView();
	expect(changed.eye).toEqual(base.eye);
	expect(angle(changed)).toBeLessThan(4.0);
	await expect(page.locator("canvas")).toHaveAttribute("data-pose", "14.950e");

	await page.evaluate(() => window.dispatchEvent(new Event("blur")));
	await expect.poll(async () => angle(await readView())).toBeLessThan(.1);
});

test("Физический экран передаёт фокус рабочему столу и трижды возвращается к бую", async ({ page }) => {
	await page.goto("./#rift", { waitUntil: "domcontentloaded" });
	const main = page.locator("main.dive");
	const canvas = main.locator(".stage canvas");
	const projection = main.locator(".artyx-desktop-projection");
	const opening = main.locator(".artyx-terminal-opening");
	const documentStart = await page.evaluate(() => performance.timeOrigin);
	await expect(main).toHaveAttribute("data-boot", "ready", { timeout: 150_000 });
	await expect(canvas).toHaveAttribute("data-pose", "9.000e");

	async function scroll(seconds: number) {
		const position = expeditionStart + seconds * expeditionViewportRate;
		await page.evaluate(value => {
			const chapter = document.querySelector<HTMLElement>(".chapter")!;
			scrollTo({ top: Math.ceil(value * chapter.offsetHeight), behavior: "instant" });
		}, position);
	}

	for (let cycle = 0; cycle < 3; cycle++) {
		if (cycle) {
			await page.locator("#hatch").evaluate(chapter => chapter.scrollIntoView({ behavior: "instant" }));
			await page.getByRole("link", { name: "Продолжить снаружи" }).click();
			await expect(canvas).toHaveAttribute("data-pose", "7.000e");
		}
		await scroll(218);
		await expect(main).toHaveAttribute("data-expedition", "dissolution");
		await expect(main).toHaveAttribute("data-desktop", "world");
		await expect(projection).toHaveCSS("transform", /^matrix3d\(/);
		await expect(opening).toBeHidden();
		await scroll(205);
		await expect(main).toHaveAttribute("data-expedition", "quiet-beyond");
		await expect(main.locator(".artyx-desktop-interaction")).toHaveAttribute("inert", "");
		await scroll(expeditionDuration);
		await expect(main).toHaveAttribute("data-desktop", "desktop");
		await expect(main.locator(".artyx-window:not([hidden])")).toHaveCount(1);
		await expect(opening).toHaveText("Still becoming_");
		await expect(main.locator(".artyx-window input").first()).toBeFocused();
		const desktopScroll = await page.evaluate(() => scrollY);
		await page.mouse.wheel(0, -1800);
		await expect(canvas).toHaveAttribute("data-pose", "48.100e");
		expect(await page.evaluate(() => scrollY)).toBe(desktopScroll);
		await page.getByRole("button", { name: "На поверхность" }).click();
		await expect(main).toHaveAttribute("data-epilogue", "true");
		await expect(main).toHaveAttribute("data-expedition", "quiet-beyond");
		if (cycle === 1) await page.mouse.wheel(0, -180);
		if (cycle === 2) await page.keyboard.press("Escape");
		await expect(main).toHaveAttribute("data-desktop", "world", { timeout: cycle ? 1500 : 5000 });
		await expect(main.locator("#surface h1")).toBeFocused();
		await expect(canvas).toHaveAttribute("data-pose", "0.000b");
		await expect(main.locator("footer .depth")).toHaveText("000 м");
		await expect(canvas).toHaveCount(1);
		expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
	}
});
