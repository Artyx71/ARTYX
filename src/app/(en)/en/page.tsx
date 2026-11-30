import type { Metadata } from "next";
import { PortfolioShell } from "../../../shared/portfolio";

export const metadata: Metadata = {
	title: "ARTYX — Andrey Gabaraev",
	description: "Selected projects and the ARTYX interactive polar ocean case.",
};

export default function EnglishPortfolioHome() {
	return (
		<PortfolioShell locale="en" path="/en">
			<h1>Andrey Gabaraev</h1>
			<p className="portfolio-lede">Selected projects and an interactive polar ocean experience.</p>
		</PortfolioShell>
	);
}
