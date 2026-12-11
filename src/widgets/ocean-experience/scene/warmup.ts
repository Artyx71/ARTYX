import { Camera, Group, Light, Material, Mesh, MeshStandardMaterial, Object3D, Scene, WebGLRenderer } from "three";
import { guardDirectLights } from "./assets/direct-light";
import { expeditionStart, expeditionViewportRate } from "../model/expedition";

// Точки по обе стороны смены света, тени и состава видимых планов.
export const warmShots: ReadonlyArray<readonly [number, boolean, number?]> = [
	[0,true],[1,true],[2,true],[2.61,true],[2.68,true],[3,true],[3.85,true],[4.65,true],[5.2,true],
	[5.62,true],[6,true],[7,true],[7.65,true],[8,true],
	[6,false],[6.63,false],[7,false],[7.65,false],[7.74,false],[8,false],[8.65,false],[9,false],
	// Боковые ракурсы всплытия показывают обратные стороны уступов и приборов.
	[8,true,.12],[8,true,.30],[8,true,.52],[8,true,.71],[8,true,.86],
	[9,false,.18],[9,false,.32],[9,false,.43],[9,false,.51],[9,false,.65],[9,false,.80],[9,false,.89],
	[expeditionStart + .15 * expeditionViewportRate,false],
	[expeditionStart + 7 * expeditionViewportRate,false],
	[expeditionStart + 117 * expeditionViewportRate,false],
	[expeditionStart + 52 * expeditionViewportRate,false],
	[expeditionStart + 75 * expeditionViewportRate,false],
	[expeditionStart + 145 * expeditionViewportRate,false],
	[expeditionStart + 161 * expeditionViewportRate,false],
	[expeditionStart + 181 * expeditionViewportRate,false],
	[expeditionStart + 220 * expeditionViewportRate,false],
];

export function compileVisible(gl:WebGLRenderer, scene:Scene, camera:Camera, compiled:Set<string>) {
	const lights:number[]=[];
	scene.traverseVisible(node=>{
		if(node instanceof Light && node.layers.test(camera.layers)) lights.push(node.id,Number(node.castShadow));
	});
	const signature=lights.join(".");
	const batch=new Group();
	scene.traverseVisible(node=>{
		const object=node as Mesh;
		if(!object.material || !object.layers.test(camera.layers)) return;
		const materials:Material[]=Array.isArray(object.material) ? object.material : [object.material];
		let updated=false;
		for(const material of materials){
			if(material instanceof MeshStandardMaterial && guardDirectLights(material)) updated=true;
		}
		const key=signature+":"+materials.map(m=>m.id).join(".")+":"+object.type+":"+object.geometry?.id+":"+Number(object.receiveShadow);
		if(compiled.has(key) && !updated) return;
		compiled.add(key);
		// compileAsync только обходит дерево. Ссылки сохраняют настоящие morph/instance/skin атрибуты;
		// их владельцы и матрицы в рабочей сцене не изменяются.
		batch.children.push(object);
	});
	if(!batch.children.length) return Promise.resolve();
	return gl.compileAsync(batch,camera,scene);
}

// Промежуточный flush отправляет команды драйверу, завершение последней загрузки подтверждается fence.
export async function finishUploads(gl:WebGLRenderer,signal:AbortSignal) {
	const gpu=gl.getContext() as WebGL2RenderingContext;
	const fence=gpu.fenceSync(gpu.SYNC_GPU_COMMANDS_COMPLETE,0);
	if(!fence) throw new Error("Недоступна синхронизация WebGL");
	gpu.flush();
	try{
		while(!signal.aborted) {
			const status=gpu.clientWaitSync(fence,0,0);
			if(status===gpu.ALREADY_SIGNALED || status===gpu.CONDITION_SATISFIED) return;
			if(status===gpu.WAIT_FAILED || gpu.isContextLost()) throw new Error("Прерван прогрев WebGL");
			await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
		}
	}finally{gpu.deleteSync(fence);}
}

// В первом пробном draw видимой группы драйвер получает буферы также для обратных ракурсов.
// После этого обычное отсечение полностью восстанавливается, включая исходное значение каждого объекта.
export function drawWarmFrame(gl:WebGLRenderer,scene:Scene,camera:Camera,uploaded:WeakSet<Object3D>){
	const culled:Object3D[]=[];
	scene.traverseVisible(object=>{
		if(uploaded.has(object) || !(object as Mesh).material || !object.layers.test(camera.layers))return;
		uploaded.add(object);
		if(object.frustumCulled){
			culled.push(object);
			object.frustumCulled=false;
		}
	});
	try{gl.render(scene,camera);}finally{
		for(const object of culled)object.frustumCulled=true;
	}
}
