import { useEffect, useMemo } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	type Camera, DynamicDrawUsage, Frustum, InstancedMesh, Matrix4, type MeshStandardMaterial,
	Object3D, Sphere, Vector3,
} from "three";
import { FaunaLoader, faunaPart, geometryInLocalSpace, seabedFaunaLodPaths } from "../assets/fauna-loader";
import { krillMotion } from "./krill-motion";

function krillMaterial(time: { value: number }, source: MeshStandardMaterial) {
	const material=source.clone();
	material.onBeforeCompile=(shader)=>{
		shader.uniforms.flowTime=time;
		shader.vertexShader=`uniform float flowTime; attribute vec3 _pleopod; ${krillMotion}\n`+shader.vertexShader.replace("#include <begin_vertex>",`
			#include <begin_vertex>
			float phase=dot(instanceMatrix[3].xyz,vec3(3.4,1.7,6.3));
			float beat=flowTime*.74+phase;
			transformed=krillPose(position,_pleopod,flowTime*(31.+4.*sin(phase))+phase);
		`).replace("#include <project_vertex>",`
			vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
			mvPosition.xyz+=vec3(.61*sin(beat*.53),.19*cos(beat*.78),.29*sin(beat*.32));
			mvPosition.x-=.13*pow(max(0.,sin(beat)),6.);
			mvPosition=modelViewMatrix*mvPosition;
			gl_Position=projectionMatrix*mvPosition;
		`);
	};
	return material;
}


export function Krill({ balanced, time }: { balanced: boolean; time: { value: number } }) {
	const [,source] = useLoader(FaunaLoader, seabedFaunaLodPaths);
	const swarm = useMemo(() => {
		const count = balanced ? 108 : 208;
		source.scene.updateMatrixWorld(true);
		const model = faunaPart(source.scene, "krill_lod1");
		const mesh = new InstancedMesh(geometryInLocalSpace(model), krillMaterial(time, model.material), count);
		mesh.name = "Antarctic krill LOD 1";
		mesh.userData.lod = 1;
		mesh.frustumCulled = false;
		mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		mesh.count = 0;
		const center=[[-2.1,-3.7,8.2],[5,-7.4,8.5],[-4,-11.4,5.5],[3,-16.8,8.3],[-3,-24.4,6.1],[-3.8,-32.7,9.8],[3.2,-36.8,5.2],[8.1,-46.9,14.6]];
		const transform=new Object3D();
		const positions: { point: Vector3; matrix: Matrix4 }[] = [];
		let seed=7373;
		const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
		for(let i=0;i<count;i++) {
			const [x,y,z]=center[i%center.length];
			const u=random()-.5;
			transform.position.set(x+6.8*u,y+Math.sin(4*u)*.8+(random()-.5)*1.32,z+u*2.9+(random()-.5)*3.4);
			transform.rotation.set((random()-.5)*.42,-.84+random()*1.48,(random()-.5)*.58);
			transform.scale.setScalar((.063+.046*random())*(y < -30 ? 1.55 : 1));
			transform.updateMatrix();
			positions.push({ point: transform.position.clone(), matrix: transform.matrix.clone() });
		}
		const previous = new Matrix4();
		const viewProjection = new Matrix4();
		const visibility = new Frustum();
		// Радиус содержит отклонения от течения в вершинном шейдере.
		const field = new Sphere(new Vector3(), .85);

		return {
			mesh,
			update(camera: Camera) {
				camera.updateMatrixWorld();
				viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
				if (previous.equals(viewProjection)) return;
				previous.copy(viewProjection);
				visibility.setFromProjectionMatrix(viewProjection);
				mesh.count = 0;
				for (const { point, matrix } of positions) {
					field.center.copy(point);
					if (visibility.intersectsSphere(field)) mesh.setMatrixAt(mesh.count++, matrix);
				}
				mesh.visible = mesh.count > 0;
				mesh.instanceMatrix.needsUpdate = mesh.visible;
			},
			dispose() {
				mesh.geometry.dispose();
				mesh.material.dispose();
				mesh.dispose();
			},
		};
	}, [time, balanced, source]);
	useFrame(({ camera }) => swarm.update(camera));
	useEffect(() => () => swarm.dispose(), [swarm]);
	return <primitive object={swarm.mesh} dispose={null}/>;
}
