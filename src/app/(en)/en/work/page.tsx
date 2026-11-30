import type { Metadata } from "next";
import { assetPath } from "../../../../shared/asset";
import { PortfolioShell, projects } from "../../../../shared/portfolio";

export const metadata: Metadata = {
	title: "Work — ARTYX",
	description: "Three projects and the ARTYX technical case.",
};

export default function Work() {
	return (
		<PortfolioShell locale="en" path="/en/work">
			<a href={assetPath("/")}>← ARTYX</a>
			<h1>Work</h1>
			<ul>
				{Object.entries(projects).map(([slug, project]) => (
					<li key={slug}>
						<a href={project.url} rel="noreferrer">{project.title} ↗</a>
						<p>{project.en}</p>
					</li>
				))}
			</ul>
			<nav className="portfolio-internal" aria-label="Project details">
				{Object.entries(projects).map(([slug, project]) => <a key={slug} href={assetPath(`/en/work/${slug}`)}>{project.title}: details →</a>)}
			</nav>
		</PortfolioShell>
	);
}
