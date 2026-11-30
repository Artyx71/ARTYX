import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [modules, out] = process.argv.slice(2);
const require = createRequire(resolve(modules, "@gltf-transform/cli/package.json"));
const load = name => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { dedup, meshopt, textureCompress } = await load("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await load("meshoptimizer");
const encoder = (await load("sharp")).default;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder,
});
const doc = await io.read(join(out, "gull-v3-source.glb"));
const clips = doc.getRoot().listAnimations().map(a => a.getName());
const primitives = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives());
const triangles = primitives.reduce((sum, prim) => sum + prim.getIndices().getCount() / 3, 0);
await doc.transform(dedup(), textureCompress({
    encoder, targetFormat: "webp", quality: 92, resize: [1024, 1024],
}), meshopt({
    encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 12, quantizeWeight: 12,
}));
const target = join(out, "gull-v3-lod0.glb");
await io.write(target, doc);
const root = (await io.read(target)).getRoot();
const exported = root.listMeshes().flatMap(m => m.listPrimitives());
assert.deepEqual(root.listAnimations().map(a => a.getName()), clips);
assert.equal(root.listSkins().length, 1);
const joints = root.listSkins()[0].listJoints().map(j => j.getName());
assert.equal(joints.length, 12);
assert.equal(exported.reduce((sum, prim) => sum + prim.getIndices().getCount() / 3, 0), triangles);
let maxWeightError = 0;
for (const part of exported) {
    for (const attr of ["NORMAL", "TEXCOORD_0", "COLOR_0", "JOINTS_0", "WEIGHTS_0"])
        assert.ok(part.getAttribute(attr), `В экспортированной сетке отсутствует ${attr}`);
    const skin = part.getAttribute("WEIGHTS_0");
    for (let i = 0; i < skin.getCount(); i++) {
        const weight = skin.getElement(i, []).reduce((a, b) => a+b, 0);
        maxWeightError = Math.max(maxWeightError, Math.abs(weight-1));
    }
}
assert.ok(maxWeightError < .005);
const bytes = await readFile(target);
const report = {
    file: target, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), triangles,
    uploadVertices: exported.reduce((sum, prim) => sum + prim.getAttribute("POSITION").getCount(), 0),
    drawGroups: exported.length, joints, maxWeightError, animations: root.listAnimations().map(a => ({
        name: a.getName(), channels: a.listChannels().length,
    })),
    textures: root.listTextures().map(texture => ({
        name: texture.getName(), format: texture.getMimeType(), size: texture.getSize(),
    })),
};
await writeFile(join(out, "packed-report.json"), JSON.stringify(report, null, 2)+"\n");
console.log(JSON.stringify(report));
