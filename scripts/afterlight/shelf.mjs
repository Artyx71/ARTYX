import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Vector3 } from "three";

// Для расчёта индексов достаточно прочитать геометрию, карты материала не меняются.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
const source = await readFile(new URL("../../public/models/coastal-shelf.glb", import.meta.url));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { scene } = await loader.parseAsync(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength), "");
const scan = scene.getObjectByName("Glacial_shelf") ?? scene.children[0];
const position = scan.geometry.getAttribute("position");
const points = new Float32Array(position.count * 3);
const vertex = new Vector3();
for (let i = 0; i < position.count; i++) vertex.fromBufferAttribute(position, i).toArray(points, i * 3);

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const indices = Uint32Array.from(scan.geometry.index.array);
const [lod, error] = MeshoptSimplifier.simplify(indices, points, 3, 24000 * 3, .003, ["LockBorder"]);
if (position.count >= 65535 || lod.length >= indices.length) throw Error("Изменился формат исходной сетки шельфа");
const encoded = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(lod.buffer, lod.byteOffset, lod.byteLength), lod.length, 4);
// Две длины в начале файла нужны для проверки соответствия вершин исходному GLB.
const header = Buffer.alloc(8);
header.writeUInt32LE(position.count);
header.writeUInt32LE(lod.length, 4);
const data = Buffer.concat([header, encoded]);
const hash = createHash("sha256").update(source).digest("hex");
await writeFile(new URL("../../public/models/afterlight-shelf/ledge.idx", import.meta.url), data);
console.log(JSON.stringify({ hash, vertices: position.count, triangles: lod.length / 3, error, bytes: data.length }));
