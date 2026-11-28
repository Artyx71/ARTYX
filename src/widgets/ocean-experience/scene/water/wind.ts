// Медленный фронт приходит с моря; разная длина затиший сохраняется при обратной прокрутке.
export function surfaceGust(seconds: number) {
	const phase = seconds * 0.136 + 0.62 * Math.sin(seconds * 0.038) - 0.8;
	const front = Math.max(0, Math.min(1, (Math.sin(phase) - 0.04) / 0.90));
	return front * front * (3 - 2 * front);
}

export const windGLSL = `
float surfaceGust(float seconds) {
  return smoothstep(.04,.94,sin(seconds*.136+.62*sin(seconds*.038)-.8));
}
`;
