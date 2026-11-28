import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
const url = (process.env.ARTYX_URL || "http://127.0.0.1:4173").replace(/\/+$/, "") + "/";
export default defineConfig({
	testDir: "./tests",
	testMatch: "**/*.spec.ts",
	workers: 1,
	timeout: 180000,
	use: {
		baseURL: url,
		viewport: { width: 1280, height: 720 },
		launchOptions: existsSync("/usr/bin/chromium")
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
	},
	webServer: {
		command: "npm run start -- -p 4173",
		url,
		reuseExistingServer: true,
		timeout: 60000,
	},
});
