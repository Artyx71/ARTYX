import { droplet, emergence } from "../model/waterline";
import { assetPath } from "../../../shared/asset";
import { deepCue, type CueBank } from "./score";
import { GainRamp } from "./GainRamp";

export const musicTracks = [
	{ id: "descent", title: "Long Note Three", author: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100424", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
	{ id: "guardian", title: "Gloom Horizon", author: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100813", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
	{ id: "void", title: "Long Note Three · Depth", author: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100424", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
	{ id: "piano", title: "Evening Fall (Piano)", author: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100235", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
	{ id: "electronic", title: "Still Water", author: "ARTYX", license: "Original ARTYX", source: "", licenseUrl: "" },
] as const;
export const expeditionNames = [...musicTracks.map(track => track.id), "water", "drips", "unknown", "dissolve", "click"] as const;
export type AudioPreferences = { master: number; music: number; effects: number; muted: boolean };
export type MusicSnapshot = { track: number; playing: boolean; position: number; duration: number; enabled: boolean; volume: number; muted: boolean; desktop: boolean };
let data: Promise<ArrayBuffer[]> | undefined;
export function prepareExpeditionAudio() {
	data ??= Promise.all(expeditionNames.map(async name => {
		const response = await fetch(assetPath(`/audio/weight-of-silence/${name}.ogg`));
		if (!response.ok) throw new Error(`Недоступна дорожка ${name}`);
		return response.arrayBuffer();
	})).catch((error: unknown) => { data = undefined; throw error; });
	return data;
}
const smooth = (value: number, from: number, to: number) => {
	const x = Math.max(0, Math.min(1, (value - from) / (to - from)));
	return x * x * (3 - 2 * x);
};
export function expeditionGains(second: number) {
	return [
		smooth(second, 0, 4) * (1 - smooth(second, 38, 48)),
		smooth(second, 38, 46) * (1 - smooth(second, 74, 86)),
		smooth(second, 88, 96) * (1 - smooth(second, 158, 167)),
		smooth(second, 176, 180) * (1 - smooth(second, 213, 223)),
		smooth(second, 210, 222),
	];
}

// На одной петле одновременно звучат не более двух голосов с перекрытием края.
class Loop {
	private voices: { source: AudioBufferSourceNode; gain: GainNode; at: number; offset: number }[] = [];
	private next = 0;
	private offset = 0;
	private active = false;
	private ramp: GainRamp;
	private stopAt = Infinity;
	readonly output: GainNode;
	constructor(private ctx: AudioContext, readonly buffer: AudioBuffer, destination: AudioNode) {
		this.output = ctx.createGain();
		this.output.gain.value = 0;
		this.ramp = new GainRamp(this.output.gain);
		this.output.connect(destination);
	}
	position() {
		const voice = this.voices.findLast(value => value.at <= this.ctx.currentTime);
		return this.active && voice ? Math.min(this.buffer.duration, voice.offset + this.ctx.currentTime - voice.at) : this.offset;
	}
	start(offset = this.offset) {
		if (this.active) return;
		this.offset = Math.max(0, offset) % this.buffer.duration;
		this.active = true;
		this.spawn(this.ctx.currentTime, this.offset);
	}
	tick() {
		if (this.active && this.ctx.currentTime >= this.stopAt) { this.stop(); return; }
		if (this.active && this.ctx.currentTime + .5 >= this.next) this.spawn(Math.max(this.next, this.ctx.currentTime), 0);
	}
	level(value: number, fade = .2) {
		const time = this.ctx.currentTime;
		if (this.ramp.set(value, time, fade)) this.stopAt = value === 0 ? time + fade : Infinity;
	}
	stop() {
		this.offset = this.position();
		this.active = false;
		for (const voice of this.voices.splice(0)) {
			voice.source.onended = null;
			voice.source.stop();
			voice.source.disconnect();
			voice.gain.disconnect();
		}
	}
	seek(value: number) { const playing = this.active; this.stop(); this.offset = Math.max(0, value) % this.buffer.duration; if (playing) this.start(); }
	dispose() { this.stop(); this.output.disconnect(); }
	private spawn(at: number, offset: number) {
		const remaining = this.buffer.duration - offset;
		const cross = Math.min(2, remaining * .25);
		const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
		source.buffer = this.buffer;
		source.connect(gain).connect(this.output);
		gain.gain.setValueAtTime(0, at);
		gain.gain.linearRampToValueAtTime(1, at + (this.voices.length > 1 ? cross : Math.min(.25, cross)));
		gain.gain.setValueAtTime(1, at + remaining - cross);
		gain.gain.linearRampToValueAtTime(0, at + remaining);
		const voice = { source, gain, at, offset };
		this.voices.push(voice);
		source.onended = () => {
			this.voices = this.voices.filter(item => item !== voice);
			source.disconnect(); gain.disconnect();
		};
		source.start(at, offset);
		this.next = at + remaining - cross;
	}
}

export class ExpeditionAudio {
	private loops: Loop[] = [];
	private buffers: AudioBuffer[] = [];
	private music: GainNode;
	private effects: GainNode;
	private effectsRamp: GainRamp;
	private preferences: AudioPreferences = { master: 1, music: 1, effects: 1, muted: false };
	private listeners = new Set<() => void>();
	private selected = 4;
	private playing = true;
	private desktop = false;
	private enabled = false;
	private second = 0;
	private timer: ReturnType<typeof setInterval> | undefined;
	private closed = false;
	private lastEvents = new Map<number, number>();
	private passing?: { oscillator: OscillatorNode; gain: GainNode };
	private events = new Map<AudioBufferSourceNode, () => void>();
	private snapshot: MusicSnapshot = { track: 4, playing: false, position: 0, duration: 0, enabled: false, volume: 1, muted: false, desktop: false };
	readonly ready: Promise<void>;
	constructor(private ctx: AudioContext, private destination: AudioNode, private cues: CueBank) {
		this.music = ctx.createGain(); this.effects = ctx.createGain();
		this.effectsRamp = new GainRamp(this.effects.gain);
		this.music.connect(destination); this.effects.connect(destination);
		this.ready = prepareExpeditionAudio().then(bytes => Promise.all(bytes.map(value => ctx.decodeAudioData(value.slice(0))))).then(buffers => {
			if (this.closed) return;
			this.buffers = buffers;
			this.loops = buffers.slice(0, 7).map((buffer, index) => new Loop(ctx, buffer, index < 5 ? this.music : this.effects));
			this.reconcile(); this.publish();
		});
	}
	subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
	getSnapshot = () => this.snapshot;
	setEnabled(enabled: boolean) {
		this.enabled = enabled;
		if (enabled && !this.timer) this.timer = setInterval(() => { for (const loop of this.loops) loop.tick(); this.publish(); }, 250);
		if (!enabled && this.timer) { clearInterval(this.timer); this.timer = undefined; }
		this.reconcile(); this.publish();
	}
	setDesktop(active: boolean) {
		if (this.desktop === active) return;
		this.desktop = active;
		for (const [source, release] of this.events) { source.stop(); release(); }
		if (active) { this.selected = 4; this.playing = true; }
		this.reconcile(); this.publish();
	}
	setPreferences(preferences: AudioPreferences) {
		const cap = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
		this.preferences = { master: cap(preferences.master), music: cap(preferences.music), effects: cap(preferences.effects), muted: preferences.muted };
		this.music.gain.setTargetAtTime(this.preferences.music, this.ctx.currentTime, .04);
		this.reconcile();
		this.publish();
	}
	update(second: number) {
		const before = this.second;
		this.second = second;
		if (second < 39 || second > 76) this.cues.stop("stone");
		if (second < 160 || second >= 167) this.cues.stop("breach");
		if (second < 170 || second >= 176) this.cues.stop("drop");
		if (second < 176 || second >= 210) this.cues.stop("keys");
		if (second > before && second - before < 8 && this.enabled && !this.desktop &&
			!this.preferences.muted && this.preferences.master > 0) {
			const cue = deepCue(before, second);
			if (cue === "stone") this.cues.play(cue, this.music, { x: 48, y: -208, z: -102 });
			if (cue === "breach") this.cues.play(cue, this.effects, emergence.point);
			// В паузе обе петли среды заглушены. Одиночная капля проходит прямо на общий мастер.
			if (cue === "drop") this.cues.play(cue, this.destination, droplet.point, this.preferences.effects);
			if (cue === "keys") this.cues.play(cue, this.music);
			for (const [cue, buffer, point] of [[112, 7, [124, -222, -210]], [142, 7, [180, -192, -278]], [211, 8, [213, -172.29, -326.55]]] as const) {
				if (before < cue && second >= cue) this.event(buffer, point);
			}
		}
		this.reconcile();
	}
	play(on: boolean) { this.playing = on; this.reconcile(); this.publish(); }
	select(index: number) { if (!Number.isFinite(index)) return; this.selected = ((Math.trunc(index) % musicTracks.length) + musicTracks.length) % musicTracks.length; this.playing = true; this.reconcile(); this.publish(); }
	seek(seconds: number) { if (!Number.isFinite(seconds)) return; this.loops[this.selected]?.seek(seconds); this.publish(); }
	click() { if (this.desktop && this.enabled) this.event(9); }
	dispose() {
		if (this.closed) return;
		this.closed = true;
		if (this.timer) clearInterval(this.timer);
		for (const loop of this.loops) loop.dispose();
		for (const [source, release] of this.events) { source.stop(); release(); }
		this.passing?.oscillator.stop();
		this.passing?.gain.disconnect();
		this.music.disconnect(); this.effects.disconnect(); this.listeners.clear();
	}
	private reconcile() {
		const quiet = !this.desktop && this.second >= 167 && this.second <= 176;
		const effectsTarget = this.enabled && !quiet && (this.desktop || this.second > 0) ? this.preferences.effects : 0;
		this.effectsRamp.set(effectsTarget, this.ctx.currentTime, .12);
		const gains = this.desktop ? musicTracks.map((_, index) => this.playing && index === this.selected ? 1 : 0) : expeditionGains(this.second);
		const active = this.enabled && (this.desktop || this.second > 0);
		// Бас проходит через общую шину эффектов и стихает до второй ватерлинии.
		const pass = active && !this.desktop ? smooth(this.second, 104, 113) * (1 - smooth(this.second, 119, 130)) : 0;
		if (pass && !this.passing) {
			const oscillator = this.ctx.createOscillator(), gain = this.ctx.createGain();
			oscillator.type = "triangle";
			oscillator.frequency.value = 49;
			gain.gain.value = 0;
			oscillator.connect(gain).connect(this.effects);
			oscillator.start();
			this.passing = { oscillator, gain };
		}
		if (this.passing) {
			this.passing.oscillator.frequency.setTargetAtTime(54 - 16 * smooth(this.second, 105, 127), this.ctx.currentTime, .35);
			this.passing.gain.gain.setTargetAtTime(pass * .048, this.ctx.currentTime, .15);
		}
		const water = smooth(this.second, 0, 8) * (1 - smooth(this.second, 157, 167));
		const drips = smooth(this.second, 178, 185) * (1 - smooth(this.second, 210, 222));
		for (const [index, loop] of this.loops.entries()) {
			const gain = active ? index < 5 ? gains[index] : this.desktop ? 0 : index === 5 ? water * .55 : drips * .5 : 0;
			if (gain > 0) loop.start(this.desktop ? undefined : Math.max(0, this.second - [0, 38, 88, 176, 210, 0, 178][index]));
			loop.level(gain);
			// Пауза пользователя и выход из маршрута освобождают голос сразу.
			if (!active || this.desktop && (index !== this.selected || !this.playing)) loop.stop();
		}
	}
	private event(index: number, point?: readonly [number, number, number]) {
		if (this.second >= 167 && this.second <= 176 && !this.desktop) return;
		const buffer = this.buffers[index];
		if (!buffer || (this.lastEvents.get(index) ?? -Infinity) + (index === 9 ? .08 : 12) > this.ctx.currentTime) return;
		this.lastEvents.set(index, this.ctx.currentTime);
		const source = this.ctx.createBufferSource(); source.buffer = buffer;
		const panner = this.ctx.createPanner(); panner.panningModel = "HRTF"; panner.refDistance = 25; panner.rolloffFactor = .7;
		if (point) { panner.positionX.value = point[0]; panner.positionY.value = point[1]; panner.positionZ.value = point[2]; }
		else { panner.positionX.value = this.ctx.listener.positionX.value; panner.positionY.value = this.ctx.listener.positionY.value; panner.positionZ.value = this.ctx.listener.positionZ.value; }
		const gain = this.ctx.createGain(); gain.gain.value = point ? .8 : 1;
		source.connect(gain).connect(panner).connect(this.effects);
		const release = () => { this.events.delete(source); source.disconnect(); gain.disconnect(); panner.disconnect(); };
		this.events.set(source, release);
		source.onended = release;
		source.start();
	}
	private publish() {
		const loop = this.loops[this.selected];
		this.snapshot = { track: this.selected, playing: this.enabled && this.playing, position: loop?.position() ?? 0,
			duration: loop?.buffer.duration ?? 0, enabled: this.enabled, volume: this.preferences.music,
			muted: this.preferences.muted, desktop: this.desktop };
		for (const listener of this.listeners) listener();
	}
}
