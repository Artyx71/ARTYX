import { Euler, Vector3 } from "three";
import { cameraPose } from "../scene/camera/route";
import { prepareAudio } from "./assets";
import { ascentPose } from "../scene/camera/ascent";
import type { AscentOrigin } from "../model/ascent";

type Point = { x: number; y: number; z: number };
type Call = Point & { kind: "whale" | "gull" | "school" };
const hull = new Vector3(0, -49, -6);
const screen = new Vector3(-0.87, 1.35, -2.65).applyEuler(new Euler(0.16, 0, -0.1)).add(hull);
export class Mix {
	private ctx = new AudioContext();
	private master = this.ctx.createGain();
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
		current.connect(submerged).connect(this.deep).connect(this.master);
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
		this.filter.connect(this.surface).connect(this.master);
		const hum = this.ctx.createOscillator();
		hum.type = "sine";
		hum.frequency.value = 102;
		const emitter = this.ctx.createPanner();
		emitter.setPosition(screen.x,screen.y,screen.z);
		emitter.refDistance=2;
		this.crtLevel.gain.value=0;
		hum.connect(this.crtLevel).connect(emitter).connect(this.master);
		hum.start();
		this.sources.push(hum);
		this.under = position >= 1;
		this.update(position, bridge);
		this.load = prepareAudio().then((stems) =>
			Promise.all(stems.map((bytes) => this.ctx.decodeAudioData(bytes.slice(0)))),
		).then((buffers) => {
			if (this.closed) return;
			const start = this.ctx.currentTime + 0.06;
			buffers.forEach((buffer, index) => {
				const source = this.ctx.createBufferSource();
				source.buffer = buffer;
				source.loop = true;
				if (index === this.stems.length) source.connect(this.filter);
				else source.connect(this.stems[index]).connect(this.master);
				source.start(start);
				this.sources.push(source);
			});
		});
		window.addEventListener("artyx:fauna", this.fauna);
		window.addEventListener("artyx:wind",this.wind);
		window.addEventListener("artyx:cable",this.cable);
		document.addEventListener("visibilitychange", this.visibility);
	}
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
			this.tone(201, 69, 3.45, .17, call, true);
			this.tone(392, 142, 2.85, .055, call, true);
			this.duckUntil = this.ctx.currentTime + 2.6;
			this.stems[0].gain.cancelScheduledValues(this.ctx.currentTime);
			this.stems[0].gain.setTargetAtTime(0.08, this.ctx.currentTime, 0.18);
			this.stems[0].gain.setTargetAtTime(this.droneLevel, this.duckUntil, 0.65);
		} else if (kind === "gull") {
			this.tone(1390, 950, 0.38, 0.044, call);
		} else this.rustle(0.23, 0.09, 1900);
	};
	private rustle(duration: number, volume: number, cutoff: number) {
		const source = this.ctx.createBufferSource();
		source.buffer = this.noise;
		const filter = this.ctx.createBiquadFilter();
		filter.frequency.value = cutoff;
		const env = this.ctx.createGain();
		const now = this.ctx.currentTime;
		env.gain.setValueAtTime(volume, now);
		env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
		source.connect(filter).connect(env).connect(this.master);
		source.start();
		source.stop(now + duration);
		source.onended = () => {
			source.disconnect();
			filter.disconnect();
			env.disconnect();
		};
	}
	private tone(from: number, to: number, duration: number, volume: number, point: Point, vocal = false) {
		const osc = this.ctx.createOscillator(),
			env = this.ctx.createGain(),
			space = this.ctx.createPanner(),
			now = this.ctx.currentTime;
		space.refDistance = 12;
		space.positionX.value = point.x;
		space.positionY.value = point.y;
		space.positionZ.value = point.z;
		osc.type = vocal ? "sine" : "triangle";
		if (vocal) {
			const contour = Float32Array.from({ length: 96 }, (_, i) => {
				const f = i / 95;
				const bend = f * f * (3 - 2 * f);
				return from * (to / from) ** bend * (1 + .034 * Math.sin(9 * f) + .009 * Math.sin(59 * f));
			});
			osc.frequency.setValueCurveAtTime(contour, now, duration);
		} else {
			osc.frequency.setValueAtTime(from, now);
			osc.frequency.exponentialRampToValueAtTime(to, now + duration);
		}
		env.gain.setValueAtTime(0.0001, now);
		env.gain.exponentialRampToValueAtTime(volume, now + duration * (vocal ? .23 : .18));
		if (vocal) env.gain.exponentialRampToValueAtTime(volume * .65, now + duration * .67);
		env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
		osc.connect(env).connect(space).connect(this.master);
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
	update(position: number, bridge: boolean, ascending = false) {
		const t = this.ctx.currentTime,
			depth = Math.min(1, position / 5);
		if (!ascending) cameraPose(
			position,
			bridge,
			window.innerWidth / window.innerHeight,
			this.eye,
			this.forward,
		);
		this.forward.sub(this.eye).normalize();
		const listener = this.ctx.listener;
		listener.setPosition(this.eye.x, this.eye.y, this.eye.z);
		listener.setOrientation(this.forward.x, this.forward.y, this.forward.z, 0, 1, 0);
		const underwater = this.under ? position > 0.82 : position > 1.08;
		if (this.enabled && underwater !== this.under && Math.abs(position - this.position) < 1.4)
			this.rustle(0.95, 0.85, 5600);
		const nearStep = !ascending && Math.abs(position - this.position) < 1.4;
		if (this.enabled && nearStep && position >= 7.65 && bridge && !this.inside) {
			this.rustle(0.08, 0.34, 4200);
			this.tone(108, 99, 1, 0.037, screen);
		}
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
		if (on) {
			await this.ctx.resume();
			await this.load;
		}
		if (this.closed) return;
		this.enabled = on;
		this.master.gain.setTargetAtTime(on ? 0.78 : 0, this.ctx.currentTime, 0.035);
	}
	private visibility = () => {
		if (document.hidden) void this.ctx.suspend();
		else if (this.enabled) void this.ctx.resume();
	};
	dispose() {
		this.closed = true;
		document.removeEventListener("visibilitychange", this.visibility);
		window.removeEventListener("artyx:fauna", this.fauna);
		window.removeEventListener("artyx:wind",this.wind);
		window.removeEventListener("artyx:cable",this.cable);
		this.sources.forEach((s) => s.stop());
		void this.ctx.close();
	}
}
