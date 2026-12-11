"use client";

import type { RefObject } from "react";
import type { Mix } from "../../ocean-experience/audio/Mix";
import { assetPath } from "../../../shared/asset";
import { Editor } from "../apps/Editor";
import { Finder } from "../apps/Finder";
import { GitHub } from "../apps/GitHub";
import { Music } from "../apps/Music";
import { ContactsApp, ResumeApp } from "../apps/PortfolioApps";
import { ResearchLab } from "../apps/ResearchLab";
import { Settings } from "../apps/Settings";
import { SystemMonitor } from "../apps/SystemMonitor";
import { Terminal } from "../apps/Terminal";
import { archiveImages, type ArchiveAssets } from "../data/archive";
import snapshot from "../data/github.json";
import { sourceForPath } from "../data/seed";
import type { AppId } from "../model/app-ids";
import type { RendererMetrics } from "../model/renderer-metrics";
import type { DesktopPreferences } from "../model/workspace";
import { DesktopHost, type DesktopAppContext } from "./DesktopHost";
import "./expedition-desktop.css";

type Props = {
	mode: "world" | "desktop" | "returning";
	projection: RefObject<HTMLDivElement | null>;
	assets: DesktopAssets;
	reducedMotion: boolean;
	metrics: RendererMetrics;
	getMix: () => Mix;
	service?: Mix;
	onReturn: () => void;
	onPreferences: (preferences: DesktopPreferences) => void;
};

export type DesktopAssets = ArchiveAssets & { avatar?: string; notices?: string };

export async function prepareDesktop(): Promise<DesktopAssets> {
	async function objectUrl(path: string, type?: string) {
		const response = await fetch(assetPath(path));
		if (!response.ok) return undefined;
		const blob = await response.blob();
		return URL.createObjectURL(type ? blob.slice(0, blob.size, type) : blob);
	}
	// Все URL остаются на одном уровне для общей очистки при закрытии сцены.
	const assets: DesktopAssets = {};
	await Promise.allSettled([
		objectUrl(snapshot.profile.avatar).then(url => { assets.avatar = url; }),
		objectUrl("/third-party-notices.txt", "text/plain;charset=utf-8").then(url => { assets.notices = url; }),
		...archiveImages.map(async image => { assets[image.name] = await objectUrl(image.url); }),
	]);
	return assets;
}

export function ExpeditionDesktop({ mode, projection, assets, reducedMotion, metrics, getMix, service, onReturn, onPreferences }: Props) {
	function renderApp(app: AppId, context: DesktopAppContext) {
		const { fs, active, visible, preferences, windows, storage, path, onOpen, onClose, onPreferencesChange, onResetWorkspace } = context;
		const { locale } = preferences;
		switch (app) {
			case "github": return <GitHub key={context.requestVersion} locale={locale} path={path} avatar={assets.avatar} onOpen={onOpen} />;
			case "finder": return <Finder requestVersion={context.requestVersion} fs={fs} locale={locale} path={path} active={active} visible={visible} onOpen={onOpen} />;
			case "terminal": return <Terminal fs={fs} locale={locale} onOpen={onOpen} onClose={onClose} />;
			case "editor": return <Editor requestVersion={context.requestVersion} images={assets} fs={fs} locale={locale} path={path} active={active} visible={visible} onOpen={onOpen} sourceUrl={sourceForPath} />;
			case "research": return <ResearchLab locale={locale} active={active} reducedMotion={reducedMotion || preferences.motion === "reduced"}
				onSource={source => onOpen("editor", source)} />;
			case "resume": return <ResumeApp locale={locale} />;
			case "music": return <Music locale={locale} getMix={getMix} service={service} preferences={preferences.audio} onMusicPreferences={patch => {
				onPreferencesChange({ ...preferences, audio: { ...preferences.audio, ...patch } });
			}} />;
			case "contacts": return <ContactsApp locale={locale} />;
			case "settings": return <Settings preferences={preferences} storage={storage} notices={assets.notices}
				onChange={onPreferencesChange} onReset={onResetWorkspace} />;
			case "monitor": return <SystemMonitor locale={locale} windows={windows} metrics={metrics} fs={fs} active={active} />;
		}
	}
	return <div className="artyx-expedition-desktop" data-mode={mode} data-reduced-motion={reducedMotion} aria-hidden={mode !== "desktop"}
		onClickCapture={event => {
			if (mode === "desktop" && event.target instanceof Element && event.target.closest("button")) service?.click();
		}}>
		<div className="artyx-desktop-projection" ref={projection}>
			<DesktopHost interactionEnabled={mode === "desktop"} onReturnToSurface={onReturn} onSessionPreferences={onPreferences} renderApp={renderApp} />
		</div>
	</div>;
}
