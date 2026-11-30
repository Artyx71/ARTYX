import type { ReactNode } from "react";
import { assetPath } from "./asset";
import { contacts } from "./contacts";

export type Locale = "ru" | "en";

const copy = {
	ru: {
		work: "Работы",
		case: "Технический кейс",
		resume: "Резюме",
		language: "English",
	},
	en: {
		work: "Work",
		case: "Technical case",
		resume: "Résumé",
		language: "Русский",
	},
} as const;

export function PortfolioShell({
	locale,
	path,
	showContacts = false,
	children,
}: {
	locale: Locale;
	path: string;
	showContacts?: boolean;
	children: ReactNode;
}) {
	const labels = copy[locale];
	const translatedLocale = locale === "ru" ? "en" : "ru";
	const translatedPath = locale === "ru" ? `/en${path}` : path.replace(/^\/en/, "") || "/";
	return (
		<main className="works portfolio">
			<nav className="portfolio-nav" aria-label={locale === "ru" ? "Навигация по портфолио" : "Portfolio navigation"}>
				<a href={assetPath(locale === "ru" ? "/work" : "/en/work")}>{labels.work}</a>
				<a href={assetPath(locale === "ru" ? "/work/artyx" : "/en/work/artyx")}>{labels.case}</a>
				<a href={assetPath(locale === "ru" ? "/resume" : "/en/resume")}>{labels.resume}</a>
				<a href={assetPath(translatedPath)} lang={translatedLocale} hrefLang={translatedLocale}>{labels.language}</a>
			</nav>
			{children}
			{showContacts && <footer className="portfolio-contacts">
				<h2>{locale === "ru" ? "Контакты" : "Contact"}</h2>
				<ul className="links">
					{contacts.map(([label, href]) => <li key={href}><a href={href}>{label}</a></li>)}
				</ul>
			</footer>}
		</main>
	);
}

export const projects = {
	livestylesync: {
		title: "LiveStyleSync",
		ru: "Инструменты для редактирования CSS в браузере с применением изменений к исходным файлам и HMR.",
		en: "Browser based CSS editing that applies changes to source files and uses HMR.",
		url: "https://github.com/Artyx71/livestylesync",
	},
	domvisdiff: {
		title: "DomVisDiff",
		ru: "Chrome Extension для визуального сравнения изображений и структурного сравнения DOM.",
		en: "A Chrome extension for visual image comparison and structural DOM diffing.",
		url: "https://github.com/Artyx71/DomVisDiff",
	},
	vimodyssey: {
		title: "Vim Odyssey",
		ru: "Интерактивная веб-игра для изучения Vim: собственный обработчик команд и задания на клавиатурные сочетания.",
		en: "An interactive Vim learning game with a custom command handler and keyboard based challenges.",
		url: "https://github.com/Artyx71/vim-odyssey",
	},
} as const;

export function getPortfolioProject(slug: string) {
	return Object.hasOwn(projects, slug) ? projects[slug as keyof typeof projects] : undefined;
}
