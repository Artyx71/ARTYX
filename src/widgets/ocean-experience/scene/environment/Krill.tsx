import { useEffect, useMemo } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
	BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Frustum, Group, InstancedMesh,
	Matrix4, MeshStandardMaterial, Object3D, PerspectiveCamera, Sphere, Vector3,
} from "three";
import { FaunaLoader, faunaPart, geometryInLocalSpace, seabedFaunaLodPaths } from "../assets/fauna-loader";

function shrimp() {
	const xyz: number[] = [], colors: number[] = [], faces: number[] = [];
	const sections = [
		[-.48,.105,.018], [-.417,.113,.083], [-.304,.086,.105], [-.153,.05,.097],
		[-.088,.023,.083], [.012,-.013,.079], [.109,-.039,.070],
		[.205,-.051,.057], [.30,-.045,.043], [.416,-.021,.024],
	];
	const sides = 8;
	for (const [i,[x,y,r]] of sections.entries()) for(let j=0;j<sides;j++) {
		const a=j/sides*2*Math.PI;
		xyz.push(x,y+r*Math.cos(a),.84*r*Math.sin(a));
		const back = Math.max(0, Math.cos(a));
		const shell = i < 4 ? .035 : .02 * Math.sin(i * 2.6);
		colors.push(.43 + .31 * back + shell, .25 + .37 * back, .21 + .35 * back - shell);
		if(i) {
			const p=i*sides+j, q=i*sides+(j+1)%sides;
			faces.push(p,p-sides,q-sides,p,q-sides,q);
		}
	}
	const triangle = (points: [number, number, number][], color: number[], side = 1) => {
		const base = xyz.length / 3;
		for (const [x, y, z] of points) {
			xyz.push(x, y, z * side);
			colors.push(...color);
		}
		faces.push(base, side > 0 ? base + 1 : base + 2, side > 0 ? base + 2 : base + 1);
	};
	const eye: [number, number, number][] = [
		[-.453,.13,.063], [-.393,.11,.079], [-.36,.153,.077], [-.414,.177,.065],
	];
	for (const side of [-1, 1]) {
		// Уроподы обрамляют центральный тельсон, а усики продолжают контур головы.
		triangle([[.395,-.02,.016],[.55,.016,.10],[.526,-.003,.048]], [.45,.49,.44], side);
		triangle([[.395,-.02,.016],[.526,-.003,.048],[.548,.001,.018]], [.39,.43,.39], side);
		triangle([[-.457,.119,.047],[-.448,.126,.057],[-.625,.147,.11]], [.38,.43,.39], side);
		triangle([[-.448,.126,.057],[-.618,.154,.114],[-.625,.147,.11]], [.38,.43,.39], side);
		triangle([[-.625,.147,.11],[-.618,.154,.114],[-.77,.177,.153]], [.40,.45,.42], side);
		triangle([[-.52,.127,.008],[-.459,.109,.045],[-.446,.126,.057]], [.49,.34,.28], side);
		for (let i = 0; i < eye.length; i++) {
			triangle([eye[i], eye[(i + 1) % eye.length], [-.41,.147,.103]], [.022,.025,.023], side);
		}
		for (let i = 0; i < 3; i++) {
			const x = -.31 + i * .061;
			triangle([[x,.025,.041],[x + .047,-.109 + i * .014,.084],[x + .026,.016,.051]], [.34,.26,.24], side);
		}
		for (let i = 0; i < 5; i++) {
			const x = -.11 + i * .085;
			const y = -.024 - i * .009;
			triangle([[x,y,.032],[x + .06,y - .079 + i * .005,.073],[x + .022,y - .008,.048]], [.40,.34,.30], side);
		}
	}
	triangle([[.397,-.012,-.019],[.397,-.012,.019],[.56,.016,0]], [.48,.50,.45]);
	const geometry=new BufferGeometry();
	geometry.setAttribute("position",new Float32BufferAttribute(xyz,3));
	geometry.setAttribute("color",new Float32BufferAttribute(colors,3));
	geometry.setIndex(faces);
	geometry.computeVertexNormals();
	return geometry;
}

