import type { Metadata } from "next";
import { PortfolioShell } from "../../../../shared/portfolio";
import { ResumeContent } from "../../../../shared/resume-content";

export const metadata: Metadata = {
	title: "Résumé — Andrey Gabaraev",
	description: "Accessible HTML résumé of verified projects and the ARTYX technical case.",
};

export default function Resume() {
	return (
		<PortfolioShell locale="en" path="/en/resume" showContacts>
			<ResumeContent locale="en" />
		</PortfolioShell>
	);
}
