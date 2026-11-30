import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

// Нужны локальные декодированные вершины, включая нормализацию целочисленного accessor.
export function placementMatrix(bounds, row) {
    const center = bounds.getCenter(new Vector3());
    const half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    if (Math.min(...half.toArray()) <= 0) throw new Error(`Вырожденный скан ${row.node}`);
    const scale = new Vector3(...row.halfExtents).divide(half);
    const turn = new Quaternion().setFromEuler(new Euler(...row.rotation, 'XYZ'));
    return new Matrix4().compose(new Vector3(...row.position), turn, scale)
        .multiply(new Matrix4().makeTranslation(-center.x, -center.y, -center.z));
}
