import type { Metadata } from "next";
import { PortfolioShell } from "../../../shared/portfolio";
import { ResumeContent } from "../../../shared/resume-content";

export const metadata: Metadata = {
	title: "Резюме — Андрей Габараев",
	description: "Доступное HTML-представление подтверждённых проектов и технического кейса.",
};

export default function Resume() {
	return (
		<PortfolioShell locale="ru" path="/resume" showContacts>
			<ResumeContent locale="ru" />
		</PortfolioShell>
	);
}
