import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { cpus, release, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { openBrowser } from "../browser.mjs";

const smoke = process.argv.includes("--smoke");
const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const scriptSha256 = createHash("sha256").update(await readFile(new URL(import.meta.url))).digest("hex");
const output = resolve("review/HF-02/browser", smoke ? "smoke" : ".");
const staging = resolve("review/HF-02/staging");
const viewport = { width: 1280, height: 720 };
const paths = [0, 1, 2].map((lod) => ["plain", "meshopt"].map((format) => ({
	lod, format, file: `pilot-lod${lod}${format === "meshopt" ? "-meshopt" : ""}.glb`,
})));
const distances = [2, 5, 10];
const switches = [[0, 1, 3, 0.4], [1, 2, 7, 0.8]];
const settleCount = smoke ? 1 : 12;
const repeatCount = smoke ? 1 : 3;
const repeatContexts = smoke ? 1 : 6;
const decoderPath = "/three/examples/jsm/libs/meshopt_decoder.module.js";
const libraryPaths = [
	"/three/build/three.module.js",
	"/three/build/three.core.js",
	"/three/examples/jsm/loaders/GLTFLoader.js",
	"/three/examples/jsm/utils/BufferGeometryUtils.js",
	"/three/examples/jsm/utils/SkeletonUtils.js",
	decoderPath,
];

function summarize(samples) {
	if (!samples.length) return null;
	const sorted = [...samples].sort((a, b) => a - b);
	const percentile = (p) => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(3);
	return { n: sorted.length, p50: percentile(0.5), p95: percentile(0.95), max: percentile(1) };
}

async function temperatures() {
	const directory = "/sys/class/hwmon";
	for (const entry of await readdir(directory).catch(() => [])) {
		const path = join(directory, entry);
		if ((await readFile(join(path, "name"), "utf8").catch(() => "")).trim() !== "coretemp") continue;
		const celsius = Number(await readFile(join(path, "temp1_input"), "utf8")) / 1000;
		return { packageCelsius: celsius };
	}
	return null;
}

function digest(data) {
	return createHash("sha256").update(data).digest("hex");
}

// Синтетическая плоскость нужна только для проверки самого стенда.
async function smokeFixture(compressed) {
	const data = Buffer.from(new Float32Array([-0.6, 0, -0.4, 0.6, 0, 0.4, 0.6, 0, -0.4]).buffer);
	const names = ["HF02_Panel", "ATTACH_center", "ProbeTriangle"];
	const gltf = {
		asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }],
		nodes: [{ name: names[0], children: [1, 2] }, { name: names[1], translation: [0, 0.065, 0] }, { name: names[2], mesh: 0 }],
		meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
		materials: [{ name: "ProbeMaterial", doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.35, 0.14, 1] } }],
		accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [-0.6, 0, -0.4], max: [0.6, 0, 0.4] }],
		buffers: [{ byteLength: data.length }],
		bufferViews: [{ buffer: 0, byteLength: data.length }],
	};
	let binary = data;
	if (compressed) {
		const { MeshoptEncoder } = await import("meshoptimizer");
		await MeshoptEncoder.ready;
		binary = Buffer.from(MeshoptEncoder.encodeGltfBuffer(data, 3, 12, "ATTRIBUTES"));
		const name = "EXT_meshopt_compression";
		gltf.extensionsUsed = gltf.extensionsRequired = [name];
		gltf.buffers = [{ byteLength: binary.length }, { byteLength: data.length, extensions: { [name]: { fallback: true } } }];
		gltf.bufferViews = [{
			buffer: 1, byteLength: data.length, byteStride: 12,
			extensions: { [name]: { buffer: 0, byteLength: binary.length, byteStride: 12, count: 3, mode: "ATTRIBUTES" } },
		}];
	}
	const json = Buffer.from(JSON.stringify(gltf));
	const padded = (size) => Math.ceil(size / 4) * 4;
	const file = Buffer.alloc(28 + padded(json.length) + padded(binary.length));
	file.write("glTF", 0);
	file.writeUInt32LE(2, 4);
	file.writeUInt32LE(file.length, 8);
	file.writeUInt32LE(padded(json.length), 12);
	file.write("JSON", 16);
	file.fill(32, 20, 20 + padded(json.length));
	json.copy(file, 20);
	const binStart = 20 + padded(json.length);
	file.writeUInt32LE(padded(binary.length), binStart);
	file.write("BIN\0", binStart + 4);
	binary.copy(file, binStart + 8);
	return file;
}

