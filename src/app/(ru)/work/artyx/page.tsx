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
					<li>Ближние сцены используют полный видимый LOD 0. Ключевые ассеты проходят high-poly pipeline в Blender.</li>
					<li>Для сцены подтверждены две ветки, оба всплытия, повторное погружение и портретная раскладка.</li>
				</ul>
			</section>
			<section>
				<h2>Измерения</h2>
				<p>В худшем измеренном окне на десктопе среднее составило 40,88 FPS. p95 интервала кадров был 33,4 мс.</p>
				<p>Измерение выполнено на Intel UHD с Chromium 158 в режиме Performance от сети при 1280×720, DPR 1, 4× MSAA и полном LOD 0.</p>
				<p>Тест симуляции подтвердил, что стаю разумно оставить на JavaScript. Браузерный профиль не показал повторяемого ограничения CPU, которое оправдывало бы перенос в WASM.</p>
			</section>
			<section className="portfolio-showreel" aria-labelledby="showreel-heading">
				<h2 id="showreel-heading">Экспедиция в кадрах</h2>
				<p id="showreel-description">Видео около 52 секунд показывает поверхность, горбача, рубку, разлом и оба всплытия по маршруту. Звуковой дорожки нет.</p>
				<video controls preload="none" playsInline poster={assetPath("/portfolio/artyx-showreel.webp")} aria-describedby="showreel-description">
					<source src={assetPath("/portfolio/artyx-showreel.mp4")} type="video/mp4" />
					Ваш браузер не поддерживает видео. Описание экспедиции приведено выше.
				</video>
			</section>
			<p><a href={assetPath("/third-party-notices.txt")}>Источники и лицензии звука и материалов</a></p>
		</PortfolioShell>
	);
}
