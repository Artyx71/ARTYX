import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import { cameraPose } from "./route";

export type AscentOrigin = "terminal" | "rift";
const path = (points: number[][]) => new CatmullRomCurve3(points.map(([x,y,z])=>new Vector3(x,y,z)));
const hatchEye = new Vector3(), hatchTarget = new Vector3();
cameraPose(6,true,1.5,hatchEye,hatchTarget);
const climbs = {
	terminal: path([hatchEye.toArray(),[.5,-45.8,6],[.8,-39,13],[.2,-26,17],[0,-11,18],[0,-2.7,18],[0,0,18]]),
	rift: path([[46.5,-114.8,11],[47,-100,14],[44,-77,20],[32,-48,24],[16,-21,23],[3,-5.5,20],[0,0,18]]),
};
const views = {
	terminal: path([hatchTarget.toArray(),[.5,-40,-5],[1,-23,-4],[0,-7,-5],[0,0,-8],[0,3,-13],[0,4,-18]]),
	rift: path([[46.1,-117.9,-16.2],[42,-87,-9],[36,-53,-1],[21,-32,-4],[6,-8,-9],[0,2,-12],[0,4,-18]]),
};
const riftStart = new Vector3(), riftView = new Vector3();
const end = new Vector3(), endView = new Vector3(), cross = new Vector3(0,0,18), light = new Vector3(0,4,-18);

// Локальный разгон и торможение сохраняют кривую и её середину, убирая рывки на стыках.
function climbProgress(u:number) {
	const edge=.12;
	if(u<edge) {
		const x=u/edge;
		return edge*x*x*(2-x);
	}
	const finish=.03;
	if(u>1-finish) {
		const x=(1-u)/finish;
		return 1-finish*x*x*(2-x);
	}
	return u;
}

export function ascentPose(t:number, origin:AscentOrigin, aspect:number, eye:Vector3, target:Vector3) {
	const narrow = 1-MathUtils.smoothstep(aspect,.65,1.45);
	const leaveCabin = origin==="terminal" ? .22 : 0;
	if(t<leaveCabin) return cameraPose(8-2*MathUtils.smoothstep(t,0,leaveCabin),true,aspect,eye,target);
	if(t<=.83) {
		const u=climbProgress(MathUtils.clamp((t-leaveCabin)/(.83-leaveCabin),0,1));
		climbs[origin].getPoint(u,eye);
		views[origin].getPoint(u,target);
		if(origin==="rift") {
			cameraPose(9,false,aspect,riftStart,riftView);
			eye.z+=(riftStart.z-11)*(1-u);
			target.x+=(riftView.x-46.1)*(1-u);
		}
		return MathUtils.lerp(origin==="rift" ? 49 : 53,48,u)+12*narrow;
	}
	const u=MathUtils.smoothstep(t,.83,1);
	const fov=cameraPose(0,true,aspect,end,endView);
	eye.lerpVectors(cross,end,u);
	target.lerpVectors(light,endView,u);
	return fov;
}

const depthStops=[0,1,8.3,22.25,33,50.7,59,76,96,115];

// По одному расчёту выбираются видимые группы, источники света и их варианты на прогреве и в живом подъёме.
export function ascentChapter(t:number, origin:AscentOrigin, depth:number) {
	if(origin==="terminal" && t<.22) return Math.round((8-2*MathUtils.smoothstep(t,0,.22))*16)/16;
	const segment=depthStops.findIndex(stop=>depth<=stop);
	if(segment<=0)return segment<0 ? 9 : 0;
	const progress=segment-1+(depth-depthStops[segment-1])/(depthStops[segment]-depthStops[segment-1]);
	return Math.round(progress*16)/16;
}
