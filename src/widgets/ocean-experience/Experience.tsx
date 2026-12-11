"use client";
import dynamic from "next/dynamic";
import { useState, useEffect, useRef, useCallback } from "react";
import { contacts, email } from "../../shared/contacts";
import { chapters, isBridge, routeDepth, sceneIndex } from "./model/route";
import { beaconTime, beaconTurn, lastDeskPosition, returnDuration, surfaceCut, veilOpacity } from "./model/epilogue";
import { Mix } from "./audio/Mix";
import { prepareAudio } from "./audio/assets";
import { assetPath } from "../../shared/asset";
import { ascentPhase, SURFACE_CROSSING, type AscentOrigin } from "./model/ascent";
import { expeditionCue, expeditionDuration, expeditionStart, expeditionTime, expeditionTrackHeight, expeditionViewportRate } from "./model/expedition";
import { createRendererMetrics } from "../artyx-os/model/renderer-metrics";
import { initialPreferences, type DesktopPreferences } from "../artyx-os/model/workspace";
import type { DesktopAssets } from "../artyx-os/ui/ExpeditionDesktop";

type DesktopMode = "world" | "desktop" | "returning";
type DesktopView = typeof import("../artyx-os/ui/ExpeditionDesktop")["ExpeditionDesktop"];
const expeditionEnd = expeditionStart + expeditionDuration * expeditionViewportRate;
const expeditionStops = [
	[.2, "Спуск"], [29, "Монолиты"], [51.5, "Страж"], [77, "Лицо Стража"],
	[102, "Бездна"], [145, "Проводник"], [172, "Невозможная поверхность"], [202, "Тихий берег"], [218, "Растворение"],
] as const;

