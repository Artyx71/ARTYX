import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPortfolioProject, PortfolioShell, projects } from "../../../../../shared/portfolio";

export const dynamicParams = false;
export function generateStaticParams() {
	return Object.keys(projects).map((slug) => ({ slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
	const { slug } = await params;
	const project = getPortfolioProject(slug);
	return project ? { title: `${project.title} — ARTYX`, description: project.en } : {};
}
export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
	const { slug } = await params;
	const project = getPortfolioProject(slug);
	if (!project) notFound();
	return (
		<PortfolioShell locale="en" path={`/en/work/${slug}`}>
			<h1>{project.title}</h1>
			<p className="portfolio-lede">{project.en}</p>
			<p><a href={project.url} rel="noreferrer">Open project repository ↗</a></p>
		</PortfolioShell>
	);
}