function client(THREE, GLTFLoader, config) {
	const pageStarted = performance.now();
	const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
	renderer.setPixelRatio(1);
	renderer.setSize(innerWidth, innerHeight);
	document.body.appendChild(renderer.domElement);
	const rendererInitMs = performance.now() - pageStarted;
	const gl = renderer.getContext();
	const debug = gl.getExtension("WEBGL_debug_renderer_info");
	const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
	const canvas = renderer.domElement;
	const device = {
		webglVersion: gl.getParameter(gl.VERSION),
		vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
		renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
		buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
		dpr: devicePixelRatio,
		gpuTimer: Boolean(timer),
	};
	const contextEvents = [];
	for (const type of ["webglcontextlost", "webglcontextrestored", "webglcontextcreationerror"]) {
		canvas.addEventListener(type, (event) => contextEvents.push({ type, status: event.statusMessage, at: performance.now() }));
	}
	const scene = new THREE.Scene();
	scene.background = new THREE.Color(0x17242e);
	scene.add(new THREE.HemisphereLight(0xc2def2, 0x8e7763, 1.3));
	for (const [color, intensity, position] of [
		[0xffd2a5, 2.2, [2, 4, 5]],
		[0x8bcaff, 1.8, [-4, 3, -1]],
	]) {
		const light = new THREE.DirectionalLight(color, intensity);
		light.position.fromArray(position);
		scene.add(light);
	}
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 100);
	camera.up.set(0, 0, 1);
	const angle = new THREE.Vector3(0.42, 1, 0.35).normalize();
	function positionCamera(distance) {
		camera.position.copy(angle).multiplyScalar(distance);
		camera.lookAt(0, 0, 0);
		camera.updateMatrixWorld();
	}
	const calls = { buffer: { n: 0, ms: 0 }, texture: { n: 0, ms: 0 } };
	for (const [group, names] of [
		["buffer", ["bufferData", "bufferSubData"]],
		["texture", ["texImage2D", "texSubImage2D", "texImage3D", "texSubImage3D", "texStorage2D", "texStorage3D", "generateMipmap"]],
	]) {
		for (const name of names) {
			const original = gl[name].bind(gl);
			gl[name] = (...args) => {
				const start = performance.now();
				const result = original(...args);
				calls[group].ms += performance.now() - start;
				calls[group].n++;
				return result;
			};
		}
	}
	function uploadDelta(before) {
		return Object.fromEntries(Object.entries(calls).map(([key, item]) => [key, {
			n: item.n - before[key].n, ms: item.ms - before[key].ms,
		}]));
	}
	function status() {
		return { lost: gl.isContextLost(), events: [...contextEvents], error: gl.getError() };
	}
	function resource(path) {
		const entry = performance.getEntriesByName(new URL(path, location.href).href).at(-1);
		return entry ? {
			transferSize: entry.transferSize, encodedBodySize: entry.encodedBodySize,
			decodedBodySize: entry.decodedBodySize, durationMs: entry.duration,
		} : null;
	}
	async function download(path) {
		const start = performance.now();
		const response = await fetch(path, { cache: "no-store" });
		if (!response.ok) throw Error(`GET ${path} · HTTP ${response.status}`);
		const data = await response.arrayBuffer();
		return { data, fetchMs: performance.now() - start, responseBytes: data.byteLength, resource: resource(path) };
	}
	let decoder;
	let decodeCalls = [];
	async function prepareDecoder(path = config.decoderPath) {
		if (decoder) return null;
		const instantiate = WebAssembly.instantiate;
		const wasm = [];
		WebAssembly.instantiate = async function (bytes, ...args) {
			const start = performance.now();
			try {
				return await instantiate.call(WebAssembly, bytes, ...args);
			} finally {
				wasm.push({ ms: performance.now() - start, bytes: bytes.byteLength });
			}
		};
		const start = performance.now();
		try {
			const { MeshoptDecoder } = await import(path);
			const imported = performance.now();
			if (!MeshoptDecoder.supported) throw Error("Браузер не поддерживает Meshopt");
			await MeshoptDecoder.ready;
			decoder = {
				...MeshoptDecoder,
				async decodeGltfBufferAsync(count, stride, source, mode, filter) {
					const start = performance.now();
					const result = await MeshoptDecoder.decodeGltfBufferAsync(count, stride, source, mode, filter);
					decodeCalls.push({ start, end: performance.now(), count, stride, bytes: source.byteLength, mode, filter });
					return result;
				},
			};
			return {
				importMs: imported - start, readyAfterImportMs: performance.now() - imported,
				totalMs: performance.now() - start, wasm, resource: resource(path),
			};
		} finally {
			WebAssembly.instantiate = instantiate;
		}
	}
	async function parse(data) {
		decodeCalls = [];
		const loader = new GLTFLoader();
		if (decoder) loader.setMeshoptDecoder(decoder);
		const started = performance.now();
		const model = await loader.parseAsync(data, location.origin + "/");
		return {
			model, parseMs: performance.now() - started,
			meshopt: decodeCalls.length ? {
				calls: decodeCalls.map(({ start, end, ...call }) => ({ ...call, startMs: start - started, endMs: end - started })),
				envelopeMs: Math.max(...decodeCalls.map(({ end }) => end)) - Math.min(...decodeCalls.map(({ start }) => start)),
			} : null,
		};
	}
	function details({ scene: root, animations, parser }) {
		root.updateMatrixWorld(true);
		const box = new THREE.Box3().setFromObject(root, true);
		const result = {
			bounds: { min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new THREE.Vector3()).toArray() },
			nodes: [],
			meshes: [],
			materials: {},
			textures: [],
			animations: animations.map(({ name, duration }) => ({ name, duration })),
			requiredExtensions: parser.json.extensionsRequired || [],
			compressedViews: (parser.json.bufferViews || []).filter((view) => view.extensions?.EXT_meshopt_compression).length,
		};
		for (const object of root.children) object.traverse((node) => {
			result.nodes.push({ name: node.name, parent: node.parent === root ? null : node.parent.name, matrix: node.matrixWorld.toArray() });
			if (!node.isMesh) return;
			const { geometry, material } = node;
			result.meshes.push({
				name: node.name, material: material.name,
				vertices: geometry.attributes.position.count,
				triangles: (geometry.index?.count ?? geometry.attributes.position.count) / 3,
				attributes: Object.fromEntries(Object.entries(geometry.attributes).sort().map(([name, attribute]) => [name, {
					size: attribute.itemSize, normalized: attribute.normalized, storage: (attribute.array ?? attribute.data.array).constructor.name,
				}])),
			});
			result.materials[material.name] = {
				type: material.type, color: material.color?.toArray(), metalness: material.metalness,
				roughness: material.roughness, side: material.side, transparent: material.transparent,
			};
			for (const [slot, texture] of Object.entries(material)) {
				if (!texture?.isTexture || result.textures.some((entry) => entry.material === material.name && entry.slot === slot)) continue;
				const { image } = texture;
				const bitmap = document.createElement("canvas");
				bitmap.width = image.width;
				bitmap.height = image.height;
				const context = bitmap.getContext("2d", { willReadFrequently: true });
				context.drawImage(image, 0, 0);
				const rgba = context.getImageData(0, 0, image.width, image.height).data;
				let checksum = 2166136261;
				for (const byte of rgba) checksum = Math.imul(checksum ^ byte, 16777619);
				result.textures.push({
					material: material.name, slot, width: image.width, height: image.height,
					colorSpace: texture.colorSpace, channel: texture.channel, name: texture.name,
					checksum: (checksum >>> 0).toString(16).padStart(8, "0"),
				});
			}
		});
		return result;
	}
	function dispose(root) {
		const geometries = new Set(), materials = new Set(), textures = new Set(), images = new Set();
		root.traverse((node) => {
			if (!node.isMesh) return;
			geometries.add(node.geometry);
			materials.add(node.material);
			for (const value of Object.values(node.material)) if (value?.isTexture) textures.add(value);
		});
		for (const texture of textures) images.add(texture.image);
		for (const resource of [...geometries, ...materials, ...textures]) resource.dispose();
		for (const image of images) image.close?.();
	}
	async function poll(read) {
		const deadline = performance.now() + 2000;
		let result;
		do {
			result = read();
			if (result !== undefined) return result;
			await new Promise((resolve) => setTimeout(resolve, 0));
		} while (performance.now() < deadline);
		return null;
	}
	const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())));
	async function firstDraw(root, distance, lookup) {
		scene.add(root);
		positionCamera(distance);
		let before = structuredClone(calls);
		const compileStart = performance.now();
		await renderer.compileAsync(scene, camera);
		const compileMs = performance.now() - compileStart;
		const compileUploads = uploadDelta(before);
		before = structuredClone(calls);
		const query = timer && gl.createQuery();
		if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
		const drawStart = performance.now();
		renderer.render(scene, camera);
		const submitMs = performance.now() - drawStart;
		if (query) gl.endQuery(timer.TIME_ELAPSED_EXT);
		const submitUploads = uploadDelta(before);
		const fenceStart = performance.now();
		const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
		gl.flush();
		const [completed, rafTime] = await Promise.all([
			poll(() => {
				const wait = gl.clientWaitSync(fence, 0, 0);
				if (wait === gl.WAIT_FAILED) throw Error("WebGL fence: WAIT_FAILED");
				if (wait !== gl.TIMEOUT_EXPIRED) return performance.now();
			}),
			raf(),
		]);
		gl.deleteSync(fence);
		let gpuMs = null, disjoint = null;
		if (query) {
			gpuMs = await poll(() => {
				disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
				if (disjoint) return null;
				if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
			});
			gl.deleteQuery(query);
		}
		const draw = {
			compileMs, compileUploads, submitMs, submitUploads,
			fencePollMs: completed === null ? null : completed - fenceStart,
			compileToFenceMs: completed === null ? null : completed - compileStart,
			toNextRafMs: rafTime - drawStart, gpuMs, disjoint, ...renderer.info.render,
			programs: renderer.info.programs.length,
			textures: renderer.info.memory.textures,
		};
		const metrics = lookup ? details(lookup) : undefined;
		scene.remove(root);
		dispose(root);
		return { draw, metrics, context: status() };
	}
	async function trial(path, distance, fullDetails) {
		const { data, ...network } = await download(path);
		const { model, ...parsing } = await parse(data);
		const draw = await firstDraw(model.scene, distance, fullDetails ? model : undefined);
		return { ...network, ...parsing, ...draw };
	}
	async function prepareOffline(path) {
		const { data, ...stats } = await download(path);
		const { data: js, ...dependency } = await download(config.decoderPath);
		const decoderBlob = URL.createObjectURL(new Blob([js], { type: "application/javascript" }));
		window.offlineData = { data, decoderBlob };
		return { ...stats, dependency };
	}
	async function renderOffline() {
		const { data, decoderBlob } = window.offlineData;
		const initialization = await prepareDecoder(decoderBlob);
		URL.revokeObjectURL(decoderBlob);
		const { model, ...parsing } = await parse(data);
		scene.add(model.scene);
		positionCamera(2);
		const frame = snapshot("offline");
		scene.remove(model.scene);
		const metrics = details(model);
		dispose(model.scene);
		return { initialization, ...parsing, frame: frame.stats, metrics, context: status(), online: navigator.onLine };
	}

	const compareCanvas = document.createElement("canvas");
	compareCanvas.width = innerWidth;
	compareCanvas.height = innerHeight;
	const compareContext = compareCanvas.getContext("2d", { willReadFrequently: true });
	function foreground(data, i) {
		return Math.max(
			Math.abs(data[i] - data[0]), Math.abs(data[i + 1] - data[1]), Math.abs(data[i + 2] - data[2]),
		) > 5;
	}
	function snapshot(label) {
		renderer.render(scene, camera);
		compareContext.drawImage(canvas, 0, 0);
		const data = compareContext.getImageData(0, 0, canvas.width, canvas.height).data;
		let left = canvas.width, right = 0, top = canvas.height, bottom = 0, covered = 0;
		for (let i = 0; i < data.length; i += 4) {
			if (!foreground(data, i)) continue;
			covered++;
			const x = (i / 4) % canvas.width, y = Math.floor(i / 4 / canvas.width);
			left = Math.min(left, x);
			right = Math.max(right, x);
			top = Math.min(top, y);
			bottom = Math.max(bottom, y);
		}
		const { triangles, calls } = renderer.info.render;
		return {
			label, stats: { triangles, calls, covered, boundsPx: [left, top, right, bottom] },
			url: compareCanvas.toDataURL("image/png"), data,
		};
	}
	function compare(a, b) {
		let union = 0, intersection = 0, changed = 0, absolute = 0;
		for (let i = 0; i < a.data.length; i += 4) {
			const seenA = foreground(a.data, i), seenB = foreground(b.data, i);
			if (!(seenA || seenB)) continue;
			union++;
			if (seenA && seenB) intersection++;
			let max = 0;
			for (let channel = 0; channel < 3; channel++) {
				const delta = Math.abs(a.data[i + channel] - b.data[i + channel]);
				max = Math.max(max, delta);
				absolute += delta;
			}
			if (max > 5) changed++;
		}
		return {
			intersectionOverUnion: intersection / union,
			changedFractionAbove5of255: changed / union,
			meanAbsoluteRgb8: absolute / (union * 3),
		};
	}
	function dither(root, incoming, progress) {
		const sources = new Map();
		root.traverse((node) => {
			if (!node.isMesh) return;
			const source = node.material;
			if (!sources.has(source)) {
				if (source.transparent || source.alphaTest) throw Error("Дизеринг рассчитан на непрозрачный пилот");
				const clone = source.clone();
				clone.customProgramCacheKey = () => `hf02-screen-door-${incoming}`;
				clone.onBeforeCompile = (shader) => {
					shader.uniforms.lodProgress = progress;
					shader.fragmentShader = "uniform float lodProgress;\n" + shader.fragmentShader.replace(
						"#include <clipping_planes_fragment>",
						`#include <clipping_planes_fragment>
						float mask = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
						if (mask ${incoming ? ">=" : "<"} lodProgress) discard;`,
					);
				};
				sources.set(source, clone);
			}
			node.material = sources.get(source);
		});
		return sources;
	}
	async function visual(paths, distances, switches) {
		// Диагностический свет одинаков для вариантов и применяется только после замеров.
		renderer.toneMappingExposure = 2.1;
		scene.background.setHex(0x41535e);
		const fill = new THREE.DirectionalLight(0xfff2df, 4.5);
		fill.position.set(1.4, 5, 2.1);
		scene.add(fill);
		const edge = new THREE.DirectionalLight(0xe1edff, 6.0);
		edge.position.set(-1.8, 4, -1.2);
		scene.add(edge);
		await prepareDecoder();
		const variants = [];
		for (const pair of paths) {
			const roots = [];
			for (const item of pair) {
				const { data } = await download("/assets/" + item.file);
				roots.push((await parse(data)).model.scene);
			}
			variants.push(roots);
		}
		function single(root, distance, label) {
			positionCamera(distance);
			scene.add(root);
			const shot = snapshot(label);
			scene.remove(root);
			return shot;
		}
		const compact = ({ label, stats, url }) => ({ label, stats, url });
		const formats = distances.map((distance, lod) => {
			const plain = single(variants[lod][0], distance, `LOD ${lod} · RAW · ${distance} м`);
			const meshopt = single(variants[lod][1], distance, `LOD ${lod} · MESHOPT · ${distance} м`);
			return { lod, distance, plain: compact(plain), meshopt: compact(meshopt), difference: compare(plain, meshopt) };
		});
		const transitions = switches.map(([from, to, distance, band]) => {
			const a = variants[from][1], b = variants[to][1];
			const before = single(a, distance, `LOD ${from} · ${distance} м`);
			const after = single(b, distance, `LOD ${to} · ${distance} м`);
			const progress = { value: 0 };
			const materials = [dither(a, false, progress), dither(b, true, progress)];
			const samples = [0, 0.25, 0.5, 0.75, 1].map((mix) => {
				progress.value = mix;
				scene.add(a, b);
				const projection = snapshot(`${distance} м · ${Math.round(mix * 100)}%`);
				positionCamera(distance + (2 * mix - 1) * band);
				const motion = snapshot(`${(distance + (2 * mix - 1) * band).toFixed(1)} м · ${Math.round(mix * 100)}%`);
				positionCamera(distance);
				scene.remove(a, b);
				return {
					mix, projection: compact(projection), motion: compact(motion),
					vsBefore: compare(before, projection), vsAfter: compare(after, projection),
				};
			});
			for (const [i, root] of [a, b].entries()) {
				const reverse = new Map([...materials[i]].map(([source, clone]) => [clone, source]));
				root.traverse((node) => { if (reverse.has(node.material)) node.material = reverse.get(node.material); });
				for (const clone of reverse.keys()) clone.dispose();
			}
			return { from, to, distance, band, before: compact(before), after: compact(after), difference: compare(before, after), samples };
		});
		for (const root of variants.flat()) dispose(root);
		return {
			formats, transitions, context: status(),
			lighting: { exposure: renderer.toneMappingExposure, background: scene.background.getHexString(), additionalDirectionalLights: 2 },
		};
	}
	window.hfAssetProbe = {
		rendererInitMs, device, prepareDecoder, trial, prepareOffline, renderOffline, visual,
	};
}

