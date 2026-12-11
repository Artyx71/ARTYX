"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { fileName, homePath, VfsError, type VfsEntry, type VirtualFileSystem } from "../model/vfs";
import { archiveImages, type ArchiveAssets } from "../data/archive";
import { appIds, type AppId } from "../model/app-ids";
import "./files.css";

export type EditorProps = {
	fs: VirtualFileSystem;
	locale: "ru" | "en";
	path?: string;
	requestVersion?: number;
	images: ArchiveAssets;
	onOpen: (app: AppId, path?: string) => void;
	active: boolean;
	visible: boolean;
	sourceUrl?: (path: string) => string | undefined;
};

type TreeEntry = { entry: VfsEntry; children: TreeEntry[] };

const text = {
	ru: {
		files: "Файлы", searchFiles: "Поиск по тексту", noSelection: "Выберите файл в дереве.",
		cannotRead: "Не удалось прочитать файл.", save: "Сохранить", edit: "Изменить", copy: "Копировать", copied: "Скопировано",
		copyFailed: "Буфер обмена недоступен.", source: "Открыть источник", close: "Закрыть вкладку", readOnly: "Только чтение",
		unsaved: "Есть несохранённые изменения.", closeQuestion: (name: string) => `Сохранить изменения в «${name}» перед закрытием?`,
		saveClose: "Сохранить и закрыть", discard: "Закрыть без сохранения", cancel: "Продолжить работу", searchCount: (count: number) => `Совпадений: ${count}`,
		errors: { INVALID_PATH: "Некорректный путь", NOT_FOUND: "Файл не найден", NOT_DIRECTORY: "Это не папка", NOT_FILE: "Это не текстовый файл", READ_ONLY: "Исходники доступны только для чтения", EXISTS: "Запись уже существует", NOT_EMPTY: "Папка не пуста", QUOTA: "Достигнут лимит файлов или объёма", INVALID_SNAPSHOT: "Некорректный снимок файлов" },
	},
	en: {
		files: "Files", searchFiles: "Search in text", noSelection: "Choose a file from the tree.",
		cannotRead: "Could not read the file.", save: "Save", edit: "Edit", copy: "Copy", copied: "Copied",
		copyFailed: "Clipboard is unavailable.", source: "Open source", close: "Close tab", readOnly: "Read only",
		unsaved: "There are unsaved changes.", closeQuestion: (name: string) => `Save changes to “${name}” before closing?`,
		saveClose: "Save and close", discard: "Discard and close", cancel: "Keep editing", searchCount: (count: number) => `Matches: ${count}`,
		errors: { INVALID_PATH: "Invalid path", NOT_FOUND: "File not found", NOT_DIRECTORY: "Not a folder", NOT_FILE: "Not a text file", READ_ONLY: "Source files are read-only", EXISTS: "Entry already exists", NOT_EMPTY: "Folder is not empty", QUOTA: "File count or size limit reached", INVALID_SNAPSHOT: "Invalid file snapshot" },
	},
} as const;

const codeExtensions = new Set(["ts", "tsx", "js", "jsx", "mjs", "cjs", "css", "json", "html", "xml", "py", "rs", "sh", "sql", "md", "yaml", "yml"]);
const keywordPattern = /^(?:as|async|await|break|case|catch|class|const|continue|default|else|export|extends|false|for|from|function|if|import|in|interface|let|new|null|of|return|static|throw|true|try|type|var|while|yield|def|fn|pub|impl|mod|use|self|match|struct|enum)$/u;
const tokenPattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/gu;
const hashCommentPattern = /(#.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/gu;

function errorText(fault: unknown, locale: "ru" | "en") {
	if (fault instanceof VfsError) return `${text[locale].errors[fault.code]}: ${fault.path}`;
	return text[locale].cannotRead;
}

function parentPath(path: string) {
	return path.slice(0, path.lastIndexOf("/")) || "/";
}

function containDialogTab(event: ReactKeyboardEvent<HTMLDivElement>) {
	if (event.key !== "Tab") return;
	const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled])")];
	const first = focusable[0], last = focusable.at(-1);
	if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
	else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}

function initialEditorState(fs: VirtualFileSystem, path: string | undefined, locale: "ru" | "en") {
	try {
		const entry = path ? fs.get(path) : null;
		const treePath = entry ? entry.kind === "directory" ? entry.path : parentPath(entry.path) : "/portfolio/code";
		const selectedPath = entry && entry.kind !== "directory" ? entry.path : null;
		return { treePath, selectedPath, tree: buildTree(fs, treePath), error: "" };
	} catch (fault) {
		return { treePath: path ? parentPath(path) : "/portfolio/code", selectedPath: null, tree: null, error: errorText(fault, locale) };
	}
}

