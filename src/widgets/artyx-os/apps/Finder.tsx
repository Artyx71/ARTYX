"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { archivePath } from "../data/archive";
import { appIds, type AppId } from "../model/app-ids";
import { fileName, homePath, VfsError, type VfsEntry, type VirtualFileSystem } from "../model/vfs";
import "./files.css";

export type FinderProps = {
	fs: VirtualFileSystem;
	locale: "ru" | "en";
	path?: string;
	requestVersion?: number;
	onOpen: (app: AppId, path?: string) => void;
	active: boolean;
	visible: boolean;
};

type SortMode = "name" | "type";
type ViewMode = "list" | "tiles";
type FileDialog = { kind: "create"; entryKind: "file" | "directory" } | { kind: "rename" | "delete"; entry: VfsEntry };

const text = {
	ru: {
		locations: "Места", projects: "Проекты", code: "Код", archive: "Архив", home: "Мои файлы", search: "Поиск в папке",
		list: "Список", tiles: "Плитки", sortName: "По имени", sortType: "По типу", newFile: "Новый файл",
		newFolder: "Новая папка", rename: "Переименовать", remove: "Удалить", open: "Открыть", readOnly: "Только чтение",
		empty: "В этой папке пока нет записей.", name: "Имя", cancel: "Отмена",
		create: "Создать", saveName: "Сохранить имя", confirmDelete: "Удалить запись", file: "Файл", directory: "Папка",
		deleteQuestion: (name: string, directory: boolean) => directory ? `Удалить папку «${name}» и всё её содержимое?` : `Удалить «${name}»?`,
		createFile: "Создать текстовый файл", createDirectory: "Создать папку", renameTitle: (name: string) => `Новое имя для «${name}»`,
		errors: { INVALID_PATH: "Некорректный путь", NOT_FOUND: "Запись не найдена", NOT_DIRECTORY: "Это не папка", NOT_FILE: "Это не файл", READ_ONLY: "Папка доступна только для чтения", EXISTS: "Такая запись уже существует", NOT_EMPTY: "Папка не пуста", QUOTA: "Достигнут лимит файлов или объёма", INVALID_SNAPSHOT: "Некорректный снимок файлов" },
	},
	en: {
		locations: "Locations", projects: "Projects", code: "Code", archive: "Archive", home: "My files", search: "Search this folder",
		list: "List", tiles: "Tiles", sortName: "By name", sortType: "By type", newFile: "New file",
		newFolder: "New folder", rename: "Rename", remove: "Delete", open: "Open", readOnly: "Read only",
		empty: "This folder is empty.", name: "Name", cancel: "Cancel",
		create: "Create", saveName: "Save name", confirmDelete: "Delete entry", file: "File", directory: "Folder",
		deleteQuestion: (name: string, directory: boolean) => directory ? `Delete “${name}” and all of its contents?` : `Delete “${name}”?`,
		createFile: "Create text file", createDirectory: "Create folder", renameTitle: (name: string) => `New name for “${name}”`,
		errors: { INVALID_PATH: "Invalid path", NOT_FOUND: "Entry not found", NOT_DIRECTORY: "Not a folder", NOT_FILE: "Not a file", READ_ONLY: "This folder is read-only", EXISTS: "An entry with that name already exists", NOT_EMPTY: "Folder is not empty", QUOTA: "File count or size limit reached", INVALID_SNAPSHOT: "Invalid file snapshot" },
	},
} as const;

function displayError(fault: unknown, locale: "ru" | "en"): string {
	if (fault instanceof VfsError) return `${text[locale].errors[fault.code]}: ${fault.path}`;
	return locale === "ru" ? "Не удалось выполнить действие." : "The action could not be completed.";
}

function isWritable(path: string) {
	return path === homePath || path.startsWith(`${homePath}/`);
}

function joinPath(directory: string, name: string) {
	return `${directory === "/" ? "" : directory}/${name}`;
}

