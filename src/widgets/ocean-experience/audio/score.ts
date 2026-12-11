import { droplet, emergence } from "../model/waterline";
// Оригинальные звуки ARTYX. Все огибающие и высоты считаются в секундах
// одного звукового контекста и не зависят от частоты кадров.
export const scoreRate = 16000;
const tau = Math.PI * 2;
const colours = {
	beacon: { root: 216, step: .39, attack: .06, tail: 1.56, level: .115 },
	hull: { root: 108, step: .51, attack: .026, tail: 2.4, level: .071 },
	stone: { root: 54, step: .75, attack: .34, tail: 3.1, level: .067 },
	keys: { root: 196, step: .47, attack: .008, tail: 2.06, level: .042 },
};
const durations = { scope: .85, key: .11, calving: 1.65, rockfall: 1.2, breach: .71, drop: .4 };
type Colour = keyof typeof colours;
export type Cue = Colour | keyof typeof durations;
type Point = { x: number; y: number; z: number };

function phrase(name: Colour, attackOverride?: number) {
	const { root, step, attack, tail, level } = colours[name];
	const notes = [0, 7, 5];
	const pcm = new Float32Array(Math.ceil((tail + step * 2.46) * scoreRate));
	for (const [j, semitones] of notes.entries()) {
		const f = root * 2 ** (semitones / 12);
		const at = Math.round([0, step, step * 2.46][j] * scoreRate);
		const rise = attackOverride ?? attack;
		const peak = level * [1, .56, .42][j];
		for (let i = 0; i < tail * scoreRate; i++) {
			const t = i / scoreRate;
			const a = t < rise ? Math.sin(Math.PI * .5 * t / rise) : Math.exp(-5.6 * (t - rise) / tail);
			const phase = tau * f * t;
			let wave: number;
			if (name === "hull") {
				// Неравномерные резонансы натянутого металла.
				wave = .55 * Math.sin(phase) + .42 * Math.sin(phase * 2.38) + .28 * Math.sin(phase * 4.12) * Math.exp(-4 * t);
			} else if (name === "stone") {
				wave = Math.sin(phase) + .43 * Math.sin(phase * 2.004) + .27 * Math.sin(phase * 3);
			} else if (name === "keys") {
				wave = .66 * Math.sin(phase) + .34 * Math.sin(phase * 1.003)
					+ Math.exp(-2.8 * t) * (.4 * Math.sin(phase * 2.001) + .21 * Math.sin(phase * 3.006));
			} else {
				// Пики основного тона и обертона совпадают со вспышкой буя.
				const bell = phase * (1 - .005 * t) - tau * f * rise * (1 - .005 * rise);
				wave = Math.cos(bell) + .31 * Math.cos(bell * 2.518) * Math.exp(-4 * t);
			}
			pcm[at+i] += peak * wave * a * Math.min(1, (tail-t) * 28);
		}
	}
	return pcm;
}

