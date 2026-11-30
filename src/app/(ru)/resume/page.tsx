import type { Metadata } from "next";
import { assetPath } from "../../../shared/asset";
import { PortfolioShell, projects } from "../../../shared/portfolio";

export const metadata: Metadata = {
	title: "Резюме — Андрей Габараев",
	description: "Доступное HTML-представление подтверждённых проектов и технического кейса.",
};

export default function Resume() {
	return (
		<PortfolioShell locale="ru" path="/resume" showContacts>
			<h1>Андрей Габараев</h1>
			<p className="portfolio-lede">Избранные проекты</p>
			<ul>
				{Object.entries(projects).map(([slug, project]) => (
					<li key={slug}>
						<h2><a href={project.url} rel="noreferrer">{project.title} ↗</a></h2>
						<p>{project.ru}</p>
						<a href={assetPath(`/work/${slug}`)}>Описание проекта →</a>
					</li>
				))}
			</ul>
			<section className="portfolio-feature">
				<h2><a href={assetPath("/work/artyx")}>ARTYX — технический кейс →</a></h2>
				<p>Next.js, React Three Fiber и Three.js; локально измеренные результаты и сценарии сцены собраны на странице кейса.</p>
			</section>
		</PortfolioShell>
	);
}
