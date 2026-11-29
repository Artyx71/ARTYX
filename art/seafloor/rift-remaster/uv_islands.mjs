// Целый сдвиг каждого индексного островка сохраняет REPEAT-фазу и производные UV.
import assert from 'node:assert/strict';

export function compactUvIslands(primitive, grid = 16384) {
    const uv = primitive.getAttribute('TEXCOORD_0');
    const values = uv.getArray();
    const indices = primitive.getIndices().getArray();
    const vertexCount = uv.getCount();
    const parents = Int32Array.from({ length: vertexCount }, (_, index) => index);

    const findRoot = index => {
        while (parents[index] !== index) {
            parents[index] = parents[parents[index]];
            index = parents[index];
        }
        return index;
    };

    for (let offset = 0; offset < indices.length; offset += 3) {
        const root = findRoot(indices[offset]);
        parents[findRoot(indices[offset + 1])] = root;
        parents[findRoot(indices[offset + 2])] = root;
    }

    const islands = new Map();
    for (let index = 0; index < vertexCount; index++) {
        const root = findRoot(index);
        if (!islands.has(root)) {
            islands.set(root, {
                min: [Infinity, Infinity],
                max: [-Infinity, -Infinity],
                vertices: [],
            });
        }
        const island = islands.get(root);
        island.vertices.push(index);
        for (let axis = 0; axis < 2; axis++) {
            island.min[axis] = Math.min(island.min[axis], values[index * 2 + axis]);
            island.max[axis] = Math.max(island.max[axis], values[index * 2 + axis]);
        }
    }

    const result = new Float32Array(values.length);
    let phaseError = 0;
    for (const island of islands.values()) {
        const offset = island.min.map((value, axis) =>
            Math.round((value + island.max[axis]) / 2));
        for (const index of island.vertices) {
            for (let axis = 0; axis < 2; axis++) {
                const before = values[index * 2 + axis];
                result[index * 2 + axis] = Math.round((before - offset[axis]) * grid) / grid;
                const delta = result[index * 2 + axis] - before;
                phaseError = Math.max(phaseError, Math.abs(delta - Math.round(delta)));
            }
        }
    }

    assert(phaseError <= .5 / grid);
    uv.setArray(result);
    return {
        islands: islands.size,
        grid,
        maxPhaseError: phaseError,
        maxPhaseErrorTexels: phaseError * 1024,
    };
}
