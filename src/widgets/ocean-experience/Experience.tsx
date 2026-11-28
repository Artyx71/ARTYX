"use client";
import dynamic from "next/dynamic";
import { useState, useEffect, useRef, useCallback } from "react";
import { contacts, email } from "../../shared/contacts";
import { chapters, isBridge, routeDepth, sceneIndex } from "./model/route";
import { Mix } from "./audio/Mix";
const Ocean = dynamic(() => import("./Ocean"), { ssr: false });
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
	const [sound, setSound] = useState(false),
		[busy, setBusy] = useState(false),
		[audioError, setAudioError] = useState("");
	const dialog = useRef<HTMLDialogElement>(null),
		mix = useRef<Mix | null>(null),
		first = useRef<HTMLElement>(null);
	const nativeProgress = useRef(0);
	const failure = useCallback(() => setLive(false), []);
	const route = chapters(bridge);
	const index = Math.min(route.length - 1, Math.round(position)),
		scene = sceneIndex(index, bridge);
	useEffect(() => {
		const media = matchMedia("(prefers-reduced-motion: reduce)");
		const apply = () => setLive(!media.matches);
		const hash = () => {
			setBridge(isBridge(location.hash));
			requestAnimationFrame(() =>
				requestAnimationFrame(() => {
					const el = document.getElementById(location.hash.slice(1));
					if (el) el.scrollIntoView();
					if (location.hash === "#hatch")
						document.getElementById("hatch")?.focus({ preventScroll: true });
				}),
			);
		};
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
			setPosition(progress);
		};
		apply();
		hash();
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
			mix.current?.dispose();
			mix.current = null;
		};
	}, []);
	useEffect(() => mix.current?.update(position, bridge), [position, bridge]);
	function takeBranch(event: React.MouseEvent<HTMLAnchorElement>, id: "exterior" | "corridor") {
		if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		History.prototype.replaceState.call(history, history.state, "", "#hatch");
		History.prototype.pushState.call(history, history.state, "", "#" + id);
		setBridge(id === "corridor");
		requestAnimationFrame(() => requestAnimationFrame(() => {
			const section = document.getElementById(id);
			section?.focus({ preventScroll: true });
			section?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
		}));
	}
	async function toggle() {
		setBusy(true);
		try {
			mix.current ??= new Mix(position, bridge);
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
		<main className={"dive scene-" + scene} data-chapter={"S" + scene}>
			<div
				className="stage"
				style={
					{
						"--poster": "url(/posters/s" + scene + ".webp)",
						"--uhd": "url(/posters/uhd/s" + scene + ".webp)",
						"--portrait": "url(/posters/portrait/s" + scene + ".webp)",
					} as React.CSSProperties
				}
			>
				{live && <Ocean position={position} nativeProgress={nativeProgress} bridge={bridge} onFailure={failure} />}
			</div>
			<div className="scrim" />
			<header>
				<a className="monogram" href="#surface" aria-label="ARTYX · поверхность">
					A<span>/</span>
				</a>
				<nav>
					<a href="/work">Работы</a>
					<button onClick={() => dialog.current?.showModal()}>Контакты</button>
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
					tabIndex={i >= 6 ? -1 : undefined}
					ref={i === 0 ? first : undefined}
					aria-label={titles[sceneIndex(i, bridge)]}
				>
					{i === 0 && (
						<div className="hero">
							<h1>ARTYX</h1>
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
							{id === "terminal" && (
								<a className="action" href="#exterior" onClick={() => {
									if (location.hash !== "#terminal") {
										// Запоминаем место для Back в истории якорей перед штатным переходом браузера.
										History.prototype.replaceState.call(history, history.state, "", "#terminal");
									}
								}}>Вид снаружи ↗</a>
							)}
						</div>
					)}
				</section>
			))}
			<footer aria-label="Глубиномер">
				<span className="depth">
					<i /> {String(routeDepth(position, bridge)).padStart(3, "0")} м
				</span>
				<span>{titles[scene]}</span>
			</footer>
			<dialog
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
