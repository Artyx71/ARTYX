// Контроль численной непрерывности и независимых плеча, локтя и запястья.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Group } from "three";
import { animateGull } from "../../../../src/widgets/ocean-experience/scene/creatures/gull-motion.ts";

const directory = resolve(process.argv[2]);
const bytes = readFileSync(resolve(directory, "staging/gull-lod0.glb"));
const document = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
const nodes = document.nodes.map(node => {
	const group = new Group();
	group.name = node.name;
	group.position.fromArray(node.translation || [0, 0, 0]);
	return group;
});
for (let index = 0; index < nodes.length; index++) for (const child of document.nodes[index].children || []) nodes[index].add(nodes[child]);
const root = nodes[document.scenes[document.scene || 0].nodes[0]];
const find = name => {
 const joint = root.getObjectByName(name);
 assert(joint, name);
 return joint;
};
const gull = {group:root, wings:[find("gull_wing_0"),find("gull_wing_1")], elbows:[find("gull_elbow_0"),find("gull_elbow_1")],
 hands:[find("gull_hand_0"),find("gull_hand_1")], tail:find("gull_tail")};
const joints = [...gull.wings, ...gull.elbows, ...gull.hands, gull.tail];
let maxStep = 0;
let previous;
const dt = 1 / 240;
for (let time = 0; time < 30; time += dt) {
	animateGull(gull, time, 0, .3 * Math.sin(time), .25 * Math.sin(time * .5));
	const values = joints.flatMap(joint => [joint.rotation.x, joint.rotation.y, joint.rotation.z]);
	assert(values.every(Number.isFinite));
	if (previous) maxStep = Math.max(maxStep, ...values.map((value, index) => Math.abs(value - previous[index])));
	previous = values;
}
assert(maxStep < .12, maxStep);
const snapshots = {before: {}, after: {}};
for (const [phase, time] of [["glide", 10], ["up", 3.035], ["down", 3.2]]) {
	animateGull(gull, time, 0, 0, 0);
	snapshots.after[phase] = Object.fromEntries(joints.map(joint => [joint.name, [joint.rotation.x, joint.rotation.y, joint.rotation.z]]));
	const beat = time * 5.39 + .31 * Math.sin(.39 * time);
	const effort = Math.sin(time * .403) + .25 * Math.sin(time * .18);
	const fraction = Math.max(0, Math.min(1, (effort - .21) / (.77 - .21)));
	const burst = fraction * fraction * (3 - 2 * fraction);
	const before = {};
	for (const [index, side] of [[0, -1], [1, 1]]) {
		before['gull_wing_' + index] = [side * (-.15 + .52 * burst * Math.sin(beat)), 0, 0];
		before['gull_hand_' + index] = [side * (.14 + .34 * burst * Math.sin(beat - .86)), side * (.015 + .17 * burst * (.5 + .5 * Math.cos(beat))), 0];
	}
	before.gull_tail = [0, 0, .055 * Math.sin(time * .075 + .5) + .06 * burst * Math.cos(beat - .7)];
	snapshots.before[phase] = before;
}
writeFileSync(resolve(directory, "motion-poses.json"), JSON.stringify(snapshots, null, 2) + "\n");
writeFileSync(resolve(directory, "motion-verification.json"), JSON.stringify({seconds:30, sampleHz:240, maxRotationStep:maxStep, joints:joints.map(joint => joint.name)}, null, 2) + "\n");
console.log('Проверены 30 секунд, 7200 поз и семь суставов, максимальный шаг', maxStep);
