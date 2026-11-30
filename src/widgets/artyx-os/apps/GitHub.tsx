"use client";

import { useState } from "react";
import { assetPath } from "../../../shared/asset";
import { projects, type Locale } from "../../../shared/portfolio";
import snapshot from "../data/github.json";
import { examplePath } from "../data/seed";
import type { AppId } from "../model/app-ids";
import { fileName } from "../model/vfs";
import "./github.css";

type Props = {
	locale: Locale;
	path?: string;
	avatar?: string;
	onOpen: (app: AppId, path?: string) => void;
};

const languageNames = [...new Set(snapshot.repositories.flatMap(repo => repo.languages.map(item => item.name)))].sort();
const localeText = {
	ru: {
		snapshot: "Данные на", openProfile: "Профиль на GitHub", repos: "Репозитории", filter: "Поиск репозитория",
		language: "Язык", all: "Все языки", order: "Порядок", recent: "По обновлению", name: "По имени",
		none: "По этому запросу ничего не найдено.", open: "Открыть на GitHub", code: "Исходный код", noDescription: "В репозитории нет описания.",
	},
	en: {
		snapshot: "Snapshot", openProfile: "GitHub profile", repos: "Repositories", filter: "Find a repository",
		language: "Language", all: "All languages", order: "Sort by", recent: "Last updated", name: "Name",
		none: "No repositories match this search.", open: "Open on GitHub", code: "Source code", noDescription: "This repository has no description.",
	},
} as const;

export function GitHub({ locale, path, avatar, onOpen }: Props) {
	const copy = localeText[locale];
	const [query, setQuery] = useState("");
	const [language, setLanguage] = useState("");
	const [order, setOrder] = useState<"name" | "recent">("recent");
	const [selection, setSelection] = useState<string>();
	const needle = query.trim().toLowerCase();
	const matches = snapshot.repositories.filter(repo =>
		(!language || repo.languages.some(item => item.name === language)) &&
		`${repo.name} ${repo.description}`.toLowerCase().includes(needle),
	).sort((a, b) => order === "name" ? a.name.localeCompare(b.name) : Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
	const requested = path ? fileName(path).replace(/\.md$/u, "") : undefined;
	const selected = matches.find(repo => repo.name === (selection ?? requested)) ?? matches[0];
	const project = selected ? Object.values(projects).find(item => item.url.toLowerCase() === selected.url.toLowerCase()) : undefined;
	const snapshotDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" })
		.format(new Date(snapshot.fetchedAt));

	return <div className="artyx-github">
		<header className="artyx-github-profile">
			<img src={avatar ?? assetPath(snapshot.profile.avatar)} alt="" width={56} height={56} />
			<div>
				<h2>{snapshot.profile.name}</h2>
				<p>@{snapshot.profile.login} · {snapshot.profile.bio}</p>
				<a href={snapshot.profile.url}>{copy.openProfile}</a>
			</div>
			<time dateTime={snapshot.fetchedAt}>{copy.snapshot} {snapshotDate}</time>
		</header>
		<div className="artyx-github-filters">
			<input type="search" aria-label={copy.filter} placeholder={copy.filter} value={query} onChange={event => setQuery(event.target.value)} />
			<select aria-label={copy.language} value={language} onChange={event => setLanguage(event.target.value)}>
				<option value="">{copy.all}</option>
				{languageNames.map(name => <option key={name}>{name}</option>)}
			</select>
			<select aria-label={copy.order} value={order} onChange={event => setOrder(event.target.value === "name" ? "name" : "recent")}>
				<option value="recent">{copy.recent}</option>
				<option value="name">{copy.name}</option>
			</select>
		</div>
		{selected ? <div className="artyx-github-repos">
			<nav aria-label={copy.repos}>
				{matches.map(repo => <button key={repo.name} type="button" aria-pressed={repo === selected}
					onClick={() => setSelection(repo.name)}>{repo.name}</button>)}
			</nav>
			<section>
				<h3>{project?.title ?? selected.name}</h3>
				<p>{project?.[locale] ?? (selected.description || copy.noDescription)}</p>
				<ul aria-label={copy.language}>{selected.languages.map(item => <li key={item.name}>{item.name}</li>)}</ul>
				<a href={selected.url}>{copy.open}</a>
				{snapshot.examples.filter(example => example.repository === selected.name).map(example =>
					<button key={example.path} type="button" onClick={() => onOpen("editor", examplePath(example))}>
						{copy.code} · {fileName(example.path)}
					</button>,
				)}
			</section>
		</div> : <p role="status">{copy.none}</p>}
	</div>;
}
