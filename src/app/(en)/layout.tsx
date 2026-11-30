import type { Metadata } from "next";
import "../style.css";

export const metadata: Metadata = {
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
