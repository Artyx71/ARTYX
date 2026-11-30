"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortfolioFileSystem } from "../data/seed";
import type { AppId } from "../model/app-ids";
import type { VirtualFileSystem } from "../model/vfs";
import { clearWorkspace, initialPreferences, loadWorkspace, saveWorkspace, type DesktopPreferences } from "../model/workspace";
import { initialWindows, updateWindows, type WindowAction, type Windows, type WorkArea } from "../model/windows";
import { DesktopShell } from "./DesktopShell";
import { shellLayout } from "./layout";

type StorageState = "available" | "unavailable" | "invalid";

export type DesktopAppContext = {
	fs: VirtualFileSystem;
	active: boolean;
	visible: boolean;
	path?: string;
	requestVersion?: number;
	preferences: DesktopPreferences;
	windows: Windows;
	storage: StorageState;
	onOpen: (app: AppId, path?: string) => void;
	onClose: () => void;
	onPreferencesChange: (preferences: DesktopPreferences) => void;
	onResetWorkspace: () => void;
};

type Props = {
	interactionEnabled: boolean;
	onReturnToSurface: () => void;
	onSessionPreferences?: (preferences: DesktopPreferences) => void;
	renderApp: (app: AppId, context: DesktopAppContext) => ReactNode;
};

function getStorage(): Storage | undefined {
	try {
		return window.localStorage;
	} catch {
		return undefined;
	}
}

export function DesktopHost({ interactionEnabled, onReturnToSurface, onSessionPreferences, renderApp }: Props) {
	const [fs] = useState(createPortfolioFileSystem);
	const area = useRef<WorkArea>({
		width: shellLayout.screen.width,
		height: shellLayout.screen.height - shellLayout.menu.height - shellLayout.dock.height,
		narrow: false,
	});
	const [windows, setWindows] = useState<Windows>(() => initialWindows(area.current));
	const [preferences, setPreferences] = useState(initialPreferences);
	const [storage, setStorage] = useState<StorageState>("available");
	const [loaded, setLoaded] = useState(false);
	const [paths, setPaths] = useState<Partial<Record<AppId, { path: string; version: number }>>>({});
	const version = useSyncExternalStore(fs.subscribe, fs.getVersion, fs.getVersion);

	useEffect(() => {
		const result = loadWorkspace(getStorage(), fs);
		if (result.status === "restored") {
			setWindows(updateWindows(result.workspace.windows, { type: "reflow" }, area.current));
			setPreferences(result.workspace.preferences);
		} else if (result.status !== "empty") {
			setStorage(result.status);
		}
		setLoaded(true);
	}, [fs]);

	useEffect(() => {
		if (!loaded) return;
		onSessionPreferences?.(preferences);
	}, [loaded, onSessionPreferences, preferences]);

	useEffect(() => {
		if (!loaded || !interactionEnabled) return;
		const timer = window.setTimeout(() => {
			setStorage(saveWorkspace(getStorage(), { preferences, windows }, fs) ? "available" : "unavailable");
		}, 180);
		return () => window.clearTimeout(timer);
	}, [fs, interactionEnabled, loaded, preferences, version, windows]);

	const act = useCallback((action: WindowAction) => {
		setWindows(previous => updateWindows(previous, action, area.current));
	}, []);

	const resize = useCallback((next: WorkArea) => {
		const current = area.current;
		if (current.width === next.width && current.height === next.height && current.narrow === next.narrow) return;
		area.current = next;
		act({ type: "reflow" });
	}, [act]);

	const open = useCallback((app: AppId, path?: string) => {
		if (path) setPaths(current => ({ ...current, [app]: { path, version: (current[app]?.version ?? 0) + 1 } }));
		act({ type: "launch", app });
	}, [act]);

	const reset = () => {
		clearWorkspace(getStorage());
		fs.reset();
		setPaths({});
		setWindows(initialWindows(area.current));
		setPreferences(initialPreferences);
	};

	if (!loaded) return null;
	return <DesktopShell windows={windows} preferences={preferences} interactionEnabled={interactionEnabled}
		onWindowAction={act} onWorkAreaChange={resize} onPreferencesChange={setPreferences}
		onReturnToSurface={() => {
			saveWorkspace(getStorage(), { preferences, windows }, fs);
			onReturnToSurface();
		}}
		renderApp={(app, lifecycle) => renderApp(app, {
			fs, path: paths[app]?.path, requestVersion: paths[app]?.version, preferences, windows, storage,
			active: lifecycle.active && interactionEnabled, visible: lifecycle.visible && interactionEnabled,
			onOpen: open, onClose: () => act({ type: "close", app }),
			onPreferencesChange: setPreferences, onResetWorkspace: reset,
		})}
	/>;
}
