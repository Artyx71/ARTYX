import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { archiveEntries, archiveImages, archivePath } from "../src/widgets/artyx-os/data/archive.ts";
import { VirtualFileSystem, homePath } from "../src/widgets/artyx-os/model/vfs.ts";
import { importTs } from "./import-ts.mjs";

const { runTerminal, completeTerminal } = await importTs("../src/widgets/artyx-os/model/terminal.ts", import.meta.url);

test("Архив открывается через общую файловую систему и остаётся доступным только для чтения", () => {
	const fs = new VirtualFileSystem(archiveEntries);
	const run = line => runTerminal(line, fs, homePath, "ru");
	assert.deepEqual(run("open " + archivePath), { type: "open", app: "finder", path: archivePath });
	assert.deepEqual(run("cd " + archivePath), { type: "cwd", path: archivePath });
	assert.match(run("ls " + archivePath).text, /mark.svg/);
	assert.match(run("cat " + archivePath + "/still-becoming.txt").text, /dive --deeper/);
	for (const { name } of archiveImages) {
		const path = archivePath + "/" + name;
		assert.deepEqual(run("open " + path), { type: "open", app: "editor", path });
		assert.equal(run("cat " + path).error, true);
		assert.equal(run("rm " + path).error, true);
	}
	assert.deepEqual(fs.serialize(), []);
});

test("Файлы архива воспроизводят кадры из истории ARTYX без перекодирования", async () => {
	for (const { url } of archiveImages) {
		const file = await readFile(new URL("../public" + url, import.meta.url));
		if (url.endsWith(".webp")) {
			const archived = await readFile(new URL("../docs/readme-media/" + url.split("/").at(-1), import.meta.url));
			assert.deepEqual(file, archived);
		} else assert.match(file.toString(), /<svg/);
	}
});

test("Копия архива переживает перезапуск, а подмена ключа изображения в снимке отклоняется", () => {
	const fs = new VirtualFileSystem(archiveEntries);
	fs.copy(archivePath, "saved");
	fs.move("saved/mark.svg", "glyph.svg");
	const records = JSON.parse(JSON.stringify(fs.serialize()));
	const reopened = new VirtualFileSystem(archiveEntries);
	reopened.restore(records);
	assert.equal(reopened.get("glyph.svg").asset, "mark.svg");
	assert.equal(reopened.read("saved/still-becoming.txt"), fs.read(archivePath + "/still-becoming.txt"));
	assert.throws(() => reopened.restore([{ kind: "image", asset: "https://example.net/test", path: homePath + "/x" }]),
		fault => fault.code === "INVALID_SNAPSHOT");
	assert.deepEqual(reopened.serialize(), records);
});

test("Скрытая команда не попадает в подсказки и срабатывает только с точным аргументом", () => {
	const fs = new VirtualFileSystem(archiveEntries);
	for (const locale of ["ru", "en"]) {
		const run = line => runTerminal(line, fs, homePath, locale);
		assert.deepEqual(run("dive --deeper"), { type: "write", text: "You have already reached the bottom. Look around.", glint: true });
		assert.equal(run("dive --deeper more").error, true);
		assert.equal(run("dive").error, true);
		assert.doesNotMatch(run("help").text, /dive/);
		assert.deepEqual(completeTerminal("div", fs, homePath), []);
	}
});