export function scoreSamples(name: Cue, beaconAttack?: number) {
	if (name === "beacon" || name === "hull" || name === "stone" || name === "keys")
		return phrase(name, name === "beacon" ? beaconAttack : undefined);
	const duration = durations[name];
	const pcm = new Float32Array(Math.ceil(duration * scoreRate));
	let seed = 724, low = 0;
	for (let i = 0; i < pcm.length; i++) {
		const t = i / scoreRate;
		const noise = (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2147483648 - 1;
		low += (noise - low) * .075;
		let v: number;
		if (name === "scope" || name === "key") {
			const contact = Math.exp(-144*t) + .64*Math.exp(-182*Math.abs(t-.034));
			v = .077 * contact * (noise + Math.sin(tau * (name === "scope" ? 764 : 435) * t));
			if (name === "scope") v += .026 * Math.sin(tau * (124 - 14 * t) * t) * Math.sin(Math.PI * t / duration);
		} else if (name === "drop" || name === "breach") {
			const falling = name === "drop";
			const phase = falling ? tau * (1460 * t - 8.6 * (1 - Math.exp(-65*t))) : tau * 162 * t;
			v = (.053 * Math.sin(phase) + .21 * low) * Math.exp(-12 * t / duration);
			if (falling) v += .022 * Math.sin(phase * 2.34) * Math.exp(-103*t);
		} else {
			const ice = name === "calving";
			const echo = Math.exp(-22 * Math.abs(t - .283));
			const crack = Math.exp(-45*t) + .58 * Math.exp(-71*Math.abs(t-.143)) + .28 * Math.exp(-38*Math.abs(t-.38));
			const tail = Math.exp(-5 * t / duration);
			if (ice) {
				const fissure = tau * (882*t - 387*t*t);
				v = (.096*noise + .042*Math.sin(fissure) + .025*Math.sin(fissure*1.73))*crack
					+ tail*(.33*low + .053*Math.sin(tau*79*t*(1-.19*t)));
			} else {
				v = (.064*Math.sin(tau*119*t) + .22*low) * (Math.exp(-13*t) + .64*echo)
					+ .042*noise*Math.exp(-52*t) + .28*low*tail;
			}
		}
		pcm[i] = v * Math.min(1, t*500, (duration-t)*90);
	}
	return pcm;
}

export function deepCue(before: number, second: number) {
	if (second <= before || second - before >= 8) return;
	if (before < 50 && second >= 50) return "stone";
	if (before < emergence.second && second >= emergence.second && second < 167) return "breach";
	if (before < droplet.second && second >= droplet.second && second < 176) return "drop";
	if (before < 176.1 && second >= 176.1) return "keys";
}

// Готовим данные до входа в сцену. При первом сигнале на кадре остаётся лишь копирование в AudioBuffer.
const samples = new Map<Cue, Float32Array>();
let preparing: Promise<void> | undefined;
export function prepareScore(beaconAttack: number) {
	preparing ??= (async () => {
		for (const cue of Object.keys({...colours, ...durations}) as Cue[]) {
			await new Promise(resolve => setTimeout(resolve, 0));
			samples.set(cue, scoreSamples(cue, beaconAttack));
		}
	})();
	return preparing;
}

// Отдельные одноразовые источники используют уже открытые шины микса.
export class CueBank {
	private buffers = new Map<Cue, AudioBuffer>();
	private active = new Map<Cue, (immediate: boolean) => void>();
	private last = new Map<Cue, number>();
	private ctx: AudioContext;
	private attack: number;

	constructor(ctx: AudioContext, beaconAttack: number) {
		this.ctx = ctx;
		this.attack = beaconAttack;
	}

	play(name: Cue, bus: AudioNode, point?: Point, level = 1, delay = 0) {
		const ctx = this.ctx;
		const cooldown = name === "key" ? .075 : name === "scope" ? .7 : name === "beacon" ? 2 : 5;
		if (ctx.currentTime - (this.last.get(name) ?? -Infinity) < cooldown) return;
		this.last.set(name, ctx.currentTime);
		this.stop(name);
		let buffer = this.buffers.get(name);
		if (!buffer) {
			const pcm = samples.get(name) ?? scoreSamples(name, this.attack);
			buffer = ctx.createBuffer(1, pcm.length, scoreRate);
			buffer.getChannelData(0).set(pcm);
			this.buffers.set(name, buffer);
		}
		const source = ctx.createBufferSource(), gain = ctx.createGain();
		const space = point && ctx.createPanner();
		if (space && point) {
			space.refDistance = name === "calving" ? 32 : name === "stone" ? 23 : 12;
			space.positionX.value = point.x;
			space.positionY.value = point.y;
			space.positionZ.value = point.z;
			space.connect(bus);
		}
		source.buffer = buffer;
		gain.gain.value = level;
		source.connect(gain).connect(space ?? bus);
		const release = () => {
			if (this.active.get(name) === stop) this.active.delete(name);
			source.disconnect();
			space?.disconnect();
			gain.disconnect();
		};
		const stop = (immediate: boolean) => {
			if (immediate) {
				source.stop();
				source.onended = null;
				release();
			} else {
				gain.gain.setTargetAtTime(0, ctx.currentTime, .008);
				source.stop(ctx.currentTime + .05);
			}
		};
		this.active.set(name, stop);
		source.onended = release;
		source.start(ctx.currentTime + delay);
	}

	stop(name: Cue) {
		this.active.get(name)?.(false);
		this.active.delete(name);
	}

	clear(immediate = false) {
		for (const stop of this.active.values()) stop(immediate);
		this.active.clear();
	}
}
