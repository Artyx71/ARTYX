import type { Metadata } from "next";
import { siteIcon } from "../../shared/site-icon";
import "../style.css";

export const metadata: Metadata = {
	icons: { icon: siteIcon },
	title: "ARTYX — Andrey Gabaraev",
	description: "An interactive polar ocean experience and verified work by Andrey Gabaraev.",
};

export default function EnglishLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en">
			<body>{children}</body>
		</html>
	);
}