function krillMaterial(time: { value: number }, source?: MeshStandardMaterial) {
		const material=source?.clone() ?? new MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.05});
		material.onBeforeCompile=(shader)=>{
			shader.uniforms.flowTime=time;
			shader.vertexShader="uniform float flowTime;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
				#include <begin_vertex>
				float phase=dot(instanceMatrix[3].xyz,vec3(3.4,1.7,6.3));
				float beat=flowTime*.74+phase;
				float flex=sin(3.*beat)*smoothstep(-.04,.52,position.x);
				transformed.y+=.045*flex;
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

export function Krill({balanced,time}:{balanced:boolean;time:{value:number}}) {
	const [close, far] = useLoader(FaunaLoader, seabedFaunaLodPaths);
	const swarm=useMemo(()=>{
		const count=balanced?108:208;
		function authored(root: Object3D, lod: 0 | 2) {
			root.updateMatrixWorld(true);
			const source = faunaPart(root, `krill_lod${lod}`);
			return new InstancedMesh(geometryInLocalSpace(source), krillMaterial(time, source.material), count);
		}
		const group = new Group();
		const high = authored(close.scene, 0);
		const middle = new InstancedMesh(shrimp(), krillMaterial(time), count);
		const low = authored(far.scene, 2);
		const batches = [high, middle, low];
		for (const [lod, mesh] of batches.entries()) {
			mesh.name = `Antarctic krill LOD ${lod}`;
			mesh.frustumCulled = false;
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			group.add(mesh);
		}
		const center=[[-2.1,-3.7,8.2],[5,-7.4,8.5],[-4,-11.4,5.5],[3,-16.8,8.3],[-3,-24.4,6.1],[-3.8,-32.7,9.8],[3.2,-36.8,5.2],[8.1,-46.9,14.6]];
		const transform=new Object3D();
		const positions: { point: Vector3; scale: number; matrix: Matrix4 }[] = [];
		let seed=7373;
		const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
		for(let i=0;i<count;i++) {
			const [x,y,z]=center[i%center.length];
			const u=random()-.5;
			transform.position.set(x+6.8*u,y+Math.sin(4*u)*.8+(random()-.5)*1.32,z+u*2.9+(random()-.5)*3.4);
			transform.rotation.set((random()-.5)*.42,-.84+random()*1.48,(random()-.5)*.58);
			transform.scale.setScalar((.063+.046*random())*(y < -30 ? 1.55 : 1));
			transform.updateMatrix();
			positions.push({ point: transform.position.clone(), scale: transform.scale.x, matrix: transform.matrix.clone() });
		}
		const previous = new Matrix4();
		const viewProjection = new Matrix4();
		const visibility = new Frustum();
		const field = new Sphere(new Vector3(), .85);
		let screenHeight = 0;
		return {
			group,
			update(camera: PerspectiveCamera, height: number) {
				camera.updateMatrixWorld();
				viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
				if (previous.equals(viewProjection) && screenHeight === height) return;
				previous.copy(viewProjection);
				screenHeight = height;
				visibility.setFromProjectionMatrix(viewProjection);
				const focal = height / (2 * Math.tan(camera.fov * Math.PI / 360));
				const closeCandidates: { pixels: number; matrix: Matrix4 }[] = [];
				for (const mesh of batches) mesh.count = 0;
				for (const { point, scale, matrix } of positions) {
					field.center.copy(point);
					// Радиус содержит отклонения от течения, заданные в том же вершинном шейдере.
					if (!visibility.intersectsSphere(field)) continue;
					const pixels = 1.33 * scale * focal / point.distanceTo(camera.position);
					if (pixels >= (balanced ? 7 : 11)) closeCandidates.push({ pixels, matrix });
					else {
						const mesh = pixels < 4 ? low : middle;
						mesh.setMatrixAt(mesh.count++, matrix);
					}
				}
				closeCandidates.sort((a, b) => b.pixels - a.pixels);
				for (const { matrix } of closeCandidates) {
					const mesh = high.count < (balanced ? 6 : 10) ? high : middle;
					mesh.setMatrixAt(mesh.count++, matrix);
				}
				for (const mesh of batches) {
					mesh.visible = mesh.count > 0;
					mesh.instanceMatrix.needsUpdate = mesh.visible;
				}
			},
			dispose() {
				for (const mesh of batches) {
					mesh.geometry.dispose();
					mesh.material.dispose();
					mesh.dispose();
				}
			},
		};
	},[time,balanced,close,far]);
	useFrame(({ camera, gl }) => {
		if (camera instanceof PerspectiveCamera) swarm.update(camera, gl.domElement.height);
	});
	useEffect(() => () => swarm.dispose(), [swarm]);
	return <primitive object={swarm.group} dispose={null}/>;
}
