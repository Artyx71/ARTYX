import assert from "node:assert/strict";
import test from "node:test";
import { importTs } from "./import-ts.mjs";
const { CueBank, deepCue, scoreRate, scoreSamples } = await importTs("../src/widgets/ocean-experience/audio/score.ts", import.meta.url);

test("Сигнал буя и слои мотива имеют конечные огибающие и запас по пику", () => {
	for (const name of ["beacon", "hull", "stone", "keys", "scope", "key", "calving", "rockfall", "breach", "drop"]) {
		const pcm = scoreSamples(name);
		let peak = 0;
		for (const value of pcm) peak = Math.max(peak, Math.abs(value));
		assert.ok(peak >= .025 && peak < .25, name);
		assert.ok(Math.abs(pcm[0]) < .0001 && Math.abs(pcm.at(-1)) < .0001);
		if (name === "beacon") {
			const crest = pcm.findIndex(x => Math.abs(x) === peak) / scoreRate;
			assert.ok(Math.abs(crest - .06) < .008);
		}
	}
});

test("На второй ватерлинии слышна одна капля между двумя периодами тишины", () => {
	assert.equal(deepCue(49, 50), "stone");
	assert.equal(deepCue(164, 165), "breach");
	assert.equal(deepCue(164, 168), undefined);
	assert.equal(deepCue(169, 170), undefined);
	assert.equal(deepCue(170, 170.4), "drop");
	assert.equal(deepCue(170.5, 173), undefined);
	assert.equal(deepCue(176, 176.2), "keys");
	assert.equal(deepCue(177, 174), undefined);
	assert.equal(deepCue(171, 171), undefined);
	assert.equal(deepCue(90, 177), undefined);
});

test("Повторные импульсы отсеиваются, возврат из фона не доигрывает прежний треск", () => {
	const starts = [], stops = [], releases = [];
	const node = { connect: () => node, disconnect: () => {} };
	const context = {
		currentTime: 3,
		createBuffer: (_channels, length) => ({ getChannelData: () => new Float32Array(length) }),
		createGain: () => ({ ...node, gain: { setTargetAtTime: () => {} } }),
		createBufferSource: () => ({
			...node, start: at => starts.push(at), stop: at => stops.push(at), disconnect: () => releases.push(true),
		}),
	};
	const bank = new CueBank(context, .06);
	bank.play("calving", node, undefined, 1, .094);
	bank.play("calving", node);
	assert.deepEqual(starts, [3.094]);
	bank.clear(true);
	assert.deepEqual(stops, [undefined]);
	assert.equal(releases.length, 1);
	context.currentTime += 30;
	bank.play("calving", node);
	assert.equal(starts.length, 2);
	bank.clear();
	assert.equal(stops.at(-1), 33.05);
});
