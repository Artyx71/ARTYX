import { readFile, writeFile } from "node:fs/promises";

const directory = new URL("../../src/widgets/artyx-os/", import.meta.url);
const path = "research/math.ts";
const code = await readFile(new URL(path, directory), "utf8");
await writeFile(new URL("data/research-source.json", directory), JSON.stringify({ path, code }, null, 2) + "\n");
