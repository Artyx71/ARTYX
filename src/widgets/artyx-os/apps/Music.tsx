"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Locale } from "../../../shared/portfolio";
import type { Mix } from "../../ocean-experience/audio/Mix";
import { musicTracks, type MusicSnapshot } from "../../ocean-experience/audio/expedition";
import "./music.css";

type Props = {
	locale: Locale;
	getMix: () => Mix;
	service?: Mix;
	preferences: { music: number; muted: boolean };
	onMusicPreferences?: (patch: { music?: number; muted?: boolean }) => void;
};
const initial: MusicSnapshot = { track: 4, playing: false, position: 0, duration: 96, enabled: false, volume: 1, muted: false, desktop: true };
const idleSubscribe = () => () => {};
const time = (value: number) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;

export function Music({ locale, getMix, service, preferences, onMusicPreferences }: Props) {
	const [mix, setMix] = useState<Mix | undefined>(service);
	const [error, setError] = useState("");
	const prepared = useMemo(() => ({ ...initial, volume: preferences.music, muted: preferences.muted }),
		[preferences.music, preferences.muted]);
	const readPrepared = useCallback(() => prepared, [prepared]);
	const snapshot = useSyncExternalStore(mix?.subscribeMusic ?? idleSubscribe, mix?.getMusicSnapshot ?? readPrepared, readPrepared);
	const track = musicTracks[snapshot.track];
	useEffect(() => { if (service) setMix(service); }, [service]);
	const text = locale === "ru" ? {
		play: "Слушать", pause: "Пауза", previous: "Предыдущий трек", next: "Следующий трек", position: "Позиция", volume: "Громкость музыки", mute: "Приглушить", unmute: "Включить звук", fail: "Браузер не разрешил воспроизведение. Повторите действие.",
	} : { play: "Play", pause: "Pause", previous: "Previous track", next: "Next track", position: "Position", volume: "Music volume", mute: "Mute", unmute: "Unmute", fail: "Playback was denied by the browser. Try again." };
	async function action(callback: (service: Mix) => void) {
		try {
			const service = getMix();
			setMix(service);
			await service.toggle(true);
			callback(service);
			setError("");
		} catch { setError(text.fail); }
	}
	return <div className="artyx-music">
		<h2>{track.title}</h2>
		<p>{track.author}</p>
		<p>{track.licenseUrl ? <a href={track.licenseUrl}>{track.license}</a> : track.license}{track.source && <> · <a href={track.source}>{locale === "ru" ? "Источник" : "Source"}</a></>}</p>
		<div className="artyx-music-transport">
			<button type="button" aria-label={text.previous} onClick={() => { void action(service => service.selectMusic(snapshot.track - 1)); }}>←</button>
			<button type="button" onClick={() => { void action(service => service.playMusic(!snapshot.playing)); }}>{snapshot.playing ? text.pause : text.play}</button>
			<button type="button" aria-label={text.next} onClick={() => { void action(service => service.selectMusic(snapshot.track + 1)); }}>→</button>
		</div>
		<input aria-label={text.position} type="range" min={0} max={snapshot.duration || 1} step={.1} value={snapshot.position} disabled={!mix || !snapshot.duration}
			onChange={event => mix?.seekMusic(Number(event.target.value))} />
		<p className="artyx-music-time">{time(snapshot.position)} / {time(snapshot.duration)}</p>
		<label>{text.volume}<input type="range" min={0} max={1} step={.01} value={snapshot.volume} onChange={event => {
			const music = Number(event.target.value);
			mix?.setMusicVolume(music);
			onMusicPreferences?.({ music });
		}} /></label>
		<button type="button" onClick={() => {
			const muted = !snapshot.muted;
			mix?.setMusicMuted(muted);
			onMusicPreferences?.({ muted });
		}}>{snapshot.muted ? text.unmute : text.mute}</button>
		<ul>{musicTracks.map((item, index) => <li key={item.id}><button type="button" aria-pressed={snapshot.track === index} onClick={() => { void action(service => service.selectMusic(index)); }}>{item.title}</button></li>)}</ul>
		{error && <p role="alert">{error}</p>}
	</div>;
}
