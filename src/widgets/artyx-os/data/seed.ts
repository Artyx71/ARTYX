import { contacts } from "../../../shared/contacts";
import { projects } from "../../../shared/portfolio";
import { cinematicSun } from "../../ocean-experience/scene/environment/cinematic-water";
import { waves } from "../../ocean-experience/scene/water/waves";
import { type VfsEntry, VirtualFileSystem, fileName } from "../model/vfs";
import { archiveEntries } from "./archive";
import snapshot from "./github.json";
import researchSource from "./research-source.json";

export function examplePath(example: (typeof snapshot.examples)[number]): string {
	return `/portfolio/code/${example.repository}/${fileName(example.path)}`;
}

export function sourceForPath(path: string): string | undefined {
	return snapshot.examples.find(example => examplePath(example) === path)?.url;
}

export function createPortfolioFileSystem() {
	const paths = ["/portfolio", "/portfolio/projects", "/portfolio/resume", "/portfolio/github",
		"/portfolio/code", "/portfolio/research", "/portfolio/contacts"];
	const entries: VfsEntry[] = paths.map(path => ({ kind: "directory", path }));
	for (const repo of snapshot.repositories) {
		const cases = Object.values(projects).find(project => project.url.toLowerCase() === repo.url.toLowerCase());
		entries.push({
			kind: "text", path: `/portfolio/projects/${repo.name}.md`, app: "github",
			content: [`# ${cases?.title ?? repo.name}`, cases?.ru, cases?.en, repo.description, repo.url]
				.filter(Boolean).join("\n\n"),
		});
	}
	for (const example of snapshot.examples) {
		const directory = `/portfolio/code/${example.repository}`;
		entries.push({ kind: "directory", path: directory });
		entries.push({ kind: "text", path: examplePath(example), content: example.code, app: "editor" });
		entries.push({ kind: "text", path: directory + "/LICENSE.txt", content: example.licenseText });
	}
	entries.push({
		kind: "text", path: "/portfolio/github/profile.md", app: "github",
		content: [`# ${snapshot.profile.name}`, snapshot.profile.bio, snapshot.profile.url,
			...snapshot.repositories.map(repo => `- ${repo.name} · ${repo.url}`)].join("\n"),
	}, {
		kind: "text", path: "/portfolio/contacts/contacts.md", app: "contacts",
		content: contacts.map(([label, address]) => `- ${label} · ${address}`).join("\n"),
	}, {
		kind: "text", path: "/portfolio/resume/resume.md", app: "resume",
		content: "Резюме ARTYX / ARTYX résumé\n\n/resume\n/en/resume",
	}, {
		kind: "text", path: "/portfolio/research/waves.glsl", app: "editor", content: waves.trim(),
	}, {
		kind: "text", path: "/portfolio/research/optics.glsl", app: "editor", content: cinematicSun.trim(),
	}, {
		kind: "text", path: "/portfolio/research/swarm.ts", app: "editor", content: researchSource.code,
	});
	return new VirtualFileSystem([...entries, ...archiveEntries]);
}