function initialLocation(fs: VirtualFileSystem, path: string, locale: "ru" | "en") {
	try {
		const entry = fs.get(path);
		const currentPath = entry.kind === "directory" ? entry.path : entry.path.slice(0, entry.path.lastIndexOf("/")) || "/";
		return { path: currentPath, entries: fs.list(currentPath), error: "" };
	} catch (fault) {
		return { path, entries: [] as VfsEntry[], error: displayError(fault, locale) };
	}
}

function validName(value: string) {
	const name = value.trim();
	return Boolean(name) && name !== "." && name !== ".." && name.length <= 100 && !/[/\\\p{Cc}]/u.test(name);
}

function containDialogTab(event: ReactKeyboardEvent<HTMLDivElement>) {
	if (event.key !== "Tab") return;
	const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])")];
	const first = focusable[0], last = focusable.at(-1);
	if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
	else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}

function Icon({ entry }: { entry: VfsEntry }) {
	return <svg className="files-entry-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
		{entry.kind === "directory" ? <><path d="M3.5 6.5h6l2 2H20a1 1 0 0 1 1 1v8.8a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 18.3V7a.5.5 0 0 1 .5-.5Z" /><path d="M3.5 10h17" /></>
			: entry.kind === "image" ? <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8" cy="10" r="1.5" /><path d="m4 18 5-4 3 2 4-5 5 5" /></>
			: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4m-9 4h6m-6 3h6m-6 3h4" /></>}
	</svg>;
}

function crumbs(path: string) {
	const parts = path.split("/").filter(Boolean);
	return [{ title: "/", path: "/" }, ...parts.map((part, index) => ({ title: part, path: `/${parts.slice(0, index + 1).join("/")}` }))];
}

export function Finder({ fs, locale, path, requestVersion, onOpen, active, visible }: FinderProps) {
	const version = useSyncExternalStore(fs.subscribe, fs.getVersion, fs.getVersion);
	const copy = text[locale];
	const starting = useMemo(() => initialLocation(fs, path ?? "/portfolio/projects", locale), [fs, path, locale]);
	const [currentPath, setCurrentPath] = useState(starting.path);
	const [entries, setEntries] = useState<VfsEntry[]>(starting.entries);
	const [selectedPath, setSelectedPath] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [sortMode, setSortMode] = useState<SortMode>("name");
	const [descending, setDescending] = useState(false);
	const [viewMode, setViewMode] = useState<ViewMode>("list");
	const [fault, setFault] = useState(starting.error);
	const [dialog, setDialog] = useState<FileDialog | null>(null);
	const [name, setName] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const cancelRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!path) return;
		try {
			const entry = fs.get(path);
			setQuery("");
			setSelectedPath(null);
			setCurrentPath(entry.kind === "directory" ? entry.path : entry.path.slice(0, entry.path.lastIndexOf("/")) || "/");
		} catch (error) { setFault(displayError(error, locale)); }
	}, [path, requestVersion, fs, locale]);
	useEffect(() => {
		try {
			const entry = fs.get(currentPath);
			if (entry.kind !== "directory") {
				setCurrentPath(entry.path.slice(0, entry.path.lastIndexOf("/")) || "/");
				return;
			}
			setEntries(fs.list(currentPath));
			setFault("");
		} catch (error) {
			setEntries([]);
			setFault(displayError(error, locale));
		}
	}, [currentPath, fs, locale, version]);
	useEffect(() => { if (dialog) { setName(dialog.kind === "rename" ? fileName(dialog.entry.path) : ""); inputRef.current?.focus(); } }, [dialog]);
	useEffect(() => {
		if (!dialog) return;
		if (dialog.kind === "delete") cancelRef.current?.focus();
		const close = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setDialog(null); } };
		window.addEventListener("keydown", close, true);
		return () => window.removeEventListener("keydown", close, true);
	}, [dialog]);
	useEffect(() => {
		if (selectedPath && !entries.some(entry => entry.path === selectedPath)) setSelectedPath(null);
	}, [entries, selectedPath]);

	const selected = entries.find(entry => entry.path === selectedPath) ?? null;
	const sortedEntries = useMemo(() => entries.filter(entry => fileName(entry.path).toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)))
		.sort((left, right) => {
			const leftName = fileName(left.path).toLocaleLowerCase(locale), rightName = fileName(right.path).toLocaleLowerCase(locale);
			const primary = sortMode === "type" ? left.kind.localeCompare(right.kind) || leftName.localeCompare(rightName) : leftName.localeCompare(rightName);
			return primary * (descending ? -1 : 1);
		}), [entries, locale, query, sortMode, descending]);
	const writable = isWritable(currentPath);
	const openEntry = (entry: VfsEntry) => {
		if (entry.kind === "directory") { setCurrentPath(entry.path); setSelectedPath(null); setQuery(""); return; }
		const associated = entry.app && appIds.includes(entry.app) ? entry.app : "editor";
		onOpen(associated, entry.path);
	};
	const goTo = (destination: string) => { setCurrentPath(destination); setSelectedPath(null); setQuery(""); setFault(""); };
	const submitDialog = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!dialog) return;
		setFault("");
		try {
			if (dialog.kind === "create") {
				const destination = joinPath(currentPath, name.trim());
				if (!validName(name)) return setFault(locale === "ru" ? "Введите допустимое имя без разделителей пути." : "Enter a valid name without path separators.");
				if (dialog.entryKind === "directory") fs.mkdir(destination); else fs.touch(destination);
			} else if (dialog.kind === "rename") {
				if (!validName(name)) return setFault(locale === "ru" ? "Введите допустимое имя без разделителей пути." : "Enter a valid name without path separators.");
				fs.move(dialog.entry.path, joinPath(currentPath, name.trim()));
			} else {
				fs.remove(dialog.entry.path, dialog.entry.kind === "directory");
			}
			setDialog(null);
			setName("");
			setSelectedPath(null);
		} catch (error) {
			setFault(displayError(error, locale));
		}
	};
	const currentCrumbs = crumbs(currentPath);
	return <section className={`os-files-shell${active ? " is-active" : ""}`} aria-label={locale === "ru" ? "Файловый менеджер" : "File manager"} aria-hidden={!visible}>
		<aside className="os-files-sidebar">
			<h2>{copy.locations}</h2>
			<button type="button" className={currentPath.startsWith("/portfolio/projects") ? "is-current" : ""} onClick={() => goTo("/portfolio/projects")}><span aria-hidden="true">◫</span>{copy.projects}</button>
			<button type="button" className={currentPath.startsWith("/portfolio/code") ? "is-current" : ""} onClick={() => goTo("/portfolio/code")}><span aria-hidden="true">⌘</span>{copy.code}</button>
			<button type="button" className={currentPath === archivePath ? "is-current" : ""} onClick={() => goTo(archivePath)}><span aria-hidden="true">◇</span>{copy.archive}</button>
			<button type="button" className={currentPath.startsWith(homePath) ? "is-current" : ""} onClick={() => goTo(homePath)}><span aria-hidden="true">⌂</span>{copy.home}</button>
		</aside>
		<div className="os-files-main">
			<div className="os-files-toolbar">
				<nav className="os-files-crumbs" aria-label={locale === "ru" ? "Путь к папке" : "Folder path"}>
					{currentCrumbs.map((crumb, index) => <span className="os-files-crumb" key={crumb.path}>
						{index > 1 && <span aria-hidden="true">/</span>}
						<button type="button" aria-current={index === currentCrumbs.length - 1 ? "location" : undefined} onClick={() => goTo(crumb.path)}>{crumb.title}</button>
					</span>)}
				</nav>
				<label className="os-files-search"><span className="visually-hidden">{copy.search}</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={copy.search} /></label>
			</div>
			<div className="os-files-actions">
				{writable && <>
					<button type="button" onClick={() => setDialog({ kind: "create", entryKind: "file" })}>＋ {copy.newFile}</button>
					<button type="button" onClick={() => setDialog({ kind: "create", entryKind: "directory" })}>＋ {copy.newFolder}</button>
				</>}
				<button type="button" disabled={!selected} onClick={() => selected && openEntry(selected)}>{copy.open}</button>
				{writable && <>
					<button type="button" disabled={!selected} onClick={() => selected && setDialog({ kind: "rename", entry: selected })}>{copy.rename}</button>
					<button type="button" disabled={!selected} onClick={() => selected && setDialog({ kind: "delete", entry: selected })}>{copy.remove}</button>
				</>}
				<label className="os-files-sort"><span className="visually-hidden">{locale === "ru" ? "Сортировка" : "Sort"}</span><select value={sortMode} onChange={event => setSortMode(event.target.value as SortMode)}><option value="name">{copy.sortName}</option><option value="type">{copy.sortType}</option></select></label>
				<button type="button" aria-label={descending ? (locale === "ru" ? "Сортировать по возрастанию" : "Sort ascending") : (locale === "ru" ? "Сортировать по убыванию" : "Sort descending")} onClick={() => setDescending(value => !value)}>{descending ? "↓" : "↑"}</button>
				<div className="os-files-view" role="group" aria-label={locale === "ru" ? "Вид файлов" : "File view"}>
					<button type="button" aria-pressed={viewMode === "list"} aria-label={copy.list} onClick={() => setViewMode("list")}>☷</button>
					<button type="button" aria-pressed={viewMode === "tiles"} aria-label={copy.tiles} onClick={() => setViewMode("tiles")}>▦</button>
				</div>
			</div>
			{fault && !dialog && <p className="os-files-error" role="alert">{fault}</p>}
			{!writable && <p className="os-files-readonly">{copy.readOnly}</p>}
			{!fault && sortedEntries.length === 0 ? <p className="os-files-empty">{copy.empty}</p> : <div className={`os-files-entries ${viewMode}`} role="list" aria-label={currentPath}>
				{sortedEntries.map(entry => {
					const title = fileName(entry.path), isSelected = selectedPath === entry.path;
					return <div key={entry.path} className="os-files-entry-container" role="listitem"><button type="button" className={`os-files-entry${isSelected ? " is-selected" : ""}`} aria-pressed={isSelected}
						aria-label={`${entry.kind === "directory" ? copy.directory : copy.file}: ${title}`}
						onClick={() => setSelectedPath(entry.path)} onDoubleClick={() => openEntry(entry)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); openEntry(entry); } }}>
						<Icon entry={entry} /><span className="os-files-entry-name">{title}</span><span className="os-files-entry-kind">{entry.kind === "directory" ? copy.directory : copy.file}</span>
					</button></div>;
				})}
			</div>}
			{dialog && <div className="os-files-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDialog(null); }}>
				<div className="os-files-dialog" role={dialog.kind === "delete" ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby="os-files-dialog-title" onKeyDown={containDialogTab}>
					<form onSubmit={submitDialog}>
						<h2 id="os-files-dialog-title">{dialog.kind === "create" ? (dialog.entryKind === "file" ? copy.createFile : copy.createDirectory) : dialog.kind === "rename" ? copy.renameTitle(fileName(dialog.entry.path)) : copy.confirmDelete}</h2>
						{dialog.kind === "delete" ? <p>{copy.deleteQuestion(fileName(dialog.entry.path), dialog.entry.kind === "directory")}</p> : <label>{copy.name}<input ref={inputRef} value={name} onChange={event => setName(event.target.value)} autoComplete="off" /></label>}
						{fault && <p className="os-files-error" role="alert">{fault}</p>}
						<div className="os-files-dialog-actions"><button ref={cancelRef} type="button" onClick={() => setDialog(null)}>{copy.cancel}</button><button type="submit" className={dialog.kind === "delete" ? "is-destructive" : ""}>{dialog.kind === "create" ? copy.create : dialog.kind === "rename" ? copy.saveName : copy.confirmDelete}</button></div>
					</form>
				</div>
			</div>}
		</div>
	</section>;
}
