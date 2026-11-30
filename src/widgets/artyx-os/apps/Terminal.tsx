"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Locale } from "../../../shared/portfolio";
import type { AppId } from "../model/app-ids";
import { completeTerminal, runTerminal } from "../model/terminal";
import { homePath, type VirtualFileSystem } from "../model/vfs";
import "./terminal.css";

type Props = {
	fs: VirtualFileSystem;
	locale: Locale;
	active: boolean;
	onOpen: (app: AppId, path?: string) => void;
	onClose: () => void;
};

type TranscriptRow = { id: number; prompt: string; input: string; output?: string; error?: boolean };
export const initialTerminalLine = "Still becoming";

export function Terminal({ fs, locale, active, onOpen, onClose }: Props) {
	const [cwd, setCwd] = useState(homePath);
	const [input, setInput] = useState("");
	const [transcript, setTranscript] = useState<TranscriptRow[]>([]);
	const [history, setHistory] = useState<string[]>([]);
	const [historyIndex, setHistoryIndex] = useState<number | null>(null);
	const [suggestions, setSuggestions] = useState<string[]>([]);
	const [showInitial, setShowInitial] = useState(true);
	const rowId = useRef(0);
	const field = useRef<HTMLInputElement>(null);
	const scroll = useRef<HTMLDivElement>(null);
	const displayPath = cwd === homePath || cwd.startsWith(homePath + "/") ? "~" + cwd.slice(homePath.length) : cwd;
	const prompt = `visitor@artyx:${displayPath}$`;

	useEffect(() => {
		if (!active) return;
		const focus = requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
		return () => cancelAnimationFrame(focus);
	}, [active]);

	useEffect(() => {
		if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
	}, [transcript.length, suggestions.length]);

	function submit(event: FormEvent) {
		event.preventDefault();
		const command = input.trim();
		if (!command) return;
		const action = runTerminal(command, fs, cwd, locale);
		setInput("");
		setSuggestions([]);
		setHistoryIndex(null);
		setHistory(previous => [...previous.slice(-99), command]);
		if (action.type === "exit") {
			onClose();
			return;
		}
		if (action.type === "clear") {
			setTranscript([]);
			setShowInitial(false);
			return;
		}
		if (action.type === "cwd") setCwd(action.path);
		if (action.type === "open") onOpen(action.app, action.path);
		const row = {
			id: rowId.current++, prompt, input: command,
			output: action.type === "write" ? action.text : undefined,
			error: action.type === "write" && action.error,
		};
		setTranscript(previous => [...previous.slice(-199), row]);
	}

	function handleKey(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key === "Tab" && input.trim()) {
			const options = completeTerminal(input, fs, cwd);
			if (options.length) {
				event.preventDefault();
				if (options.length === 1) setInput(options[0]);
				setSuggestions(options.length > 1 ? options.slice(0, 12) : []);
			}
		}
		if ((event.key === "ArrowUp" || event.key === "ArrowDown") && history.length) {
			event.preventDefault();
			const step = event.key === "ArrowUp" ? -1 : 1;
			const index = Math.max(0, Math.min(history.length, (historyIndex ?? history.length) + step));
			setInput(history[index] ?? "");
			setHistoryIndex(index === history.length ? null : index);
			setSuggestions([]);
		}
	}

	return <div className="artyx-terminal" ref={scroll}>
		{showInitial && <p className="artyx-terminal-opening">{initialTerminalLine}<span aria-hidden="true">_</span></p>}
		<div aria-live="polite" role="log">
			{transcript.map(row => <div key={row.id} className="artyx-terminal-line">
				<div><span className="artyx-terminal-prompt">{row.prompt}</span> {row.input}</div>
				{row.output !== undefined && <pre className={row.error ? "artyx-terminal-error" : undefined}>{row.output}</pre>}
			</div>)}
		</div>
		<form className="artyx-terminal-input" onSubmit={submit}>
			<span className="artyx-terminal-prompt" aria-hidden="true">{prompt}</span>
			<input
				ref={field}
				type="text"
				aria-label={locale === "ru" ? "Ввод команд" : "Command input"}
				autoComplete="off"
				autoCapitalize="none"
				spellCheck={false}
				maxLength={4096}
				value={input}
				onChange={event => {
					setInput(event.target.value);
					setSuggestions([]);
					setHistoryIndex(null);
				}}
				onKeyDown={handleKey}
			/>
		</form>
		{suggestions.length > 0 && <div className="artyx-terminal-completion" aria-live="polite">
			{suggestions.join("\n")}
		</div>}
	</div>;
}
