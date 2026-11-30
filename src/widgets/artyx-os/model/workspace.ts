import type { Locale } from "../../../shared/portfolio";
import { appIds, type AppId } from "./app-ids";
import type { VirtualFileSystem, VfsEntry } from "./vfs";
import type { DesktopWindow, Rectangle, Windows } from "./windows";

export type DesktopPreferences = {
	readonly locale: Locale;
	readonly appearance: "abyss" | "contrast";
	readonly motion: "system" | "reduced";
	readonly graphics: "auto" | "high" | "balanced";
	readonly audio: {
		readonly master: number;
		readonly music: number;
		readonly effects: number;
		readonly muted: boolean;
	};
};

export const initialPreferences: DesktopPreferences = {
	locale: "ru",
	appearance: "abyss",
	motion: "system",
	graphics: "auto",
	audio: { master: 1, music: 1, effects: 1, muted: false },
};

export const workspaceKey = "artyx.os.workspace";
const version = 1;
const maximumSnapshotLength = 400_000;

type Workspace = {
	readonly preferences: DesktopPreferences;
	readonly windows: Windows;
};

type StoredWorkspace = Workspace & { readonly version: typeof version; readonly documents: VfsEntry[] };
type StorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type LoadResult = { status: "empty" | "invalid" | "unavailable" } | { status: "restored"; workspace: Workspace };

function record(value: unknown): Record<string, unknown> | null {
	return value !== null && typeof value === "object" && !Array.isArray(value)
		? value as Record<string, unknown> : null;
}

function level(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function parsePreferences(value: unknown): DesktopPreferences | null {
	const entry = record(value);
	if (!entry) return null;
	const { locale, appearance, motion, graphics } = entry;
	const audio = record(entry.audio);
	if ((locale !== "ru" && locale !== "en") || (appearance !== "abyss" && appearance !== "contrast") ||
		(motion !== "system" && motion !== "reduced") || (graphics !== "auto" && graphics !== "high" && graphics !== "balanced") ||
		!audio || !level(audio.master) || !level(audio.music) || !level(audio.effects) || typeof audio.muted !== "boolean") {
		return null;
	}
	return {
		locale, appearance, motion, graphics,
		audio: { master: audio.master, music: audio.music, effects: audio.effects, muted: audio.muted },
	};
}

function dimension(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 32768;
}

function parseBounds(value: unknown): Rectangle | null {
	const entry = record(value);
	if (!entry || !dimension(entry.x) || !dimension(entry.y) ||
		!dimension(entry.width) || entry.width === 0 || !dimension(entry.height) || entry.height === 0) return null;
	return { x: entry.x, y: entry.y, width: entry.width, height: entry.height };
}

function parseWindows(value: unknown): Windows | null {
	if (!Array.isArray(value) || value.length > appIds.length) return null;
	const windows: DesktopWindow[] = [];
	const seen = new Set<AppId>();
	for (const item of value as unknown[]) {
		const entry = record(item);
		if (!entry) return null;
		const { app, mode, restoreMode } = entry;
		const id = appIds.find(known => known === app);
		const normalBounds = parseBounds(entry.normalBounds);
		if (!id || seen.has(id) || !normalBounds ||
			(mode !== "normal" && mode !== "maximized" && mode !== "minimized") ||
			(restoreMode !== "normal" && restoreMode !== "maximized")) return null;
		seen.add(id);
		windows.push({ app: id, mode, restoreMode, normalBounds });
	}
	return windows;
}

export function loadWorkspace(storage: StorageAccess | undefined, files: VirtualFileSystem): LoadResult {
	if (!storage) return { status: "unavailable" };
	let text: string | null;
	try {
		text = storage.getItem(workspaceKey);
	} catch {
		return { status: "unavailable" };
	}
	if (text === null) return { status: "empty" };
	if (text.length > maximumSnapshotLength) return { status: "invalid" };
	try {
		const value = record(JSON.parse(text));
		if (value?.version !== version) return { status: "invalid" };
		const preferences = parsePreferences(value.preferences);
		const windows = parseWindows(value.windows);
		if (!preferences || !windows) return { status: "invalid" };
		files.restore(value.documents);
		return { status: "restored", workspace: { preferences, windows } };
	} catch {
		return { status: "invalid" };
	}
}

export function saveWorkspace(storage: StorageAccess | undefined, workspace: Workspace, files: VirtualFileSystem): boolean {
	if (!storage) return false;
	const snapshot: StoredWorkspace = { version, ...workspace, documents: files.serialize() };
	try {
		const text = JSON.stringify(snapshot);
		if (text.length > maximumSnapshotLength) return false;
		storage.setItem(workspaceKey, text);
		return true;
	} catch {
		return false;
	}
}

export function clearWorkspace(storage: StorageAccess | undefined): boolean {
	if (!storage) return false;
	try {
		storage.removeItem(workspaceKey);
		return true;
	} catch {
		return false;
	}
}
