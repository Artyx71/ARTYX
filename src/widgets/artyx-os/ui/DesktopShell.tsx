"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { assetPath } from "../../../shared/asset";
import { activeWindow, presentedBounds, type DesktopWindow, type Rectangle, type WindowAction, type Windows, type WorkArea } from "../model/windows";
import { appIds, type AppId } from "../model/app-ids";
import type { DesktopPreferences } from "../model/workspace";
import { appTitles, shellLayout } from "./layout";
import "./desktop-shell.css";

type AppLifecycle = { active: boolean; visible: boolean };

export type DesktopShellProps = {
	windows: Windows;
	preferences: DesktopPreferences;
	interactionEnabled?: boolean;
	onWindowAction: (action: WindowAction) => void;
	onWorkAreaChange: (area: WorkArea) => void;
	onPreferencesChange: (preferences: DesktopPreferences) => void;
	onReturnToSurface: () => void;
	renderApp: (appId: AppId, lifecycle: AppLifecycle) => ReactNode;
};

const formatter = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const narrowQuery = "(max-width: 700px), (max-height: 520px)";

function useLocalClock() {
	const [time, setTime] = useState(() => formatter.format(new Date()));
	useEffect(() => {
		const update = () => setTime(formatter.format(new Date()));
		update();
		const timer = window.setInterval(update, 15_000);
		return () => window.clearInterval(timer);
	}, []);
	return time;
}

