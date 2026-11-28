import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
const url = process.env.ARTYX_URL || "http://127.0.0.1:4173";
export default defineConfig({
	testDir: "./tests",
	testMatch: "**/*.spec.ts",
	workers: 1,
	timeout: 60000,
	use: {
		baseURL: url,
		viewport: { width: 1280, height: 720 },
		launchOptions: existsSync("/usr/bin/chromium")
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
	},
	webServer: {
		command: "npm run start -- -p 4173",
		url,
		reuseExistingServer: true,
		timeout: 60000,
	},
});
