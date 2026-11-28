function ramp(value: number, from: number, to: number) {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
	return t * t * (3 - 2 * t);
}

// Корма лежит на бровке. Три уступа уходят в трог, за которым поднимается противоположная стена.
export function riftCut(x: number, z: number) {
	const bend = 1.6 * Math.sin(z * .094) + 1.05 * Math.sin(z * .22 + 1.7);
	const cross = x - bend;
	const wall = 29 * ramp(cross, 13, 27) + 27 * ramp(cross, 26, 38)
		+ 52 * ramp(cross, 38, 47) + 17 * ramp(cross, 46, 52);
	const crest = .84 * ramp(cross, 55, 65) + .16 * ramp(cross, 65, 75);
	// Под кормой порода выкрошена внутрь уступа, поэтому корпус виден с нижней ступени.
	const sternNotch = 18 * ramp(x, 2, 16) * (1 - ramp(x, 24, 34))
		* (1 - ramp(Math.abs(z + 2), 7, 17));
	return wall * (1 - crest) + sternNotch;
}

export function floorHeight(x: number, z: number) {
	const channel = x + 0.32 * (z + 6) + 3 * Math.sin(z * 0.12);
	const bank = Math.exp(-((Math.abs(channel) - 22) ** 2) / 47);
	const outcrop = Math.abs(Math.sin(x * 0.17 + z * 0.1) * Math.cos(z * 0.15));
	const trough = 5.6 * Math.exp(-(((x-15.5-.21*(z-22))/7.1)**2 + ((z-23)/14.4)**2));
	const bed = (
		-51.85 - trough +
		bank * (1.2 + outcrop * 1.95) +
		1.1 * Math.abs(Math.sin(x * 0.075 + z * 0.096) * Math.cos(x * 0.129 - z * 0.071)) +
		Math.max(0, Math.abs(x) - 25) * 0.18 - riftCut(x, z)
	);
	// У кромки разлома слой сланца обрушился ступенями, оставив пологую смотровую бровку под камерой.
	const terrace = ramp(x, 29, 37) * (1 - ramp(x, 44, 47))
		* ramp(z, -17, -3) * (1 - ramp(z, 18, 28));
	const top = -117.5 - .32*(x-39) - .04*z + .49*Math.sin(z*.58) + .21*Math.sin(x+z);
	return bed + (top-bed)*terrace;
}

export const iceBlocks = [
	{ position: [17, 0, -26], scale: [1,1,1], yaw: 0 },
	{ position: [-1.65,-4.4,-28.8], scale: [.44,.48,.51], yaw: -.96 },
	{ position: [34,-5.1,-31.3], scale: [.45,.55,.78], yaw: 1.28 },
] as const;

// Скан включает плиту с валунами и галькой. Низкие кромки уходят в ил вокруг промоины.
export const ledges = [
	[-12, 6, .45, 1.25, 1.05],
	[14.8, 2.8, -.72, 1.16, 1.4],
	[8.6, 12.2, .52, .81, 1.09],
	[-5.2, -16, 1.31, 1.35, 1.2],
	[-18.5, -8.7, 1.65, 1.83, 1.95],
	[18.7, -12.1, .18, 1.52, 1.63],
	[-14.4, -23.4, -.82, 2.25, 1.8],
	[3.4, -27.1, 1.58, 1.65, 1.42],
	[24.6, 3.3, -.39, 1.86, 1.9],
	// Две гряды обрамляют холодный проход за передними и правым стёклами рубки.
	[-.25, -15.4, .84, .98, 5.8],
	[8.4, -14.6, -.82, .84, 6.4],
	[-4.6, -35.8, -.66, 1.86, 8.2],
	[15.4, -42.8, 1.91, 2.12, 14.4],
];
