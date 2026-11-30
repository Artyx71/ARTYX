// Проверка настоящей skin-деформации опубликованного GLB и экспорт поз для Blender.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import { Matrix4, SkinnedMesh, Texture, Vector3 } from "three";
registerHooks({resolve(specifier, context, nextResolve) {
	try { return nextResolve(specifier, context); }
	catch (error) {
		if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".")) throw error;
		return nextResolve(specifier + ".ts", context);
	}
}});
const directory = resolve(process.argv[2] ?? "review/FAUNA-V2/whale");
const runtime = "../../../../src/widgets/ocean-experience/scene/";
const { FaunaLoader } = await import(runtime + "assets/fauna-loader.ts");
const { makeWhale } = await import(runtime + "creatures/anatomy.ts");
const { bindWhaleLod0 } = await import(runtime + "creatures/whale-lod.ts");
const { poseWhaleSpine } = await import(runtime + "creatures/whale-motion.ts");
const loader = new FaunaLoader();
loader.register(parser => {
	parser.loadTextureImage = async () => new Texture({width:512,height:512});
	return {name:"CPU_TEXTURE_PLACEHOLDER"};
});
const gltf = await loader.parseAsync(Uint8Array.from(await readFile(resolve(directory, "humpback-lod0.glb"))).buffer, "");
const authored = gltf.scene.getObjectByName("humpback_body");
assert(authored instanceof SkinnedMesh);
assert.equal(authored.skeleton.bones.length, 7);
const whale = makeWhale();
const binding = bindWhaleLod0(whale, gltf.scene, {value:0});
assert(whale.hull instanceof SkinnedMesh);
const sample = new Vector3();
const matrix = new Matrix4();
const frames = [];
let maxPosition = 0;
for (const [name, phase, effort] of [["neutral",0,0],["up",Math.PI/2,1],["down",Math.PI*1.5,1],["glide",Math.PI/2,.11]]) {
	poseWhaleSpine(whale, phase, effort);
	whale.hull.skeleton.update();
	const geometry = whale.hull.geometry;
	for (let vertex = 0; vertex < geometry.getAttribute("position").count; vertex += 53) {
		sample.fromBufferAttribute(geometry.getAttribute("position"),vertex);
		whale.hull.applyBoneTransform(vertex,sample);
		assert(sample.toArray().every(Number.isFinite));
		maxPosition = Math.max(maxPosition,sample.length());
	}
	frames.push({name,phase,effort,bones:whale.hull.skeleton.bones.map((bone,index)=>matrix.copy(bone.matrixWorld).multiply(whale.hull.skeleton.boneInverses[index]).toArray()),objects:[whale.dorsalFin,whale.flukes,...whale.flippers].map(object=>({name:object.name,matrix:object.matrixWorld.toArray()})),flex:whale.lobes[0].morphTargetInfluences[0]});
}
const report = {result:"PASS",triangles:gltf.scene.getObjectByName("humpback_body").geometry.index.count/3,bones:7,maxSampledRadiusM:maxPosition,frames};
await writeFile(resolve(directory,"motion-validation.json"),JSON.stringify(report,null,2)+"\n");
binding.dispose();
console.log(JSON.stringify({result:report.result,bones:report.bones,maxSampledRadiusM:maxPosition}));
