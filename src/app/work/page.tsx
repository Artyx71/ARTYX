import { assetPath } from "../../shared/asset";
const projects = [
	["LiveStyleSync", "livestylesync", "Инструмент для работы со стилями в браузере."],
	["DomVisDiff", "DomVisDiff", "Инструмент сравнения визуальных изменений DOM."],
	["Vim Odyssey", "vim-odyssey", "Интерактивное изучение команд Vim."],
];
export default function Work() {
	return (
		<main className="works">
			<a href={assetPath("/")}>← ARTYX</a>
			<h1>Работы</h1>
			<ul>
				{projects.map(([name, slug, desc]) => (
					<li key={slug}>
						<a href={"https://github.com/Artyx71/" + slug}>{name} ↗</a>
						<p>{desc}</p>
					</li>
				))}
			</ul>
		</main>
	);
}
