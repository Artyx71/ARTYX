import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const source = new URL("../../review/CR-01/asset-pivot/", import.meta.url);
const destination = new URL("../../public/cinematic-preview/", import.meta.url);
const assets = [
	["whale/humpback-lod0-meshopt.glb", "humpback.glb", "46f57f997ae2bdd154d9604984db2dc2bdac3d95b0f5af56cc4096c8fc81be9d"],
	["iceberg/iceberg-candidate-meshopt.glb", "iceberg-v2.glb", "576700dc6596c6571bd6744452a5fbba1db6d0d5651cbe44ddd3c2a0f1813abf"],
];
await mkdir(destination, { recursive: true });
for (const [path, filename, expected] of assets) {
	const data = await readFile(new URL(path, source));
	const sha = createHash("sha256").update(data).digest("hex");
	if (sha !== expected) throw new Error(`Контрольная сумма ${path} ${sha} не совпадает с ${expected}`);
	await writeFile(new URL(filename, destination), data);
	console.log(filename, data.length, sha);
}
