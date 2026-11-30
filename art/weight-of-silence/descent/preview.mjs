import {
    ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, FogExp2, Group,
    MathUtils, Mesh, PerspectiveCamera, Scene, SpotLight, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { placementMatrix } from './transform.mjs';

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(1);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
document.body.append(renderer.domElement);
const scene = new Scene();
const camera = new PerspectiveCamera(50, innerWidth / innerHeight, .045, 510);
const canyon = new Group();
scene.add(canyon);
const key = new SpotLight('#b4ccd2', 0, 90, .69, 1);
const fill = new DirectionalLight('#7a9fa9', .17);
fill.position.set(-5, 15, 7);
scene.add(key, key.target, fill, new AmbientLight('#718691', .35));
const fog = new FogExp2('#102125', .026);
scene.fog = fog;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const json = (path) => fetch(path).then(response => response.json());
const settings = await json('/src/widgets/ocean-experience/scene/weight-of-silence/descent-placements.json');
const [source, foundation, monoliths, trajectory] = await Promise.all([
    loader.loadAsync(`/public${settings.asset}`),
    loader.loadAsync('/public/models/asset-redesign/rift-foundation.glb'),
    loader.loadAsync('/review/WS-03/monoliths/monoliths.glb'),
    json('/review/WS-03/descent/camera.json'),
]);
const materials = new Map();
function material(sourceMaterial, color) {
    if (!materials.has(sourceMaterial)) {
        const clone = sourceMaterial.clone();
        clone.color.multiply(new Color().setRGB(...color));
        clone.normalScale.setScalar(.85);
        materials.set(sourceMaterial, clone);
    }
    return materials.get(sourceMaterial);
}
for (const row of settings.placements) {
    const original = source.scene.getObjectByName(row.node.replaceAll(' ', '_'));
    if (!(original instanceof Mesh)) throw new Error(`Скан ${row.node} отсутствует`);
    const geometry = original.geometry;
    geometry.computeBoundingBox();
    const mesh = new Mesh(geometry, material(original.material, [.46, .52, .53]));
    mesh.name = row.id;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(placementMatrix(geometry.boundingBox, row));
    canyon.add(mesh);
}
foundation.scene.traverse(node => {
    if (node instanceof Mesh) node.material = material(node.material, [.46, .52, .53]);
});
source.scene.traverse(node => {
    if (node instanceof Mesh) node.material = material(node.material, [.46, .52, .53]);
});
scene.add(source.scene, foundation.scene, monoliths.scene);
const eye = new Vector3();
const target = new Vector3();
const stone = new Color('#101d23');
const rift = new Color('#112a35');
window.renderDescent = (time, show = 'all') => {
    const view = trajectory.views[innerWidth > innerHeight ? 0 : 1];
    const pose = view.poses[Math.round(trajectory.hz * time)];
    eye.fromArray(pose.eye);
    target.fromArray(pose.target);
    camera.position.copy(eye);
    camera.lookAt(target);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    canyon.visible = time > 0 && show !== 'base';
    foundation.scene.visible = time < 35 && show !== 'scans';
    source.scene.visible = time < 35 && show !== 'scans';
    monoliths.scene.visible = time > 0 && show === 'all';
    key.position.copy(eye);
    key.position.y += .5;
    key.target.position.copy(camera.getWorldDirection(new Vector3()).multiplyScalar(40)).add(key.position);
    const slabLight = 1 + .25 * Math.max(0, Math.min(1, (time - 15) / 5, (45 - time) / 5));
    key.intensity = 1150 * slabLight * Math.min(time / 8, 1, Math.max(0, (62 - time) / 17));
    fog.color.copy(rift).lerp(stone, MathUtils.smoothstep(time, 0, 19));
    fog.density = MathUtils.lerp(.026, .012, MathUtils.smoothstep(time, 12, 97));
    scene.background = fog.color;
    renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
};
window.renderDescent(6);
