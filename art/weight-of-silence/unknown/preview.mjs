import {
    ACESFilmicToneMapping, BackSide, Color, FogExp2, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
    PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { createUnknown } from '/review/WS-04/unknown/runtime.mjs';
import { expeditionLayout } from '/review/WS-04/unknown/layout.mjs';

const samples = await fetch('/review/WS-04/unknown/views.json').then(response => response.json());
const view = samples.views[innerWidth > innerHeight ? 0 : 1];
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(view.width, view.height);
renderer.setPixelRatio(1);
renderer.toneMapping = ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new Scene();
const camera = new PerspectiveCamera(50, view.width / view.height, .045, 510);
const fog = new FogExp2('#050a10', .012);
scene.fog = fog;
const stone = new Color('#101d24');
const voidColor = new Color('#050a10');
const cave = new Color('#08090b');
const skyTint = new Vector3();
const skyStone = new Vector3(.052, .073, .091);
const skyVoid = new Vector3(.012, .022, .031);
const skyCave = new Vector3(.019, .019, .022);
const sky = new Mesh(new SphereGeometry(420, 24, 16), new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { tint: { value: skyTint } },
    vertexShader: `varying vec3 world;
        void main() {
            vec4 positionWorld = modelMatrix * vec4(position, 1.);
            world = positionWorld.xyz;
            gl_Position = projectionMatrix * viewMatrix * positionWorld;
        }`,
    fragmentShader: `varying vec3 world;
        uniform vec3 tint;
        void main() {
            vec3 dir = normalize(world - cameraPosition);
            gl_FragColor = vec4(tint * (.84 + .16 * smoothstep(-.4,.4,dir.y)), 1.);
        }`,
}));
sky.renderOrder = 10000;
scene.add(sky);
const shape = createUnknown(view.width < 760);
scene.add(shape.mesh);
const blocker = new Mesh(new PlaneGeometry(30, 30), new MeshBasicMaterial({ color: '#05090d', fog: false }));
scene.add(blocker);
const target = new Vector3();
const forward = new Vector3();
const center = new Vector3();
const matrix = new Matrix4();
const size = new Vector3();
const { level } = expeditionLayout.surface;
window.renderVoid = (time, mode = 'show') => {
    const pose = view.poses[Math.round((time - samples.start) * samples.hz)];
    camera.position.fromArray(pose.eye);
    camera.lookAt(target.fromArray(pose.target));
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    const intoVoid = MathUtils.smoothstep(time, 86, 109);
    const intoCave = MathUtils.smoothstep(time, 164, 170) * MathUtils.smoothstep(camera.position.y, level - .6, level + .55);
    fog.color.copy(stone).lerp(voidColor, intoVoid).lerp(cave, intoCave);
    fog.density = MathUtils.lerp(MathUtils.lerp(.026, .012, MathUtils.smoothstep(time, 12, 97)), .023, intoCave);
    skyTint.copy(skyStone).lerp(skyVoid, intoVoid).lerp(skyCave, intoCave);
    const activeBlock = mode.startsWith('occluded');
    blocker.visible = activeBlock;
    if (activeBlock) {
        blocker.position.copy(camera.getWorldDirection(forward)).multiplyScalar(15).add(camera.position);
        blocker.quaternion.copy(camera.quaternion);
    }
    shape.update(time);
    if (mode.endsWith('base')) shape.mesh.visible = false;
    const instances = [];
    if (shape.mesh.visible) for (let i = 0; i < shape.mesh.count; i++) {
        shape.mesh.getMatrixAt(i, matrix);
        center.setFromMatrixPosition(matrix);
        size.setFromMatrixScale(matrix);
        instances.push({ center: center.toArray(), distance: center.distanceTo(camera.position), scale: size.toArray() });
    }
    renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        instances, fogDensity: fog.density };
};
window.measureVoid = () => {
    const positions = shape.mesh.geometry.getAttribute('position');
    const emission = shape.mesh.geometry.getAttribute('bioluminescence');
    const point = new Vector3();
    let nearestVertexMeters = Number.POSITIVE_INFINITY;
    let highestY = Number.NEGATIVE_INFINITY;
    let activeSamples = 0;
    let maxInstances = 0;
    for (const pose of view.poses) {
        shape.update(pose.second);
        if (!shape.mesh.visible) continue;
        activeSamples++;
        maxInstances = Math.max(maxInstances, shape.mesh.count);
        camera.position.fromArray(pose.eye);
        for (let i = 0; i < shape.mesh.count; i++) {
            shape.mesh.getMatrixAt(i, matrix);
            const seed = emission.getY(i);
            const guide = emission.getZ(i);
            for (let j = 0; j < positions.count; j++) {
                point.fromBufferAttribute(positions, j);
                point.y += Math.sin(point.x * 5.7 - pose.second * .31 + seed * 6.28) * (.023 + .025 * guide);
                point.z += .02 * Math.sin(point.x * 9 - pose.second * .22 + seed * 3);
                point.applyMatrix4(matrix);
                nearestVertexMeters = Math.min(nearestVertexMeters, point.distanceTo(camera.position));
                highestY = Math.max(highestY, point.y);
            }
        }
    }
    return { samplingHz: samples.hz, samples: view.poses.length, activeSamples, maxInstances,
        nearestVertexMeters, highestY, waterLevelM: level };
};
window.sampleVoid = () => renderer.domElement.toDataURL();
window.disposeVoid = () => {
    scene.remove(shape.mesh);
    shape.dispose();
    renderer.render(scene, camera);
    return renderer.info.memory.geometries;
};
window.renderVoid(145);
