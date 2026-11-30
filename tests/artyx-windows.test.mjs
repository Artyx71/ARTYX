import assert from "node:assert/strict";
import test from "node:test";
import {
	activeWindow, initialWindows, presentedBounds, updateWindows,
} from "../src/widgets/artyx-os/model/windows.ts";

const desktop = { width: 1200, height: 640, narrow: false };
const mobile = { width: 390, height: 725, narrow: true };

test("Первый вход открывает только Terminal, повторный запуск фокусирует существующее окно", () => {
	let windows = initialWindows(desktop);
	assert.deepEqual(windows.map(window => window.app), ["terminal"]);
	windows = updateWindows(windows, { type: "launch", app: "finder" }, desktop);
	windows = updateWindows(windows, { type: "launch", app: "terminal" }, desktop);
	assert.deepEqual(windows.map(window => window.app), ["finder", "terminal"]);
	assert.equal(activeWindow(windows).app, "terminal");
	windows = updateWindows(windows, { type: "close", app: "terminal" }, desktop);
	assert.equal(activeWindow(windows).app, "finder");
});

test("Сворачивание запоминает разворот и восстанавливает окно через Dock", () => {
	let windows = initialWindows(desktop);
	const normal = windows[0].normalBounds;
	windows = updateWindows(windows, { type: "maximize", app: "terminal" }, desktop);
	assert.deepEqual(presentedBounds(windows[0], desktop), { x: 0, y: 0, width: 1200, height: 640 });
	windows = updateWindows(windows, { type: "minimize", app: "terminal" }, desktop);
	assert.equal(activeWindow(windows), undefined);
	windows = updateWindows(windows, { type: "launch", app: "terminal" }, desktop);
	assert.equal(activeWindow(windows).mode, "maximized");
	windows = updateWindows(windows, { type: "maximize", app: "terminal" }, desktop);
	assert.equal(activeWindow(windows).mode, "normal");
	assert.deepEqual(presentedBounds(windows[0], desktop), normal);
});

test("Окно остаётся в рабочей области при перемещении и изменении размера", () => {
	let windows = initialWindows(desktop);
	windows = updateWindows(windows, { type: "move", app: "terminal", x: 10000, y: -300 }, desktop);
	const moved = windows[0].normalBounds;
	assert.equal(moved.x + moved.width, desktop.width);
	assert.equal(moved.y, 0);
	windows = updateWindows(windows, { type: "resize", app: "terminal", width: 10000, height: 10 }, desktop);
	assert.equal(windows[0].normalBounds.x, moved.x);
	assert.equal(windows[0].normalBounds.width, moved.width);
	assert.equal(windows[0].normalBounds.height, 210);
});

test("Мобильная компоновка заполняет рабочую область и сохраняет настольные размеры", () => {
	const windows = initialWindows(desktop);
	const original = windows[0].normalBounds;
	const reflow = updateWindows(windows, { type: "reflow" }, mobile);
	assert.deepEqual(presentedBounds(reflow[0], mobile), { x: 0, y: 0, width: 390, height: 725 });
	const moved = updateWindows(reflow, { type: "move", app: "terminal", x: 20, y: 10 }, mobile);
	assert.deepEqual(moved[0].normalBounds, original);
	assert.deepEqual(presentedBounds(moved[0], desktop), original);
});
