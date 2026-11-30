"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Locale } from "../../../shared/portfolio";
import { drawOptics, drawSwarm, drawWaves } from "../research/draw";
import { directExtinction, initialSeed, initialSwarm, seedSwarm, stepSwarm, swarmArea, transmittance } from "../research/math";
import "./research-lab.css";

type Experiment = "waves" | "optics" | "swarm";
type Props = { locale: Locale; active: boolean; reducedMotion: boolean; onSource: (path: string) => void };
const experiments: Experiment[] = ["waves", "optics", "swarm"];
const sources = { waves: "waves.glsl", optics: "optics.glsl", swarm: "swarm.ts" } as const;
const labels = {
	ru: {
		waves: "Волны", optics: "Оптика", swarm: "Косяк", pause: "Пауза", play: "Продолжить", reset: "Сброс",
		source: "Исходник", seed: "Seed", amplitude: "Амплитуда", speed: "Скорость времени", path: "Длина пути, м",
		profile: "Профиль воды", density: "Множитель экстинкции", count: "Число особей", radius: "Радиус, м",
		separation: "Разделение", alignment: "Выравнивание", cohesion: "Сцепление",
		failed: "Браузер не предоставил двумерный холст.",
	},
	en: {
		waves: "Ocean waves", optics: "Underwater optics", swarm: "Swarm intelligence", pause: "Pause",
		play: "Resume", reset: "Reset", source: "Source", seed: "Seed", amplitude: "Amplitude", speed: "Time scale",
		path: "Path length, m", profile: "Water profile", density: "Extinction multiplier", count: "Fish count",
		radius: "Radius, m", separation: "Separation", alignment: "Alignment", cohesion: "Cohesion",
		failed: "The browser did not provide a 2D canvas.",
	},
} as const;
const equations = {
	waves: "η(x,z,t) = Σ Aᵢ[sin(θᵢ) − βᵢ cos(2θᵢ)]",
	optics: "Tλ(s) = exp(−cλs),   cλ = aλ + bλ",
	swarm: "aᵢ = wₛSᵢ + wₐ(⟨v⟩ − vᵢ) + w꜀(⟨p⟩ − pᵢ) + aₑ",
};
const explanations = {
	ru: {
		waves: "Четыре компоненты действующего swell. θᵢ = kᵢ·(x,z) − ωᵢt + φᵢ. Амплитуда Aᵢ в метрах, волновой вектор kᵢ в рад/м, угловая частота ωᵢ в рад/с, фаза φᵢ в радианах, βᵢ задаёт асимметрию. Сетка охватывает 26 × 26 м, высота в проекции усилена.",
		optics: "Прямое пропускание по RGB. s — длина пути в метрах, cλ — эффективная экстинкция в м⁻¹, aλ и bλ — поглощение и рассеяние. Коэффициенты шейдера иллюстративные. Цвет объекта показывает ослабление на выбранном расстоянии.",
		swarm: "Двумерная демонстрация с начальным распределением ARTYX. Sᵢ отталкивает соседей, средние скорость и позиция выравнивают и сближают косяк. aₑ учитывает границы и курсор. Шаг 1/60 с, пределы 18 м/с² и 4,6 м/с.",
	},
	en: {
		waves: "Four components from the live swell shader. θᵢ = kᵢ·(x,z) − ωᵢt + φᵢ. Aᵢ is amplitude in metres, kᵢ is the wave vector in rad/m, ωᵢ is angular frequency in rad/s, φᵢ is phase in radians, and βᵢ controls asymmetry. The 26 × 26 m grid exaggerates height.",
		optics: "Direct RGB transmittance. s is path length in metres, cλ is effective extinction in m⁻¹, and aλ and bλ are absorption and scattering. Shader coefficients are illustrative. The target shows attenuation at the selected distance.",
		swarm: "A 2D demonstration seeded with the ARTYX school. Sᵢ separates neighbours, mean velocity and position align and group the school. aₑ represents boundaries and the pointer. The fixed step is 1/60 s, with limits of 18 m/s² and 4.6 m/s.",
	},
} as const;
const methods = {
	ru: {
		waves: "Для сравнения сбросьте время после изменения амплитуды, сохранив seed. Расстояние между гребнями не меняется.",
		optics: "Выставьте 0 м, затем увеличивайте длину пути при неизменном профиле. Сравните показания R, G и B. Seed меняет начальное положение светового импульса.",
		swarm: "Сохраните seed и число особей. После сброса меняйте один вес за раз, чтобы сравнить разброс и построение косяка.",
	},
	en: {
		waves: "Reset time after changing amplitude and keep the seed fixed. The spacing between crests stays the same.",
		optics: "Start at 0 m and increase path length while keeping the profile fixed. Compare R, G and B. The seed changes the initial position of the light pulse.",
		swarm: "Keep the seed and fish count fixed. Reset between trials and vary one weight at a time to compare dispersion and formation.",
	},
} as const;

