import type { VfsEntry } from "../model/vfs";

export const archivePath = "/home/artyx/memories";

// Кадры из docs/readme-media сохранены без перекодирования. Порядок соответствует этапам проекта.
export const archiveImages = [
	{
		name: "01-whale.webp", url: "/afterlight-archive/whale-before.webp",
		ru: "Первое погружение · Горбач у ледяной стены",
		en: "First dive · A humpback by the ice wall",
	},
	{
		name: "02-whale.webp", url: "/afterlight-archive/whale-after.webp",
		ru: "High Fidelity · Новая форма головы и грудных плавников",
		en: "High Fidelity · Reshaped head and pectoral fins",
	},
	{
		name: "03-whale.webp", url: "/afterlight-archive/cinematic-whale.webp",
		ru: "Cinematic Edition · Горбач в свете ледника",
		en: "Cinematic Edition · A humpback in glacial light",
	},
	{
		name: "04-rift.webp", url: "/afterlight-archive/cinematic-rift.webp",
		ru: "Cinematic Edition · Здесь заканчивался маршрут на глубине 115 м",
		en: "Cinematic Edition · The route once ended here at 115 m",
	},
	{
		name: "mark.svg", url: "/textures/weight-of-silence/mark.svg",
		ru: "The Weight of Silence · Знак на монолите и в тетради у лампы",
		en: "The Weight of Silence · The mark on the monolith and in the notebook by the lamp",
	},
] as const;

export type ArchiveAssets = Partial<Record<(typeof archiveImages)[number]["name"], string>>;

export const archiveEntries: VfsEntry[] = [
	{ kind: "directory", path: "/home/artyx" },
	{ kind: "directory", path: archivePath },
	...archiveImages.map(({ name }): VfsEntry => ({ kind: "image", path: archivePath + "/" + name, asset: name })),
	{
		kind: "text", path: archivePath + "/still-becoming.txt",
		content: [
			"Still becoming_",
			"49 м — люк. 115 м — край разлома.",
			"За ним — монолиты, Страж, вторая поверхность.",
			"В свете лампы открыта тетрадь. В ней тот же знак.",
			"",
			"49 m — the hatch. 115 m — the edge of the rift.",
			"Beyond it lie the monoliths, the Guardian and a second surface.",
			"The notebook lies open under the lamp. The same mark again.",
			"",
			"visitor@artyx:~$ dive --deeper",
		].join("\n"),
	},
];
