import assert from "node:assert/strict";
import test from "node:test";
import { homePath, VirtualFileSystem } from "../src/widgets/artyx-os/model/vfs.ts";
import { importTs } from "./import-ts.mjs";

const { completeTerminal, runTerminal } = await importTs("../src/widgets/artyx-os/model/terminal.ts", import.meta.url);

function session() {
	const fs = new VirtualFileSystem([
		{ kind: "directory", path: "/portfolio" },
		{ kind: "directory", path: "/portfolio/projects" },
		{ kind: "text", path: "/portfolio/projects/ARTYX.md", content: "Иммерсивное портфолио" },
	]);
	return { fs, run: (line, cwd = homePath) => runTerminal(line, fs, cwd, "ru") };
}

test("Terminal выполняет файловые команды над одним деревом, включая пути с пробелами", () => {
	const { fs, run } = session();
	assert.deepEqual(run('mkdir "Рабочие записи"'), { type: "none" });
	assert.deepEqual(run('cd "Рабочие записи"'), { type: "cwd", path: homePath + "/Рабочие записи" });
	const cwd = homePath + "/Рабочие записи";
	run("touch day.txt", cwd);
	run("cp /portfolio/projects/ARTYX.md art.md", cwd);
	run("mv art.md final.md", cwd);
	assert.deepEqual(run("ls", cwd), { type: "write", text: "day.txt\nfinal.md" });
	assert.deepEqual(run("cat final.md", cwd), { type: "write", text: "Иммерсивное портфолио" });
	assert.deepEqual(run('rm "Рабочие записи"').error, true);
	assert.deepEqual(run('rm -r "Рабочие записи"'), { type: "none" });
	assert.deepEqual(fs.list(homePath), []);
});

test("Terminal открывает приложения и документы через типизированные действия", () => {
	const { run } = session();
	assert.deepEqual(run("open github"), { type: "open", app: "github" });
	assert.deepEqual(run("open projects"), { type: "open", app: "finder", path: "/portfolio/projects" });
	assert.deepEqual(run("open /portfolio/projects/ARTYX.md"), {
		type: "open", app: "editor", path: "/portfolio/projects/ARTYX.md",
	});
	assert.deepEqual(run("exit"), { type: "exit" });
	assert.deepEqual(run("clear"), { type: "clear" });
	assert.deepEqual(run("whoami"), { type: "write", text: "visitor" });
});

test("Terminal отклоняет попытки записи в публичную область и разбирает кавычки без исполнения", () => {
	const { run } = session();
	assert.equal(run("cat /etc/passwd").error, true);
	assert.equal(run("rm -r /portfolio").error, true);
	assert.equal(run("rm -r").error, true);
	assert.equal(run("node -e 'process.exit()'").error, true);
	assert.equal(run("echo 'незакрытые кавычки").error, true);
	assert.deepEqual(run('echo "рядом с водой"'), { type: "write", text: "рядом с водой" });
});

test("Автодополнение предлагает команды, приложения и существующие пути", () => {
	const { fs } = session();
	fs.mkdir("Рабочие записи");
	assert.deepEqual(completeTerminal("mk", fs, homePath), ["mkdir"]);
	assert.deepEqual(completeTerminal("open git", fs, homePath), ["open github"]);
	assert.deepEqual(completeTerminal("cd Раб", fs, homePath), ['cd "Рабочие записи/"']);
	assert.deepEqual(completeTerminal("cat /portfolio/projects/A", fs, homePath), ["cat /portfolio/projects/ARTYX.md"]);
});
