export type RendererStatus = "preparing" | "running" | "paused" | "unavailable";

export type RendererSample = Readonly<{
	time: number;
	frameMs: number;
	p95Ms: number;
	calls: number;
	triangles: number;
	geometries: number;
	textures: number;
	dpr: number;
	quality: "high" | "balanced";
}>;

export type RendererSnapshot = Readonly<{ status: RendererStatus; sample: RendererSample | null }>;
const initial: RendererSnapshot = { status: "preparing", sample: null };

export function createRendererMetrics() {
	let current = initial;
	const listeners = new Set<() => void>();
	function publish(next: RendererSnapshot) {
		current = next;
		for (const listener of listeners) listener();
	}
	return {
		getSnapshot: () => current,
		getInitialSnapshot: () => initial,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => { listeners.delete(listener); };
		},
		setStatus(status: RendererStatus) {
			if (status !== current.status) publish({ ...current, status });
		},
		sample(sample: RendererSample) {
			publish({ status: "running", sample });
		},
	};
}

export type RendererMetrics = ReturnType<typeof createRendererMetrics>;
