import { Euler, Vector3 } from "three";
import { cameraPose } from "../scene/camera/route";
import { prepareAudio } from "./assets";
import { ExpeditionAudio, type AudioPreferences } from "./expedition";
import { beaconAttack } from "../model/epilogue";
import { buoyAnchor, returnCamera } from "../scene/buoy/pose";
import { CueBank } from "./score";
import { GainRamp } from "./GainRamp";
import { expeditionTime } from "../model/expedition";
import { expeditionCameraPose } from "../scene/camera/expedition";
import { ascentPose } from "../scene/camera/ascent";
import type { AscentOrigin } from "../model/ascent";

type Point = { x: number; y: number; z: number };
type Call = Point & { kind: "whale" | "reply" | "gull" | "school"; pass: number; point?: Readonly<Point> };
type Voice = { source: AudioBufferSourceNode; space: PannerNode; point: Readonly<Point>; release: () => void };
const hull = new Vector3(0, -49, -6);
const screen = new Vector3(-0.87, 1.35, -2.65).applyEuler(new Euler(0.16, 0, -0.1)).add(hull);
export class Mix {
	private ctx = new AudioContext();
	private master = this.ctx.createGain();
	private cues = new CueBank(this.ctx, beaconAttack);
	private firstEnable = true;
	private legacy = this.ctx.createGain();
	private legacyRamp = new GainRamp(this.legacy.gain);
	private legacyMusic = this.ctx.createGain();
	private legacyEffects = this.ctx.createGain();
	private expedition = new ExpeditionAudio(this.ctx, this.master, this.cues);
	private desktop = false;
	private audioPreferences: AudioPreferences = { master: 1, music: 1, effects: 1, muted: false };
	private filter = this.ctx.createBiquadFilter();
	private windLevel = this.ctx.createGain();
	private crtLevel = this.ctx.createGain();
	private surface = this.ctx.createGain();
	private deep = this.ctx.createGain();
	private eye = new Vector3();
	private forward = new Vector3();
	private duckUntil = 0;
	private droneLevel = 0;
	private stems = Array.from({ length: 3 }, () => this.ctx.createGain());
	private sources: AudioScheduledSourceNode[] = [];
	private voices = new Set<Voice>();
	private voiceBuffers: AudioBuffer[] = [];
	private voiceFrame = 0;
	private whalePass = -1;
	private load: Promise<void>;
	private enabled = false;
	private under = false;
	private position = 0;
	private inside = false;
	private closed = false;
	private noise = this.ctx.createBuffer(2, this.ctx.sampleRate * 3, this.ctx.sampleRate);