type BootStage = "loading" | "materials" | "turn" | "ready" | "failed" | "light";
function MissingOcean({onFailure}: {onFailure: () => void}) {
	useEffect(onFailure, [onFailure]);
	return null;
}
const Ocean = dynamic(() => import("./Ocean").catch(() => ({default: MissingOcean})), { ssr: false });
const titles = [
	"Поверхность",
	"Ватерлиния",
	"Кит",
	"Стая",
	"Глубина",
	"Судно",
	"Люк",
	"Коридор",
	"Рубка",
	"Корма",
	"Склон",
	"Край разлома",
];
function Links() {
	const [message, setMessage] = useState("");
	return (
		<>
			<ul className="links">
				{contacts.map(([text, url]) => (
					<li key={url}>
						<a href={url}>{text}</a>
					</li>
				))}
			</ul>
			<button
				className="copy"
				onClick={async () => {
					try {
						await navigator.clipboard.writeText(email);
						setMessage("Адрес скопирован");
					} catch {
						setMessage(email);
					}
				}}
			>
				{message || "Скопировать почту"}
			</button>
			<span className="sr" role="status">
				{message}
			</span>
		</>
	);
}
export default function Experience() {
	const [position, setPosition] = useState(0),
		[bridge, setBridge] = useState(true),
		[live, setLive] = useState(false);
	const [boot, setBoot] = useState<BootStage>("loading");
	const [ascending, setAscending] = useState(false);
	const [expeditionDepth, setExpeditionDepth] = useState<string | null>("115 м");
	const [profile, setProfile] = useState<{ deepest: number; points: string } | null>(null);
	const [rendererMetrics] = useState(createRendererMetrics);
	const [desktopMode, setDesktopMode] = useState<DesktopMode>("world");
	const [desktop, setDesktopView] = useState<{ View: DesktopView; assets: DesktopAssets }>();
	const Desktop = desktop?.View;
	const [desktopUnavailable, setDesktopUnavailable] = useState(false);
	const [worldReady, setWorldReady] = useState(false);
	const [reducedMotion, setReducedMotion] = useState(false);
	const [hidden, setHidden] = useState(false);
	const [graphics, setGraphics] = useState<DesktopPreferences["graphics"]>("auto");
	const [desktopMotion, setDesktopMotion] = useState<DesktopPreferences["motion"]>("system");
	const preferences = useRef(initialPreferences);
	const diveConfigured = useRef(false);
	const desktopModeRef = useRef<DesktopMode>("world");
	const desktopPlane = useRef<HTMLDivElement>(null);
	const epilogue = useRef<number | null>(null);
	const restoreTitle = useRef(false);
	const veil = useRef<HTMLDivElement>(null);
	const entryAnchor = useRef<string | null>(null);
	const ascent = useRef<number | null>(null);
	const ascentOrigin = useRef<AscentOrigin>("terminal");
	const flight = useRef(0);
	const depthLog = useRef<number[]>([0]);
	const flightDepth = useRef<HTMLSpanElement>(null);
	const introVideo = useRef<HTMLVideoElement>(null);
	const [sound, setSound] = useState(false),
		[busy, setBusy] = useState(false),
		[audioError, setAudioError] = useState("");
	const dialog = useRef<HTMLDialogElement>(null),
		mix = useRef<Mix | null>(null),
		first = useRef<HTMLElement>(null);
	const nativeProgress = useRef(0);
	const failure = useCallback(() => {
		setLive(false);
		setBoot("failed");
	}, []);
	const preparing = boot === "loading" || boot === "materials" || boot === "turn";
	const onBootStage = useCallback((value: "materials" | "turn" | "ready") => {
		if (value === "ready") setWorldReady(true);
		else setBoot(value);
	}, []);
	useEffect(() => {
		let alive = true;
		let release = () => {};
		void import("../artyx-os/ui/ExpeditionDesktop").then(async module => {
			const assets = await module.prepareDesktop();
			release = () => { for (const url of Object.values(assets)) if (url) URL.revokeObjectURL(url); };
			if (alive) setDesktopView({ View: module.ExpeditionDesktop, assets });
			else release();
		}).catch(() => { if (alive) setDesktopUnavailable(true); });
		return () => { alive = false; release(); };
	}, []);
	useEffect(() => {
		if (worldReady && (Desktop || desktopUnavailable) && preparing) setBoot("ready");
	}, [Desktop, desktopUnavailable, preparing, worldReady]);
	useEffect(() => {
		const visibility = () => setHidden(document.hidden);
		visibility();
		document.addEventListener("visibilitychange", visibility);
		return () => document.removeEventListener("visibilitychange", visibility);
	}, []);
	useEffect(() => {
		if (boot === "light" || boot === "failed") rendererMetrics.setStatus("unavailable");
		else if (desktopMode === "desktop" || hidden) rendererMetrics.setStatus("paused");
		else rendererMetrics.setStatus(preparing ? "preparing" : "running");
	}, [boot, desktopMode, hidden, preparing, rendererMetrics]);
	useEffect(() => {
		const film = introVideo.current;
		if (!preparing || !film) return;
		if (!film.paused && film.readyState >= 2) film.dataset.playing = "true";
		const orientation = matchMedia("(orientation: portrait)");
		const updateFilm = () => {
			delete film.dataset.playing;
			film.load();
		};
		orientation.addEventListener("change", updateFilm);
		return () => orientation.removeEventListener("change", updateFilm);
	}, [preparing]);
	const route = chapters(bridge);
	const index = Math.min(route.length - 1, Math.round(position)),
		scene = sceneIndex(index, bridge);
	const expeditionAvailable = (live || reducedMotion && boot === "light") && !bridge;
	const expedition = expeditionAvailable && position > expeditionStart && !ascending
		? expeditionTime(position)
		: null;
	const desktopLocked = desktopMode !== "world";
	useEffect(() => {
		const media = matchMedia("(prefers-reduced-motion: reduce)");
		const apply = () => {
			setReducedMotion(media.matches);
			setLive(!media.matches);
			setWorldReady(false);
			setBoot(media.matches ? "light" : "loading");
			void prepareAudio().catch(() => {});
		};
		let anchorFrame = 0;
		const syncAnchor = (initial: boolean) => {
			if (desktopModeRef.current !== "world") return;
			cancelAnimationFrame(flight.current);
			cancelAnimationFrame(anchorFrame);
			ascent.current = null;
			setAscending(false);
			setProfile(null);
			first.current?.closest("main")?.removeAttribute("data-emerging");
			const anchor = location.hash;
			if (initial) entryAnchor.current = anchor;
			setBridge(isBridge(anchor));
			if (!anchor) return;
			const id = anchor.slice(1);
			// Для уже смонтированного якоря браузер сам прокручивает страницу.
			const align = initial || !document.getElementById(id);
			if (!align && anchor !== "#hatch") return;
			anchorFrame = requestAnimationFrame(() => {
				anchorFrame = requestAnimationFrame(() => {
					if (location.hash !== anchor) return;
					const section = document.getElementById(id);
					if (align) section?.scrollIntoView({ behavior: "instant" });
					if (anchor === "#hatch") section?.focus({ preventScroll: true });
				});
			});
		};
		const hash = () => syncAnchor(false);
		let chapterHeight = first.current?.offsetHeight || innerHeight;
		const scroll = () => {
			if (desktopModeRef.current !== "world") return;
			const height = first.current?.offsetHeight || innerHeight;
			if (height !== chapterHeight) {
				chapterHeight = height;
				window.scrollTo({top: nativeProgress.current * height, behavior: "instant"});
			}
			const progress = Math.max(0, window.scrollY / height);
			nativeProgress.current = progress;
			// В новой главе камера берёт точный скролл из ссылки, а HUD обновляется реже.
			setPosition(progress >= expeditionEnd - .0015 ? expeditionEnd : progress > expeditionStart + 1 / 24 ? Math.round(progress * 24) / 24 : progress);
		};
		apply();
		syncAnchor(true);
		scroll();
		window.addEventListener("hashchange", hash);
		media.addEventListener("change", apply);
		window.addEventListener("resize", scroll);
		window.addEventListener("scroll", scroll, { passive: true });
		return () => {
			media.removeEventListener("change", apply);
			window.removeEventListener("resize", scroll);
			window.removeEventListener("scroll", scroll);
			window.removeEventListener("hashchange", hash);
			cancelAnimationFrame(anchorFrame);
			cancelAnimationFrame(flight.current);
			mix.current?.dispose();
			mix.current = null;
		};
	}, []);
	useEffect(() => {
		if (preparing || !entryAnchor.current) return;
		const anchor = entryAnchor.current;
		const align = requestAnimationFrame(() => {
			entryAnchor.current = null;
			if (desktopModeRef.current !== "world" || location.hash !== anchor) return;
			const chapter = document.getElementById(anchor.slice(1));
			chapter?.scrollIntoView({ behavior: "instant" });
			if (anchor === "#hatch") chapter?.focus({ preventScroll: true });
		});
		return () => cancelAnimationFrame(align);
	}, [preparing]);
	useEffect(() => {
		if (ascent.current !== null || desktopModeRef.current !== "world") return;
		const depth = routeDepth(position, bridge);
		if (depth === 0) depthLog.current = [0];
		else if (Math.abs(depthLog.current[depthLog.current.length - 1] - depth) >= 2) {
			if (depthLog.current.length >= 256) {
				const log = depthLog.current;
				const deepest = Math.max(...log);
				depthLog.current = log.filter((value, index) => index % 2 === 0 || value === deepest && log.indexOf(value) === index);
			}
			depthLog.current.push(depth);
		}
		mix.current?.update(preparing ? 0 : position, bridge);
	}, [position, bridge, preparing]);
	useEffect(() => {
		if (desktopMode !== "world" || preparing || !Desktop || !expeditionAvailable || position < expeditionEnd) return;
		const commit = requestAnimationFrame(() => {
			if (desktopModeRef.current !== "world" || nativeProgress.current < expeditionEnd - .0015) return;
			desktopModeRef.current = "desktop";
			setDesktopMode("desktop");
			mix.current?.setDesktop(true);
		});
		return () => cancelAnimationFrame(commit);
	}, [Desktop, desktopMode, expeditionAvailable, position, preparing]);
	useEffect(() => {
		if (desktopMode !== "world" || preparing) return;
		if (position < .12) diveConfigured.current = false;
		if (position >= .2 && !diveConfigured.current) {
			diveConfigured.current = true;
			setGraphics(preferences.current.graphics);
		}
	}, [desktopMode, position, preparing]);
	useEffect(() => {
		if (!profile) return;
		const timer = window.setTimeout(() => setProfile(null), 3000);
		return () => clearTimeout(timer);
	}, [profile]);

	const onPreferences = useCallback((next: DesktopPreferences) => {
		preferences.current = next;
		setDesktopMotion(next.motion);
		mix.current?.setDesktopAudio(next.audio);
	}, []);
	const getDesktopMix = useCallback(() => {
		if (!mix.current) {
			const audio = new Mix(expeditionEnd, false);
			audio.setDesktopAudio(preferences.current.audio);
			audio.setDesktop(true);
			mix.current = audio;
		}
		return mix.current;
	}, []);

	function returnFromDesktop() {
		if (desktopModeRef.current !== "desktop") return;
		desktopModeRef.current = "returning";
		setDesktopMode("returning");
		ascent.current = null;
		const cinematic = live && !reducedMotion && preferences.current.motion !== "reduced";
		epilogue.current = cinematic ? 0 : null;
		if (cinematic) {
			nativeProgress.current = lastDeskPosition;
			setPosition(lastDeskPosition);
			mix.current?.fadeDeparture();
		}
		history.replaceState(history.state, "", "#surface");
		scrollTo({ top: 0, behavior: "instant" });
	}

	useEffect(() => {
		if (desktopMode !== "returning") return;
		const cinematic = epilogue.current !== null && live && !reducedMotion && desktopMotion !== "reduced";
		const start = performance.now();
		let frame = 0, atSea = false, signalled = false, finished = false;
		function revealSea() {
			if (atSea) return;
			atSea = true;
			nativeProgress.current = 0;
			depthLog.current = [0];
			setPosition(0);
			setBridge(true);
			setExpeditionDepth("115 м");
			if (mix.current) {
				setSound(mix.current.getMusicSnapshot().enabled);
				mix.current.update(0, true);
				mix.current.setDesktop(false);
				mix.current.restoreSurface();
			}
		}
		function finish() {
			if (finished) return;
			finished = true;
			cancelAnimationFrame(frame);
			revealSea();
			mix.current?.trackBeacon(1);
			epilogue.current = null;
			veil.current?.style.removeProperty("--eclipse");
			restoreTitle.current = true;
			desktopModeRef.current = "world";
			setDesktopMode("world");
		}
		function step(now: number) {
			const seconds = (now - start) / 1000;
			if (seconds >= (cinematic ? returnDuration : .2)) return finish();
			if (cinematic) {
				epilogue.current = seconds;
				veil.current?.style.setProperty("--eclipse", String(veilOpacity(seconds)));
				if (seconds >= surfaceCut) {
					revealSea();
					mix.current?.trackBeacon(beaconTurn(seconds));
				}
				if (!signalled && seconds >= beaconTime) {
					signalled = true;
					mix.current?.beacon();
				}
			}
			frame = requestAnimationFrame(step);
		}
		function key(event: KeyboardEvent) {
			if (["Escape", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Tab"].includes(event.key)) finish();
		}
		if (!cinematic) revealSea();
		frame = requestAnimationFrame(step);
		window.addEventListener("wheel", finish, { passive: true });
		window.addEventListener("touchmove", finish, { passive: true });
		window.addEventListener("keydown", key);
		document.addEventListener("visibilitychange", finish);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("wheel", finish);
			window.removeEventListener("touchmove", finish);
			window.removeEventListener("keydown", key);
			document.removeEventListener("visibilitychange", finish);
		};
	}, [desktopMode, desktopMotion, live, reducedMotion]);

	// Сначала React снимает inert с поверхности. До этого браузер отклоняет focus().
	useEffect(() => {
		if (desktopMode !== "world" || !restoreTitle.current) return;
		restoreTitle.current = false;
		first.current?.querySelector("h1")?.focus({ preventScroll: true });
	}, [desktopMode]);

	function goToExpedition(second: number) {
		const height = first.current?.offsetHeight || innerHeight;
		scrollTo({ top: Math.ceil((expeditionStart + second * expeditionViewportRate) * height), behavior: "instant" });
		requestAnimationFrame(() => document.getElementById("expedition-navigation")?.focus({ preventScroll: true }));
	}

	function surface() {
		if (ascent.current !== null) return;
		const origin: AscentOrigin = bridge ? "terminal" : "rift";
		ascentOrigin.current = origin;
		const samples = [...depthLog.current, routeDepth(position, bridge)];
		const reached = Math.max(...samples);
		const points = samples.map((depth, i) => (125*i/(samples.length-1)).toFixed(1) + "," + (3 + 23*depth/reached).toFixed(1)).join(" ") + " 150,3";
		const surfaceSection = first.current;
		const main = surfaceSection?.closest("main");
		const canvas = main?.querySelector("canvas");
		const finish = () => {
			ascent.current = null;
			nativeProgress.current = 0;
			depthLog.current = [0];
			setPosition(0);
			setBridge(true);
			setAscending(false);
			setProfile({deepest: reached, points});
			if (location.hash !== "#" + origin) history.replaceState(history.state, "", "#" + origin);
			history.pushState(history.state, "", "#surface");
			scrollTo({ top: 0, behavior: "instant" });
			mix.current?.update(0, true);
			requestAnimationFrame(() => first.current?.querySelector<HTMLElement>("h1")?.focus({preventScroll:true}));
		};
		const motion = matchMedia("(prefers-reduced-motion: reduce)");
		if (!live || motion.matches) {
			finish();
			return;
		}
		setProfile(null);
		setAscending(true);
		ascent.current = 0;
		let elapsed = 0;
		let previous = performance.now();
		const tick = (now: number) => {
			elapsed += Math.min(90, now - previous);
			previous = now;
			const phase = motion.matches || !canvas?.isConnected ? 1 : ascentPhase(elapsed);
			ascent.current = phase;
			const remaining = Math.max(0, Math.min(1, (SURFACE_CROSSING - phase) / SURFACE_CROSSING));
			const meters = mix.current?.rise(phase, origin);
			const depth = Number(canvas?.dataset.ascentDepth ?? Math.round(meters ?? (reached * remaining)));
			if (flightDepth.current) flightDepth.current.textContent = String(depth).padStart(3, "0") + " м";
			if (main && phase >= SURFACE_CROSSING) main.dataset.emerging = "true";
			if (phase < 1) flight.current = requestAnimationFrame(tick);
			else {
				main?.removeAttribute("data-emerging");
				finish();
			}
		};
		flight.current = requestAnimationFrame(tick);
	}
	function retry() {
		// Повтор открывает эту же главу с новым контекстом WebGL и чистым кэшем загрузчиков.
		history.replaceState(history.state, "", "#" + route[index]);
		location.reload();
	}
	function takeBranch(event: React.MouseEvent<HTMLAnchorElement>, id: "exterior" | "corridor") {
		if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		History.prototype.replaceState.call(history, history.state, "", "#hatch");
		History.prototype.pushState.call(history, history.state, "", "#" + id);
		setBridge(id === "corridor");
		requestAnimationFrame(() => requestAnimationFrame(() => {
			const section = document.getElementById(id);
			section?.focus({ preventScroll: true });
			// После перехода наружу следующий якорь должен сразу получить управление прокруткой.
			const instant = id === "exterior" || matchMedia("(prefers-reduced-motion: reduce)").matches;
			section?.scrollIntoView({ behavior: instant ? "instant" : "smooth" });
		}));
	}
	async function toggle() {
		setBusy(true);
		try {
			mix.current ??= new Mix(preparing ? 0 : position, bridge);
			mix.current.setDesktopAudio(preferences.current.audio);
			await mix.current.toggle(!sound);
			setSound(!sound);
			setAudioError("");
		} catch {
			mix.current?.dispose();
			mix.current = null;
			setSound(false);
			setAudioError("Звук недоступен");
		} finally {
			setBusy(false);
		}
	}
	return (
		<main className={"dive scene-" + scene} data-boot={boot} data-locked={preparing || ascending || desktopLocked} data-ascending={ascending}
			data-desktop={desktopMode} data-epilogue={desktopMode === "returning" && epilogue.current !== null ? "true" : undefined}
			data-chapter={"S" + scene} data-expedition={expedition === null ? undefined : expeditionCue(expedition)}
			style={expedition === null ? undefined : { touchAction: "pan-y pinch-zoom" }}>
			<div
				className="stage"
				style={
					{
						"--poster": 'url("' + assetPath('/posters/s' + scene + '.webp') + '")',
						"--uhd": 'url("' + assetPath('/posters/uhd/s' + scene + '.webp') + '")',
						"--portrait": 'url("' + assetPath('/posters/portrait/s' + scene + '.webp') + '")',
						"--buoy": 'url("' + assetPath('/posters/buoy.webp') + '")',
						"--buoy-portrait": 'url("' + assetPath('/posters/portrait/buoy.webp') + '")',
					} as React.CSSProperties
				}
			>
				{live && <Ocean epilogue={epilogue} position={position} nativeProgress={nativeProgress} bridge={bridge} onFailure={failure}
					onBootStage={onBootStage} onExpeditionDepth={setExpeditionDepth} introVideo={introVideo} ascent={ascent} ascentOrigin={ascentOrigin}
					desktopPlane={desktopPlane} rendererMetrics={rendererMetrics} paused={desktopMode === "desktop" || hidden}
					reducedMotion={desktopMotion === "reduced"} graphics={graphics} />}
				{preparing && <video
					ref={introVideo} className="buoy-film" autoPlay muted loop playsInline preload="auto"
					disablePictureInPicture aria-hidden="true" tabIndex={-1}
					onPlaying={event => { event.currentTarget.dataset.playing = "true"; }}
					onError={event => { delete event.currentTarget.dataset.playing; }}
				>
					<source media="(orientation: portrait) and (prefers-reduced-motion: no-preference)" src={assetPath("/intro/buoy-tall.mp4")} type="video/mp4" />
					<source media="(orientation: landscape) and (prefers-reduced-motion: no-preference)" src={assetPath("/intro/buoy-wide.mp4")} type="video/mp4" />
				</video>}
			</div>
			<div ref={veil} className="scrim" />
			<header inert={desktopLocked}>
				<a className="monogram" href="#surface" aria-label="ARTYX · поверхность">
					A<span>/</span>
				</a>
				<nav>
					<a href={assetPath("/work/")}>Работы</a>
					<button {...{commandfor:"dive-contacts",command:"show-modal"}} onClick={(event) => { event.preventDefault(); dialog.current?.showModal(); }}>Контакты</button>
					<button
						className="sound"
						aria-label={sound ? "Выключить звук" : "Включить звук"}
						aria-pressed={sound}
						disabled={busy}
						onClick={toggle}
					>
						<span aria-hidden="true">{sound ? "▂▄▆▄▂" : "▂▂▂▂▂"}</span> {sound ? "Выключить звук" : "Включить звук"}
					</button>
				</nav>
			</header>
			{preparing && boot !== "turn" && <p className="boot-status" role="status">
				{boot === "materials" ? "Подготавливаем материалы" : "Загружаем сцену"}
			</p>}
			{boot === "failed" && <div className="boot-error">
				<p role="status">Не удалось подготовить сцену</p>
				<button className="action" onClick={retry}>Повторить</button>
				<button className="action" onClick={() => setBoot("light")}>Лёгкий режим</button>
			</div>}
			{ascending && <div className="lens-drops" aria-hidden="true"><i/><i/><i/></div>}
			{profile && position < 0.05 && <div className="return-profile" role="status" aria-label={"Достигнутая глубина " + profile.deepest + " м"}>
				<svg viewBox="0 0 150 30" aria-hidden="true">
					<polyline points={profile.points} />
				</svg>
				<span aria-hidden="true">{profile.deepest} м</span>
			</div>}
			{audioError && (
				<div role="status" className="audio-error">
					{audioError}
				</div>
			)}
			{route.map((id, i) => (
				<section
					className="chapter"
					key={id}
					id={id}
					inert={preparing || ascending || desktopLocked}
					tabIndex={i >= 6 ? -1 : undefined}
					ref={i === 0 ? first : undefined}
					aria-label={titles[sceneIndex(i, bridge)]}
				>
					{i === 0 && (
						<div className="hero">
							<h1 tabIndex={-1}>ARTYX</h1>
							<p>
								Андрей Габараев <span>/</span> Frontend-разработчик
							</p>
							<a className="start" href="#waterline">
								<b aria-hidden="true">↓</b>Начать погружение
							</a>
						</div>
					)}
					{id === "hatch" && (
						<div className="exit">
							<a className="action" href="#corridor" onClick={(event) => takeBranch(event,"corridor")}>Войти</a>
							<a className="action" href="#exterior" onClick={(event) => takeBranch(event,"exterior")}>Продолжить снаружи</a>
						</div>
					)}
					{id === "rift" && expedition === null && (
						<div className="exit">
							<a className="action" href="#hatch">К кораблю</a>
							<button className="action" onClick={() => dialog.current?.showModal()}>Контакты</button>
							<button className="action" onClick={surface}>Всплыть</button>
							{expeditionAvailable && <button className="action" onClick={() => goToExpedition(1)}>Продолжить спуск</button>}
						</div>
					)}
					{id === "terminal" && (
						<div className="crt">
							<Links />
						</div>
					)}
					{(id === "exterior" || id === "terminal" || id === "corridor") && (
						<div className="exit">
							<a className="action" href="#hatch" onClick={() => {
								if (location.hash === "#hatch") {
									const hatch = document.getElementById("hatch");
									hatch?.scrollIntoView();
									hatch?.focus({ preventScroll: true });
								}
							}}>← К люку</a>
							{id === "terminal" && <>
								<a className="action" href="#exterior" onClick={() => {
									if (location.hash !== "#terminal") {
										// Запоминаем место для Back в истории якорей перед штатным переходом браузера.
										History.prototype.replaceState.call(history, history.state, "", "#terminal");
									}
								}}>Вид снаружи ↗</a>
								<button className="action" onClick={surface}>Всплыть</button>
							</>}
						</div>
					)}
				</section>
			))}
			{expeditionAvailable && <div style={{ height: `calc(${expeditionTrackHeight}svh + 2px)` }} />}
			{expeditionAvailable && !preparing && !desktopLocked && position > expeditionStart && <div
				id="expedition-navigation" className={`expedition-navigation${reducedMotion ? " is-light" : ""}`} tabIndex={-1}>
				{(() => {
					const second = expedition ?? 0;
					const next = second < .1 ? expeditionStops[0] : expeditionStops.find(([stop]) => stop > second + .3);
					return <>
						{reducedMotion && <p>{expeditionStops.findLast(([stop]) => stop <= second + .05)?.[1] ?? "Край разлома"}</p>}
						<button type="button" className="action" onClick={() => goToExpedition(next?.[0] ?? expeditionDuration)}>
							{next?.[1] ?? "Рабочий стол"}
						</button>
					</>;
				})()}
			</div>}
			{desktopUnavailable && expedition !== null && expedition >= 210 && <p className="boot-status" role="status">Рабочий стол не загрузился</p>}
			{(expedition === null || expeditionDepth !== null) && <footer aria-label="Глубиномер"
				style={expedition !== null && expedition >= 64 && expedition < 70
					? { opacity: (70 - expedition) / 6 }
					: undefined}>
				<span className="depth">
					<i /> {ascending
						? <span key="flight" ref={flightDepth} />
						: <span key="route">{expedition === null
							? `${String(routeDepth(position, bridge)).padStart(3, "0")} м`
							: expeditionDepth}</span>}
				</span>
				{expedition === null && <span>{ascending ? "Всплытие" : titles[scene]}</span>}
			</footer>}
			<dialog id="dive-contacts"
				ref={dialog}
				aria-labelledby="contacts-title"
				onClick={(e) => {
					if (e.target === dialog.current) dialog.current.close();
				}}
			>
				<article>
					<h2 id="contacts-title">Контакты</h2>
					<button
						className="close"
						aria-label="Закрыть"
						onClick={() => dialog.current?.close()}
					>
						×
					</button>
					<Links />
				</article>
			</dialog>
			{Desktop && <Desktop mode={desktopMode} projection={desktopPlane} assets={desktop.assets} metrics={rendererMetrics}
				reducedMotion={reducedMotion || desktopMotion === "reduced"} getMix={getDesktopMix} service={mix.current ?? undefined}
				onPreferences={onPreferences} onReturn={returnFromDesktop} />}
		</main>
	);
}
