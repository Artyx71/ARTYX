import type { Metadata } from "next";
import { assetPath } from "../../../../shared/asset";
import { PortfolioShell } from "../../../../shared/portfolio";

export const metadata: Metadata = {
	title: "ARTYX — технический кейс",
	description: "Подтверждённая архитектура, решения и локальные измерения интерактивной полярной сцены ARTYX.",
};

export default function ArtyxCase() {
	return (
		<PortfolioShell locale="ru" path="/work/artyx" showContacts>
			<h1>ARTYX</h1>
			<p className="portfolio-lede">Интерактивное погружение в полярный океан: сцена Three.js, маршрут с двумя ветками и доступный HTML fallback.</p>
			<section>
				<h2>Задача</h2>
				<p>Показать полярную экспедицию как прокручиваемую 3D-сцену с непрерывным маршрутом от поверхности к исследовательскому судну и разлому.</p>
			</section>
			<section>
				<h2>Реализация</h2>
				<ul>
					<li>Next.js и React Three Fiber поверх Three.js.</li>
					<li>Нативная прокрутка управляет главами; у люка доступны внутренняя и внешняя ветки.</li>
					<li>HTML-контент, прямые якоря и контакты остаются доступны при отключённом WebGL.</li>
					<li>Cinematic Edition использует адаптированные лицензированные модели и фотограмметрию. В Blender подготовлены скелеты, материалы, веса и анимации для GLB.</li>
					<li>Траектории фауны и реакция стаи вычисляются в браузере. Подводная оптика отдельно учитывает путь света от поверхности и затухание до камеры.</li>
					<li>Для сцены подтверждены две ветки, оба всплытия, повторное погружение и портретная раскладка.</li>
				</ul>
			</section>
			<section>
				<h2>The Weight of Silence</h2>
				<p>За разломом на 115 м экспедиция проходит мимо скульптуры Стража и пересекает вторую водную поверхность. Зеркальная вода отражает освещённый островок отдельным проходом того же WebGL-рендерера.</p>
				<p>На ноутбуке показан живой DOM рабочего стола. Четыре мировых угла экрана задают преобразование перспективы. После растворения окружения интерфейс получает ввод, а WebGL приостанавливается. Действие возврата снова показывает камеру у буя.</p>
				<p>ARTYX OS содержит десять приложений. Finder, Terminal и редактор работают с общей виртуальной файловой системой. Research Lab показывает модели волн, затухания света и косяка, а Music управляет общим аудиодвижком экспедиции.</p>
			</section>
			<section>
				<h2>Измерения</h2>
				<p>В High Fidelity Update худшее измеренное окно на десктопе составило 40,88 FPS и 33,4 мс по p95 интервала кадров. Замер выполнен на Intel UHD в Chromium 158 от сети при 1280×720, DPR 1 и 4× MSAA.</p>
				<p>В Cinematic Edition отдельно измерены отрисовка GPU и работа основного потока браузера. На раскрытии судна основная стоимость приходится на GPU. Симуляция стаи работает на JavaScript.</p>
			</section>
			<section className="portfolio-showreel" aria-labelledby="showreel-heading">
				<h2 id="showreel-heading">Экспедиция в кадрах</h2>
				<p id="showreel-description">Браузерная запись показывает поверхность, горбача, рубку, разлом и оба всплытия по маршруту. Звуковой дорожки нет.</p>
				<video controls preload="none" playsInline poster={assetPath("/portfolio/artyx-showreel.webp")} aria-describedby="showreel-description">
					<source src={assetPath("/portfolio/artyx-showreel.mp4")} type="video/mp4" />
					Ваш браузер не поддерживает видео. Описание экспедиции приведено выше.
				</video>
			</section>
			<p><a href={assetPath("/third-party-notices.txt")}>Источники и лицензии звука и материалов</a></p>
		</PortfolioShell>
	);
}
