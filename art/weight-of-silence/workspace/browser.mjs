import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { openBrowser } from "../../../scripts/browser.mjs";

const output = process.argv[3] || "review/WS-05/workspace/browser";
await mkdir(output, { recursive: true });
const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/three/three.module.js","three/addons/":"/addons/"}}</script></head><body>
<script type="module">
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(1);
renderer.setSize(innerWidth,innerHeight);
renderer.setClearColor("#020304");
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene=new THREE.Scene();
scene.add(new THREE.HemisphereLight("#b9ccda","#0c0b09",.12));
const assembly=await (await fetch("/assembly.json")).json();
const lamp=new THREE.PointLight("#ffb56a",25,3,2);lamp.position.fromArray(assembly.lampEmission.worldThree);scene.add(lamp);
for(const [x,y,z,intensity] of [[2,3,2,.25],[-2,1,-1,.12]]){
 const light=new THREE.DirectionalLight("#e3ecec",intensity);
 light.position.set(213+x,-173.148+y,-326.4+z);
 light.target.position.set(213,-172.4,-326.4);
 scene.add(light,light.target);
}
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const started=performance.now();
const asset=await loader.loadAsync("/model.glb");
const loaded=performance.now();
asset.scene.position.set(213,-173.148,-326.4);
scene.add(asset.scene);
const camera=new THREE.PerspectiveCamera(49,innerWidth/innerHeight,.045,510);
camera.position.set(213,-172.2,-324.3);camera.lookAt(213,-172.29,-326.55);
await renderer.compileAsync(scene,camera);
renderer.render(scene,camera);
const gpu=renderer.getContext();
const debug=gpu.getExtension("WEBGL_debug_renderer_info");
window.capture={
 renderer:debug?gpu.getParameter(debug.UNMASKED_RENDERER_WEBGL):"unavailable",
 loadDecodeMs:loaded-started,
 preparedMs:performance.now()-started,
 assets:[],
};
asset.scene.traverse(node=>{
 if(!node.isMesh)return;
 const m=node.material;
 window.capture.assets.push({
  name:node.name,
  triangles:node.geometry.index.count/3,
  vertices:node.geometry.getAttribute("position").count,
  material:m.name,
  textures:[m.map,m.normalMap,m.roughnessMap].map(t=>[t?.image?.width,t?.image?.height,t?.colorSpace]),
 });
});
window.capture.pose=async shot=>{
 renderer.setSize(innerWidth,innerHeight);
 camera.aspect=innerWidth/innerHeight;
 camera.fov=shot.fov;
 camera.position.fromArray(shot.eye);
 camera.lookAt(new THREE.Vector3().fromArray(shot.target));
 camera.updateProjectionMatrix();
 const times=[];
 for(let i=0;i<60;i++){
  await new Promise(resolve=>requestAnimationFrame(resolve));
  const start=performance.now();
  renderer.render(scene,camera);
  times.push(performance.now()-start);
 }
 const sorted=times.toSorted((a,b)=>a-b);
 return {renderSubmitMs:{p50:sorted[29],p95:sorted[56]},calls:renderer.info.render.calls,
  triangles:renderer.info.render.triangles,memory:renderer.info.memory,programs:renderer.info.programs.length};
};
window.ready=true;
</script></body></html>`;
const modelPath = process.argv[2] || "review/WS-05/workspace/build/workspace.glb";
const source = await readFile(modelPath);
const server = createServer(async (request, response) => {
	try {
		const url = request.url.split("?")[0];
		let content;
		if (url === "/") {
			response.setHeader("Content-Type", "text/html");
			content = html;
		} else if (url === "/assembly.json") {
            response.setHeader("Content-Type", "application/json");content=await readFile("review/WS-05/workspace/build/assembly-report.json");
        } else if (url === "/model.glb") {
			response.setHeader("Content-Type", "model/gltf-binary");
			content = source;
		} else if (url.startsWith("/three/") && !url.includes("..")) {
			response.setHeader("Content-Type", "text/javascript");
			content = await readFile("node_modules/three/build/" + url.slice(7));
		} else if (url.startsWith("/addons/") && !url.includes("..")) {
			response.setHeader("Content-Type", "text/javascript");
			content = await readFile("node_modules/three/examples/jsm/" + url.slice(8));
		} else {
			response.writeHead(404);
			response.end();
			return;
		}
		response.end(content);
	} catch (error) {
		response.writeHead(500);
		response.end(error.message);
	}
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await openBrowser();
const data = { modelPath, bytes: source.length, sha256: createHash("sha256").update(source).digest("hex"), browser: browser.version(), shots: [], errors: [] };
try {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
	page.on("pageerror", error => data.errors.push(error.message));
	page.on("console", event => { if (event.type() === "error") data.errors.push(event.text()); });
	await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
	await page.waitForFunction(() => window.ready, { timeout: 45000 });
	Object.assign(data, await page.evaluate(() => ({
		renderer: window.capture.renderer, loadDecodeMs: window.capture.loadDecodeMs,
		preparedMs: window.capture.preparedMs, assets: window.capture.assets,
	})));
	const probes = JSON.parse(await readFile("review/WS-05/workspace/camera-probes.json", "utf8"));
	for (const shot of probes.shots) {
		await page.setViewportSize({width:shot.width,height:shot.height});
		const metrics = await page.evaluate(shot => window.capture.pose(shot), shot);
		const path = `${output}/${shot.layout}-${shot.second}.png`;
		await page.screenshot({ path, scale: "css" });
		data.shots.push({ ...shot, path, ...metrics });
	}
	assert.equal(data.errors.length, 0);
	assert.ok(data.assets.some(asset => asset.triangles > 0));
} finally {
	await writeFile(`${output}/report.json`, JSON.stringify(data, null, 2) + "\n");
	await browser.close();
	await new Promise(resolve => server.close(resolve));
}
console.log(data);
