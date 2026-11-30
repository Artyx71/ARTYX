export const expeditionStart = 9;
export const expeditionDuration = 230;
export const expeditionViewportRate = 0.17;
export const expeditionTrackHeight = expeditionDuration * expeditionViewportRate * 100;

const cues = [
	{ from: 0, id: "descent" },
	{ from: 25, id: "monoliths" },
	{ from: 45, id: "guardian" },
	{ from: 70, id: "guardian-face" },
	{ from: 90, id: "void" },
	{ from: 130, id: "unknown" },
	{ from: 160, id: "impossible-surface" },
	{ from: 180, id: "quiet-beyond" },
	{ from: 210, id: "dissolution" },
] as const;

export function expeditionTime(progress: number) {
	const seconds = (progress - expeditionStart) / expeditionViewportRate;
	return Math.max(0, Math.min(expeditionDuration, seconds));
}

export function expeditionCue(seconds: number) {
	const moment = Math.round(seconds * 1000);
	return cues.findLast(cue => cue.from * 1000 <= moment)?.id ?? cues[0].id;
}

export function expeditionReading(seconds: number, meters: number, aboveSecondSurface: boolean) {
	const moment = Math.round(seconds * 1000);
	if (moment < 70_000) return `${Math.round(meters)} м`;
	if (moment >= 160_000 && moment < 184_000 && aboveSecondSurface) return "0 м";
	if (moment >= 125_000 && moment < 180_000) return "Сигнал потерян";
	return null;
}
