import { writeFileSync } from "node:fs";
import { floorHeight } from "../../../src/widgets/ocean-experience/scene/environment/layout.ts";

const output = process.argv[2];
if (!output) throw new Error("Нужен путь для высот грунта");
const x0 = -31;
const z0 = -25;
const step = .5;
const width = 125;
const depth = 107;
const heights = Array.from({ length: depth }, (_, z) =>
	Array.from({ length: width }, (_, x) => floorHeight(x0 + x * step, z0 + z * step)));
writeFileSync(output, JSON.stringify({ x0, z0, step, width, depth, heights }) + "\n");
