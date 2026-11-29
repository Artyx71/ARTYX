import {
	type Box3, type Camera, type Group, InstancedMesh, LessEqualDepth, type Material, Matrix4,
	Mesh, MeshDepthMaterial, MeshStandardMaterial, NoBlending, NormalBlending, PerspectiveCamera, Scene, ShaderMaterial,
	SkinnedMesh, Vector3, Vector4, type WebGLRenderer,
} from "three";

export type OcclusionColony = { matrix: Matrix4; localBounds: Box3; triangles: number };

const minTriangles = 2_000_000;
const maxQueries = 256;
const settleMs = 120;
const timeoutMs = 400;
const empty: ReadonlySet<OcclusionColony> = new Set();

const solidFragment = "void main() { gl_FragColor = vec4(1.0); }";
const rectVertex = `#version 300 es
uniform vec4 rect;
uniform float z;
void main() {
	float x = (gl_VertexID & 1) == 0 ? rect.x : rect.z;
	float y = (gl_VertexID & 2) == 0 ? rect.y : rect.w;
	gl_Position = vec4(x, y, z, 1.0);
}`;
const rectFragment = `#version 300 es
precision mediump float;
out vec4 color;
void main() { color = vec4(1.0); }`;

function makeRectProgram(gl: WebGL2RenderingContext) {
	const program = gl.createProgram();
	const vao = gl.createVertexArray();
	const vertex = gl.createShader(gl.VERTEX_SHADER);
	const fragment = gl.createShader(gl.FRAGMENT_SHADER);
	if (!program || !vao || !vertex || !fragment) {
		gl.deleteProgram(program);
		gl.deleteVertexArray(vao);
		gl.deleteShader(vertex);
		gl.deleteShader(fragment);
		throw new Error("Недоступны ресурсы проверки глубины");
	}
	try {
		gl.shaderSource(vertex, rectVertex);
		gl.compileShader(vertex);
		gl.shaderSource(fragment, rectFragment);
		gl.compileShader(fragment);
		gl.attachShader(program, vertex);
		gl.attachShader(program, fragment);
		gl.linkProgram(program);
		const rect = gl.getUniformLocation(program, "rect");
		const z = gl.getUniformLocation(program, "z");
		if (!gl.getProgramParameter(program, gl.LINK_STATUS) || !rect || !z)
			throw new Error("Недоступна программа проверки глубины");
		return { program, vao, rect, z };
	} catch (error) {
		gl.deleteProgram(program);
		gl.deleteVertexArray(vao);
		throw error;
	} finally {
		gl.deleteShader(vertex);
		gl.deleteShader(fragment);
	}
}

function opaqueTerrain(mesh: Mesh): mesh is Mesh<Mesh["geometry"], MeshStandardMaterial | ShaderMaterial> {
	const { material, geometry } = mesh;
	if (!(material instanceof MeshStandardMaterial || material instanceof ShaderMaterial) ||
		mesh instanceof SkinnedMesh || geometry.morphAttributes.position?.length ||
		!material.visible || material.transparent || material.opacity !== 1 || !material.colorWrite ||
		(material.blending !== NormalBlending && material.blending !== NoBlending) ||
		!material.depthTest || !material.depthWrite || material.depthFunc !== LessEqualDepth ||
		material.alphaTest || material.alphaHash || material.alphaToCoverage || material.polygonOffset ||
		material.stencilWrite || material.wireframe || material.clippingPlanes?.length) return false;
	if (material instanceof MeshStandardMaterial)
		return !material.displacementMap && !("transmission" in material && material.transmission);
	return material instanceof ShaderMaterial && !(mesh instanceof InstancedMesh) &&
		!/\b(discard|gl_FragDepth)\b/.test(material.fragmentShader);
}

function captureTerrain(mesh: Mesh) {
	if (!opaqueTerrain(mesh)) return null;
	const { geometry, material } = mesh;
	const position = geometry.getAttribute("position");
	if (!position) return null;
	const positionVersion = () => "data" in position ? position.data.version : position.version;
	return {
		mesh, geometry, material, position, positionVersion: positionVersion(), index: geometry.index,
		indexVersion: geometry.index?.version, start: geometry.drawRange.start, count: geometry.drawRange.count,
		matrix: mesh.matrixWorld.clone(), materialVersion: material.version, side: material.side,
		instances: mesh instanceof InstancedMesh ? mesh.count : 0,
		instanceMatrix: mesh instanceof InstancedMesh ? mesh.instanceMatrix : null,
		instanceVersion: mesh instanceof InstancedMesh ? mesh.instanceMatrix.version : 0,
	};
}

