import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
export function openBrowser() {
	return chromium.launch(
		existsSync("/usr/bin/chromium")
			? {
					executablePath: "/usr/bin/chromium",
					args: [
						"--use-gl=angle",
						"--use-angle=gl",
						"--enable-gpu",
						"--ignore-gpu-blocklist",
					],
				}
			: { args: ["--enable-unsafe-swiftshader"] },
	);
}
