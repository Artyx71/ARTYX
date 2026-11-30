import assert from "node:assert/strict";
import test from "node:test";
import { homePath, normalizePath, VirtualFileSystem, VfsError, vfsLimits } from "../src/widgets/artyx-os/model/vfs.ts";

const systemEntries = [
	{ kind: "directory", path: "/portfolio" },
	{ kind: "text", path: "/portfolio/project.md", content: "ARTYX", app: "github" },
];

function raises(code) {
	return error => error instanceof VfsError && error.code === code;
}

test("Пути нормализуются в пределах виртуального корня", () => {
	assert.equal(normalizePath("notes//./old/../plan.md"), homePath + "/notes/plan.md");
	assert.equal(normalizePath("~/буква-и\u0306.txt", "/portfolio"), homePath + "/буква-й.txt");
	assert.equal(normalizePath("../portfolio", "/home"), "/portfolio");
	for (const path of ["/../file", "~/../../../file", "dir\\file", "dir/\u0000file"]) {
		assert.throws(() => normalizePath(path), raises("INVALID_PATH"));
	}
});

test("Публичные материалы читаются и защищены от записи и перемещения", () => {
	const fs = new VirtualFileSystem(systemEntries);
	assert.equal(fs.read("/portfolio/project.md"), "ARTYX");
	assert.deepEqual(fs.list("/").map(entry => entry.path), ["/home", "/portfolio"]);
	assert.throws(() => fs.write("../../portfolio/project.md", "изменение"), raises("READ_ONLY"));
	assert.throws(() => fs.move("/portfolio/project.md", "my.md"), raises("READ_ONLY"));
	assert.throws(() => fs.remove(homePath, true), raises("READ_ONLY"));
	assert.throws(() => fs.read("/etc/passwd"), raises("NOT_FOUND"));
	fs.copy("/portfolio/project.md", "my.md");
	assert.deepEqual(fs.get("my.md"), { kind: "text", path: homePath + "/my.md", content: "ARTYX" });
});

test("Копирование и перемещение дерева сохраняют содержимое и применяются атомарно", () => {
	const fs = new VirtualFileSystem(systemEntries);
	fs.mkdir("notes");
	fs.write("notes/plan.md", "Глубина и свет");
	fs.touch("notes/plan.md");
	const before = fs.getVersion();
	let revisions = 0;
	const unsubscribe = fs.subscribe(() => revisions++);
	assert.throws(() => fs.move("notes", "notes/moved"), raises("INVALID_PATH"));
	assert.throws(() => fs.remove("notes"), raises("NOT_EMPTY"));
	assert.equal(fs.getVersion(), before);
	fs.copy("notes", "draft");
	fs.move("notes", "archive");
	fs.remove("archive", true);
	assert.equal(revisions, 3);
	assert.equal(fs.read("draft/plan.md"), "Глубина и свет");
	assert.throws(() => fs.get("notes"), raises("NOT_FOUND"));
	assert.throws(() => fs.get("archive"), raises("NOT_FOUND"));
	unsubscribe();
	fs.touch("blank.md");
	assert.equal(revisions, 3);
});

test("Квота учитывает UTF-8, а неверное сохранение оставляет текущее дерево целым", () => {
	const fs = new VirtualFileSystem(systemEntries);
	fs.write("note.txt", "сохранённый текст");
	const previous = fs.serialize();
	assert.throws(() => fs.write("note.txt", "ы".repeat(vfsLimits.documentBytes / 2 + 1)), raises("QUOTA"));
	assert.throws(() => fs.restore([
		{ kind: "text", path: homePath + "/missing/note.txt", content: "сирота" },
	]), raises("INVALID_SNAPSHOT"));
	assert.throws(() => fs.restore([
		{ kind: "text", path: "/portfolio/project.md", content: "подмена" },
	]), raises("INVALID_SNAPSHOT"));
	assert.deepEqual(fs.serialize(), previous);

	const reopened = new VirtualFileSystem(systemEntries);
	reopened.restore(JSON.parse(JSON.stringify(previous)));
	assert.equal(reopened.read("note.txt"), "сохранённый текст");
	reopened.reset();
	assert.deepEqual(reopened.list(homePath), []);
	assert.equal(reopened.read("/portfolio/project.md"), "ARTYX");
});
