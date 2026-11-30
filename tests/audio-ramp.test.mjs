import assert from "node:assert/strict";
import test from "node:test";
import { GainRamp } from "../src/widgets/ocean-experience/audio/GainRamp.ts";

const instrument = value => {
	const events = [];
	const ramp = new GainRamp({
		value,
		cancelScheduledValues: time => events.push(["cancel", time]),
		setValueAtTime: (level, time) => events.push(["set", level, time]),
		linearRampToValueAtTime: (level, time) => events.push(["ramp", level, time]),
	});
	return { ramp, events };
};

test("Фейд при возврате к бую начинается с нуля в момент действия", () => {
	const { ramp, events } = instrument(1);
	ramp.set(0, 0, 1);
	ramp.set(1, 8, 1.15);
	assert.deepEqual(events.slice(-3), [["cancel", 8], ["set", 0, 8], ["ramp", 1, 9.15]]);
});

test("Смена цели в середине фейда сохраняет текущую громкость", () => {
	const { ramp, events } = instrument(0);
	ramp.set(1, 0, 2);
	assert.equal(ramp.set(1, .2, 2), false);
	assert.equal(events.length, 3);
	ramp.set(0, .5, 1);
	assert.deepEqual(events.slice(-3), [["cancel", .5], ["set", .25, .5], ["ramp", 0, 1.5]]);
});
