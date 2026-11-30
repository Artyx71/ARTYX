"use client";

import { useRef } from "react";
import { assetPath } from "../../../shared/asset";
import type { DesktopPreferences } from "../model/workspace";
import "./system-apps.css";

type Props = {
	preferences: DesktopPreferences;
	storage: "available" | "unavailable" | "invalid";
	notices?: string;
	onChange: (value: DesktopPreferences) => void;
	onReset: () => void;
};

const labels = {
	ru: {
		audio: "Звук", master: "Общая громкость", music: "Музыка", effects: "Эффекты", mute: "Без звука",
		display: "Отображение", language: "Язык рабочего стола", theme: "Контраст", abyss: "Бездна", contrast: "Высокий",
		motion: "Движение", system: "Как в системе", reduced: "Уменьшенное", quality: "Качество следующего погружения",
		auto: "Автоматически", high: "Высокое", balanced: "Сбалансированное", workspace: "Рабочая среда", reset: "Сбросить рабочую среду",
		confirm: "Удалить локальные документы и сбросить окна и настройки?", cancel: "Отмена", credits: "Авторы и лицензии",
		unavailable: "Браузер не сохраняет рабочую среду. Изменения действуют в текущем сеансе.",
		invalid: "Сохранённая копия повреждена. Загружены исходные настройки.",
	},
	en: {
		audio: "Audio", master: "Master volume", music: "Music", effects: "Effects", mute: "Mute",
		display: "Display", language: "Desktop language", theme: "Contrast", abyss: "Abyss", contrast: "High",
		motion: "Motion", system: "Match system", reduced: "Reduced", quality: "Graphics quality on the next dive",
		auto: "Automatic", high: "High", balanced: "Balanced", workspace: "Workspace", reset: "Reset workspace",
		confirm: "Delete local documents and reset window layout and preferences?", cancel: "Cancel", credits: "Credits and licenses",
		unavailable: "The browser cannot save this workspace. Changes apply for the current session.",
		invalid: "The saved workspace is invalid. The defaults have been loaded.",
	},
} as const;

export function Settings({ preferences, storage, notices, onChange, onReset }: Props) {
	const confirm = useRef<HTMLDialogElement>(null);
	const copy = labels[preferences.locale];
	const setAudio = (patch: Partial<DesktopPreferences["audio"]>) =>
		onChange({ ...preferences, audio: { ...preferences.audio, ...patch } });
	return <div className="artyx-system-app">
		<fieldset>
			<legend>{copy.audio}</legend>
			{(["master", "music", "effects"] as const).map(key => {
				const percent = Math.round(preferences.audio[key] * 100);
				return <label key={key} className="artyx-system-row">
					<span>{copy[key]} <output>{percent}%</output></span>
					<input type="range" min={0} max={100} value={percent}
						onChange={event => setAudio({ [key]: event.currentTarget.valueAsNumber / 100 })} />
				</label>;
			})}
			<label className="artyx-system-row">{copy.mute}<input type="checkbox" checked={preferences.audio.muted}
				onChange={event => setAudio({ muted: event.currentTarget.checked })} /></label>
		</fieldset>
		<fieldset>
			<legend>{copy.display}</legend>
			<label className="artyx-system-row">{copy.language}
				<select value={preferences.locale} onChange={event => onChange({ ...preferences, locale: event.currentTarget.value === "en" ? "en" : "ru" })}>
					<option value="ru">Русский</option><option value="en">English</option>
				</select>
			</label>
			<label className="artyx-system-row">{copy.theme}
				<select value={preferences.appearance} onChange={event => onChange({ ...preferences, appearance: event.currentTarget.value === "contrast" ? "contrast" : "abyss" })}>
					<option value="abyss">{copy.abyss}</option><option value="contrast">{copy.contrast}</option>
				</select>
			</label>
			<label className="artyx-system-row">{copy.motion}
				<select value={preferences.motion} onChange={event => onChange({ ...preferences, motion: event.currentTarget.value === "reduced" ? "reduced" : "system" })}>
					<option value="system">{copy.system}</option><option value="reduced">{copy.reduced}</option>
				</select>
			</label>
			<label className="artyx-system-row">{copy.quality}
				<select value={preferences.graphics} onChange={event => {
					const { value } = event.currentTarget;
					onChange({ ...preferences, graphics: value === "balanced" || value === "high" ? value : "auto" });
				}}>
					<option value="auto">{copy.auto}</option><option value="high">{copy.high}</option><option value="balanced">{copy.balanced}</option>
				</select>
			</label>
		</fieldset>
		<fieldset>
			<legend>{copy.workspace}</legend>
			{storage !== "available" && <p role="status">{copy[storage]}</p>}
			<div className="artyx-system-row">
				<button type="button" onClick={() => confirm.current?.showModal()}>{copy.reset}</button>
				<a href={notices ?? assetPath("/third-party-notices.txt")} target="_blank" rel="noopener noreferrer">{copy.credits}</a>
			</div>
		</fieldset>
		<dialog ref={confirm} className="artyx-system-confirm" aria-labelledby="artyx-workspace-reset-question">
			<p id="artyx-workspace-reset-question">{copy.confirm}</p>
			<form method="dialog" className="artyx-system-row">
				<button type="submit" autoFocus>{copy.cancel}</button>
				<button type="button" onClick={() => { confirm.current?.close(); onReset(); }}>{copy.reset}</button>
			</form>
		</dialog>
	</div>;
}
