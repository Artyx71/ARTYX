export const descent = ["surface", "waterline", "whale", "school", "depth", "wreck", "hatch"] as const;
const outer = ["exterior", "shelf", "rift"] as const;
const inner = ["corridor", "terminal"] as const;
export function chapters(bridge: boolean) {
	return [...descent, ...(bridge ? inner : outer)];
}
export function isBridge(hash: string) {
	return !outer.some((id) => hash === "#" + id);
}
export function sceneIndex(index: number, bridge: boolean) {
	return !bridge && index >= descent.length ? index + inner.length : index;
}
const depths = [0, 1, 10, 21, 32, 43, 49, 49, 49, 56, 76, 115];
export function routeDepth(position: number, bridge: boolean) {
	const last = descent.length + (bridge ? inner.length : outer.length) - 1;
	const p = Math.min(last, Math.max(0, position));
	const a = depths[sceneIndex(Math.floor(p), bridge)], b = depths[sceneIndex(Math.ceil(p), bridge)];
	return Math.round(a + (b - a) * (p % 1));
}