	constructor(position: number, bridge: boolean) {
		const limiter = this.ctx.createDynamicsCompressor();
		this.master.gain.value = 0;
		this.master.connect(limiter).connect(this.ctx.destination);
		this.legacy.connect(this.master);
		this.legacyMusic.connect(this.legacy);
		this.legacyEffects.connect(this.legacy);
		for (let channel = 0; channel < this.noise.numberOfChannels; channel++) {
			let previous = 0;
			const samples = this.noise.getChannelData(channel);
			for (let i = 0; i < samples.length; i++)
				samples[i] = previous = (previous + (Math.random() - 0.5) * 0.32) * 0.968;
		}
		const current = this.ctx.createBufferSource();
		current.buffer = this.noise;
		current.loop = true;
		current.playbackRate.value = 0.49;
		const submerged = this.ctx.createBiquadFilter();
		submerged.frequency.value = 440;
		current.connect(submerged).connect(this.deep).connect(this.legacyEffects);
		current.start(0, 0.8);
		this.sources.push(current);
		const wind = this.ctx.createBufferSource();
		wind.buffer = this.noise;
		wind.loop = true;
		wind.playbackRate.value = 0.87;
		const air = this.ctx.createBiquadFilter();
		air.type = "bandpass";
		air.frequency.value = 980;
		air.Q.value = 0.65;
		const windLevel = this.windLevel;
		windLevel.gain.value = 0.25;
		wind.connect(air).connect(windLevel).connect(this.filter);
		wind.start();
		this.sources.push(wind);
		this.filter.type = "lowpass";
		this.filter.connect(this.surface).connect(this.legacyEffects);
		const hum = this.ctx.createOscillator();
		hum.type = "sine";
		hum.frequency.value = 102;
		const emitter = this.ctx.createPanner();
		emitter.setPosition(screen.x,screen.y,screen.z);
		emitter.refDistance=2;
		this.crtLevel.gain.value=0;
		hum.connect(this.crtLevel).connect(emitter).connect(this.legacyEffects);
		hum.start();
		this.sources.push(hum);
		this.under = position >= 1;
		this.update(position, bridge);
		this.load = prepareAudio().then((stems) =>
			Promise.all(stems.map((bytes) => this.ctx.decodeAudioData(bytes.slice(0)))),
		).then((buffers) => {
			if (this.closed) return;
			const start = this.ctx.currentTime + 0.06;
			this.voiceBuffers = buffers.slice(4);
			buffers.slice(0, 4).forEach((buffer, index) => {
				const source = this.ctx.createBufferSource();
				source.buffer = buffer;
				source.loop = true;
				if (index === this.stems.length) source.connect(this.filter);
				else source.connect(this.stems[index]).connect(this.legacyMusic);
				source.start(start);
				this.sources.push(source);
			});
		});
		this.load = Promise.all([this.load, this.expedition.ready]).then(() => undefined);
		window.addEventListener("artyx:fauna", this.fauna);
		window.addEventListener("artyx:wind",this.wind);
		window.addEventListener("artyx:cable",this.cable);
		window.addEventListener("artyx:scope", this.scope);
		window.addEventListener("artyx:scope-key", this.scopeKey);
		window.addEventListener("artyx:calving", this.calving);
		window.addEventListener("artyx:rockfall", this.rockfall);
		document.addEventListener("visibilitychange", this.visibility);
	}
	private audible() {
		return this.enabled && !this.closed && !this.desktop && !document.hidden &&
			!this.audioPreferences.muted && this.audioPreferences.master > 0;
	}
	private scope = () => {
		if (this.audible()) this.cues.play("scope", this.legacyEffects, screen);
	};
	private scopeKey = () => {
		if (this.audible()) this.cues.play("key", this.legacyEffects, screen);
	};
	private calving = () => {
		// 32 метра до ледника при первом всплеске.
		if (this.audible()) this.cues.play("calving", this.legacyEffects, {x: 5.4, y: 0, z: -13.1}, 1, .094);
	};
	private rockfall = () => {
		if (this.audible()) this.cues.play("rockfall", this.legacyEffects, {x: 43.1, y: -118, z: -3.1});
	};
	private cable = () => {
		if(this.enabled && !document.hidden) this.tone(157,83,2.1,.063,hull);
	};
	private wind = (event: Event) => {
		const strength=(event as CustomEvent<number>).detail;
		this.windLevel.gain.setTargetAtTime(.15+.32*strength,this.ctx.currentTime,.65);
	};
	private fauna = (event: Event) => {
		const call = (event as CustomEvent<Call>).detail;
		const { kind } = call;
		if (!this.enabled || document.hidden) return;
		if (kind === "whale") {
			if (call.pass === this.whalePass) return;
			this.whalePass = call.pass;
			const duration = this.voice(call, 0, .58, 24);
			if (!duration) return;
			this.duckUntil = this.ctx.currentTime + duration;
			this.stems[0].gain.cancelScheduledValues(this.ctx.currentTime);
			this.stems[0].gain.setTargetAtTime(0.065, this.ctx.currentTime, 0.18);
			this.stems[0].gain.setTargetAtTime(this.droneLevel, this.duckUntil, 0.65);
		} else if (kind === "reply") {
			this.voice(call, 0, .24, 19);
		} else if (kind === "gull") {
			this.voice(call, 1, .40, 12);
		} else this.rustle(0.23, 0.09, 1900);
	};
	private trackVoices = () => {
		this.voiceFrame = 0;
		if (this.closed || !this.enabled || document.hidden || !this.voices.size) return;
		for (const { space, point } of this.voices) {
			space.positionX.setTargetAtTime(point.x, this.ctx.currentTime, .025);
			space.positionY.setTargetAtTime(point.y, this.ctx.currentTime, .025);
			space.positionZ.setTargetAtTime(point.z, this.ctx.currentTime, .025);
		}
		this.voiceFrame = requestAnimationFrame(this.trackVoices);
	};
	private voice(call: Call, index: number, volume: number, distance: number) {
		const buffer = this.voiceBuffers[index];
		if (!buffer) return 0;
		// Новый проход заменяет предыдущую фразу, не накапливая источники при обратной прокрутке.
		for (const voice of this.voices) {
			if (voice.source.buffer === buffer && call.kind !== "reply") {
				voice.source.stop();
				voice.release();
			}
		}
		const source = this.ctx.createBufferSource();
		const space = this.ctx.createPanner();
		const level = this.ctx.createGain();
		const point = call.point ?? call;
		source.buffer = buffer;
		if (call.kind === "reply") source.playbackRate.value = .79;
		space.panningModel = "HRTF";
		space.distanceModel = "inverse";
		space.refDistance = distance;
		space.rolloffFactor = .7;
		space.positionX.value = point.x;
		space.positionY.value = point.y;
		space.positionZ.value = point.z;
		level.gain.value = volume;
		source.connect(level).connect(space).connect(this.legacyEffects);
		const release = () => {
			if (!this.voices.delete(voice)) return;
			source.disconnect();
			space.disconnect();
			level.disconnect();
			if (!this.voices.size) {
				cancelAnimationFrame(this.voiceFrame);
				this.voiceFrame = 0;
			}
		};
		const voice: Voice = { source, space, point, release };
		this.voices.add(voice);
		source.onended = release;
		source.start();
		if (!this.voiceFrame) this.trackVoices();
		return buffer.duration;
	}

