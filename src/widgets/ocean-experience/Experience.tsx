"use client";
import dynamic from "next/dynamic";
import { useState, useEffect, useRef, useCallback } from "react";
import { contacts, email } from "../../shared/contacts";
import { chapters, isBridge, routeDepth, sceneIndex } from "./model/route";
import { Mix } from "./audio/Mix";
import { prepareAudio } from "./audio/assets";
import { assetPath } from "../../shared/asset";
import { ascentPhase, SURFACE_CROSSING, type AscentOrigin } from "./model/ascent";
import { expeditionCue, expeditionStart, expeditionTime, expeditionTrackHeight } from "./model/expedition";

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
	const onBootStage = useCallback((value: "materials" | "turn" | "ready") => setBoot(value), []);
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
	const expeditionAvailable = live && !bridge;
	const expedition = expeditionAvailable && position > expeditionStart && !ascending
		? expeditionTime(position)
		: null;
	useEffect(() => {
		const media = matchMedia("(prefers-reduced-motion: reduce)");
		const apply = () => {
			setLive(!media.matches);
			setBoot(media.matches ? "light" : "loading");
			if (!media.matches) void prepareAudio().catch(() => {});
		};
		let anchorFrame = 0;
		const syncAnchor = (initial: boolean) => {
			cancelAnimationFrame(flight.current);
			cancelAnimationFrame(anchorFrame);
			ascent.current = null;
			setAscending(false);
			setProfile(null);
			first.current?.closest("main")?.removeAttribute("data-emerging");
			const anchor = location.hash;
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
					if (align) section?.scrollIntoView();
					if (anchor === "#hatch") section?.focus({ preventScroll: true });
				});
			});
		};
		const hash = () => syncAnchor(false);
		let chapterHeight = first.current?.offsetHeight || innerHeight;
		let progress = window.scrollY / chapterHeight;
		const scroll = () => {
			const height = first.current?.offsetHeight || innerHeight;
			if (height !== chapterHeight) {
				chapterHeight = height;
				window.scrollTo({top: progress * height, behavior: "instant"});
			}
			progress = Math.max(0, window.scrollY / height);
			nativeProgress.current = progress;
			// В новой главе камера берёт точный скролл из ссылки, а HUD обновляется реже.
			setPosition(progress > expeditionStart ? Math.round(progress * 24) / 24 : progress);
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
		if (ascent.current !== null) return;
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
		if (!profile) return;
		const timer = window.setTimeout(() => setProfile(null), 3000);
		return () => clearTimeout(timer);
	}, [profile]);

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
		<main className={"dive scene-" + scene} data-boot={boot} data-locked={preparing || ascending} data-ascending={ascending}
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
				{live && <Ocean position={position} nativeProgress={nativeProgress} bridge={bridge} onFailure={failure}
					onBootStage={onBootStage} onExpeditionDepth={setExpeditionDepth} introVideo={introVideo} ascent={ascent} ascentOrigin={ascentOrigin} />}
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
			<div className="scrim" />
			<header>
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
					inert={preparing || ascending}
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
					{id === "rift" && (
						<div className="exit">
							<a className="action" href="#hatch">К кораблю</a>
							<button className="action" onClick={() => dialog.current?.showModal()}>Контакты</button>
							<button className="action" onClick={surface}>Всплыть</button>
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
			{expeditionAvailable && <div aria-hidden="true" style={{ height: `${expeditionTrackHeight}svh` }} />}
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
		</main>
	);
}
