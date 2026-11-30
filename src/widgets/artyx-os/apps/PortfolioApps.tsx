"use client";

import { useRef, useState } from "react";
import { contacts } from "../../../shared/contacts";
import type { Locale } from "../../../shared/portfolio";
import { ResumeContent } from "../../../shared/resume-content";
import "./portfolio-apps.css";

export function ContactsApp({ locale }: { locale: Locale }) {
	const [message, setMessage] = useState("");
	const copy = locale === "ru" ? "Скопировать" : "Copy";
	async function copyAddress(href: string) {
		try {
			await navigator.clipboard.writeText(href.replace(/^mailto:/u, ""));
			setMessage(locale === "ru" ? "Адрес скопирован." : "Address copied.");
		} catch {
			setMessage(locale === "ru" ? "Браузер не разрешил копирование." : "The browser denied clipboard access.");
		}
	}

	return <div className="artyx-portfolio-app">
		<ul className="artyx-contacts-list">
			{contacts.map(([label, href]) => <li key={href}>
				<a href={href}>{label}</a>
				<button type="button" aria-label={`${copy} ${label}`} onClick={() => { void copyAddress(href); }}>{copy}</button>
			</li>)}
		</ul>
		<p role="status">{message}</p>
	</div>;
}

export function ResumeApp({ locale }: { locale: Locale }) {
	const content = useRef<HTMLElement>(null);

	function download() {
		const article = content.current?.cloneNode(true);
		if (!(article instanceof HTMLElement)) return;
		for (const link of article.querySelectorAll<HTMLAnchorElement>("a[href]")) {
			link.href = new URL(link.href, location.href).href;
		}
		const documentHtml = `<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ARTYX — ${locale === "ru" ? "Резюме" : "Résumé"}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:740px;margin:32px auto;padding:0 20px}a{color:#224777}li{margin-block:16px}</style><body>${article.outerHTML}</body></html>`;
		const url = URL.createObjectURL(new Blob([documentHtml], { type: "text/html;charset=utf-8" }));
		const link = document.createElement("a");
		link.href = url;
		link.download = `ARTYX-resume-${locale}.html`;
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	return <div className="artyx-portfolio-app">
		<button type="button" onClick={download}>{locale === "ru" ? "Скачать резюме" : "Download résumé"}</button>
		<article ref={content}><ResumeContent locale={locale} /></article>
	</div>;
}