const html = `<!doctype html>
<meta charset="utf-8">
<link rel="icon" href="data:,">
<style>body{margin:0;background:#17242e}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script>
<script type="module">
	import * as THREE from "three";
	import { GLTFLoader } from "/three/examples/jsm/loaders/GLTFLoader.js";
	(${client.toString()})(THREE, GLTFLoader, ${JSON.stringify({ decoderPath })});
</script>`;

const resources = new Map([
	["/", { bytes: Buffer.from(html), type: "text/html; charset=utf-8" }],
	...await Promise.all(libraryPaths.map(async (path) => [path, {
		bytes: await readFile(join("node_modules", path.slice(1))), type: "application/javascript",
	}])),
	...await Promise.all(paths.flat().map(async ({ file, format }) => ["/assets/" + file, {
		bytes: smoke ? await smokeFixture(format === "meshopt") : await readFile(join(staging, file)),
		type: "model/gltf-binary",
	}])),
]);
const server = createServer((request, response) => {
	const path = new URL(request.url, "http://127.0.0.1").pathname;
	const item = resources.get(path);
	if (request.method !== "GET" || !item) {
		response.writeHead(404);
		response.end();
		return;
	}
	response.writeHead(200, {
		"Content-Type": item.type, "Content-Length": item.bytes.length,
		"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
	});
	response.end(item.bytes);
});
await new Promise((resolve, reject) => {
	server.on("error", reject);
	server.listen(0, "127.0.0.1", resolve);
});
const origin = `http://127.0.0.1:${server.address().port}`;

