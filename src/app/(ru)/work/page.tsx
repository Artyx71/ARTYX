import type { Metadata } from "next";
import { assetPath } from "../../../shared/asset";
import { PortfolioShell, projects } from "../../../shared/portfolio";

export const metadata: Metadata = {
	title: "Работы — ARTYX",
	description: "Три проекта и технический кейс ARTYX.",
};

export default function Work() {
	return (
		<PortfolioShell locale="ru" path="/work">
			<a href={assetPath("/")}>← ARTYX</a>
			<h1>Работы</h1>
			<ul>
				{Object.entries(projects).map(([slug, project]) => (
					<li key={slug}>
						<a href={project.url} rel="noreferrer">{project.title} ↗</a>
						<p>{project.ru}</p>
					</li>
				))}
			</ul>
			<nav className="portfolio-internal" aria-label="Подробные описания проектов">
				{Object.entries(projects).map(([slug, project]) => <a key={slug} href={assetPath(`/work/${slug}`)}>{project.title}: описание →</a>)}
			</nav>
		</PortfolioShell>
	);
}
