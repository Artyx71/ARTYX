import type { Metadata } from "next";
import { siteIcon } from "../../shared/site-icon";
import "../style.css";

export const metadata: Metadata = {
	icons: { icon: siteIcon },
	title: "ARTYX — Андрей Габараев",
	description: "Интерактивное погружение в полярный океан и подтверждённые проекты Андрея Габараева.",
};

export default function RussianLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="ru">
			<body>{children}</body>
		</html>
	);
}