function useReducedMotion(preference: DesktopPreferences["motion"]) {
	const [systemReduced, setSystemReduced] = useState(false);
	useEffect(() => {
		const query = window.matchMedia("(prefers-reduced-motion: reduce)");
		const update = () => setSystemReduced(query.matches);
		update();
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, []);
	return preference === "reduced" || (preference === "system" && systemReduced);
}

function DockIcon({ app, active, running, locale, onClick }: {
	app: AppId; active: boolean; running: boolean; locale: "ru" | "en"; onClick: () => void;
}) {
	const title = appTitles[app][locale];
	return <button className={`artyx-dock-item${active ? " is-active" : ""}`} type="button" onClick={onClick}
		aria-label={title} aria-current={active ? "page" : undefined} title={title}>
		<span className={`artyx-app-glyph glyph-${app}`} aria-hidden="true"><AppIcon app={app} /></span>
		<span className="artyx-dock-label">{title}</span>
		<span className={`artyx-dock-mark${running ? " is-running" : ""}`} aria-hidden="true" />
	</button>;
}

function AppIcon({ app }: { app: AppId }) {
	const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
	const pathByApp: Record<AppId, ReactNode> = {
		github: <><circle cx="12" cy="12" r="8" /><path d="m8 14 3-3 2 2 3-4" /><path d="M8 17h8" /></>,
		finder: <><path d="M4 7.5h6l1.5 2H20v8.8H4z" /><path d="M4.5 10h15" /></>,
		terminal: <><path d="m6 8 4 4-4 4" /><path d="M12 16h6" /></>,
		editor: <><path d="M7 4.5h7l4 4v11H7z" /><path d="M14 4.5v4h4M10 12h5m-5 3h5" /></>,
		research: <><path d="M4 16c3-10 5 5 8-3s4-7 8-2" /><circle cx="5" cy="16" r="1" /><circle cx="19" cy="11" r="1" /></>,
		resume: <><path d="M6 4.5h12v15H6z" /><circle cx="12" cy="9" r="2" /><path d="M9 15h6m-5-3h4" /></>,
		music: <><path d="M14 5v10.5a3 3 0 1 1-2-2.83V7l7-1.5v8a3 3 0 1 1-2-2.83V4z" /></>,
		contacts: <><circle cx="12" cy="8" r="3" /><path d="M6.5 19c.5-3 2.2-4.5 5.5-4.5s5 1.5 5.5 4.5" /></>,
		settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2m0 13v2M3.5 12h2m13 0h2M6 6l1.5 1.5m9 9L18 18m0-12-1.5 1.5m-9 9L6 18" /></>,
		monitor: <><rect x="4" y="5" width="16" height="13" rx="2" /><path d="M9 21h6m-3-3v3m-4-9 2 2 4-5 3 3" /></>,
	};
	return <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true" {...common}>{pathByApp[app]}</svg>;
}

function WindowFrame({ desktopWindow, bounds, focused, visible, area, locale, enabled, onAction, children }: {
	desktopWindow: DesktopWindow; bounds: Rectangle; focused: boolean; visible: boolean; area: WorkArea;
	locale: "ru" | "en"; enabled: boolean; onAction: (action: WindowAction) => void; children: ReactNode;
}) {
	const { app, mode } = desktopWindow;
	const dragRef = useRef<{ pointerId: number; x: number; y: number; originX: number; originY: number } | null>(null);
	const resizeRef = useRef<{ pointerId: number; x: number; y: number; width: number; height: number } | null>(null);
	const title = appTitles[app][locale];
	const style = { "--window-x": `${bounds.x}px`, "--window-y": `${bounds.y}px`, "--window-width": `${bounds.width}px`, "--window-height": `${bounds.height}px`, zIndex: focused ? 2 : 1 } as CSSProperties;
	const capture = (event: PointerEvent<HTMLElement>) => {
		if (event.button !== 0 || !enabled || area.narrow || mode !== "normal") return;
		if (event.currentTarget.tagName === "HEADER" && event.target !== event.currentTarget) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		if (event.currentTarget.dataset.resize === "true") {
			resizeRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, width: bounds.width, height: bounds.height };
		} else {
			dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, originX: bounds.x, originY: bounds.y };
		}
	};
	const move = (event: PointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		if (drag?.pointerId === event.pointerId) onAction({ type: "move", app, x: drag.originX + event.clientX - drag.x, y: drag.originY + event.clientY - drag.y });
		const resize = resizeRef.current;
		if (resize?.pointerId === event.pointerId) onAction({ type: "resize", app, width: resize.width + event.clientX - resize.x, height: resize.height + event.clientY - resize.y });
	};
	const end = (event: PointerEvent<HTMLElement>) => {
		if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
		if (resizeRef.current?.pointerId === event.pointerId) resizeRef.current = null;
	};
	return <section className={`artyx-window${focused ? " is-focused" : ""}${visible ? "" : " is-minimized"}${mode === "maximized" ? " is-maximized" : ""}`}
		data-app={app}
		style={style} aria-label={title} aria-hidden={!visible} hidden={!visible} onPointerDown={() => onAction({ type: "focus", app })}>
		<header className="artyx-window-titlebar" role="toolbar" aria-label={locale === "ru" ? `Заголовок окна ${title}` : `${title} title bar`} tabIndex={enabled ? 0 : -1}
			onFocus={() => onAction({ type: "focus", app })}
		onKeyDown={event => {
			if (event.target !== event.currentTarget) return;
			const delta = event.shiftKey ? 24 : 16;
			if (event.key === "ArrowLeft") onAction({ type: "move", app, x: bounds.x - delta, y: bounds.y });
			if (event.key === "ArrowRight") onAction({ type: "move", app, x: bounds.x + delta, y: bounds.y });
			if (event.key === "ArrowUp") onAction({ type: "move", app, x: bounds.x, y: bounds.y - delta });
			if (event.key === "ArrowDown") onAction({ type: "move", app, x: bounds.x, y: bounds.y + delta });
		}}
			onPointerDown={capture} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
			<div className="artyx-window-actions" aria-label={locale === "ru" ? "Управление окном" : "Window controls"}>
				<button className="control-close" type="button" aria-label={locale === "ru" ? `Закрыть: ${title}` : `Close ${title}`} onPointerDown={event => event.stopPropagation()} onClick={() => onAction({ type: "close", app })} />
				<button className="control-minimize" type="button" aria-label={locale === "ru" ? `Свернуть: ${title}` : `Minimize ${title}`} onPointerDown={event => event.stopPropagation()} onClick={() => onAction({ type: "minimize", app })} />
				<button className="control-maximize" type="button" aria-label={locale === "ru" ? `Изменить размер: ${title}` : `Toggle size: ${title}`} onPointerDown={event => event.stopPropagation()} onClick={() => onAction({ type: "maximize", app })} />
			</div>
			<span className="artyx-window-title">{title}</span>
		</header>
		<div className="artyx-window-content">{children}</div>
		{!area.narrow && mode === "normal" && <div className="artyx-window-resize" data-resize="true" role="separator" aria-label={locale === "ru" ? `Изменить размер окна: ${title}` : `Resize ${title}`}
			tabIndex={enabled ? 0 : -1} onKeyDown={event => {
				if (event.key === "ArrowRight") onAction({ type: "resize", app, width: bounds.width + 16, height: bounds.height });
				if (event.key === "ArrowDown") onAction({ type: "resize", app, width: bounds.width, height: bounds.height + 16 });
				if (event.key === "ArrowLeft") onAction({ type: "resize", app, width: bounds.width - 16, height: bounds.height });
				if (event.key === "ArrowUp") onAction({ type: "resize", app, width: bounds.width, height: bounds.height - 16 });
			}} onPointerDown={capture} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />}
	</section>;
}

