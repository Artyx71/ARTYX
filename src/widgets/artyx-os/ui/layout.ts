import type { AppId } from "../model/app-ids";

/** Общие экранные метрики для DOM-оболочки и снимка экрана ноутбука. */
export const shellLayout = {
	screen: { width: 1600, height: 900, aspectRatio: 16 / 9 },
	menu: { height: 38 },
	dock: { height: 84, inset: 14, icon: 48, gap: 8, paddingX: 12, paddingY: 10 },
	window: { titlebar: 42, radius: 15, minimumWorkWidth: 700 },
	colors: {
		ink: "#070a10",
		glass: "rgba(18, 24, 34, 0.82)",
		glassStrong: "rgba(12, 17, 26, 0.94)",
		line: "rgba(204, 220, 238, 0.14)",
		text: "#e8edf3",
		muted: "#9ba9b9",
		accent: "#9bd8e8",
	},
} as const;

export const appTitles: Record<AppId, { ru: string; en: string }> = {
	github: { ru: "GitHub", en: "GitHub" },
	finder: { ru: "Файлы", en: "Files" },
	terminal: { ru: "Терминал", en: "Terminal" },
	editor: { ru: "Редактор", en: "Editor" },
	research: { ru: "Исследования", en: "Research" },
	resume: { ru: "Резюме", en: "Resume" },
	music: { ru: "Музыка", en: "Music" },
	contacts: { ru: "Контакты", en: "Contacts" },
	settings: { ru: "Настройки", en: "Settings" },
	monitor: { ru: "Монитор", en: "Monitor" },
};
