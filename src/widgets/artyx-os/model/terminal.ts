import type { Locale } from "../../../shared/portfolio";
import { appIds, type AppId } from "./app-ids";
import { fileName, homePath, VfsError, type VirtualFileSystem } from "./vfs";

const syntax = {
	help: [0, 1, "help [command]"],
	pwd: [0, 0, "pwd"],
	ls: [0, 1, "ls [path]"],
	cd: [0, 1, "cd [path]"],
	cat: [1, 1, "cat <file>"],
	echo: [0, Infinity, "echo [text]"],
	clear: [0, 0, "clear"],
	open: [1, 1, "open <app|path>"],
	mkdir: [1, 1, "mkdir <path>"],
	touch: [1, 1, "touch <path>"],
	cp: [2, 2, "cp <source> <destination>"],
	mv: [2, 2, "mv <source> <destination>"],
	rm: [1, 2, "rm [-r] <path>"],
	whoami: [0, 0, "whoami"],
	exit: [0, 0, "exit"],
} as const;

const statements = {
	ru: {
		unfinished: "Закройте кавычки или завершите экранированный аргумент.",
		unknown: "Команда не найдена",
		usage: "Использование",
		errors: {
			INVALID_PATH: "Некорректный путь", NOT_FOUND: "Запись не найдена", NOT_DIRECTORY: "Требуется каталог",
			NOT_FILE: "Требуется текстовый файл", READ_ONLY: "Доступно только чтение", EXISTS: "Запись уже существует",
			NOT_EMPTY: "Каталог содержит файлы. Для удаления дерева укажите -r",
			QUOTA: "Достигнут лимит файлов или объёма", INVALID_SNAPSHOT: "Снимок файлов не прошёл проверку",
		},
	},
	en: {
		unfinished: "Close the quote or finish the escaped argument.",
		unknown: "Command not found",
		usage: "Usage",
		errors: {
			INVALID_PATH: "Invalid path", NOT_FOUND: "Entry not found", NOT_DIRECTORY: "Expected a directory",
			NOT_FILE: "Expected a text file", READ_ONLY: "Read-only location", EXISTS: "Entry already exists",
			NOT_EMPTY: "Directory contains files. Use -r to remove the tree",
			QUOTA: "File count or size limit reached", INVALID_SNAPSHOT: "Invalid file snapshot",
		},
	},
} as const;

type TerminalIntent =
	| { type: "write"; text: string; error?: boolean; glint?: true }
	| { type: "cwd"; path: string }
	| { type: "open"; app: AppId; path?: string }
	| { type: "clear" | "exit" | "none" };

function tokens(line: string): string[] | null {
	const result: string[] = [];
	let value = "";
	let quote = "";
	let started = false;
	let escaping = false;
	for (const character of line) {
		if (escaping) {
			escaping = false;
			value += character;
		} else if (character === "\\" && quote !== "'") {
			started = true;
			escaping = true;
		} else if (quote) {
			if (character === quote) quote = "";
			else value += character;
		} else if (character === "'" || character === '"') {
			started = true;
			quote = character;
		} else if (/\s/u.test(character)) {
			if (started) result.push(value);
			started = false;
			value = "";
		} else {
			started = true;
			value += character;
		}
	}
	if (quote || escaping) return null;
	if (started) result.push(value);
	return result;
}

export function runTerminal(line: string, fs: VirtualFileSystem, cwd: string, locale: Locale): TerminalIntent {
	const copy = statements[locale];
	const parts = tokens(line);
	const error = (text: string): TerminalIntent => ({ type: "write", text, error: true });
	const write = (text: string): TerminalIntent => ({ type: "write", text });
	if (!parts) return error(copy.unfinished);
	const [word, ...args] = parts;
	if (!word) return { type: "none" };
	const name = word.toLowerCase();
	if (name === "dive" && args.length === 1 && args[0] === "--deeper") {
		return { type: "write", text: "You have already reached the bottom. Look around.", glint: true };
	}
	if (!Object.hasOwn(syntax, name)) return error(`${copy.unknown}: ${word}`);
	const command = name as keyof typeof syntax;
	const [minimum, maximum, usage] = syntax[command];
	if (args.length < minimum || args.length > maximum) return error(`${copy.usage}: ${usage}`);
	const [first, second] = args;
	try {
		switch (command) {
			case "help":
				return first
					? Object.hasOwn(syntax, first) ? write(syntax[first as keyof typeof syntax][2])
						: error(`${copy.unknown}: ${first}`)
					: write(Object.values(syntax).map(entry => entry[2]).join("\n"));
			case "pwd": return write(cwd);
			case "whoami": return write("visitor");
			case "echo": return write(args.join(" "));
			case "clear": return { type: "clear" };
			case "exit": return { type: "exit" };
			case "cat": return write(fs.read(first, cwd));
			case "ls":
				return write(fs.list(first || ".", cwd).map(entry =>
					fileName(entry.path) + (entry.kind === "directory" ? "/" : "")).sort().join("\n"));
			case "cd": {
				const entry = fs.get(first || homePath, cwd);
				if (entry.kind !== "directory") throw new VfsError("NOT_DIRECTORY", entry.path);
				return { type: "cwd", path: entry.path };
			}
			case "open": {
				const app = appIds.find(id => id === first.toLowerCase());
				if (app) return { type: "open", app };
				if (first.toLowerCase() === "projects") return { type: "open", app: "finder", path: "/portfolio/projects" };
				const entry = fs.get(first, cwd);
				return entry.kind === "directory" ? { type: "open", app: "finder", path: entry.path }
					: { type: "open", app: entry.app ?? "editor", path: entry.path };
			}
			case "mkdir": fs.mkdir(first, cwd); break;
			case "touch": fs.touch(first, cwd); break;
			case "cp": fs.copy(first, second, cwd); break;
			case "mv": fs.move(first, second, cwd); break;
			case "rm":
				if ((second !== undefined && first !== "-r") || (first === "-r" && second === undefined)) {
					return error(`${copy.usage}: ${usage}`);
				}
				fs.remove(second ?? first, second !== undefined, cwd);
				break;
		}
	} catch (fault) {
		if (!(fault instanceof VfsError)) throw fault;
		return error(`${copy.errors[fault.code]}: ${fault.path}`);
	}
	return { type: "none" };
}

export function completeTerminal(line: string, fs: VirtualFileSystem, cwd: string): string[] {
	const match = line.match(/^(\s*\S+)(\s+)(\S*)$/u);
	if (!match) {
		const prefix = line.trim();
		return Object.keys(syntax).filter(command => command.startsWith(prefix));
	}
	const [, commandText, separator, word] = match;
	const at = word.lastIndexOf("/") + 1;
	const base = word.slice(0, at);
	const prefix = word.slice(at);
	const prepend = commandText + separator;
	const options: string[] = [];
	if (commandText.trim() === "open" && !base) {
		options.push(...[...appIds, "projects"].filter(app => app.startsWith(prefix)).map(app => prepend + app));
	}
	try {
		for (const entry of fs.list(base || ".", cwd)) {
			const name = fileName(entry.path);
			if (!name.startsWith(prefix)) continue;
			const candidate = base + name + (entry.kind === "directory" ? "/" : "");
			options.push(prepend + (/[\s'"]/u.test(candidate) ? JSON.stringify(candidate) : candidate));
		}
	} catch (fault) {
		if (!(fault instanceof VfsError)) throw fault;
	}
	return [...new Set(options)].sort();
}
