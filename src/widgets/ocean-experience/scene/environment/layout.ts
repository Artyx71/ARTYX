export function floorHeight(x: number, z: number) {
	const channel = x + 0.32 * (z + 6) + 3 * Math.sin(z * 0.12);
	const bank = Math.exp(-((Math.abs(channel) - 22) ** 2) / 47);
	const outcrop = Math.abs(Math.sin(x * 0.17 + z * 0.1) * Math.cos(z * 0.15));
	const trough = 5.6 * Math.exp(-(((x-15.5-.21*(z-22))/7.1)**2 + ((z-23)/14.4)**2));
	return (
		-51.85 - trough +
		bank * (1.2 + outcrop * 1.95) +
		1.1 * Math.abs(Math.sin(x * 0.075 + z * 0.096) * Math.cos(x * 0.129 - z * 0.071)) +
		Math.max(0, Math.abs(x) - 25) * 0.18
	);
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
	[5.1, -27.1, 1.58, 2.6, 1.95],
	[24.6, 3.3, -.39, 1.86, 1.9],
];
