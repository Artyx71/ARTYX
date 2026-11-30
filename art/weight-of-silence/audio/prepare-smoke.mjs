import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, relative } from "node:path";
import ts from "typescript";
const output = resolve("review/WS-11/modules");
const seen = new Set();
async function compile(path) {
	path = resolve(path);
	if (seen.has(path)) return;
	seen.add(path);
	let source = await readFile(path, "utf8");
	source = source.replaceAll('process.env.NEXT_PUBLIC_BASE_PATH', '""');
	let code = ts.transpileModule(source, { fileName: path, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
	const imports = [...code.matchAll(/from\s+["'](\.[^"']+)["']/gu)];
	for (const match of imports) {
		const target = resolve(dirname(path), match[1] + ".ts");
		await compile(target);
		code = code.replaceAll('"' + match[1] + '"', '"' + match[1] + '.js"');
	}
	const target = resolve(output, relative(process.cwd(), path).replace(/\.ts$/u, ".js"));
	await mkdir(dirname(target), { recursive: true }); await writeFile(target, code);
}
await compile("src/widgets/ocean-experience/audio/Mix.ts");
await writeFile("review/WS-11/smoke.html", await readFile("art/weight-of-silence/audio/smoke.html"));
console.log(`Подготовлено модулей ${seen.size}`);
