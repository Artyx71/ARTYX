import type { Metadata } from "next";
import { assetPath } from "../../../../../shared/asset";
import { PortfolioShell } from "../../../../../shared/portfolio";

export const metadata: Metadata = {
	title: "ARTYX — technical case",
	description: "Verified architecture, decisions, and local measurements for the ARTYX interactive polar scene.",
};

export default function ArtyxCase() {
	return (
		<PortfolioShell locale="en" path="/en/work/artyx" showContacts>
			<h1>ARTYX</h1>
			<p className="portfolio-lede">An interactive polar ocean experience: a Three.js scene, a route with two branches, and an accessible HTML fallback.</p>
			<section>
				<h2>Challenge</h2>
				<p>Present a polar expedition as a scroll driven 3D scene, following a continuous route from the surface to a research vessel and a rift.</p>
			</section>
			<section>
				<h2>Implementation</h2>
				<ul>
					<li>Next.js and React Three Fiber on top of Three.js.</li>
					<li>Native scrolling drives chapters; the hatch offers interior and exterior routes.</li>
					<li>HTML content, direct anchors, and contacts remain available without WebGL.</li>
					<li>Close views use the full visible LOD 0. Key assets follow a Blender high-poly pipeline.</li>
					<li>Both route branches, both ascents, repeat dive, and portrait layout have documented checks.</li>
				</ul>
			</section>
			<section>
				<h2>Measurements</h2>
				<p>The slowest measured desktop window averaged 40.88 FPS. Frame interval p95 was 33.4 ms.</p>
				<p>The measurement used Intel UHD with Chromium 158 in plugged in Performance mode at 1280×720, DPR 1, 4× MSAA, and full LOD 0.</p>
				<p>The simulation test supported keeping the school in JavaScript. The browser profile did not find a repeatable CPU bottleneck that justified a WASM port.</p>
			</section>
			<section className="portfolio-showreel" aria-labelledby="showreel-heading">
				<h2 id="showreel-heading">Expedition in frames</h2>
				<p id="showreel-description">This approximately 52 second video shows the surface, humpback whale, wheelhouse, rift, and both ascents along the route. It has no audio track.</p>
				<video controls preload="none" playsInline poster={assetPath("/portfolio/artyx-showreel.webp")} aria-describedby="showreel-description">
					<source src={assetPath("/portfolio/artyx-showreel.mp4")} type="video/mp4" />
					Your browser does not support video. The expedition is described above.
				</video>
			</section>
			<p><a href={assetPath("/third-party-notices.txt")}>Audio and material credits</a></p>
		</PortfolioShell>
	);
}
