import type { AppId } from "./app-ids";

type Directory = { readonly kind: "directory"; readonly path: string };
type TextFile = { readonly kind: "text"; readonly path: string; readonly content: string; readonly app?: AppId };
type ImageFile = { readonly kind: "image"; readonly path: string; readonly asset: string; readonly app?: "editor" };
export type VfsEntry = Directory | TextFile | ImageFile;

type ErrorCode = "INVALID_PATH" | "NOT_FOUND" | "NOT_DIRECTORY" | "NOT_FILE" | "READ_ONLY" |
	"EXISTS" | "NOT_EMPTY" | "QUOTA" | "INVALID_SNAPSHOT";

export class VfsError extends Error {
	readonly code: ErrorCode;
	readonly path: string;

	constructor(code: ErrorCode, path: string) {
		super(`${code}: ${path}`);
		this.name = "VfsError";
		this.code = code;
		this.path = path;
	}
}

export const homePath = "/home/visitor";
export const vfsLimits = { entries: 128, bytes: 256 * 1024, documentBytes: 48 * 1024 } as const;
const encoder = new TextEncoder();
const forbiddenNameCharacters = /[\\\p{Cc}]/u;

export function normalizePath(path: string, cwd = homePath): string {
	const fromHome = path === "~" || path.startsWith("~/");
	const absolute = fromHome ? homePath + path.slice(1) : path.startsWith("/") ? path : `${cwd}/${path}`;
	if (absolute.length > 1024 || forbiddenNameCharacters.test(absolute)) {
		throw new VfsError("INVALID_PATH", path);
	}
	const segments: string[] = [];
	for (const segment of absolute.split("/")) {
		if (!segment || segment === ".") continue;
		if (segment === "..") {
			if (!segments.length) throw new VfsError("INVALID_PATH", path);
			segments.pop();
			continue;
		}
		if (segment.length > 100) throw new VfsError("INVALID_PATH", path);
		segments.push(segment.normalize("NFC"));
	}
	return "/" + segments.join("/");
}

export function fileName(path: string): string {
	return path === "/" ? "/" : path.slice(path.lastIndexOf("/") + 1);
}

function parentPath(path: string): string {
	return path.slice(0, path.lastIndexOf("/")) || "/";
}

function writable(path: string): boolean {
	return path.startsWith(homePath + "/");
}

function requireWritable(path: string) {
	if (!writable(path)) throw new VfsError("READ_ONLY", path);
}

function checkLimits(entries: ReadonlyMap<string, VfsEntry>) {
	if (entries.size > vfsLimits.entries) throw new VfsError("QUOTA", homePath);
	let bytes = 0;
	for (const entry of entries.values()) {
		bytes += encoder.encode(entry.path).length;
		if (entry.kind === "image") bytes += encoder.encode(entry.asset).length;
		if (entry.kind === "text") {
			const size = encoder.encode(entry.content).length;
			if (size > vfsLimits.documentBytes) throw new VfsError("QUOTA", entry.path);
			bytes += size;
		}
	}
	if (bytes > vfsLimits.bytes) throw new VfsError("QUOTA", homePath);
}

export class VirtualFileSystem {
	private readonly system = new Map<string, VfsEntry>(
		["/", "/home", homePath].map(path => [path, { kind: "directory", path }]),
	);
	private files = new Map<string, VfsEntry>();
	private version = 0;
	private readonly listeners = new Set<() => void>();

	constructor(entries: readonly VfsEntry[] = []) {
		for (const entry of entries) {
			const { path } = entry;
			if (normalizePath(path, "/") !== path || this.system.has(path) || writable(path)) {
				throw new VfsError("INVALID_PATH", path);
			}
			this.system.set(path, entry);
		}
		for (const { path } of this.system.values()) {
			if (path !== "/") this.requireDirectory(parentPath(path));
		}
	}

	subscribe = (listener: () => void) => {
		this.listeners.add(listener);
		return () => { this.listeners.delete(listener); };
	};

	getVersion = () => this.version;

	get(path: string, cwd = homePath): VfsEntry {
		const normalized = normalizePath(path, cwd);
		const entry = this.lookup(normalized);
		if (!entry) throw new VfsError("NOT_FOUND", normalized);
		return entry;
	}

	list(path: string, cwd = homePath): VfsEntry[] {
		const normalized = normalizePath(path, cwd);
		this.requireDirectory(normalized);
		return [...this.system.values(), ...this.files.values()].filter(
			entry => entry.path !== normalized && parentPath(entry.path) === normalized,
		);
	}

	read(path: string, cwd = homePath): string {
		const entry = this.get(path, cwd);
		if (entry.kind !== "text") throw new VfsError("NOT_FILE", entry.path);
		return entry.content;
	}

	write(path: string, content: string, cwd = homePath) {
		const normalized = normalizePath(path, cwd);
		requireWritable(normalized);
		this.requireDirectory(parentPath(normalized));
		const entry = this.lookup(normalized);
		if (entry && entry.kind !== "text") throw new VfsError("NOT_FILE", normalized);
		this.commit(new Map(this.files).set(normalized, { kind: "text", path: normalized, content }));
	}

