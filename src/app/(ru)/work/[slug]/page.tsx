import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PortfolioShell, projects } from "../../../../shared/portfolio";

type Slug = keyof typeof projects;
export function generateStaticParams() {
	return Object.keys(projects).map((slug) => ({ slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
	const { slug } = await params;
	const project = projects[slug as Slug];
	return project ? { title: `${project.title} — ARTYX`, description: project.ru } : {};
}
export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
	const { slug } = await params;
	if (!(slug in projects)) notFound();
	const project = projects[slug as Slug];
	return (
		<PortfolioShell locale="ru" path={`/work/${slug}`}>
			<h1>{project.title}</h1>
			<p className="portfolio-lede">{project.ru}</p>
			<p><a href={project.url} rel="noreferrer">Открыть репозиторий проекта ↗</a></p>
		</PortfolioShell>
	);
}
