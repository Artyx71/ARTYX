"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Locale } from "../../../shared/portfolio";
import type { RendererMetrics } from "../model/renderer-metrics";
import type { VirtualFileSystem } from "../model/vfs";
import { activeWindow, type Windows } from "../model/windows";
import { appTitles } from "../ui/layout";
import "./system-apps.css";

type Props = { locale: Locale; windows: Windows; metrics: RendererMetrics; fs: VirtualFileSystem; active: boolean };
const labels = {
	ru: {
		renderer: "Рендерер", running: "Работает", preparing: "Подготовка", paused: "Приостановлен", unavailable: "WebGL недоступен",
		last: "Последний замер", fps: "Кадров/с", mean: "Среднее время кадра", p95: "95-й процентиль", calls: "Вызовы отрисовки",
		triangles: "Треугольники", geometries: "Геометрии в памяти рендерера", textures: "Текстуры в памяти рендерера",
		quality: "Качество", balanced: "Сбалансированное", high: "Высокое", heap: "Куча JavaScript", processes: "Приложения",
		foreground: "Активно", background: "Фон", minimized: "Свёрнуто", empty: "Открытых приложений пока нет.",
		documents: "Локальные документы", documentSize: "Содержимое документов", byteUnit: "байт",
	},
	en: {
		renderer: "Renderer", running: "Running", preparing: "Preparing", paused: "Paused", unavailable: "WebGL unavailable",
		last: "Last sample", fps: "Frames/s", mean: "Mean frame time", p95: "95th percentile", calls: "Draw calls",
		triangles: "Triangles", geometries: "Renderer geometries", textures: "Renderer textures", quality: "Quality",
		balanced: "Balanced", high: "High", heap: "JavaScript heap", processes: "Applications", foreground: "Active",
		background: "Background", minimized: "Minimized", empty: "There are no open applications.",
		documents: "Local documents", documentSize: "Document contents", byteUnit: "bytes",
	},
} as const;

function readHeap() {
	const memory = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory;
	return typeof memory?.usedJSHeapSize === "number" && memory.usedJSHeapSize > 0 ? memory.usedJSHeapSize : null;
}

const noSubscription = () => () => {};

export function SystemMonitor({ locale, windows, metrics, fs, active }: Props) {
	const copy = labels[locale];
	const { status, sample } = useSyncExternalStore(active ? metrics.subscribe : noSubscription, metrics.getSnapshot, metrics.getInitialSnapshot);
	const heap = useMemo(() => active ? readHeap() : null, [active, sample]);
	const foreground = activeWindow(windows);
	const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const documents = fs.serialize().filter(entry => entry.kind === "text");
	const encoder = new TextEncoder();
	const bytes = documents.reduce((total, entry) => total + encoder.encode(entry.content).length, 0);
	return <div className="artyx-system-app">
		<h2>{copy.renderer}</h2>
		<p role="status">{copy[status]}</p>
		{sample && <>
			<p>{copy.last} <time dateTime={new Date(sample.time).toISOString()}>
				{new Date(sample.time).toLocaleTimeString(locale)}
			</time></p>
			<dl className="artyx-monitor-grid">
				<dt>{copy.fps}</dt><dd>{number.format(1000 / sample.frameMs)}</dd>
				<dt>{copy.mean}</dt><dd>{number.format(sample.frameMs)} ms</dd>
				<dt>{copy.p95}</dt><dd>{number.format(sample.p95Ms)} ms</dd>
				<dt>{copy.calls}</dt><dd>{number.format(sample.calls)}</dd>
				<dt>{copy.triangles}</dt><dd>{number.format(sample.triangles)}</dd>
				<dt>{copy.geometries}</dt><dd>{number.format(sample.geometries)}</dd>
				<dt>{copy.textures}</dt><dd>{number.format(sample.textures)}</dd>
				<dt>{copy.quality}</dt><dd>{copy[sample.quality]} · DPR {number.format(sample.dpr)}</dd>
			</dl>
		</>}
		{heap !== null && <dl className="artyx-monitor-grid"><dt>{copy.heap}</dt><dd>{number.format(heap / 1048576)} MiB</dd></dl>}
		<dl className="artyx-monitor-grid">
			<dt>{copy.documents}</dt><dd>{number.format(documents.length)}</dd>
			<dt>{copy.documentSize}</dt><dd>{number.format(bytes)} {copy.byteUnit}</dd>
		</dl>
		<h2>{copy.processes}</h2>
		{windows.length ? <ul className="artyx-monitor-apps">{windows.map(window => <li key={window.app}>
			<span>{appTitles[window.app][locale]}</span><span>{window.mode === "minimized" ? copy.minimized :
				foreground?.app === window.app ? copy.foreground : copy.background}</span>
		</li>)}</ul> : <p>{copy.empty}</p>}
	</div>;
}
