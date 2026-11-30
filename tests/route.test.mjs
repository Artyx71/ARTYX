import test from "node:test";
import assert from "node:assert/strict";
import { chapters, isBridge, routeDepth, sceneIndex } from "../src/widgets/ocean-experience/model/route.ts";
import {
	expeditionCue, expeditionDuration, expeditionReading, expeditionStart, expeditionTime, expeditionViewportRate,
} from "../src/widgets/ocean-experience/model/expedition.ts";
test("Обе ветки начинаются у общего люка", () => {
	assert.deepEqual(chapters(false).slice(0, 7), chapters(true).slice(0, 7));
	assert.equal(isBridge(""), true);
	assert.equal(isBridge("#exterior"), false);
	assert.equal(chapters(false)[7], "exterior");
	assert.equal(chapters(isBridge("#terminal"))[8], "terminal");
});

test("Наружный глубиномер проходит 49, 56, 76 и 115 м в обе стороны", () => {
	const route = chapters(false);
	assert.deepEqual(route.slice(6), ["hatch", "exterior", "shelf", "rift"]);
	for (const id of route.slice(7)) assert.equal(isBridge("#" + id), false);
	for (const [p, depth] of [[6,49],[7,56],[8,76],[8.5,96],[9,115],[8.5,96],[7.5,66],[6,49]]) {
		assert.equal(routeDepth(p, false), depth);
	}
	assert.equal(routeDepth(7.5, true), 49);
	assert.equal(sceneIndex(9, false), 11);
});

test("Продолжение от 115 м определяет главу по скроллу в обоих направлениях", () => {
	const toPosition = (seconds) => expeditionStart + seconds * expeditionViewportRate;
	assert.equal(expeditionTime(expeditionStart - 1), 0);
	assert.equal(expeditionTime(toPosition(expeditionDuration + 1)), expeditionDuration);
	const seconds = [12, 30, 55, 75, 110, 140, 165, 190, 220];
	const expected = ["descent", "monoliths", "guardian", "guardian-face", "void", "unknown", "impossible-surface", "quiet-beyond", "dissolution"];
	const readCues = (times) => times.map((item) => expeditionCue(expeditionTime(toPosition(item))));
	assert.deepEqual(readCues(seconds), expected);
	assert.deepEqual(readCues(seconds.toReversed()), expected.toReversed());
	assert.equal(expeditionCue(expeditionTime(toPosition(24.99))), "descent");
	assert.equal(expeditionCue(expeditionTime(toPosition(25))), "monoliths");
});

test("Глубиномер теряет сигнал и показывает ноль только после второй поверхности", () => {
	assert.equal(expeditionReading(1, 116.9, false), "117 м");
	assert.equal(expeditionReading(80, 207, false), null);
	assert.equal(expeditionReading(140, 203, false), "Сигнал потерян");
	assert.equal(expeditionReading(169, 176, false), "Сигнал потерян");
	assert.equal(expeditionReading(171, 173, true), "0 м");
	assert.equal(expeditionReading(181, 173, true), "0 м");
	assert.equal(expeditionReading(190, 173, true), null);
});
