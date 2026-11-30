import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const source = new URL("../../review/CR-03/", import.meta.url);
const destination = new URL("../../public/cinematic-preview/", import.meta.url);
const assets = [
	["ice-v3/iceberg-v3-meshopt.glb", "iceberg-v3.glb", "69d9f38055f71259f9f866ec2cba5ff40c38b67431e06559564cee08cb82f7c0"],
	["fish-v3/clupea_harengus-near-meshopt.glb", "silver-fish-lod0.glb", "2334f83e9c97de420488ffdd5a9eb4fdf27e99abb4ad68a88c43c6e224d49116"],
	["fish-v3/clupea_harengus-field-meshopt.glb", "silver-fish-field.glb", "c6d63ebbf06d29862d309b1939e6f34d81a7bec78cab2a96e26bb5d17c58222e"],
	["fish-v3/boreogadus_saida-near-meshopt.glb", "polar-cod-lod0.glb", "3826ac5285d4e4c94ef489027be581a86add04efa4266b23479ea39ed39b03e3"],
	["gull-v3/gull-v3-lod0.glb", "gull-v3.glb", "b73a6cf5a05fdd17618704d4f5d97461cbe474660bd455222ff0f20bb63de541"],
	["benthos-v3/colonies-meshopt.glb", "colonies-v3.glb", "3283f9850fe162f59770695d74f9d3abfd48e17e137e73eab32641d6e30e1b2b"],
	["wreck-v3/ship-pipes-meshopt.glb", "ship-pipes-v3.glb", "9b07d59dbddb00f8a0ddf3cf07d1a0bfaee180c903f71aa911d8f9449a908b59"],
	["jelly-v3/jelly-v3-lod0.glb", "jelly-v3.glb", "3d92478649e22f306f1d3151cce94211fb6d12439644b118bcaaa79e912d4c87"],
	["rift-v3/rift-detail-v3.glb", "rift-detail-v3.glb", "e8122bd3c62b910ed3dd587d594020d069d715f661d42b5817c1b18a61297cf2"],
];
await mkdir(destination, { recursive: true });
for (const [path, filename, expected] of assets) {
	const data = await readFile(new URL(path, source));
	const sha = createHash("sha256").update(data).digest("hex");
	if (sha !== expected) throw new Error(`Контрольная сумма ${path} ${sha} не совпадает с ${expected}`);
	await writeFile(new URL(filename, destination), data);
	console.log(filename, data.length, sha);
}
