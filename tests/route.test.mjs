import test from "node:test";
import assert from "node:assert/strict";
import { chapters, isBridge } from "../src/widgets/ocean-experience/model/route.ts";
test("Обе ветки начинаются у общего люка", () => {
	assert.deepEqual(chapters(false).slice(0, 7), chapters(true).slice(0, 7));
	assert.equal(isBridge(""), true);
	assert.equal(isBridge("#exterior"), false);
	assert.equal(chapters(false)[7], "exterior");
	assert.equal(chapters(isBridge("#terminal"))[8], "terminal");
});
