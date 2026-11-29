import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D } from "three";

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

export function Krill({balanced,time}:{balanced:boolean;time:{value:number}}) {
	const swarm=useMemo(()=>{
		const material=new MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.05});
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
		const count=balanced?108:208;
		const mesh=new InstancedMesh(shrimp(),material,count);
		const center=[[-2.1,-3.7,8.2],[5,-7.4,8.5],[-4,-11.4,5.5],[3,-16.8,8.3],[-3,-24.4,6.1],[-3.8,-32.7,9.8],[3.2,-36.8,5.2],[8.1,-46.9,14.6]];
		const transform=new Object3D();
		let seed=7373;
		const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
		for(let i=0;i<count;i++) {
			const [x,y,z]=center[i%center.length];
			const u=random()-.5;
			transform.position.set(x+6.8*u,y+Math.sin(4*u)*.8+(random()-.5)*1.32,z+u*2.9+(random()-.5)*3.4);
			transform.rotation.set((random()-.5)*.42,-.84+random()*1.48,(random()-.5)*.58);
			transform.scale.setScalar((.063+.046*random())*(y < -30 ? 1.55 : 1));
			transform.updateMatrix();
			mesh.setMatrixAt(i,transform.matrix);
		}
		mesh.computeBoundingSphere();
		return mesh;
	},[time,balanced]);
	useEffect(()=>()=>{swarm.geometry.dispose();swarm.material.dispose();swarm.dispose();},[swarm]);
	return <primitive object={swarm}/>;
}
