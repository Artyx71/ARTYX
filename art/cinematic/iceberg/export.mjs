import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";

const evidence = resolve("review/CR-01/asset-pivot/iceberg");
const cached = createRequire("/home/artyx/.npm/_npx/d659fe5fabadba55/node_modules/@gltf-transform/cli/package.json");
const imported = (name) => import(pathToFileURL(cached.resolve(name)));
const { NodeIO } = await imported("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await imported("@gltf-transform/extensions");
const { MeshoptDecoder, MeshoptEncoder } = await imported("meshoptimizer");
const { dequantize, meshopt, dedup, prune, tangents, unweld, weld } = await imported("@gltf-transform/functions");
const { generateTangents } = await imported("mikktspace");
const { default: sharp } = await imported("sharp");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
});
const before = await io.read(resolve("public/models/iceberg.glb"));
await before.transform(dequantize());
for (const extension of before.getRoot().listExtensionsUsed()) {
    if (extension.extensionName === "EXT_meshopt_compression") extension.dispose();
}
await io.write(resolve(evidence, "before-plain.glb"), before);

if (process.argv.includes("--pack")) {
    const document = await io.read(resolve(evidence, "iceberg-candidate.glb"));
    await document.transform(
        unweld(),
        tangents({ generateTangents }),
        weld(),
        dedup(),
        prune(),
        meshopt({
            encoder: MeshoptEncoder,
            level: "medium",
            quantizePosition: 16,
            quantizeNormal: 12,
            quantizeTexcoord: 16,
        }),
    );
    const imageChanges = [];
    for (const texture of document.getRoot().listTextures()) {
        const source = texture.getImage();
        const compressed = await sharp(source).webp({ lossless: true, effort: 5 }).toBuffer();
        const originalPixels = await sharp(source).ensureAlpha().raw().toBuffer();
        const decodedPixels = await sharp(compressed).ensureAlpha().raw().toBuffer();
        if (!originalPixels.equals(decodedPixels)) {
            throw new Error("Карты изменились при lossless-сжатии");
        }
        const useWebp = compressed.length < source.length;
        if (useWebp) texture.setImage(compressed).setMimeType("image/webp");
        imageChanges.push({
            name: texture.getName(),
            beforeBytes: source.length,
            webpBytes: compressed.length,
            useWebp,
            lossless: true,
        });
    }
    document.createExtension(EXTTextureWebP).setRequired(true);
    await writeFile(resolve(evidence, "texture-compression.json"), JSON.stringify(imageChanges, null, 2) + "\n");
    await io.write(resolve(evidence, "iceberg-candidate-meshopt.glb"), document);
    console.log("Сжатый кандидат сохранён");
}
