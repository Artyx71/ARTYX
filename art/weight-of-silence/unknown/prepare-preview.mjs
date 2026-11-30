import { registerHooks } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import ts from 'typescript';

registerHooks({
    resolve(specifier, context, next) {
        try {
            return next(specifier, context);
        } catch (error) {
            if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(`${specifier}.ts`, context);
            throw error;
        }
    },
});
const scene = 'src/widgets/ocean-experience/scene';
const output = process.argv[2];
const compile = (input, fileName) => ts.transpileModule(input, {
    fileName,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const { expeditionCameraPose } = await import(pathToFileURL(resolve(`${scene}/camera/expedition.ts`)));
const [source, layout] = await Promise.all(['Unknown.tsx', 'layout.ts'].map(path => readFile(`${scene}/weight-of-silence/${path}`, 'utf8')));
const eye = new Vector3();
const target = new Vector3();
const start = 90;
const hz = 30;
const views = [[1280, 720], [390, 844]].map(([width, height]) => ({
    width, height,
    poses: Array.from({ length: 80 * hz + 1 }, (_, index) => {
        const second = start + index / hz;
        const fov = expeditionCameraPose(second, width / height, eye, target);
        return { second, eye: eye.toArray(), target: target.toArray(), fov };
    }),
}));
await mkdir(output, { recursive: true });
await Promise.all([
    writeFile(`${output}/runtime.mjs`, compile(source, 'Unknown.tsx').replaceAll('"./layout"', '"./layout.mjs"')),
    writeFile(`${output}/layout.mjs`, compile(layout, 'layout.ts')),
    writeFile(`${output}/views.json`, JSON.stringify({ start, hz, views })),
]);