async function newProbe(browser) {
	const context = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: "block" });
	const page = await context.newPage();
	const diagnostics = { console: [], pageErrors: [], requests: [], blockedExternal: [], failed: [] };
	page.on("console", (msg) => {
		if (["error", "warning"].includes(msg.type())) diagnostics.console.push({ type: msg.type(), text: msg.text() });
	});
	page.on("pageerror", (error) => diagnostics.pageErrors.push(error.message));
	context.on("request", (request) => diagnostics.requests.push(request.url()));
	context.on("requestfailed", (request) => diagnostics.failed.push({ url: request.url(), error: request.failure()?.errorText }));
	await context.route("**/*", (route) => {
		const url = new URL(route.request().url());
		if (url.origin === origin || ["blob:", "data:"].includes(url.protocol)) return route.continue();
		diagnostics.blockedExternal.push(url.href);
		return route.abort();
	});
	const cdpsession = await context.newCDPSession(page);
	const cdpResponses = new Map();
	await cdpsession.send("Network.enable");
	cdpsession.on("Network.responseReceived", ({ requestId, response }) => {
		cdpResponses.set(requestId, {
			url: response.url, status: response.status, fromDiskCache: response.fromDiskCache,
			fromServiceWorker: response.fromServiceWorker,
		});
	});
	cdpsession.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
		const response = cdpResponses.get(requestId);
		if (response) response.encodedDataLength = encodedDataLength;
	});
	await page.goto(origin + "/");
	await page.waitForFunction(() => window.hfAssetProbe !== undefined);
	return { context, page, diagnostics, cdpResponses };
}

