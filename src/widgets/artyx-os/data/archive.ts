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
		name: "05-ship.webp", url: "/afterlight-archive/ship-before.webp",
		ru: "Первая постановка судна", en: "The first staging of the wreck",
	},
	{
		name: "06-ship.webp", url: "/afterlight-archive/ship-after.webp",
		ru: "Новая фактура корпуса", en: "The revised hull finish",
	},
	{
		name: "07-ship.webp", url: "/afterlight-archive/cinematic-ship-reveal.webp",
		ru: "Свет из рубки и нижний ракурс", en: "Cabin light and the low angle",
	},
	{
		name: "08-rift.webp", url: "/afterlight-archive/rift-before.webp",
		ru: "Ранний вариант разлома", en: "An early rift study",
	},
	{
		name: "09-rift.webp", url: "/afterlight-archive/rift-after.webp",
		ru: "Слои породы и подсветка", en: "Rock strata and light",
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
		kind: "text", path: archivePath + "/field-notes.txt",
		content: [
			"f821312   010 m",
			"При повторном погружении второй горбач выходил из кадра.",
			"Путь проверили на полном обороте, в трёх форматах экрана.",
			"On a second dive the companion whale drifted out of frame.",
			"A full orbit, three aspect ratios.",
			"",
			"7b073f6   000 m",
			"Сигнал буя запаздывал относительно вспышки. Атака занимает 60 мс.",
			"The beacon lagged behind the flash. Its attack takes 60 ms.",
			"",
			"             t = flash − 0.060",
		].join("\n"),
	},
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