function Slider({ name, value, min, max, step, update }: {
	name: string; value: number; min: number; max: number; step: number; update: (next: number) => void;
}) {
	return <label className="artyx-lab-control">
		<span>{name} <output>{value}</output></span>
		<input type="range" min={min} max={max} step={step} value={value}
			onChange={event => update(event.currentTarget.valueAsNumber)} />
	</label>;
}

export function ResearchLab({ locale, active, reducedMotion, onSource }: Props) {
	const copy = labels[locale];
	const [experiment, select] = useState<Experiment>("waves");
	const [paused, setPaused] = useState(reducedMotion);
	const [seed, setSeed] = useState(initialSeed);
	const [amplitude, setAmplitude] = useState(1);
	const [speed, setSpeed] = useState(1);
	const [distance, setDistance] = useState(35);
	const [profile, setProfile] = useState(1);
	const [density, setDensity] = useState(1);
	const [count, setCount] = useState(64);
	const [swarm, setSwarm] = useState(initialSwarm);
	const [unsupported, setUnsupported] = useState(false);
	const canvas = useRef<HTMLCanvasElement>(null);
	const time = useRef(0);
	const stock = useRef<ReturnType<typeof seedSwarm>>([]);
	const stimulus = useRef<{x: number; y: number} | null>(null);
	const repaint = useRef<(() => void) | null>(null);

	useEffect(() => {
		if (reducedMotion) setPaused(true);
	}, [reducedMotion]);

	useEffect(() => {
		stock.current = seedSwarm(count, seed);
		repaint.current?.();
	}, [count, seed]);

	useEffect(() => {
		const element = canvas.current;
		const context = element?.getContext("2d");
		if (!element || !context) {
			setUnsupported(true);
			return;
		}
		let width = 1, height = 1, frame = 0, last = 0, remainder = 0;
		function paint() {
			if (!context) return;
			const surface = { context, width, height };
			if (experiment === "waves") drawWaves(surface, time.current, amplitude, speed, seed);
			else if (experiment === "optics") drawOptics(surface, time.current, distance, profile, density, seed);
			else drawSwarm(surface, stock.current, stimulus.current);
		}
		function resize() {
			if (!element || !context) return;
			width = Math.max(1, element.clientWidth);
			height = Math.max(1, element.clientHeight);
			const dpr = Math.min(1.75, window.devicePixelRatio || 1);
			element.width = Math.round(width * dpr);
			element.height = Math.round(height * dpr);
			context.setTransform(dpr, 0, 0, dpr, 0, 0);
			paint();
		}
		function animate(now: number) {
			frame = 0;
			const step = 1 / 60;
			remainder = Math.min(.09, remainder + (last ? (now - last) / 1000 : 0));
			last = now;
			while (remainder >= step) {
				time.current += step;
				if (experiment === "swarm") stepSwarm(stock.current, step, swarm, stimulus.current);
				remainder -= step;
			}
			paint();
			if (active && !paused && !document.hidden) frame = requestAnimationFrame(animate);
		}
		const visibility = () => {
			cancelAnimationFrame(frame);
			last = 0;
			remainder = 0;
			if (active && !paused && !document.hidden) frame = requestAnimationFrame(animate);
		};
		repaint.current = paint;
		const observer = new ResizeObserver(resize);
		observer.observe(element);
		resize();
		visibility();
		document.addEventListener("visibilitychange", visibility);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			document.removeEventListener("visibilitychange", visibility);
			repaint.current = null;
		};
	}, [active, amplitude, density, distance, experiment, paused, profile, seed, speed, swarm]);

	function reset() {
		time.current = 0;
		stock.current = seedSwarm(count, seed);
		stimulus.current = null;
		repaint.current?.();
	}

	function moveStimulus(event: PointerEvent<HTMLCanvasElement>) {
		if (experiment !== "swarm" || !active) return;
		const box = event.currentTarget.getBoundingClientRect();
		stimulus.current = {
			x: ((event.clientX - box.left) / box.width - .5) / .455 * swarmArea.width,
			y: ((event.clientY - box.top) / box.height - .5) / .455 * swarmArea.height,
		};
		if (paused) repaint.current?.();
	}

	const samples = transmittance(distance, directExtinction(profile, density));
	return <div className="artyx-lab">
		<nav aria-label={locale === "ru" ? "Эксперименты" : "Experiments"}>
			{experiments.map(item => <button key={item} type="button" aria-pressed={experiment === item}
				onClick={() => { reset(); select(item); }}>{copy[item]}</button>)}
		</nav>
		<canvas ref={canvas} aria-label={copy[experiment]} onPointerMove={moveStimulus}
			onPointerLeave={() => { stimulus.current = null; if (paused) repaint.current?.(); }} />
		{unsupported && <p role="status">{copy.failed}</p>}
		<div className="artyx-lab-actions">
			<button type="button" onClick={() => setPaused(value => !value)}>{paused ? copy.play : copy.pause}</button>
			<button type="button" onClick={reset}>{copy.reset}</button>
			<button type="button" onClick={() => onSource("/portfolio/research/" + sources[experiment])}>{copy.source}</button>
			<label>{copy.seed} <input type="number" min={0} max={4294967295} step={1}
				value={seed} onChange={event => setSeed(Math.floor(Math.max(0, Math.min(4294967295, event.currentTarget.valueAsNumber || 0))))} /></label>
		</div>
		<div className="artyx-lab-controls">
			{experiment === "waves" && <>
				<Slider name={copy.amplitude} value={amplitude} min={.15} max={2.25} step={.05} update={setAmplitude} />
				<Slider name={copy.speed} value={speed} min={.25} max={2.5} step={.05} update={setSpeed} />
			</>}
			{experiment === "optics" && <>
				<Slider name={copy.path} value={distance} min={0} max={150} step={1} update={setDistance} />
				<Slider name={copy.profile} value={profile} min={0} max={1} step={.05} update={setProfile} />
				<Slider name={copy.density} value={density} min={.3} max={2.5} step={.05} update={setDensity} />
				<output className="artyx-lab-samples">{samples.map((sample, index) => `${"RGB"[index]} ${Math.round(sample * 100)}%`).join(" · ")}</output>
			</>}
			{experiment === "swarm" && <>
				<Slider name={copy.count} value={count} min={8} max={128} step={4} update={setCount} />
				{(["radius", "separation", "alignment", "cohesion"] as const).map(key =>
					<Slider key={key} name={copy[key]} value={swarm[key]} min={key === "radius" ? .2 : 0}
						max={key === "radius" ? 6 : 3} step={.01} update={value => setSwarm(current => ({ ...current, [key]: value }))} />,
				)}
			</>}
		</div>
		<p className="artyx-lab-equation"><code>{equations[experiment]}</code></p>
		<p className="artyx-lab-explanation">{explanations[locale][experiment]}</p>
		<p className="artyx-lab-explanation">{methods[locale][experiment]}</p>
	</div>;
}
