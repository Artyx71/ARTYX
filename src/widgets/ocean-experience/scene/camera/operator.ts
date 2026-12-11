import { MathUtils, Vector3 } from "three";

const smooth = MathUtils.smoothstep;

// Прокрутка определяет точную позу. Остаточное движение влияет только на направление взгляда.
export function operatorMotion() {
	let previous = 0, momentum = 0;
	const subject = new Vector3();
	return {
		reset(position: number) {
			previous = position;
			momentum = 0;
		},
		frame(eye: Vector3, aim: Vector3, position: number, seconds: number,
			aspect: number, delta: number, time: number, whale?: Vector3) {
			const step = position - previous;
			previous = position;
			const dt = MathUtils.clamp(delta, 1 / 240, .08);
			const rate = MathUtils.clamp(step / dt, -2, 2);
			momentum = Math.abs(step) > .35 ? 0 : MathUtils.damp(momentum, rate, 6, dt);
			const openSea = smooth(position, .1, .77) * (1 - smooth(position, 5.3, 5.94));
			const rift = smooth(seconds, 1, 9) * (1 - smooth(seconds, 50, 67));
			const motion = openSea + rift * .65;
			const wide = smooth(aspect, .58, 1.65);
			const pass = smooth(position, 1.57, 1.99) * (1 - smooth(position, 2.13, 2.63));
			let tracking = 0;
			if (pass && whale) {
				// Возвращаемся к общему плану до того, как кит уйдёт за кромку льда.
				tracking = pass * (.19 + .81 * wide) * (1 - smooth(whale.distanceTo(eye), 19 + (1-wide)*14, 29 + (1-wide)*14));
				subject.copy(whale);
				subject.x = MathUtils.clamp(subject.x - 1.42, -4.4, 6);
				subject.y = MathUtils.clamp(subject.y, -12, -11.2);
				subject.z = Math.min(subject.z, -2);
				eye.y -= tracking * 1.12;
				eye.x += tracking * subject.x * .58;
				eye.z -= tracking * (4.5 + wide * .84);
				aim.lerp(subject, tracking * (.22 + .48 * wide));
			}
			const below = smooth(position, 3.97, 4.38) * (1 - smooth(position, 4.5, 4.94));
			aim.x -= below * 3.5 * wide;
			aim.y += below * 2.35;
			// В тесном проходе камера остаётся на точной траектории даже при свободном обзоре.
			eye.x += openSea * .045 * Math.sin(time*.72);
			aim.y += openSea * .064 * Math.sin(time*.87) + motion * .125 * momentum;
			aim.x += openSea * .087 * Math.cos(time*.47);
			return -tracking * (1.7 + wide * 2.1) + 2.4 * below;
		},
	};
}
