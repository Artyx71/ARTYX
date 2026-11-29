import type { LoadingManager } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { assetPath } from "../../../../shared/asset";

export class FaunaLoader extends GLTFLoader {
	constructor(manager?: LoadingManager) {
		super(manager);
		this.setMeshoptDecoder(MeshoptDecoder);
	}
}

export const whaleLodPaths = [
	assetPath("/models/fauna/humpback-lod0.glb"),
	assetPath("/models/fauna/humpback-lod2.glb"),
];
