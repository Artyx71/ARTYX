import { expeditionStart, expeditionViewportRate } from "./expedition";

// Смена места приходится на закрытую часть затемнения между лампой и фонарём.
export const lastDeskPosition = expeditionStart + 203.8 * expeditionViewportRate;
export const surfaceCut = 1.55;
export const beaconTime = 2.12;
export const returnDuration = 4.12;

function ease(value: number) {
	const t = Math.max(0, Math.min(1, value));
	return t * t * (3 - 2 * t);
}

export function veilOpacity(seconds: number) {
	return ease((seconds - 1.08) / .42) * (1 - ease((seconds - 1.63) / .38));
}

export function beaconTurn(seconds: number) {
	return Math.max(0, Math.min(1, (seconds - surfaceCut) / (returnDuration - surfaceCut)));
}
