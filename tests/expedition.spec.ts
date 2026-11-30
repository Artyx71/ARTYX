import { expect, test } from "@playwright/test";
import type { Camera, Object3D, WebGLRenderer } from "three";
import { expeditionStart, expeditionViewportRate } from "../src/widgets/ocean-experience/model/expedition";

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
