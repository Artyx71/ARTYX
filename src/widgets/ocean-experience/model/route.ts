export const descent = [
	"surface",
	"waterline",
	"whale",
	"school",
	"depth",
	"wreck",
	"hatch",
] as const;
export function chapters(bridge: boolean) {
	return [...descent, ...(bridge ? ["corridor", "terminal"] : ["exterior"])];
}
export function isBridge(hash: string) {
	return ["#corridor", "#terminal"].includes(hash);
}
export const depths = [0, 1, 10, 21, 32, 43, 48, 49, 49];
