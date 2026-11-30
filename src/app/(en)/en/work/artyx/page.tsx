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
					<li>Cinematic Edition adapts licensed models and photogrammetry. Blender supplies rigs, skin weights, materials, and animation clips for the GLB exports.</li>
					<li>Wildlife trajectories and the interactive fish school run in the browser. Underwater optics model the path from the surface and the attenuation to the camera separately.</li>
					<li>Both route branches, both ascents, repeat dive, and portrait layout have documented checks.</li>
				</ul>
			</section>
			<section>
				<h2>The Weight of Silence</h2>
				<p>Beyond the 115 m rift, the expedition passes the Guardian sculpture and crosses a second water surface. The same WebGL renderer uses a separate reflection pass for the lamp-lit island.</p>
				<p>The laptop displays the live desktop DOM. Four world-space screen corners define the perspective transform. As the scene dissolves, the desktop takes input and WebGL pauses. Return to Surface restores the camera at the buoy.</p>
				<p>ARTYX OS includes ten applications. Finder, Terminal, and Editor share a virtual filesystem. Research Lab demonstrates waves, light attenuation, and schooling behaviour, and Music uses the expedition’s shared audio engine.</p>
			</section>
			<section>
				<h2>Measurements</h2>
				<p>The slowest measured desktop window in the High Fidelity Update averaged 40.88 FPS, with a p95 frame interval of 33.4 ms. The test used Intel UHD and Chromium 158 on AC power at 1280×720, DPR 1, and 4× MSAA.</p>
				<p>Cinematic Edition profiles GPU rendering and browser main-thread work separately. The wreck reveal is primarily GPU-bound. The schooling simulation runs in JavaScript.</p>
			</section>
			<section className="portfolio-showreel" aria-labelledby="showreel-heading">
				<h2 id="showreel-heading">Expedition in frames</h2>
				<p id="showreel-description">This browser recording shows the surface, humpback whale, wheelhouse, rift, and both ascents along the route. It has no audio track.</p>
				<video controls preload="none" playsInline poster={assetPath("/portfolio/artyx-showreel.webp")} aria-describedby="showreel-description">
					<source src={assetPath("/portfolio/artyx-showreel.mp4")} type="video/mp4" />
					Your browser does not support video. The expedition is described above.
				</video>
			</section>
			<p><a href={assetPath("/third-party-notices.txt")}>Audio and material credits</a></p>
		</PortfolioShell>
	);
}