	touch(path: string, cwd = homePath) {
		const normalized = normalizePath(path, cwd);
		requireWritable(normalized);
		const entry = this.lookup(normalized);
		if (!entry) this.write(normalized, "");
		else if (entry.kind !== "text") throw new VfsError("NOT_FILE", normalized);
	}

	mkdir(path: string, cwd = homePath) {
		const normalized = normalizePath(path, cwd);
		requireWritable(normalized);
		this.requireDirectory(parentPath(normalized));
		if (this.lookup(normalized)) throw new VfsError("EXISTS", normalized);
		this.commit(new Map(this.files).set(normalized, { kind: "directory", path: normalized }));
	}

	copy(source: string, destination: string, cwd = homePath) {
		this.transfer(source, destination, cwd, false);
	}

	move(source: string, destination: string, cwd = homePath) {
		this.transfer(source, destination, cwd, true);
	}

	remove(path: string, recursive = false, cwd = homePath) {
		const entry = this.get(path, cwd);
		requireWritable(entry.path);
		const children = this.descendants(entry.path);
		if (children.length && !recursive) throw new VfsError("NOT_EMPTY", entry.path);
		const files = new Map(this.files);
		files.delete(entry.path);
		for (const child of children) files.delete(child.path);
		this.commit(files);
	}

	serialize(): VfsEntry[] {
		return [...this.files.values()];
	}

	restore(snapshot: unknown) {
		if (!Array.isArray(snapshot) || snapshot.length > vfsLimits.entries) {
			throw new VfsError("INVALID_SNAPSHOT", homePath);
		}
		const files = new Map<string, VfsEntry>();
		for (const value of snapshot as unknown[]) {
			if (!value || typeof value !== "object" || !("path" in value) || typeof value.path !== "string" ||
				!writable(value.path) || normalizePath(value.path, "/") !== value.path || files.has(value.path) ||
				!("kind" in value)) {
				throw new VfsError("INVALID_SNAPSHOT", homePath);
			}
			const { path } = value;
			if (value.kind === "directory") files.set(path, { kind: "directory", path });
			else if (value.kind === "text" && "content" in value && typeof value.content === "string") {
				files.set(path, { kind: "text", path, content: value.content });
			} else if (value.kind === "image" && "asset" in value && typeof value.asset === "string" &&
				[...this.system.values()].some(entry => entry.kind === "image" && entry.asset === value.asset)) {
				// Копия хранит только ключ встроенного изображения. Произвольные URL из localStorage не принимаем.
				files.set(path, { kind: "image", path, asset: value.asset });
			} else throw new VfsError("INVALID_SNAPSHOT", path);
		}
		for (const path of files.keys()) {
			const parent = parentPath(path);
			if (parent !== homePath && files.get(parent)?.kind !== "directory") {
				throw new VfsError("INVALID_SNAPSHOT", path);
			}
		}
		this.commit(files);
	}

	reset() {
		this.commit(new Map());
	}

	private lookup(path: string): VfsEntry | undefined {
		return this.files.get(path) ?? this.system.get(path);
	}

	private requireDirectory(path: string) {
		if (this.get(path).kind !== "directory") throw new VfsError("NOT_DIRECTORY", path);
	}

	private descendants(path: string): VfsEntry[] {
		const prefix = path === "/" ? "/" : path + "/";
		return [...this.system.values(), ...this.files.values()].filter(
			entry => entry.path !== path && entry.path.startsWith(prefix),
		);
	}

	private transfer(source: string, target: string, cwd: string, move: boolean) {
		const entry = this.get(source, cwd);
		if (move) requireWritable(entry.path);
		const resolved = normalizePath(target, cwd);
		const destination = this.lookup(resolved)?.kind === "directory"
			? normalizePath(fileName(entry.path), resolved) : resolved;
		requireWritable(destination);
		this.requireDirectory(parentPath(destination));
		if (destination === entry.path || destination.startsWith(entry.path + "/") || entry.path === "/") {
			throw new VfsError("INVALID_PATH", destination);
		}
		const files = new Map(this.files);
		for (const member of [entry, ...this.descendants(entry.path)]) {
			const path = normalizePath(destination + member.path.slice(entry.path.length), "/");
			if (this.lookup(path)) throw new VfsError("EXISTS", path);
			if (member.kind === "directory") files.set(path, { kind: "directory", path });
			else if (member.kind === "image") files.set(path, { kind: "image", path, asset: member.asset });
			else files.set(path, { kind: "text", path, content: member.content });
			if (move) files.delete(member.path);
		}
		this.commit(files);
	}

	private commit(files: Map<string, VfsEntry>) {
		checkLimits(files);
		this.files = files;
		this.version++;
		for (const listener of this.listeners) listener();
	}
}
