import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { importTs } from "./import-ts.mjs";
import { operatorMotion } from "../src/widgets/ocean-experience/scene/camera/operator.ts";

const { breach, crossing, crossingPulse, followGuide } = await importTs(
	"../src/widgets/ocean-experience/scene/weight-of-silence/passages.ts", import.meta.url);

test("Проводник пересекает вторую поверхность в центре светового следа при обоих направлениях прокрутки", () => {
	const p = new Vector3(), q = new Vector3();
	for (const direction of [1,-1]) {
		for(let i=-40;i<=40;i++) {
			const time = crossing + direction*i*.01;
			followGuide(time,p);
			assert.equal(Math.sign(p.y-breach[1]),Math.sign(time-crossing));
			if(i===0) assert.deepEqual(p.toArray(),[...breach]);
			if(i>-40) assert.ok(p.distanceTo(q)<.1);
			q.copy(p);
		}
	}
	assert.equal(crossingPulse(153),0);
	assert.equal(crossingPulse(crossing),1);
	assert.equal(crossingPulse(171),0);
});

test("Слежение за китом не смещает рубку, второй горизонт и экран при внезапном переходе", () => {
	const operator=operatorMotion();
	const eye=new Vector3(0,-8,14), aim=new Vector3(3,-10,-6), whale=new Vector3(6,-10,-2);
	operator.frame(eye,aim,2,0,1.77,.016,2,whale);
	assert.ok(eye.z<14);
	for (const [pos, second] of [[7.5,0],[8,0],[37.9,170],[47,224],[0,0]]) {
		for(const dt of [0,.001,.04,2]) {
			eye.set(2,5,-4);
			aim.set(2,4,0);
			assert.equal(operator.frame(eye,aim,pos,second,.45,dt,50,whale),0);
			assert.deepEqual(eye.toArray(),[2,5,-4]);
			assert.deepEqual(aim.toArray(),[2,4,0]);
		}
	}
});

test("При потере кита из виду оператор возвращается к общему плану без скачка фокусного расстояния", () => {
	const operator=operatorMotion();
	const whale=new Vector3(0,0,-12);
	const eye=new Vector3(), aim=new Vector3();
	let previous;
	for (let i=0;i<400;i++){
		whale.z-=.1;
		eye.set(0,0,0); aim.set(0,0,-5);
		const offset=operator.frame(eye,aim,2,0,1.78,1/60,i/60,whale);
		if(previous!==undefined)assert.ok(Math.abs(offset-previous)<.07);
		previous=offset;
	}
	assert.equal(eye.z,0);
});

test("При слежении за основным горбачом второй остаётся в кадре на разных фазах обоих маршрутов", async () => {
	const { cameraPose } = await importTs("../src/widgets/ocean-experience/scene/camera/route.ts", import.meta.url);
	const { whaleRoutePose } = await importTs("../src/widgets/ocean-experience/scene/creatures/whale-route.ts", import.meta.url);
	const { companionWhale } = await importTs("../src/widgets/ocean-experience/scene/creatures/companion.ts", import.meta.url);
	const { PerspectiveCamera, BoxGeometry, Mesh } = await import("three");
	const source = new Mesh(new BoxGeometry()), companion = companionWhale(source);
	const point = new Vector3(), tangent = new Vector3(), aim = new Vector3();
	try {
		for (const aspect of [320/720,390/844,1.3,1280/720]) {
			const camera = new PerspectiveCamera(46,aspect,.1,200);
			const operator = operatorMotion();
			for (let i=0;i<3000;i++) {
				const second=i/5;
				const angle = cameraPose(2,true,aspect,camera.position,aim);
				whaleRoutePose(second,point,tangent);
				camera.fov = angle + operator.frame(camera.position,aim,2,0,aspect,1/60,second,point);
				camera.lookAt(aim);
				camera.updateMatrixWorld();
				camera.updateProjectionMatrix();
				companion.update(second,2);
				point.copy(companion.mesh.position).project(camera);
				assert.ok(Math.abs(point.x)<.8 && Math.abs(point.y)<.8 && Math.abs(point.z)<1);
			}
		}
	} finally {
		companion.dispose();
		source.geometry.dispose();
		source.material.dispose();
	}
});

test("У монолитов боковой снос отсутствует и при остановке взгляд не уплывает", () => {
	const operator = operatorMotion();
	const position = 14.95;
	operator.reset(position);
	for (let i=0;i<120;i++) {
		const eye = new Vector3(58,-218,-59);
		const aim = new Vector3(51,-229,-89);
		operator.frame(eye,aim,position,35,16/9,1/60,i/60);
		assert.deepEqual(eye.toArray(),[58,-218,-59]);
		assert.deepEqual(aim.toArray(),[51,-229,-89]);
	}
});