	private rustle(duration: number, volume: number, cutoff: number) {
		const source = this.ctx.createBufferSource();
		source.buffer = this.noise;
		const filter = this.ctx.createBiquadFilter();
		filter.frequency.value = cutoff;
		const env = this.ctx.createGain();
		const now = this.ctx.currentTime;
		env.gain.setValueAtTime(volume, now);
		env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
		source.connect(filter).connect(env).connect(this.legacyEffects);
		source.start();
		source.stop(now + duration);
		source.onended = () => {
			source.disconnect();
			filter.disconnect();
			env.disconnect();
		};
	}
	private tone(from: number, to: number, duration: number, volume: number, point: Point, attack = duration * .18) {
		const osc = this.ctx.createOscillator(),
			env = this.ctx.createGain(),
			space = this.ctx.createPanner(),
			now = this.ctx.currentTime;
		space.refDistance = 12;
		space.positionX.value = point.x;
		space.positionY.value = point.y;
		space.positionZ.value = point.z;
		osc.type = "triangle";
		osc.frequency.setValueAtTime(from, now);
		osc.frequency.exponentialRampToValueAtTime(to, now + duration);
		env.gain.setValueAtTime(0.0001, now);
		env.gain.exponentialRampToValueAtTime(volume, now + attack);
		env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
		osc.connect(env).connect(space).connect(this.legacyEffects);
		osc.start();
		osc.stop(now + duration);
		osc.onended = () => {
			osc.disconnect();
			env.disconnect();
			space.disconnect();
		};
	}
	rise(phase: number, origin: AscentOrigin) {
		ascentPose(phase, origin, innerWidth / innerHeight, this.eye, this.forward);
		const meters = Math.max(0, -this.eye.y);
		const position = Math.min(origin === "rift" ? 9 : 8, .82 + meters / 9 - Math.max(0, this.eye.y) * .75);
		this.update(Math.max(0, position), origin === "terminal" && phase < .15, true);
		return meters;
	}
	update(position: number, bridge: boolean, ascending = false, legacyFade = .18) {
		const t = this.ctx.currentTime,
			depth = Math.min(1, position / 5);
		const seconds = !bridge && !ascending ? expeditionTime(position) : 0;
		this.expedition.update(seconds);
		const fade = Math.max(0, Math.min(1, seconds / 8));
		this.legacyRamp.set(this.desktop ? 0 : 1 - fade, t, legacyFade);
		if (!ascending && seconds > 0) expeditionCameraPose(seconds, innerWidth / innerHeight, this.eye, this.forward);
		else if (!ascending) cameraPose(
			position,
			bridge,
			window.innerWidth / window.innerHeight,
			this.eye,
			this.forward,
		);
		this.orientListener();
		const underwater = this.under ? position > 0.82 : position > 1.08;
		if (this.enabled && underwater !== this.under && Math.abs(position - this.position) < 1.4)
			this.rustle(0.95, 0.85, 5600);
		const nearStep = !ascending && Math.abs(position - this.position) < 1.4;
		if (this.audible() && nearStep && this.position < 4.62 && position >= 4.62)
			this.cues.play("hull", this.legacyMusic, hull);
		if (position > 1.1) this.cues.stop("beacon");
		if (position < 3.9 || position > 6.4) this.cues.stop("hull");
		if (!bridge || position < 6.78) this.cues.stop("scope");
		if (position > 1.28) this.cues.stop("calving");
		if (this.enabled && nearStep && this.position < 5.6 && position >= 5.6 && position < 6.3)
			this.tone(141, 86, 1.5, 0.07, hull);
		if (this.enabled && nearStep && !bridge && this.position < 6.65 && position >= 6.65)
			this.tone(178, 91, 2.7, 0.11, hull);
		this.inside = position >= 7.65 && bridge;
		this.under = underwater;
		this.position = position;
		this.filter.frequency.setTargetAtTime(
			340 + 6700 * (1 - Math.min(1, position)) ** 2,
			t,
			0.22,
		);
		const water = Math.max(0, Math.min(1, (position - 0.7) / 0.62));
		this.surface.gain.setTargetAtTime(1.15 * Math.cos(water * Math.PI / 2), t, .27);
		this.deep.gain.setTargetAtTime(Math.sin(water * Math.PI / 2) * (.43 - .12 * depth), t, .26);
		const rift = bridge ? 0 : Math.min(1, Math.max(0, (position-6.65)/2.35));
		const cabin = this.inside ? .55 : 1;
		this.crtLevel.gain.setTargetAtTime(this.inside ? .017 : 0,t,.42);
		this.droneLevel = (.11+depth*.26)*cabin*(1-.34*rift);
		const metal = depth*.20*cabin*(1-.98*rift);
		const pulse = depth*depth*.24*cabin*(1-rift)*(1-rift);
		[this.droneLevel, metal, pulse].forEach((level,i)=>{
			if (i !== 0 || t >= this.duckUntil) this.stems[i].gain.setTargetAtTime(level,t,.32);
		});
	}
	async toggle(on: boolean) {
		if (this.closed) return;
		if (on) {
			await this.ctx.resume();
			await this.load;
		}
		if (this.closed) return;
		this.enabled = on;
		this.expedition.setEnabled(on && !document.hidden);
		if (on && this.firstEnable) {
			this.firstEnable = false;
			if (this.audible() && this.position < .3)
				this.cues.play("beacon", this.legacyEffects, {x: buoyAnchor.x, y: 1.53, z: buoyAnchor.z}, .54);
		}
		if (!on) this.cues.clear();
		if (on) {
			if (!this.voiceFrame) this.trackVoices();
		} else {
			cancelAnimationFrame(this.voiceFrame);
			this.voiceFrame = 0;
		}
		this.updateMaster();
	}
	setDesktop(active: boolean) {
		const returning = this.desktop && !active;
		this.desktop = active;
		if (active) this.cues.clear();
		this.expedition.setDesktop(active);
		// При возврате поверхность набирает громкость по ходу растворения рабочего стола.
		this.update(this.position, this.inside, false, returning ? 1.15 : .18);
	}
	setDesktopAudio(preferences: AudioPreferences) {
		const level = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
		preferences = { master: level(preferences.master), music: level(preferences.music), effects: level(preferences.effects), muted: preferences.muted };
		this.audioPreferences = preferences;
		if (preferences.muted || !preferences.master) this.cues.clear();
		this.expedition.setPreferences(preferences);
		this.legacyMusic.gain.setTargetAtTime(preferences.music, this.ctx.currentTime, .04);
		this.legacyEffects.gain.setTargetAtTime(preferences.effects, this.ctx.currentTime, .04);
		this.update(this.position, this.inside);
		this.updateMaster();
	}
	subscribeMusic = (listener: () => void) => this.expedition.subscribe(listener);
	getMusicSnapshot = () => this.expedition.getSnapshot();
	setMusicVolume(volume: number) { this.setDesktopAudio({ ...this.audioPreferences, music: volume }); }
	setMusicMuted(muted: boolean) { this.setDesktopAudio({ ...this.audioPreferences, muted }); }
	playMusic(on: boolean) { this.expedition.play(on); }
	selectMusic(index: number) { this.expedition.select(index); }
	seekMusic(seconds: number) { this.expedition.seek(seconds); }
	click() { this.expedition.click(); }
	private orientListener() {
		this.forward.sub(this.eye).normalize();
		const listener = this.ctx.listener;
		listener.setPosition(this.eye.x, this.eye.y, this.eye.z);
		listener.setOrientation(this.forward.x, this.forward.y, this.forward.z, 0, 1, 0);
	}
	trackBeacon(turn: number) {
		if (!this.enabled || this.closed) return;
		returnCamera(turn, innerWidth / innerHeight, this.eye, this.forward);
		this.orientListener();
	}
	fadeDeparture() {
		const now = this.ctx.currentTime;
		this.master.gain.cancelScheduledValues(now);
		this.master.gain.setTargetAtTime(0, now, .27);
	}
	restoreSurface() {
		this.updateMaster(.2);
	}
	beacon() {
		if (this.audible()) this.cues.play("beacon", this.legacyEffects, {x: buoyAnchor.x, y: 1.53, z: buoyAnchor.z});
	}
	private updateMaster(fade = .035) {
		const { master, muted } = this.audioPreferences;
		this.master.gain.cancelScheduledValues(this.ctx.currentTime);
		this.master.gain.setTargetAtTime(this.enabled && !muted ? .78 * Math.max(0, Math.min(1, master)) : 0, this.ctx.currentTime, fade);
	}
	private visibility = () => {
		if (document.hidden) {
			this.cues.clear(true);
			this.expedition.setEnabled(false);
			cancelAnimationFrame(this.voiceFrame);
			this.voiceFrame = 0;
			void this.ctx.suspend();
		} else if (this.enabled) {
			this.expedition.setEnabled(true);
			void this.ctx.resume();
			if (!this.voiceFrame) this.trackVoices();
		}
	};
	dispose() {
		if (this.closed) return;
		this.closed = true;
		this.cues.clear(true);
		this.expedition.dispose();
		cancelAnimationFrame(this.voiceFrame);
		for (const voice of this.voices) {
			voice.source.stop();
			voice.release();
		}
		document.removeEventListener("visibilitychange", this.visibility);
		window.removeEventListener("artyx:fauna", this.fauna);
		window.removeEventListener("artyx:wind",this.wind);
		window.removeEventListener("artyx:cable",this.cable);
		window.removeEventListener("artyx:scope", this.scope);
		window.removeEventListener("artyx:scope-key", this.scopeKey);
		window.removeEventListener("artyx:calving", this.calving);
		window.removeEventListener("artyx:rockfall", this.rockfall);
		this.sources.forEach((s) => s.stop());
		void this.ctx.close();
	}
}
