import { MathUtils, type Object3D } from "three";

type GullJoints = { wings: Object3D[]; elbows: Object3D[]; hands: Object3D[]; tail: Object3D };

export function animateGull(gull: GullJoints, time: number, index: number, lift: number, bank: number) {
	const phase = time * (2 * Math.PI * (2.8 + index * .1)) + index * 1.97;
	const cycle = phase % (2 * Math.PI);
	// Рабочий ход занимает 45% периода. Возврат складывает предплечье и кисть.
	const downstroke = cycle < Math.PI * .9;
	const progress = downstroke ? cycle / .9 : Math.PI + (cycle - Math.PI * .9) / 1.1;
	const stroke = -Math.cos(progress);
	const recovery = downstroke ? 0 : Math.sin(progress - Math.PI) ** 2;
	const effort = Math.sin(time * (.403 + .047 * index) + 2.21 * index)
		+ .25 * Math.sin(time * .18 - index) - .27 * lift - (index === 1 ? .44 : 0);
	const burst = MathUtils.smoothstep(effort, .21, .77);
	const tuck = .025 + .06 * Math.max(0, lift) + .23 * burst * recovery;

	for (let n = 0; n < 2; n++) {
		const side = n === 0 ? -1 : 1;
		const correction = MathUtils.clamp(bank * side, -.3, .3);
		gull.wings[n].rotation.set(side * (-.12 + .69 * burst * stroke), side * .025 * burst, .035 * correction);
		gull.elbows[n].rotation.set(side * (.055 + .13 * burst * recovery), side * tuck, 0);
		gull.hands[n].rotation.set(
			side * (.075 + .25 * burst * -Math.cos(cycle - .48)),
			side * (.02 + .23 * burst * recovery),
			-.08 * burst * Math.sin(cycle - .3) + .025 * correction,
		);
	}
	gull.tail.rotation.set(.075 * MathUtils.clamp(bank, -.7, .7), .025 * Math.sin(time * .7 + index),
		.025 * lift + .035 * burst * Math.sin(cycle - .6));
}
