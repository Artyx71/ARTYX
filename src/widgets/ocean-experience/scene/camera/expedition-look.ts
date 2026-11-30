import { useEffect, useRef } from "react";
import { MathUtils } from "three";

type Gesture = { id: number; x: number; y: number };

export function expeditionLookStrength(seconds: number, reducedMotion: boolean) {
	const entry = MathUtils.smoothstep(seconds, 3, 12);
	const face = MathUtils.smoothstep(seconds, 61, 70) * (1 - MathUtils.smoothstep(seconds, 82, 91));
	const display = 1 - MathUtils.smoothstep(seconds, 194, 210);
	return entry * (1 - .78 * face) * display * (reducedMotion ? .25 : 1);
}

export function useExpeditionLook(enabled: boolean) {
	const look = useRef({ x: 0, y: 0, yaw: 0, pitch: 0, reducedMotion: false });
	useEffect(() => {
		if (!enabled) return;
		const state = look.current;
		const lifecycle = new AbortController();
		const { signal } = lifecycle;
		const options = { passive: true, signal };
		const media = matchMedia("(prefers-reduced-motion: reduce)");
		let gesture: Gesture | null = null;
		const motion = () => { state.reducedMotion = media.matches; };
		const clear = () => {
			gesture = null;
			state.x = 0;
			state.y = 0;
		};
		const overControl = (target: EventTarget | null) =>
			target instanceof Element && Boolean(target.closest('button,a,dialog,nav,input,[role="dialog"]'));

		window.addEventListener("pointerdown", event => {
			if (event.pointerType === "touch" && event.isPrimary && !overControl(event.target)) {
				gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
			}
		}, options);
		window.addEventListener("pointermove", event => {
			if (overControl(event.target)) {
				clear();
				return;
			}
			if (event.pointerType === "mouse" && event.buttons === 0) {
				state.x = MathUtils.clamp(event.clientX / innerWidth * 2 - 1, -1, 1);
				state.y = MathUtils.clamp(1 - event.clientY / innerHeight * 2, -1, 1);
			} else if (gesture?.id === event.pointerId) {
				const dx = event.clientX - gesture.x;
				const dy = event.clientY - gesture.y;
				// Горизонтальный жест поворачивает взгляд, вертикальная прокрутка остаётся нативной.
				state.x = Math.abs(dx) > Math.max(8, Math.abs(dy) * 1.25) ? MathUtils.clamp(dx / 65, -1, 1) : 0;
				state.y = 0;
			}
		}, options);
		window.addEventListener("pointerup", event => {
			if (gesture?.id === event.pointerId) clear();
		}, options);
		window.addEventListener("pointercancel", clear, options);
		window.addEventListener("pointerout", event => {
			if (event.pointerType === "mouse" && !event.relatedTarget) clear();
		}, options);
		window.addEventListener("scroll", clear, options);
		window.addEventListener("blur", clear, options);
		media.addEventListener("change", motion, { signal });
		motion();
		return () => {
			lifecycle.abort();
			clear();
			state.yaw = 0;
			state.pitch = 0;
		};
	}, [enabled]);
	return look;
}
