import { BufferAttribute, type BufferGeometry, type LoadingManager, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { assetPath } from "../../../../shared/asset";
import { cinematicAsset, cinematicPreview } from "./cinematic-preview";

export class MeshoptModelLoader extends GLTFLoader {
	constructor(manager?: LoadingManager) {
		super(manager);
		this.setMeshoptDecoder(MeshoptDecoder);
	}
}

export { MeshoptModelLoader as FaunaLoader };

export const whaleLodPaths = [
	assetPath("/models/fauna/humpback-rigged.glb"),
	assetPath("/models/fauna/humpback-lod2.glb"),
];

export const fishLodPaths = ["silver-fish-lod0.glb", "polar-cod-lod0.glb", "silver-fish-field.glb"]
	.map(name => cinematicPreview ? cinematicAsset(name) : assetPath(`/models/fauna/${name}`));

export const seabedFaunaLodPaths = [
	assetPath("/models/fauna/benthos-krill-lod0.glb"),
	assetPath("/models/fauna/benthos-krill-field.glb"),
	...(cinematicPreview ? [assetPath("/models/asset-redesign/benthos-colonies.glb")] : []),
];

export function faunaPart(root: Object3D, name: string): Mesh<BufferGeometry, MeshStandardMaterial> {
	const object = root.getObjectByName(name);
	if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial))
		throw new Error(`В модели фауны отсутствует меш с материалом ${name}`);
	return object;
}

export function geometryInLocalSpace(source: Mesh, joint?: Object3D) {
	const geometry = source.geometry.clone() as BufferGeometry;
	// Meshopt может хранить координаты и нормали в целочисленных атрибутах.
	for (const name of ["position", "normal", "tangent"]) {
		const attribute = geometry.getAttribute(name);
		if (!attribute) continue;
		const values = new Float32Array(attribute.count * attribute.itemSize);
		for (let i = 0; i < attribute.count; i++) {
			for (let component = 0; component < attribute.itemSize; component++) {
				values[i * attribute.itemSize + component] = attribute.getComponent(i, component);
			}
		}
		geometry.setAttribute(name, new BufferAttribute(values, attribute.itemSize));
	}
	const transform = joint ? joint.matrixWorld.clone().invert().multiply(source.matrixWorld) : source.matrixWorld;
	geometry.morphAttributes = {};
	geometry.applyMatrix4(transform);
	return geometry;
}
