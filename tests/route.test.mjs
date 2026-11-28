import test from "node:test";
import assert from "node:assert/strict";
import { chapters, isBridge, routeDepth, sceneIndex } from "../src/widgets/ocean-experience/model/route.ts";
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