type Terrain = NonNullable<ReturnType<typeof captureTerrain>>;

function validTerrain(snapshot: Terrain, scene: Scene, camera: Camera) {
	const { mesh, geometry, material, position, index } = snapshot;
	if (mesh.userData.benthosOccluder !== true || !mesh.layers.test(camera.layers) ||
		mesh.geometry !== geometry || mesh.material !== material || !opaqueTerrain(mesh) ||
		material.side !== snapshot.side || material.version !== snapshot.materialVersion ||
		geometry.getAttribute("position") !== position || geometry.index !== index ||
		("data" in position ? position.data.version : position.version) !== snapshot.positionVersion ||
		index?.version !== snapshot.indexVersion ||
		geometry.drawRange.start !== snapshot.start || geometry.drawRange.count !== snapshot.count) return false;
	if (mesh instanceof InstancedMesh &&
		(mesh.count !== snapshot.instances || mesh.instanceMatrix !== snapshot.instanceMatrix ||
			mesh.instanceMatrix.version !== snapshot.instanceVersion)) return false;
	let parent = mesh as Mesh["parent"];
	while (parent && parent !== scene && parent.visible) parent = parent.parent;
	if (parent !== scene || !scene.visible) return false;
	mesh.updateWorldMatrix(true, false);
	return mesh.matrixWorld.equals(snapshot.matrix);
}

type Rectangle = [left: number, bottom: number, right: number, top: number, near: number];
type Query = { query: WebGLQuery; colony: OcclusionColony };
type DepthMesh = { object: Mesh<Mesh["geometry"], Material>; material: Material; source: Material; version: number };