export function DesktopShell({ windows, preferences, interactionEnabled = true, onWindowAction, onWorkAreaChange, onPreferencesChange, onReturnToSurface, renderApp }: DesktopShellProps) {
	const shellRef = useRef<HTMLDivElement>(null);
	const workRef = useRef<HTMLDivElement>(null);
	const [area, setArea] = useState<WorkArea>({ width: shellLayout.screen.width, height: shellLayout.screen.height - shellLayout.menu.height - shellLayout.dock.height, narrow: false });
	const [openMenu, setOpenMenu] = useState<"system" | "app" | null>(null);
	const time = useLocalClock();
	const reducedMotion = useReducedMotion(preferences.motion);
	const topWindow = activeWindow(windows);
	const foregroundApp = topWindow?.app;
	const locale = preferences.locale;
	useEffect(() => {
		const shell = shellRef.current;
		if (!interactionEnabled || !shell) return;
		const foreground = foregroundApp ? shell.querySelector(`[data-app="${foregroundApp}"]`) : null;
		const title = foreground?.querySelector<HTMLElement>(".artyx-window-titlebar");
		const preferred = foreground?.querySelector<HTMLElement>("[data-window-focus]");
		const target = preferred ?? title ?? shell.querySelector<HTMLElement>(".artyx-brand");
		let retries = 3;
		let frame = requestAnimationFrame(transfer);
		function transfer() {
			if (foreground?.contains(document.activeElement)) return;
			// Браузер снимает ограничения inert после обновления дерева взаимодействия.
			target?.focus({ preventScroll: true });
			if (target === document.activeElement) return;
			if (retries-- > 0) frame = requestAnimationFrame(transfer);
			else title?.focus({ preventScroll: true });
		}
		return () => cancelAnimationFrame(frame);
	}, [foregroundApp, interactionEnabled]);
	const refreshArea = useCallback(() => {
		const node = workRef.current;
		if (!node) return;
		const narrow = window.matchMedia(narrowQuery).matches;
		const next = { width: Math.max(1, node.clientWidth), height: Math.max(1, node.clientHeight), narrow };
		setArea(next);
		onWorkAreaChange(next);
	}, [onWorkAreaChange]);
	useEffect(() => {
		const node = workRef.current;
		if (!node) return;
		const observer = new ResizeObserver(refreshArea);
		observer.observe(node);
		const query = window.matchMedia(narrowQuery);
		query.addEventListener("change", refreshArea);
		refreshArea();
		return () => { observer.disconnect(); query.removeEventListener("change", refreshArea); };
	}, [refreshArea]);
	useEffect(() => {
		if (!interactionEnabled) setOpenMenu(null);
	}, [interactionEnabled]);
	const launch = (app: AppId) => { if (interactionEnabled) { onWindowAction({ type: "launch", app }); setOpenMenu(null); } };
	const workAreaStyle = useMemo(() => ({
		"--menu-height": `${shellLayout.menu.height}px`,
		"--dock-height": `${shellLayout.dock.height}px`,
		"--window-titlebar": `${shellLayout.window.titlebar}px`,
		"--window-radius": `${shellLayout.window.radius}px`,
		"--dock-icon": `${shellLayout.dock.icon}px`,
		"--dock-gap": `${shellLayout.dock.gap}px`,
		"--dock-padding-x": `${shellLayout.dock.paddingX}px`,
		"--dock-padding-y": `${shellLayout.dock.paddingY}px`,
		"--artyx-ink": shellLayout.colors.ink,
		"--artyx-glass": shellLayout.colors.glass,
		"--artyx-glass-strong": shellLayout.colors.glassStrong,
		"--artyx-line": shellLayout.colors.line,
		"--artyx-text": shellLayout.colors.text,
		"--artyx-muted": shellLayout.colors.muted,
		"--artyx-accent": shellLayout.colors.accent,
	}) as CSSProperties, []);
	const activeTitle = topWindow ? appTitles[topWindow.app][locale] : (locale === "ru" ? "Рабочий стол" : "Desktop");
	const shellClass = `artyx-desktop${reducedMotion ? " reduce-motion" : ""}${preferences.appearance === "contrast" ? " high-contrast" : ""}`;
	return <div ref={shellRef} className={shellClass} style={workAreaStyle} aria-label={locale === "ru" ? "Рабочий стол ARTYX" : "ARTYX desktop"} onKeyDown={event => {
		if (event.key === "Escape" && openMenu) { event.preventDefault(); setOpenMenu(null); }
	}}>
		<div className="artyx-desktop-wallpaper" aria-hidden="true" />
		<div className="artyx-desktop-interaction" inert={!interactionEnabled}>
			<header className="artyx-menu-bar">
				<button className="artyx-brand" type="button" aria-expanded={openMenu === "system"} aria-haspopup="menu" onClick={() => setOpenMenu(openMenu === "system" ? null : "system")}>
					<img alt="" src={assetPath("/textures/weight-of-silence/mark.svg")} width={13} height={13} />ARTYX
				</button>
				<button className="artyx-menu-active" type="button" aria-expanded={openMenu === "app"} aria-haspopup="menu" onClick={() => setOpenMenu(openMenu === "app" ? null : "app")}>{activeTitle}</button>
				<div className="artyx-menu-spacer" />
				<button className="artyx-menu-return" type="button" onClick={onReturnToSurface}>{locale === "ru" ? "На поверхность" : "Return to Surface"}</button>
				<time className="artyx-clock" dateTime={new Date().toISOString()} suppressHydrationWarning>{time}</time>
			</header>
			{openMenu && <div className="artyx-menu-popover" role="menu" aria-label={openMenu === "system" ? "ARTYX" : activeTitle}>
				{openMenu === "system" ? <>
					<button role="menuitem" type="button" onClick={() => { onPreferencesChange({ ...preferences, appearance: preferences.appearance === "abyss" ? "contrast" : "abyss" }); setOpenMenu(null); }}>{locale === "ru" ? "Переключить контраст" : "Toggle contrast"}</button>
					<button role="menuitem" type="button" onClick={() => { onPreferencesChange({ ...preferences, motion: preferences.motion === "reduced" ? "system" : "reduced" }); setOpenMenu(null); }}>{locale === "ru" ? "Уменьшить движение" : "Reduce motion"}</button>
					<button role="menuitem" type="button" onClick={() => { setOpenMenu(null); onReturnToSurface(); }}>{locale === "ru" ? "На поверхность" : "Return to Surface"}</button>
				</> : topWindow ? <>
					<button role="menuitem" type="button" onClick={() => { onWindowAction({ type: "minimize", app: topWindow.app }); setOpenMenu(null); }}>{locale === "ru" ? "Свернуть окно" : "Minimize window"}</button>
					<button role="menuitem" type="button" onClick={() => { onWindowAction({ type: "close", app: topWindow.app }); setOpenMenu(null); }}>{locale === "ru" ? "Закрыть окно" : "Close window"}</button>
				</> : <button role="menuitem" type="button" onClick={() => { launch("terminal"); }}>{locale === "ru" ? "Открыть терминал" : "Open Terminal"}</button>}
			</div>}
			<div className="artyx-work-area" ref={workRef} onPointerDown={event => { if (event.target === event.currentTarget && openMenu) setOpenMenu(null); }}>
				{windows.map(desktopWindow => {
					const visible = desktopWindow.mode !== "minimized";
					const bounds = presentedBounds(desktopWindow, area);
					return <WindowFrame key={desktopWindow.app} desktopWindow={desktopWindow} bounds={bounds} focused={topWindow?.app === desktopWindow.app} visible={visible} area={area} locale={locale} enabled={interactionEnabled} onAction={onWindowAction}>
						{renderApp(desktopWindow.app, { active: topWindow?.app === desktopWindow.app, visible })}
					</WindowFrame>;
				})}
			</div>
			<nav className="artyx-dock" aria-label={locale === "ru" ? "Приложения" : "Applications"}>
				{appIds.map(app => <DockIcon key={app} app={app} locale={locale} active={topWindow?.app === app} running={windows.some(window => window.app === app)} onClick={() => launch(app)} />)}
			</nav>
		</div>
	</div>;
}
