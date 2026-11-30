import type { AppId } from "./app-ids";

export type Rectangle = { x: number; y: number; width: number; height: number };
export type WorkArea = { width: number; height: number; narrow: boolean };
type OpenMode = "normal" | "maximized";

export type DesktopWindow = {
	readonly app: AppId;
	readonly mode: OpenMode | "minimized";
	readonly normalBounds: Rectangle;
	readonly restoreMode: OpenMode;
};

export type Windows = readonly DesktopWindow[];

export type WindowAction =
	| { type: "launch" | "focus" | "close" | "minimize" | "restore" | "maximize"; app: AppId }
	| { type: "move"; app: AppId; x: number; y: number }
	| { type: "resize"; app: AppId; width: number; height: number }
	| { type: "reflow" };

const sizes = {
	github: [820, 540, 430, 280],
	finder: [730, 480, 400, 270],
	terminal: [610, 375, 285, 210],
	editor: [830, 520, 410, 290],
	research: [850, 580, 440, 310],
	resume: [690, 540, 345, 280],
	music: [510, 355, 310, 260],
	contacts: [465, 345, 290, 230],
	settings: [540, 460, 315, 285],
	monitor: [580, 430, 350, 270],
} as const satisfies Record<AppId, readonly [number, number, number, number]>;

function clamp(value: number, lower: number, upper: number) {
	return Math.max(lower, Math.min(upper, Number.isFinite(value) ? value : lower));
}

export function clampBounds(app: AppId, bounds: Rectangle, area: WorkArea): Rectangle {
	const [, , minWidth, minHeight] = sizes[app];
	const width = clamp(bounds.width, Math.min(area.width, minWidth), area.width);
	const height = clamp(bounds.height, Math.min(area.height, minHeight), area.height);
	return {
		x: clamp(bounds.x, 0, area.width - width),
		y: clamp(bounds.y, 0, area.height - height),
		width, height,
	};
}

function defaultBounds(app: AppId, area: WorkArea, windowCount: number): Rectangle {
	const [preferredWidth, preferredHeight] = sizes[app];
	const width = Math.min(preferredWidth, Math.round(area.width * .92));
	const height = Math.min(preferredHeight, Math.round(area.height * .87));
	const offset = windowCount % 4 * 18;
	return clampBounds(app, {
		x: Math.round((area.width - width) / 2) + offset,
		y: Math.round((area.height - height) * .43) + offset,
		width, height,
	}, area);
}

export function activeWindow(windows: Windows): DesktopWindow | undefined {
	return windows.findLast(window => window.mode !== "minimized");
}

export function presentedBounds(window: DesktopWindow, area: WorkArea): Rectangle {
	if (area.narrow || window.mode === "maximized") {
		return { x: 0, y: 0, width: area.width, height: area.height };
	}
	return clampBounds(window.app, window.normalBounds, area);
}

export function initialWindows(area: WorkArea): Windows {
	return updateWindows([], { type: "launch", app: "terminal" }, area);
}

export function updateWindows(windows: Windows, action: WindowAction, area: WorkArea): Windows {
	if (action.type === "reflow") {
		return area.narrow ? windows : windows.map(window => ({
			...window, normalBounds: clampBounds(window.app, window.normalBounds, area),
		}));
	}

	const existing = windows.find(window => window.app === action.app);
	if (!existing) {
		if (action.type !== "launch") return windows;
		const app = action.app;
		return [...windows, {
			app, mode: "normal", restoreMode: "normal", normalBounds: defaultBounds(app, area, windows.length),
		}];
	}

	const others = () => windows.filter(window => window !== existing);
	const replace = (updated: DesktopWindow) => windows.map(window => window === existing ? updated : window);
	switch (action.type) {
		case "close":
			return others();
		case "minimize":
			return existing.mode === "minimized" ? windows : replace({
				...existing, mode: "minimized", restoreMode: existing.mode,
			});
		case "restore":
		case "launch":
		case "focus":
			return [...others(), {
				...existing, mode: existing.mode === "minimized" ? existing.restoreMode : existing.mode,
			}];
		case "maximize": {
			const mode = existing.mode === "maximized" ? "normal" : "maximized";
			return [...others(), { ...existing, mode, restoreMode: mode }];
		}
		case "move":
		case "resize": {
			if (area.narrow || existing.mode !== "normal") return windows;
			const normalBounds = action.type === "move"
				? { ...existing.normalBounds, x: action.x, y: action.y }
				: {
					...existing.normalBounds,
					width: Math.min(action.width, area.width - existing.normalBounds.x),
					height: Math.min(action.height, area.height - existing.normalBounds.y),
				};
			return replace({ ...existing, normalBounds: clampBounds(existing.app, normalBounds, area) });
		}
	}
}