export function createBenthosOcclusion() {
	const view = new Matrix4(), projection = new Matrix4(), colonyWorld = new Matrix4();
	const modelView = new Matrix4(), point = new Vector3(), viewport = new Vector4();
	const depthScene = new Scene();
	depthScene.name = "Benthos occlusion depth";
	const depthMeshes = new Map<Mesh, DepthMesh>();
	let context: WebGL2RenderingContext | null = null;
	let resources: ReturnType<typeof makeRectProgram> | null = null;
	let support = true;
	let width = 0, height = 0, layerMask = 0;
	let settledAt = 0;
	let attempted = false;
	const terrain: Terrain[] = [];
	let pending: { control: WebGLQuery; queries: Query[]; started: number } | null = null;
	let hidden = empty;

	function cancel() {
		if (pending && context) {
			context.deleteQuery(pending.control);
			for (const { query } of pending.queries) context.deleteQuery(query);
		}
		pending = null;
	}

	function invalidate() {
		cancel();
		terrain.length = 0;
		hidden = empty;
		attempted = false;
		width = height = 0;
	}

	function disposeDepthMesh(mesh: DepthMesh) {
		if (mesh.object instanceof InstancedMesh) mesh.object.dispose();
		mesh.material.dispose();
	}

	function updateDepthMeshes(scene: Scene, camera: Camera) {
		depthScene.clear();
		depthScene.fog = scene.fog;
		for (const [source, cached] of depthMeshes) {
			if (!terrain.some(row => row.mesh === source)) {
				disposeDepthMesh(cached);
				depthMeshes.delete(source);
			}
		}
		for (const row of terrain) {
			let cached = depthMeshes.get(row.mesh);
			if (!cached || cached.object.geometry !== row.geometry || cached.source !== row.material ||
				cached.version !== row.materialVersion || cached.material.side !== row.side) {
				if (cached) disposeDepthMesh(cached);
				const config = { side: row.side, colorWrite: false };
				const material = row.material instanceof ShaderMaterial
					? new ShaderMaterial({
						...config, vertexShader: row.material.vertexShader, fragmentShader: solidFragment,
						defines: { ...row.material.defines }, uniforms: row.material.uniforms,
						glslVersion: row.material.glslVersion, fog: row.material.fog,
					})
					: new MeshDepthMaterial(config);
				const object = row.instanceMatrix
					? new InstancedMesh(row.geometry, material, row.instanceMatrix.count)
					: new Mesh(row.geometry, material);
				object.matrixAutoUpdate = false;
				object.frustumCulled = false;
				cached = { object, material, source: row.material, version: row.materialVersion };
				depthMeshes.set(row.mesh, cached);
			}
			const { object } = cached;
			object.layers.mask = camera.layers.mask;
			object.matrix.copy(row.matrix);
			object.matrixWorldNeedsUpdate = true;
			if (object instanceof InstancedMesh && row.instanceMatrix) {
				object.count = row.instances;
				object.instanceMatrix.copyArray(row.instanceMatrix.array);
				object.instanceMatrix.needsUpdate = true;
			}
			depthScene.add(object);
		}
	}

	function project(colony: OcclusionColony, near: number): Rectangle | null {
		modelView.copy(view).multiply(colonyWorld).multiply(colony.matrix);
		const { min, max } = colony.localBounds;
		let left = Infinity, bottom = Infinity, closest = Infinity, right = -Infinity, top = -Infinity;
		for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
			point.set(x, y, z).applyMatrix4(modelView);
			if (point.z >= -near) return null;
			point.applyMatrix4(projection);
			if (![point.x, point.y, point.z].every(Number.isFinite)) return null;
			left = Math.min(left, point.x);
			right = Math.max(right, point.x);
			bottom = Math.min(bottom, point.y);
			top = Math.max(top, point.y);
			closest = Math.min(closest, point.z);
		}
		left = Math.max(-1, left - 3 / width);
		right = Math.min(1, right + 3 / width);
		bottom = Math.max(-1, bottom - 3 / height);
		top = Math.min(1, top + 3 / height);
		if (right <= left || top <= bottom) return null;
		return [left, bottom, right, top, Math.max(-1, Math.min(1, closest) - .00002)];
	}

	function submit(renderer: WebGLRenderer, gl: WebGL2RenderingContext, scene: Scene, camera: PerspectiveCamera,
		colonies: readonly OcclusionColony[], now: number) {
		if (gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) !== null ||
			gl.getQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, gl.CURRENT_QUERY) ||
			gl.getQuery(gl.ANY_SAMPLES_PASSED, gl.CURRENT_QUERY)) return;
		renderer.getCurrentViewport(viewport);
		if (viewport.x !== 0 || viewport.y !== 0 || viewport.z !== width || viewport.w !== height) return;

		scene.traverseVisible(node => {
			if (node instanceof Mesh && node.userData.benthosOccluder === true && node.layers.test(camera.layers)) {
				node.updateWorldMatrix(true, false);
				const row = captureTerrain(node);
				if (row) terrain.push(row);
			}
		});
		if (!terrain.length || terrain.length > 2) return;

		const queries: Query[] = [];
		let control: WebGLQuery | null = null;
		const shadows = renderer.shadowMap.enabled;
		try {
			const r = resources ??= makeRectProgram(gl);
			updateDepthMeshes(scene, camera);
			renderer.shadowMap.enabled = false;
			// Штатная отрисовка в этом кадре заново заполнит тот же нативный буфер.
			const { debug } = renderer;
			const { onShaderError, checkShaderErrors } = debug;
			let shaderFailed = false;
			debug.checkShaderErrors = true;
			debug.onShaderError = () => { shaderFailed = true; };
			try {
				renderer.render(depthScene, camera);
			} finally {
				debug.onShaderError = onShaderError;
				debug.checkShaderErrors = checkShaderErrors;
			}
			if (shaderFailed) throw new Error("Недоступен шейдер пробного прохода глубины");
			gl.useProgram(r.program);
			gl.bindVertexArray(r.vao);
			gl.enable(gl.DEPTH_TEST);
			gl.depthFunc(gl.LEQUAL);
			gl.disable(gl.CULL_FACE);
			gl.disable(gl.BLEND);
			gl.disable(gl.STENCIL_TEST);
			gl.disable(gl.SCISSOR_TEST);
			gl.depthMask(false);
			gl.colorMask(false, false, false, false);

			const draw = (query: WebGLQuery, [left, bottom, right, top, near]: Rectangle) => {
				gl.uniform4f(r.rect, left, bottom, right, top);
				gl.uniform1f(r.z, near);
				gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query);
				gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
				gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
			};
			for (const colony of colonies) {
				const rect = project(colony, camera.near);
				if (!rect) continue;
				const query = gl.createQuery();
				if (!query) throw new Error("Недоступен запрос видимости колонии");
				queries.push({ query, colony });
				draw(query, rect);
			}
			control = gl.createQuery();
			if (!control) throw new Error("Недоступен контрольный запрос видимости");
			draw(control, [-.4, -.4, .4, .4, -1]);
			if (gl.getError() !== gl.NO_ERROR) throw new Error("Прерван запрос видимости колоний");
			pending = { control, queries, started: now };
		} catch {
			if (control) gl.deleteQuery(control);
			for (const { query } of queries) gl.deleteQuery(query);
			support = false;
		} finally {
			renderer.shadowMap.enabled = shadows;
			renderer.resetState();
			renderer.setRenderTarget(null);
		}
	}

	function poll(gl: WebGL2RenderingContext, now: number) {
		if (!pending) return;
		if (now - pending.started >= timeoutMs) {
			cancel();
			return;
		}
		if (!gl.getQueryParameter(pending.control, gl.QUERY_RESULT_AVAILABLE)) return;
		const tested = gl.getQueryParameter(pending.control, gl.QUERY_RESULT);
		if (tested === true || tested === 1) {
			const confirmed = new Set<OcclusionColony>();
			for (const { query, colony } of pending.queries) {
				if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) continue;
				const result = gl.getQueryParameter(query, gl.QUERY_RESULT);
				if (result === false || result === 0) confirmed.add(colony);
			}
			if (confirmed.size) hidden = confirmed;
		}
		cancel();
	}

	return {
		invalidate,
		update(renderer: WebGLRenderer, scene: Scene, camera: Camera, group: Group,
			colonies: readonly OcclusionColony[], triangles: number) {
			const gl = renderer.getContext();
			if (!("createQuery" in gl)) {
				support = false;
				invalidate();
				return empty;
			}
			const { sceneReady, ascentDepth } = renderer.domElement.dataset;
			if (!support || !(camera instanceof PerspectiveCamera) || sceneReady !== "true" ||
				ascentDepth !== undefined || gl.isContextLost() || renderer.getRenderTarget() ||
				renderer.capabilities.logarithmicDepthBuffer || renderer.capabilities.reversedDepthBuffer ||
				!renderer.autoClear || !renderer.autoClearColor || !renderer.autoClearDepth || renderer.getScissorTest() ||
				renderer.clippingPlanes.length || renderer.localClippingEnabled || renderer.xr.isPresenting ||
				camera.position.y >= -38 || triangles < minTriangles || colonies.length > maxQueries ||
				!gl.drawingBufferWidth || !gl.drawingBufferHeight) {
				invalidate();
				return empty;
			}
			if (!context) {
				context = gl;
				if (typeof gl.createQuery !== "function" || !gl.getContextAttributes()?.depth) {
					support = false;
					return empty;
				}
			}
			if (context !== gl) {
				invalidate();
				return empty;
			}
			const now = performance.now();
			renderer.getCurrentViewport(viewport);
			if (viewport.x !== 0 || viewport.y !== 0 ||
				viewport.z !== gl.drawingBufferWidth || viewport.w !== gl.drawingBufferHeight) {
				invalidate();
				return empty;
			}
			group.updateWorldMatrix(true, false);
			if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight ||
				layerMask !== camera.layers.mask || !view.equals(camera.matrixWorldInverse) ||
				!projection.equals(camera.projectionMatrix) || !colonyWorld.equals(group.matrixWorld) ||
				terrain.some(row => !validTerrain(row, scene, camera))) {
				invalidate();
				width = gl.drawingBufferWidth;
				height = gl.drawingBufferHeight;
				layerMask = camera.layers.mask;
				view.copy(camera.matrixWorldInverse);
				projection.copy(camera.projectionMatrix);
				colonyWorld.copy(group.matrixWorld);
				settledAt = now;
			}
			if (pending) poll(gl, now);
			if (!attempted && now - settledAt >= settleMs) {
				attempted = true;
				submit(renderer, gl, scene, camera, colonies, now);
			}
			return hidden;
		},
		get status() {
			return !support ? "unsupported" : pending ? "pending" : hidden.size ? "culled" : "open";
		},
		dispose() {
			invalidate();
			for (const cached of depthMeshes.values()) disposeDepthMesh(cached);
			depthMeshes.clear();
			depthScene.clear();
			if (context && resources) {
				context.deleteProgram(resources.program);
				context.deleteVertexArray(resources.vao);
			}
			resources = null;
		},
	};
}