function clean({ console, pageErrors, blockedExternal, failed }) {
	return !console.length && !pageErrors.length && !blockedExternal.length && !failed.length;
}

function healthy(context) {
	return context.error === 0 && !context.lost && !context.events.length;
}

function assetPath(file) {
	return "/assets/" + file;
}

function verifyModel(item, row) {
	assert(row.draw.calls > 0 && row.draw.triangles > 0, `Нет видимой геометрии: ${item.file}`);
	assert.equal(row.draw.fencePollMs === null, false, `WebGL fence не сработал: ${item.file}`);
	assert(healthy(row.context), JSON.stringify(row.context));
	assert.equal(Boolean(row.meshopt), item.format === "meshopt", `Вызовы decoder: ${item.file}`);
	assert.equal(row.responseBytes, resources.get(assetPath(item.file)).bytes.length, item.file);
	if (!row.metrics) return;
	const { bounds, nodes, meshes } = row.metrics;
	const marker = nodes.find(({ name }) => name === "ATTACH_center");
	assert(marker, `Маркер отсутствует: ${item.file}`);
	for (const [i, v] of [0, 0.065, 0].entries()) assert(Math.abs(marker.matrix[12 + i] - v) < 0.00001, item.file);
	const root = nodes.find(({ name }) => name === "HF02_Panel");
	assert(root && root.parent === null, `Отсутствует корневой узел: ${item.file}`);
	for (const [i, v] of root.matrix.entries()) assert(Math.abs(v - Number(i % 5 === 0)) < 0.00001, item.file);
	if (!smoke) {
		assert.equal(meshes.length, 1, `Ожидается единый меш панели и болтов: ${item.file}`);
		assert.equal(meshes[0].name, "Panel_mesh", item.file);
		assert.equal(row.draw.triangles, [2844, 860, 412][item.lod], item.file);
		for (const [i, span] of bounds.size.entries()) {
			assert(Math.abs(span - [1.2, 0.088, 0.8][i]) < 0.0001, `Размер ${i}: ${item.file}, ${span}`);
		}
	}
}

