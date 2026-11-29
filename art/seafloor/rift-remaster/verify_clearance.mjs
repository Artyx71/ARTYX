import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";
import { Box3, Euler, Matrix4, Quaternion, Triangle, Vector3 } from "three";
import { cameraPose } from "../../../src/widgets/ocean-experience/scene/camera/route.ts";
const [modules, original, candidate, output] = process.argv.slice(2);
const loaded = createRequire(pathToFileURL(modules + "/package.json"));
const { NodeIO } = await import(pathToFileURL(loaded.resolve("@gltf-transform/core")));
const { ALL_EXTENSIONS } = await import(pathToFileURL(loaded.resolve("@gltf-transform/extensions")));
const { MeshoptDecoder } = await import(pathToFileURL(loaded.resolve("meshoptimizer")));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const origin = new Vector3();
const turn = new Quaternion();
const eye = new Vector3();
const target = new Vector3();
const samples = [];
const size = 2;
const radius = .75;
const cells = new Map();
for (const [layout, aspect] of [["wide", 1280 / 720], ["tall", 390 / 844]]) {
    for (const route of ["exterior"]) {
        const p0 = 590;
        const p1 = 900;
        for (let i = p0; i <= p1; i++) {
            const chapter = i / 100;
            cameraPose(chapter, route === "bridge", aspect, eye, target);
            const point = eye.clone().sub(origin).applyQuaternion(turn);
            const sample = {
                point, layout, route, chapter
            };
            samples.push(sample);
            const id = point.toArray().map(v => Math.floor(v / size)).join(",");
            if (!cells.has(id))
                cells.set(id, []);
            cells.get(id).push(sample);
        }
    }
}
async function inspect(path) {
    const root = (await io.read(path)).getRoot();
    const measurements = new Map(samples.map(sample => [sample, null]));
    const tri = new Triangle();
    const fit = new Vector3();
    const box = new Box3();
    const rotation = new Quaternion();
    const position = new Vector3();
    const scale = new Vector3();
    const world = new Matrix4();
    const instanced = new Matrix4();
    const transform = new Matrix4();
    const tmp = [];
    let triangles = 0;
    root.getDefaultScene().traverse(node => {
        const mesh = node.getMesh();
        if (!mesh)
            return;
        const ext = node.getExtension("EXT_mesh_gpu_instancing");
        const translate = ext?.getAttribute("TRANSLATION");
        const orient = ext?.getAttribute("ROTATION");
        const scaling = ext?.getAttribute("SCALE");
        const count = ext?.listAttributes()[0].getCount() ?? 1;
        world.fromArray(node.getWorldMatrix());
        for (let repetition = 0; repetition < count; repetition++) {
            position.fromArray(translate?.getElement(repetition, []) ?? [0, 0, 0]);
            rotation.fromArray(orient?.getElement(repetition, []) ?? [0, 0, 0, 1]);
            scale.fromArray(scaling?.getElement(repetition, []) ?? [1, 1, 1]);
            transform.multiplyMatrices(world, instanced.compose(position, rotation, scale));
            for (const primitive of mesh.listPrimitives()) {
                const indices = primitive.getIndices().getArray();
                const vertices = primitive.getAttribute("POSITION");
                for (let offset = 0; offset < indices.length; offset += 3) {
                    tri.a.fromArray(vertices.getElement(indices[offset], tmp)).applyMatrix4(transform);
                    tri.b.fromArray(vertices.getElement(indices[offset + 1], tmp)).applyMatrix4(transform);
                    tri.c.fromArray(vertices.getElement(indices[offset + 2], tmp)).applyMatrix4(transform);
                    box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c).expandByScalar(radius);
                    triangles++;
                    for (let x = Math.floor(box.min.x / size); x <= Math.floor(box.max.x / size); x++)
                        for (let y = Math.floor(box.min.y / size); y <= Math.floor(box.max.y / size); y++)
                            for (let z = Math.floor(box.min.z / size); z <= Math.floor(box.max.z / size); z++) {
                                for (const sample of cells.get([x, y, z].join(",")) ?? []) {
                                    tri.closestPointToPoint(sample.point, fit);
                                    const distance = sample.point.distanceTo(fit);
                                    const prev = measurements.get(sample);
                                    if (distance < radius && (!prev || distance < prev.distance))
                                        measurements.set(sample, {
                                            distance, node: node.getName()
                                        });
                                }
                            }
                }
            }
        }
    });
    const near = samples.flatMap(sample => {
        const row = measurements.get(sample);
        return row ? [{
                ...sample, point: sample.point.toArray(), ...row
            }] : [];
    });
    return {
        triangles, samples: samples.length, radius, near
    };
}
const [before, after] = await Promise.all([inspect(original), inspect(candidate)]);
const key = row => [row.layout, row.route, row.chapter].join("-");
const baseline = new Map(before.near.map(row => [key(row), row]));
const closer = after.near.filter(row => row.distance < (baseline.get(key(row))?.distance ?? radius) - .002);
console.log(JSON.stringify({
    probes: before.samples, beforeWithinRadius: before.near.length, afterWithinRadius: after.near.length,
    closer: closer.length, minimumBefore: Math.min(radius, ...before.near.map(x => x.distance)),
    minimumAfter: Math.min(radius, ...after.near.map(x => x.distance))
}));
await writeFile(output, JSON.stringify({
    before, after, closer
}, null, 2) + "\n");
assert.equal(closer.length, 0, "Новые поверхности ближе к пути камеры");
