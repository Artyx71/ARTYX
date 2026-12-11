import { useEffect, useMemo } from "react";
import { DoubleSide, MeshStandardMaterial } from "three";
import { salvageGeometry } from "./salvageGeometry";

export function Salvage({ position, bridge, reduced, time }:{
	position: number; bridge:boolean; reduced:boolean; time:{value:number};
}){
	const geometry=useMemo(salvageGeometry,[]);
	const material=useMemo(()=>{
		const salvage = new MeshStandardMaterial({roughness:.88,vertexColors:true,side:DoubleSide});
		salvage.onBeforeCompile=shader=>{
			shader.uniforms.currentTime=reduced?{value:0}:time;
			shader.vertexShader="uniform float currentTime; attribute vec2 flow;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
				#include <begin_vertex>
				float clock=currentTime;
				if(flow.x>=5.){
					float track=clock*.58+flow.x;
					float yaw=atan(.16*cos(track),.38*sin(track));
					float tail=.035*smoothstep(-.13,.54,flow.y)*sin(clock*8.6+flow.x*3.-flow.y*4.);
					transformed+=vec3(.38*cos(track),.061*sin(2.*track),-.16*sin(track));
					vec2 offset=vec2(.18*flow.y,tail);
					transformed.xz+=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*offset-vec2(offset.x,0.);
				}else if(flow.x>1.5){
					float t=fract(flow.x+clock*.12);
					vec3 origin=vec3(position.x,1.14,3.);
					float radius=smoothstep(.0,.08,t)*(1.-smoothstep(.76,1.,t));
					transformed=origin+(position-origin)*radius+vec3(.38*t+.09*sin(13.*t),-.99*t,.36*t);
				}else{
					float drift=.82*clock+position.x*1.6+position.y*3.1;
					transformed.x+=flow.x*(.092+.069*sin(drift)+.027*sin(.59*clock));
					transformed.z+=flow.x*(.061+.042*cos(drift*.67));
				}
			`);
		};
		return salvage;
	},[time,reduced]);
	useEffect(()=>()=>geometry.dispose(),[geometry]);
	useEffect(()=>()=>material.dispose(),[material]);
	return <mesh name="Snagged trawl" visible={position>4.38 && position<(bridge?6.93:7.18)} geometry={geometry} material={material}/>;
}