function buildTree(fs: VirtualFileSystem, path: string, depth = 0): TreeEntry {
	const entry = fs.get(path);
	if (entry.kind !== "directory" || depth >= 24) return { entry, children: [] };
	const children = fs.list(path).sort((a, b) => a.kind === b.kind ? fileName(a.path).localeCompare(fileName(b.path)) : a.kind === "directory" ? -1 : 1)
		.map(child => buildTree(fs, child.path, depth + 1));
	return { entry, children };
}

function highlight(content: string, extension: string, query: string): ReactNode {
	if (!codeExtensions.has(extension)) return markSearch(content, query);
	const result: ReactNode[] = [];
	let cursor = 0, index = 0;
	const pattern = extension === "py" || extension === "sh" || extension === "yaml" || extension === "yml" ? hashCommentPattern : tokenPattern;
	for (const match of content.matchAll(pattern)) {
		const start = match.index ?? 0;
		if (start > cursor) result.push(markSearch(content.slice(cursor, start), query, `plain-${index++}`));
		const value = match[0];
		const kind = value.startsWith("//") || value.startsWith("/*") || ((extension === "py" || extension === "sh" || extension === "yaml" || extension === "yml") && value.startsWith("#"))
			? "comment" : /^["'`]/u.test(value) ? "string" : /^\d/u.test(value) ? "number" : keywordPattern.test(value) ? "keyword" : "identifier";
		result.push(<span className={`editor-token token-${kind}`} key={`token-${index++}`}>{markSearch(value, query, `match-${index}`)}</span>);
		cursor = start + value.length;
	}
	if (cursor < content.length) result.push(markSearch(content.slice(cursor), query, `tail-${index}`));
	return result;
}

function markSearch(value: string, query: string, keyPrefix = "search"): ReactNode {
	if (!query.trim()) return value;
	const lower = value.toLocaleLowerCase();
	const needle = query.trim().toLocaleLowerCase();
	const parts: ReactNode[] = [];
	let cursor = 0, index = 0;
	while (true) {
		const found = lower.indexOf(needle, cursor);
		if (found < 0) break;
		if (found > cursor) parts.push(value.slice(cursor, found));
		parts.push(<mark key={`${keyPrefix}-${index++}`}>{value.slice(found, found + needle.length)}</mark>);
		cursor = found + needle.length;
	}
	if (!index) return value;
	if (cursor < value.length) parts.push(value.slice(cursor));
	return parts;
}

function TreeNode({ node, expanded, selectedPath, onToggle, onSelect, depth = 0 }: {
	node: TreeEntry; expanded: ReadonlySet<string>; selectedPath: string | null;
	onToggle: (path: string) => void; onSelect: (entry: VfsEntry) => void; depth?: number;
}) {
	const isDirectory = node.entry.kind === "directory";
	const isExpanded = expanded.has(node.entry.path);
	return <>
		<button type="button" className={`editor-tree-row${selectedPath === node.entry.path ? " is-selected" : ""}`} style={{ "--tree-depth": depth } as React.CSSProperties}
			aria-expanded={isDirectory ? isExpanded : undefined} aria-current={selectedPath === node.entry.path ? "true" : undefined}
			onClick={() => isDirectory ? onToggle(node.entry.path) : onSelect(node.entry)}>
			<span className="editor-tree-chevron" aria-hidden="true">{isDirectory ? isExpanded ? "⌄" : "›" : ""}</span>
			<span aria-hidden="true">{isDirectory ? "▱" : "·"}</span><span className="editor-tree-name">{fileName(node.entry.path)}</span>
		</button>
		{isDirectory && isExpanded && node.children.map(child => <TreeNode key={child.entry.path} node={child} expanded={expanded} selectedPath={selectedPath} onToggle={onToggle} onSelect={onSelect} depth={depth + 1} />)}
	</>;
}

export function Editor({ fs, locale, path, requestVersion, images, onOpen, active, visible, sourceUrl }: EditorProps) {
	const version = useSyncExternalStore(fs.subscribe, fs.getVersion, fs.getVersion);
	const copy = text[locale];
	const initial = useMemo(() => initialEditorState(fs, path, locale), [fs, path, locale]);
	const [treePath, setTreePath] = useState(initial.treePath);
	const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set([initial.treePath, homePath]));
	const [tabs, setTabs] = useState<string[]>(() => initial.selectedPath ? [initial.selectedPath] : []);
	const [selectedPath, setSelectedPath] = useState<string | null>(initial.selectedPath);
	const [drafts, setDrafts] = useState<Record<string, string>>({});
	const [editing, setEditing] = useState(false);
	const [query, setQuery] = useState("");
	const [fault, setFault] = useState("");
	const [clipboardState, setClipboardState] = useState<"idle" | "copied" | "failed">("idle");
	const [pendingClose, setPendingClose] = useState<string | null>(null);
	const [tree, setTree] = useState<TreeEntry | null>(initial.tree);
	const cancelCloseRef = useRef<HTMLButtonElement>(null);

	const open = useCallback((filePath: string) => {
		try {
			const entry = fs.get(filePath);
			if (entry.kind === "directory") {
				setExpanded(previous => new Set(previous).add(entry.path));
				return;
			}
			if (entry.app && appIds.includes(entry.app) && entry.app !== "editor") {
				onOpen(entry.app, entry.path);
				return;
			}
			setTabs(previous => previous.includes(entry.path) ? previous : [...previous, entry.path]);
			setSelectedPath(entry.path);
			setEditing(false);
			setFault("");
			setClipboardState("idle");
		} catch (error) {
			setFault(errorText(error, locale));
		}
	}, [fs, locale, onOpen]);
	useEffect(() => {
		if (!path) return;
		try {
			const entry = fs.get(path);
			const root = entry.kind === "directory" ? entry.path : parentPath(entry.path);
			setTreePath(root);
			setExpanded(previous => new Set(previous).add(root));
			if (entry.kind !== "directory") open(entry.path);
		} catch (error) { setFault(errorText(error, locale)); }
	}, [path, requestVersion, fs, locale, open]);
	useEffect(() => {
		try { setTree(buildTree(fs, treePath)); setFault(""); }
		catch (error) { setTree(null); setFault(errorText(error, locale)); }
	}, [fs, treePath, locale, version]);
	useEffect(() => {
		if (!tabs.includes(selectedPath ?? "")) setSelectedPath(tabs.at(-1) ?? null);
	}, [tabs, selectedPath]);
	useEffect(() => {
		if (!pendingClose) return;
		cancelCloseRef.current?.focus();
		const close = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setPendingClose(null); } };
		window.addEventListener("keydown", close, true);
		return () => window.removeEventListener("keydown", close, true);
	}, [pendingClose]);

	const selectedEntry = selectedPath ? (() => { try { return fs.get(selectedPath); } catch { return null; } })() : null;
	const image = selectedEntry?.kind === "image" ? archiveImages.find(item => item.name === selectedEntry.asset) : undefined;
	const savedContent = selectedEntry?.kind === "text" ? selectedEntry.content : "";
	const content = selectedPath && Object.hasOwn(drafts, selectedPath) ? drafts[selectedPath] : savedContent;
	const writable = Boolean(selectedPath && (selectedPath.startsWith(`${homePath}/`)));
	const dirty = Boolean(selectedPath && Object.hasOwn(drafts, selectedPath) && drafts[selectedPath] !== savedContent);
	const extension = (selectedPath?.split(".").at(-1) ?? "").toLowerCase();
	const matches = useMemo(() => query.trim() ? content.toLocaleLowerCase().split(query.trim().toLocaleLowerCase()).length - 1 : 0, [content, query]);
	const sourceHref = selectedPath ? sourceUrl?.(selectedPath) : undefined;
	const safeSourceHref = sourceHref?.startsWith("https://") ? sourceHref : undefined;

	const save = () => {
		if (!selectedPath || !writable) return;
		try {
			fs.write(selectedPath, content);
			setDrafts(previous => { const next = { ...previous }; delete next[selectedPath]; return next; });
			setEditing(false);
			setFault("");
		} catch (error) { setFault(errorText(error, locale)); }
	};
	const closeTab = (tabPath: string, discard = false) => {
		if (!discard) {
			const entry = (() => { try { return fs.get(tabPath); } catch { return null; } })();
			if (entry?.kind === "text" && Object.hasOwn(drafts, tabPath) && drafts[tabPath] !== entry.content) { setPendingClose(tabPath); return; }
		}
		setTabs(previous => previous.filter(tab => tab !== tabPath));
		setDrafts(previous => { const next = { ...previous }; delete next[tabPath]; return next; });
		if (selectedPath === tabPath) setSelectedPath(tabs.filter(tab => tab !== tabPath).at(-1) ?? null);
		setPendingClose(null);
	};
	const saveAndClose = () => {
		if (!pendingClose) return;
		const entry = (() => { try { return fs.get(pendingClose); } catch { return null; } })();
		if (entry?.kind !== "text") return closeTab(pendingClose, true);
		try { fs.write(pendingClose, drafts[pendingClose] ?? entry.content); closeTab(pendingClose, false); }
		catch (error) { setFault(errorText(error, locale)); }
	};
	const copyContent = async () => {
		try {
			if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
			await navigator.clipboard.writeText(content);
			setClipboardState("copied");
		} catch { setClipboardState("failed"); }
	};
	const toggleDirectory = (directory: string) => setExpanded(previous => {
		const next = new Set(previous);
		if (next.has(directory)) next.delete(directory); else next.add(directory);
		return next;
	});
	const currentName = selectedPath ? fileName(selectedPath) : "";
	return <section className={`os-editor-shell${active ? " is-active" : ""}`} aria-label={locale === "ru" ? "Редактор кода" : "Code editor"} aria-hidden={!visible}>
		<aside className="editor-tree-pane">
			<div className="editor-tree-heading">{copy.files}</div>
			<nav className="editor-tree" aria-label={treePath}>
				{tree ? <TreeNode node={tree} expanded={expanded} selectedPath={selectedPath} onToggle={toggleDirectory} onSelect={entry => open(entry.path)} /> : fault && <p className="editor-tree-error" role="alert">{fault}</p>}
			</nav>
		</aside>
		<div className="editor-main">
			<div className="editor-tabs" role="tablist" aria-label={locale === "ru" ? "Открытые файлы" : "Open files"}>
				{tabs.map(tab => {
					const tabEntry = (() => { try { return fs.get(tab); } catch { return null; } })();
					const tabDirty = tabEntry?.kind === "text" && Object.hasOwn(drafts, tab) && drafts[tab] !== tabEntry.content;
					return <div className={`editor-tab${selectedPath === tab ? " is-selected" : ""}`} key={tab}>
						<button type="button" role="tab" aria-selected={selectedPath === tab} aria-label={`${fileName(tab)}${tabDirty ? (locale === "ru" ? ", есть изменения" : ", unsaved changes") : ""}`} onClick={() => { setSelectedPath(tab); setEditing(false); setFault(""); }}>{tabDirty ? "● " : ""}{fileName(tab)}</button>
						<button type="button" aria-label={`${copy.close}: ${fileName(tab)}`} onClick={() => closeTab(tab)}>×</button>
					</div>;
				})}
			</div>
			{image ? <figure className="editor-preview">
				{images[image.name] ? <img src={images[image.name]} alt={image[locale]} className={image.name === "mark.svg" ? "editor-mark" : undefined} />
					: <p role="status">{copy.cannotRead}</p>}
				<figcaption>{image[locale]}</figcaption>
			</figure> : selectedEntry?.kind === "text" ? <>
				<div className="editor-toolbar">
					<span className="editor-file-path" title={selectedPath ?? ""}>{selectedPath}</span>
					<label className="editor-search"><span className="visually-hidden">{copy.searchFiles}</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={copy.searchFiles} /></label>
					<span className="editor-match-count" aria-live="polite">{query ? copy.searchCount(matches) : ""}</span>
					<button type="button" onClick={copyContent}>{clipboardState === "copied" ? copy.copied : copy.copy}</button>
					{clipboardState === "failed" && <span className="editor-copy-status" role="status">{copy.copyFailed}</span>}
					{safeSourceHref && <a href={safeSourceHref} target="_blank" rel="noopener noreferrer">{copy.source}</a>}
					{writable && !editing && <button type="button" onClick={() => setEditing(true)}>{copy.edit}</button>}
					{writable && editing && <button type="button" disabled={!dirty} onClick={save}>{copy.save}</button>}
					{!writable && <span className="editor-readonly">{copy.readOnly}</span>}
				</div>
				{fault && <p className="editor-error" role="alert">{fault}</p>}
				{dirty && <p className="editor-unsaved" role="status">{copy.unsaved}</p>}
				{editing && writable ? <textarea className="editor-textarea" aria-label={currentName} spellCheck={false} value={content} onChange={event => { if (selectedPath) setDrafts(previous => ({ ...previous, [selectedPath]: event.target.value })); }} />
					: <pre className={extension === "txt" ? "editor-code editor-text" : "editor-code"} tabIndex={0} aria-label={currentName}><code>{highlight(content, extension, query)}</code></pre>}
			</> : <div className="editor-empty">{fault ? <p role="alert">{fault}</p> : <p>{copy.noSelection}</p>}</div>}
		</div>
		{pendingClose && <div className="editor-dialog-backdrop">
			<div className="editor-dialog" role="alertdialog" aria-modal="true" aria-labelledby="editor-close-title" onKeyDown={containDialogTab}>
				<h2 id="editor-close-title">{copy.closeQuestion(fileName(pendingClose))}</h2>
				<div><button ref={cancelCloseRef} type="button" onClick={() => setPendingClose(null)}>{copy.cancel}</button><button type="button" onClick={() => closeTab(pendingClose, true)}>{copy.discard}</button><button type="button" onClick={saveAndClose}>{copy.saveClose}</button></div>
			</div>
		</div>}
	</section>;
}
