import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';

registerHooks({
    resolve(specifier, context, next) {
        try {
            return next(specifier, context);
        } catch (error) {
            if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
                return next(`${specifier}.ts`, context);
            }
            throw error;
        }
    },
});

const fromRepo = (path) => pathToFileURL(resolve(path)).href;
const { Vector3 } = await import(fromRepo('node_modules/three/build/three.module.js'));
const { expeditionCameraPose } = await import(fromRepo('src/widgets/ocean-experience/scene/camera/expedition.ts'));
const eye = new Vector3();
const target = new Vector3();
const hz = 60;
const views = [[1280, 720], [390, 844]].map(([width, height]) => ({
    width,
    height,
    poses: Array.from({ length: 101 * hz + 1 }, (_, index) => {
        const second = index / hz;
        const fov = expeditionCameraPose(second, width / height, eye, target);
        return { second, eye: eye.toArray(), target: target.toArray(), fov };
    }),
}));
await writeFile(process.argv[2], JSON.stringify({ hz, views }));
