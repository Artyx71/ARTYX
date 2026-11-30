import { assetPath } from "./asset";
import { projects, type Locale } from "./portfolio";

const translations = {
	ru: {
		name: "Андрей Габараев", lede: "Избранные проекты", details: "Описание проекта →",
		case: "ARTYX — технический кейс →",
		note: "Next.js, React Three Fiber и Three.js; локально измеренные результаты и сценарии сцены собраны на странице кейса.",
	},
	en: {
		name: "Andrey Gabaraev", lede: "Selected projects", details: "Project details →",
		case: "ARTYX — technical case →",
		note: "Next.js, React Three Fiber, and Three.js; locally measured results and scene checks are described in the case.",
	},
} as const;

export function ResumeContent({ locale }: { locale: Locale }) {
	const copy = translations[locale];
	const prefix = locale === "en" ? "/en" : "";
	return <>
		<h1>{copy.name}</h1>
		<p className="portfolio-lede">{copy.lede}</p>
		<ul>
			{Object.entries(projects).map(([slug, project]) => (
				<li key={slug}>
					<h2><a href={project.url} rel="noreferrer">{project.title} ↗</a></h2>
					<p>{project[locale]}</p>
					<a href={assetPath(`${prefix}/work/${slug}`)}>{copy.details}</a>
				</li>
			))}
		</ul>
		<section className="portfolio-feature">
			<h2><a href={assetPath(`${prefix}/work/artyx`)}>{copy.case}</a></h2>
			<p>{copy.note}</p>
		</section>
	</>;
}