async function measure(browser) {
	const rows = [];
	for (let repetition = 0; repetition < settleCount; repetition++) {
		// Меняем порядок форматов и сдвигаем порядок LOD между раундами.
		const offset = [0, 1, 2].map((index) => paths[(index + repetition) % paths.length]);
		const order = repetition % 2 === 0 ? offset.flat() : offset.flatMap((pair) => [...pair].reverse());
		for (const item of order) {
			const { context, page, diagnostics, cdpResponses } = await newProbe(browser);
			try {
				const boot = await page.evaluate(async (format) => {
					const { rendererInitMs, device, prepareDecoder } = window.hfAssetProbe;
					const initialization = format === "meshopt" ? await prepareDecoder() : null;
					return { rendererInitMs, device, initialization };
				}, item.format);
				const trials = [];
				const n = repetition < repeatContexts ? repeatCount + 1 : 1;
				for (let repeat = 0; repeat < n; repeat++) {
					const last = await page.evaluate(([path, distance, metrics]) => window.hfAssetProbe.trial(path, distance, metrics), [
						assetPath(item.file), distances[item.lod], repeat === 0 && repetition === 0,
					]);
					verifyModel(item, last);
					trials.push(last);
				}
				assert(clean(diagnostics), JSON.stringify(diagnostics));
				const response = [...cdpResponses.values()].filter(({ url }) => url === origin + assetPath(item.file));
				assert.equal(response.length, trials.length);
				assert(response.every(({ status, fromDiskCache, fromServiceWorker, encodedDataLength }) =>
					status === 200 && !fromDiskCache && !fromServiceWorker && encodedDataLength > 0,
				));
				rows.push({ ...item, repetition, boot, trials, responses: [...cdpResponses.values()], diagnostics });
			} finally {
				await context.close();
			}
		}
		if (!smoke) console.log(`Раунд ${repetition + 1}/${settleCount}`);
	}
	return rows;
}

