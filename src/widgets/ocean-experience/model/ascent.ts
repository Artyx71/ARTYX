export type AscentOrigin = "terminal" | "rift";
export const ASCENT_DURATION_MS = 6200;
export const SURFACE_CROSSING = .83;

export function ascentPhase(elapsed: number) {
	return Math.max(0, Math.min(1, elapsed / ASCENT_DURATION_MS));
}
