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
	return cues.findLast(cue => cue.from <= seconds)?.id ?? cues[0].id;
}

export function expeditionReading(seconds: number, meters: number, aboveSecondSurface: boolean) {
	if (seconds < 70) return `${Math.round(meters)} м`;
	if (seconds >= 160 && seconds < 184 && aboveSecondSurface) return "0 м";
	if (seconds >= 125 && seconds < 180) return "Сигнал потерян";
	return null;
}