async function offline(browser) {
	const { context, page, diagnostics } = await newProbe(browser);
	try {
		const preload = await page.evaluate((path) => window.hfAssetProbe.prepareOffline(path), assetPath(paths[0][1].file));
		await context.setOffline(true);
		const canary = await page.evaluate(async () => {
			try {
				await fetch("/?offline-canary=1", { cache: "no-store" });
				return false;
			} catch {
				return !navigator.onLine;
			}
		});
		assert(canary, "Отключение сети не подтверждено контрольным HTTP-запросом");
		const failed = diagnostics.failed.slice();
		assert.equal(failed.length, 1);
		assert.match(failed[0].url, /offline-canary/);
		const mark = diagnostics.requests.length;
		const result = await page.evaluate(() => window.hfAssetProbe.renderOffline());
		const requests = diagnostics.requests.slice(mark);
		assert.equal(result.online, false);
		assert(result.meshopt?.calls.length && result.initialization.wasm.length > 0, "Декодер не инициализирован offline");
		assert(result.frame.covered > 0 && healthy(result.context), "Нет видимого кадра offline");
		assert.deepEqual(requests.filter((url) => /^https?:/.test(url)), [], JSON.stringify(requests));
		const errors = diagnostics.console.filter(({ text }) => !text.includes("ERR_INTERNET_DISCONNECTED"));
		assert(clean({ ...diagnostics, console: errors, failed: diagnostics.failed.slice(failed.length) }), JSON.stringify(diagnostics));
		return { preload, result, diagnostics, offlineCanaryFailed: canary, requestsAfterCanary: requests };
	} finally {
		await context.close();
	}
}

async function sheet(page, frames, columns, name, cropSize, tileWidth = 320) {
	const data = await page.evaluate(async ({ frames, columns, cropSize, tileWidth }) => {
		const tile = { width: tileWidth, height: tileWidth * 9 / 16, label: 26 };
		const canvas = document.createElement("canvas");
		canvas.width = columns * tile.width;
		canvas.height = Math.ceil(frames.length / columns) * (tile.height + tile.label);
		const ctx = canvas.getContext("2d");
		ctx.fillStyle = "#10202a";
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.font = "14px sans-serif";
		ctx.fillStyle = "#eaf3f7";
		for (const [index, frame] of frames.entries()) {
			const image = new Image();
			image.src = frame.url;
			await image.decode();
			const x = (index % columns) * tile.width, y = Math.floor(index / columns) * (tile.height + tile.label);
			const w = cropSize ? cropSize * tile.width / tile.height : image.width;
			const h = cropSize || image.height;
			ctx.drawImage(image, (image.width - w) / 2, (image.height - h) / 2, w, h, x, y, tile.width, tile.height);
			ctx.fillText(frame.label, x + 10, y + tile.height + 17);
		}
		return canvas.toDataURL("image/jpeg", 0.92);
	}, { frames, columns, cropSize, tileWidth });
	await writeFile(join(output, name), Buffer.from(data.split(",")[1], "base64"));
}

async function compareVisual(browser) {
	const { context, page, diagnostics } = await newProbe(browser);
	try {
		const result = await page.evaluate(([paths, distances, switches]) => window.hfAssetProbe.visual(paths, distances, switches), [paths, distances, switches]);
		assert(clean(diagnostics), JSON.stringify(diagnostics));
		assert(healthy(result.context));
		const strip = ({ label, stats }) => {
			assert(stats.covered > 0 && stats.triangles > 0, `Пустой кадр: ${label}`);
			return { label, stats };
		};
		await sheet(page, result.formats.flatMap(({ plain, meshopt }) => [plain, meshopt]), 2, "formats.jpg");
		const { plain, meshopt } = result.formats[0];
		await sheet(page, [plain, meshopt], 2, "close-material.jpg", 470, 480);
		await sheet(page, result.transitions.flatMap(({ samples }) => samples.map(({ projection }) => projection)), 5, "matched-switches.jpg", 320);
		await sheet(page, result.transitions.flatMap(({ samples }) => samples.map(({ motion }) => motion)), 5, "moving-switches.jpg", 360);
		return {
			...result, diagnostics,
			formats: result.formats.map(({ plain, meshopt, ...row }) => ({ ...row, plain: strip(plain), meshopt: strip(meshopt) })),
			transitions: result.transitions.map(({ before, after, samples, ...row }) => ({
				...row, before: strip(before), after: strip(after),
				samples: samples.map(({ projection, motion, ...sample }) => ({ ...sample, projection: strip(projection), motion: strip(motion) })),
			})),
		};
	} finally {
		await context.close();
	}
}

