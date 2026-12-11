import { Mesh, MeshStandardMaterial, type Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { geometryInLocalSpace } from "../assets/fauna-loader";

// У дальней модели общий материал. Все части сгибаются в одной системе координат.
export function companionWhale(source: Object3D) {
	source.updateMatrixWorld(true);
	const meshes: Mesh[] = [];
	source.traverse(node => { if (node instanceof Mesh) meshes.push(node); });
	const parts = meshes.map(node => {
		const part = geometryInLocalSpace(node);
		part.morphTargetsRelative = false;
		for (const name of Object.keys(part.attributes)) if (name !== "position" && name !== "normal") part.deleteAttribute(name);
		return part;
	});
	const geometry = mergeGeometries(parts);
	for (const part of parts) part.dispose();
	const cycle = { value: 0 };
	const material = new MeshStandardMaterial({ color: "#193942", roughness: .88 });
	material.onBeforeCompile = shader => {
		shader.uniforms.cycle = cycle;
		shader.vertexShader = "uniform float cycle;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
			#include <begin_vertex>
			float arc = smoothstep(-1.,8.,position.x);
			transformed.y += arc * 1.65 * sin(cycle - .24*position.x);
			transformed.y += .58 * smoothstep(1.7,5.4,abs(position.z)) * sin(cycle*.5+.7);
		`);
	};
	const mesh = new Mesh(geometry,material);
	mesh.name = "Distant humpback";
	mesh.scale.setScalar(.78);
	return {
		mesh,
		update(seconds: number, position: number) {
			// Эллипс целиком перед ледяной стеной. Животное разворачивается вдали от камеры.
			const angle = seconds * .105 + 1.24;
			mesh.position.set(1.6 + 5.15 * Math.cos(angle), -14.6 + .67 * Math.sin(angle*2), -7.7 - 3.22 * Math.sin(angle));
			mesh.rotation.set(.05*Math.cos(angle), Math.atan2(-3.22*Math.cos(angle),5.15*Math.sin(angle)), -.06*Math.cos(2*angle),"YXZ");
			cycle.value = seconds*.93 + .25*Math.sin(seconds*.4);
			mesh.visible = position > .45 && position < 3.3;
		},
		dispose() { geometry.dispose(); material.dispose(); },
	};
}
