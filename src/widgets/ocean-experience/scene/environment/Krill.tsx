import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D } from "three";

function shrimp() {
	const xyz:number[]=[], colors:number[]=[], faces:number[]=[];
	const sections=[
		[-.48,.10,.012],[-.41,.11,.078],[-.26,.07,.105],[-.07,.01,.10],
		[.07,-.035,.077],[.20,-.048,.061],[.31,-.042,.046],[.42,-.015,.025],
	];
	const sides=8;
	for (const [i,[x,y,r]] of sections.entries()) for(let j=0;j<sides;j++) {
		const a=j/sides*2*Math.PI;
		xyz.push(x,y+r*Math.cos(a),.84*r*Math.sin(a));
		const back=Math.max(0,Math.cos(a));
		colors.push(.43+.31*back,.25+.40*back,.21+.37*back);
		if(i) {
			const p=i*sides+j, q=i*sides+(j+1)%sides;
			faces.push(p,p-sides,q-sides,p,q-sides,q);
		}
	}
	const triangle = (points:number[], color:number[]) => {
		const base=xyz.length/3; xyz.push(...points); colors.push(...color,...color,...color);
		faces.push(base,base+1,base+2);
	};
	for(const side of [-1,1]) {
		triangle([.38,-.015,0,.56,.02,.105*side,.53,-.01,.018*side],[.45,.48,.45]);
		triangle([-.395,.11,.058*side,-.77,.172,.153*side,-.39,.12,.066*side],[.36,.41,.38]);
		for(let i=0;i<4;i++) {
			const x=-.25+i*.073;
			triangle([x,.035,.032*side,x+.13,-.13,.078*side,x+.033,.015,.054*side],[.35,.30,.29]);
		}
		triangle([-.441,.143,.054*side,-.385,.161,.076*side,-.387,.103,.086*side],[.018,.024,.021]);
	}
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