function summarizeTrials(trials) {
	const fields = {
		"fetch": ({ fetchMs }) => fetchMs,
		"parse": ({ parseMs }) => parseMs,
		"Meshopt envelope": ({ meshopt }) => meshopt?.envelopeMs,
		"compile": ({ draw }) => draw.compileMs,
		"driver buffer submit": ({ draw }) => draw.compileUploads.buffer.ms + draw.submitUploads.buffer.ms,
		"driver texture submit": ({ draw }) => draw.compileUploads.texture.ms + draw.submitUploads.texture.ms,
		"first render submit": ({ draw }) => draw.submitMs,
		"compile to fence": ({ draw }) => draw.compileToFenceMs,
		"first render to next rAF": ({ draw }) => draw.toNextRafMs,
		"first render GPU query": ({ draw }) => draw.gpuMs,
	};
	return Object.fromEntries(Object.entries(fields).map(([name, value]) => [name,
		summarize(trials.map(value).filter(Number.isFinite)),
	]));
}

function summarizeRows(samples) {
	return paths.flat().map((item) => {
		const matches = samples.filter(({ file }) => file === item.file);
		const cold = matches.map(({ trials }) => trials[0]);
		const repeat = matches.flatMap(({ trials }) => trials.slice(1));
		const transfer = matches.flatMap(({ responses }) => responses
			.filter(({ url }) => url === origin + assetPath(item.file))
			.map(({ encodedDataLength }) => encodedDataLength),
		);
		return {
			...item, bytes: cold[0].responseBytes, cdpTransferBytes: summarize(transfer),
			rendererInitMs: summarize(matches.map(({ boot }) => boot.rendererInitMs)),
			decoderInitMs: summarize(matches.flatMap(({ boot }) => boot.initialization ? [boot.initialization.totalMs] : [])),
			wasmInstantiateMs: summarize(matches.flatMap(({ boot }) => boot.initialization?.wasm.map(({ ms }) => ms) ?? [])),
			cold: summarizeTrials(cold), repeat: summarizeTrials(repeat),
			drawCalls: cold[0].draw.calls, triangles: cold[0].draw.triangles, textures: cold[0].draw.textures,
			contract: cold[0].metrics,
		};
	});
}

function verifyEquivalence(summary, visuals) {
	for (const { lod, difference } of visuals.formats) {
		const [plain, meshopt] = summary.filter((row) => row.lod === lod);
		assert.equal(plain.triangles, meshopt.triangles, `Треугольники LOD ${lod}`);
		assert.equal(plain.drawCalls, meshopt.drawCalls, `Вызовы отрисовки LOD ${lod}`);
		assert.deepEqual(plain.contract.meshes.map(({ vertices }) => vertices), meshopt.contract.meshes.map(({ vertices }) => vertices));
		assert.deepEqual(plain.contract.animations, meshopt.contract.animations);
		assert.deepEqual(plain.contract.materials, meshopt.contract.materials);
		const textureContract = ({ material, slot, width, height, colorSpace, channel, checksum }) =>
			({ material, slot, width, height, colorSpace, channel, checksum });
		assert.deepEqual(plain.contract.textures.map(textureContract), meshopt.contract.textures.map(textureContract));
		assert(difference.intersectionOverUnion > 0.99 && difference.meanAbsoluteRgb8 < 2, `Расхождение форматов LOD ${lod}: ${JSON.stringify(difference)}`);
	}
	for (const { samples } of visuals.transitions) {
		assert.equal(samples[0].vsBefore.meanAbsoluteRgb8, 0, "Начало перехода");
		assert.equal(samples.at(-1).vsAfter.meanAbsoluteRgb8, 0, "Конец перехода");
	}
}

await mkdir(output, { recursive: true });
let browser;
try {
	const started = new Date().toISOString();
	const before = await temperatures();
	browser = await openBrowser();
	const runs = await measure(browser);
	const after = await temperatures();
	const offlineResult = await offline(browser);
	const visuals = await compareVisual(browser);
	const summary = summarizeRows(runs);
	const report = {
		sourceCommit, scriptSha256,
		artifactKind: smoke ? "synthetic smoke fixture" : "HF-02 staged pilot",
		started, completed: new Date().toISOString(),
		system: {
			cpu: cpus()[0].model, ramGiB: +(totalmem() / 1024 ** 3).toFixed(2), kernel: release(),
			node: process.version, chromium: browser.version(), viewport, gpu: runs[0].boot.device,
			thermal: { before, after },
			powerProfile: (() => {
				try { return execFileSync("powerprofilesctl", ["get"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
				catch { return null; }
			})(),
		},
		inputs: [...resources].map(([path, { bytes }]) => ({ path, bytes: bytes.length, sha256: digest(bytes) })),
		settings: { settleCount, repeatCount, repeatContexts, distances, switches, cache: "no-store", fov: 45, cameraDirection: [0.42, 1, 0.35] },
		summary, offline: offlineResult, visuals, runs,
	};
	await writeFile(join(output, "probe.json"), JSON.stringify(report, null, 2) + "\n");
	verifyEquivalence(summary, visuals);
	console.log(`Готово: ${output} · ${runs.length} свежих контекстов · offline подтверждён`);
} finally {
	await browser?.close();
	await new Promise((resolve) => server.close(resolve));
}
