export class GainRamp {
	private gain: AudioParam;
	private from: number;
	private to: number;
	private start = 0;
	private end = 0;

	constructor(gain: AudioParam) {
		this.gain = gain;
		this.from = this.to = gain.value;
	}

	set(target: number, time: number, duration: number) {
		if (target === this.to) return false;
		const amount = time >= this.end ? 1 : (time - this.start) / (this.end - this.start);
		this.from += (this.to - this.from) * amount;
		this.to = target;
		this.start = time;
		this.end = time + duration;
		this.gain.cancelScheduledValues(time);
		// Якорь нужен и после завершённого фейда, чтобы новая рампа началась в текущий момент.
		this.gain.setValueAtTime(this.from, time);
		this.gain.linearRampToValueAtTime(target, this.end);
		return true;
	}
}
