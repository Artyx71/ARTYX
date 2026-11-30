import type { Metadata } from "next";
import { assetPath } from "../../../../shared/asset";
import { PortfolioShell, projects } from "../../../../shared/portfolio";

export const metadata: Metadata = {
	title: "Résumé — Andrey Gabaraev",
	description: "Accessible HTML résumé of verified projects and the ARTYX technical case.",
};

export default function Resume() {
	return (
		<PortfolioShell locale="en" path="/en/resume" showContacts>
			<h1>Andrey Gabaraev</h1>
			<p className="portfolio-lede">Selected projects</p>
			<ul>
				{Object.entries(projects).map(([slug, project]) => (
					<li key={slug}>
						<h2><a href={project.url} rel="noreferrer">{project.title} ↗</a></h2>
						<p>{project.en}</p>
						<a href={assetPath(`/en/work/${slug}`)}>Project details →</a>
					</li>
				))}
			</ul>
			<section className="portfolio-feature">
				<h2><a href={assetPath("/en/work/artyx")}>ARTYX — technical case →</a></h2>
				<p>Next.js, React Three Fiber, and Three.js; locally measured results and scene checks are described in the case.</p>
			</section>
		</PortfolioShell>
	);
}
