import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
export function openBrowser() {
	return chromium.launch(
		existsSync("/usr/bin/chromium")
			? {
					executablePath: "/usr/bin/chromium",
					args: [
						// В headless EGL драйвер Intel не импортирует поверхность аппаратного декодера видео.
					"--disable-accelerated-video-decode",
					"--use-gl=angle",
						"--use-angle=gl",
						"--enable-gpu",
						"--ignore-gpu-blocklist",
					],
				}
			: { args: ["--enable-unsafe-swiftshader"] },
	);
}
