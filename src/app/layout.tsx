import type { Metadata } from "next";
import "./style.css";
export const metadata: Metadata = {
	title: "ARTYX — Андрей Габараев",
	description: "Интерактивное погружение в полярный океан. Портфолио Андрея Габараева.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="ru">
			<body>{children}</body>
		</html>
	);
}
