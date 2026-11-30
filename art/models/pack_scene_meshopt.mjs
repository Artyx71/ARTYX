import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const [modules, input, output, ...flags] = process.argv.slice(2);
assert(modules && input && output, "Укажите node_modules GLTF-Transform 4.5.0 и два каталога public");
assert.notEqual(resolve(input), resolve(output));
const require = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const imported = name => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await imported("@gltf-transform/extensions");
const { meshopt, prune } = await imported("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await imported("meshoptimizer");
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
	"meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder,
});
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const known = ["rift", "coastal-shelf", "wreck-exterior", "wreck-interior"];
const optimizationFlags = new Set(["--prune-orphans", "--preserve-positions"]);
const names = flags.filter(name => !optimizationFlags.has(name));
assert(names.every(name => known.includes(name)), "Неизвестная модель сцены");

function restoreExternalImages(packed, images) {
	if (!images.size) return packed;
	const length = packed.readUInt32LE(12);
	const doc = JSON.parse(packed.toString("utf8", 20, 20 + length));
	const payload = packed.subarray(28 + length);
	const removed = new Set();
	const ranges = [];
	for (const image of doc.images) {
		const view = doc.bufferViews[image.bufferView];
		assert.equal(view.buffer, 0);
		const from = view.byteOffset ?? 0;
		const until = from + view.byteLength;
		const asset = images.get(digest(payload.subarray(from, until)));
		if (!asset) continue;
		image.uri = asset.uri;
		removed.add(image.bufferView);
		ranges.push([from, Math.ceil(until / 4) * 4]);
		delete image.bufferView;
	}
	assert.equal(removed.size, images.size);
	ranges.sort(([a], [b]) => a - b);
	const remap = new Map();
	doc.bufferViews = doc.bufferViews.filter((_, index) => {
		if (removed.has(index)) return false;
		remap.set(index, remap.size);
		return true;
	});

	// У Meshopt физическое смещение находится также в самом расширении bufferView.
	function update(value) {
		if (!value || typeof value !== "object") return;
		if ("bufferView" in value) {
			assert(remap.has(value.bufferView));
			value.bufferView = remap.get(value.bufferView);
		}
		if (value.buffer === 0 && "byteOffset" in value) {
			value.byteOffset -= ranges.reduce((size, [from, until]) =>
				size + (until <= value.byteOffset ? until - from : 0), 0);
		}
		for (const child of Object.values(value)) update(child);
	}
	update(doc);
	const chunks = [];
	let offset = 0;
	for (const [from, until] of ranges) {
		assert(from >= offset);
		chunks.push(payload.subarray(offset, from));
		offset = until;
	}
	chunks.push(payload.subarray(offset));
	const binary = Buffer.concat(chunks);
	doc.buffers[0].byteLength = binary.length;
	const json = Buffer.from(JSON.stringify(doc));
	const padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
	const header = Buffer.from(packed.subarray(0, 20));
	header.writeUInt32LE(28 + padded.length + binary.length, 8);
	header.writeUInt32LE(padded.length, 12);
	const binHeader = Buffer.alloc(8);
	binHeader.writeUInt32LE(binary.length);
	binHeader.write("BIN\0", 4);
	return Buffer.concat([header, padded, binHeader, binary]);
}

const targets = [];
for (const name of names.length ? names : known) {
	const source = resolve(input, "models", name + ".glb");
	const target = resolve(output, "models", name + ".glb");
	const original = await readFile(source);
	const document = await io.read(source);
	if (flags.includes("--prune-orphans")) {
		await document.transform(prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true }));
	}
	const external = new Map();
	const beforeImages = document.getRoot().listTextures().map(texture => {
		const bytes = texture.getImage();
		if (texture.getURI()) external.set(digest(bytes), { uri: texture.getURI(), bytes });
		return digest(bytes);
	});
	if (flags.includes("--preserve-positions")) {
		// Повторное квантование старого меша смещает палубу. Здесь упаковываем существующие координаты.
		document.createExtension(EXTMeshoptCompression).setRequired(true)
			.setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
	} else {
		await document.transform(meshopt({
			encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 14,
			quantizeTexcoord: 16, quantizeColor: 16, quantizeWeight: 16, quantizeGeneric: 16,
		}));
	}
	const packed = restoreExternalImages(Buffer.from(await io.writeBinary(document)), external);
	await mkdir(dirname(target), { recursive: true });
	for (const { uri, bytes } of external.values()) {
		assert(/^\.\.\/textures\/wreck\/[\w-]+\.(jpg|png|webp)$/.test(uri));
		const texture = resolve(dirname(target), uri);
		await mkdir(dirname(texture), { recursive: true });
		await writeFile(texture, bytes);
	}
	await writeFile(target, packed);
	const decoded = await io.read(target);
	const afterImages = decoded.getRoot().listTextures().map(texture => digest(texture.getImage()));
	assert.deepEqual(afterImages, beforeImages);
	targets.push({ name, beforeBytes: original.length, afterBytes: packed.length,
		savedGzipBytes: gzipSync(original).length - gzipSync(packed).length, sha256: digest(packed) });
}
console.log(JSON.stringify(targets, null, 2));
