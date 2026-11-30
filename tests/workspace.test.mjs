import assert from "node:assert/strict";
import test from "node:test";
import { VirtualFileSystem } from "../src/widgets/artyx-os/model/vfs.ts";
import { initialWindows } from "../src/widgets/artyx-os/model/windows.ts";
import { importTs } from "./import-ts.mjs";

const {
	clearWorkspace, initialPreferences, loadWorkspace, saveWorkspace, workspaceKey,
} = await importTs("../src/widgets/artyx-os/model/workspace.ts", import.meta.url);

function memoryStorage() {
	const items = new Map();
	return {
		getItem: key => items.get(key) ?? null,
		setItem: (key, value) => items.set(key, value),
		removeItem: key => items.delete(key),
	};
}

const start = { preferences: initialPreferences, windows: initialWindows({ width: 1200, height: 640, narrow: false }) };

test("Настройки, оконная раскладка и документы восстанавливаются вместе", () => {
	const storage = memoryStorage();
	const saved = new VirtualFileSystem();
	saved.write("journal.md", "Свет и глубина");
	const workspace = { ...start, preferences: { ...initialPreferences, locale: "en", appearance: "contrast" } };
	assert.equal(saveWorkspace(storage, workspace, saved), true);
	const reopened = new VirtualFileSystem();
	assert.deepEqual(loadWorkspace(storage, reopened), { status: "restored", workspace });
	assert.equal(reopened.read("journal.md"), "Свет и глубина");
	assert.equal(clearWorkspace(storage), true);
	assert.deepEqual(loadWorkspace(storage, reopened), { status: "empty" });
});

test("Новая версия, чужое приложение и повреждённый документ отклоняются целиком", () => {
	const storage = memoryStorage();
	const fs = new VirtualFileSystem();
	fs.write("journal.md", "Текущий текст");
	const snapshot = { version: 1, ...start, documents: [] };
	for (const change of [
		{ version: 2 },
		{ windows: [{ ...start.windows[0], app: "unregistered" }] },
		{ documents: [{ kind: "text", path: "/portfolio/override", content: "x" }] },
	]) {
		storage.setItem(workspaceKey, JSON.stringify({ ...snapshot, ...change }));
		assert.deepEqual(loadWorkspace(storage, fs), { status: "invalid" });
		assert.equal(fs.read("journal.md"), "Текущий текст");
	}
});

test("Отказ браузерного хранилища оставляет рабочий сеанс в памяти", () => {
	const fail = () => { throw new Error("QuotaExceededError"); };
	const storage = { getItem: fail, setItem: fail, removeItem: fail };
	const fs = new VirtualFileSystem();
	fs.touch("unsaved.md");
	assert.deepEqual(loadWorkspace(storage, fs), { status: "unavailable" });
	assert.equal(saveWorkspace(storage, start, fs), false);
	assert.equal(clearWorkspace(storage), false);
	assert.equal(fs.read("unsaved.md"), "");
});
