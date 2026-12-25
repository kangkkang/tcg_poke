import { FX_WARM_IDS, FX_VERTEX, fxFragmentSource, type FxShaderId } from './fx-shaders';

export interface FxPoint {
	x: number;
	y: number;
}

export interface FxRequest {
	shader: FxShaderId;
	/** 이펙트 중심(px, 화면 왼쪽 위 기준) */
	center: FxPoint;
	/** 공격하는 쪽이나 에너지가 출발하는 곳(px) */
	from?: FxPoint;
	/** 셰이더 좌표 1의 길이(px) */
	unit: number;
	durationMs: number;
	hitMs?: number;
	power?: number;
	/** 그리는 범위(셰이더 좌표) */
	reach?: number;
	color1?: [number, number, number];
	color2?: [number, number, number];
	/** 셰이더 안에서 중심이 놓이는 자리 */
	origin?: FxPoint;
}

interface Program {
	program: WebGLProgram;
	uniforms: Record<string, WebGLUniformLocation | null>;
}

/** 화질 단계별 최대 픽셀 수. 기기가 버거우면 한 단계씩 내린다 */
const PIXEL_BUDGETS = [460_000, 230_000, 110_000];
const SLOW_FRAME_MS = 30;
const UNIFORMS = ['O', 'U', 'A', 'T', 'HIT', 'PW', 'K1', 'K2'];

// 한번 내린 화질은 다음 경기에도 이어 쓴다
let qualityTier = 0;

/** 이펙트가 GPU에 버거웠을 때 다음부터 가볍게 그린다 */
export function lowerFxQuality() {
	qualityTier = Math.min(qualityTier + 1, PIXEL_BUDGETS.length - 1);
}

export class BattleFxEngine {
	private gl: WebGLRenderingContext;
	private programs = new Map<FxShaderId, Program | null>();
	private active: { request: FxRequest; start: number }[] = [];
	private raf = 0;
	private warmTimer: ReturnType<typeof setTimeout> | null = null;
	private lastFrame = 0;
	private slowFrames = 0;
	private width = 0;
	private height = 0;
	private scale = 1;

	static create(canvas: HTMLCanvasElement): BattleFxEngine | null {
		try {
			const gl = canvas.getContext('webgl', {
				alpha: true,
				premultipliedAlpha: true,
				antialias: false,
				depth: false,
				powerPreference: 'high-performance'
			});
			const precision = gl?.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
			if (!gl || !precision || precision.precision === 0) return null;
			return new BattleFxEngine(canvas, gl);
		} catch {
			return null;
		}
	}

	private constructor(
		private canvas: HTMLCanvasElement,
		gl: WebGLRenderingContext
	) {
		this.gl = gl;
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		this.warmUp([...FX_WARM_IDS]);
	}

	/** 첫 공격에서 멈칫하지 않게 셰이더를 하나씩 미리 준비한다 */
	private warmUp(queue: FxShaderId[]) {
		const next = queue.shift();
		if (!next) return;
		this.warmTimer = setTimeout(() => {
			if (this.active.length === 0) this.build(next);
			else queue.push(next);
			this.warmUp(queue);
		}, 90);
	}

	private build(id: FxShaderId): Program | null {
		const known = this.programs.get(id);
		if (known !== undefined) return known;
		const gl = this.gl;
		const compile = (type: number, source: string) => {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			return shader;
		};
		const program = gl.createProgram()!;
		gl.attachShader(program, compile(gl.VERTEX_SHADER, FX_VERTEX));
		gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fxFragmentSource(id)));
		gl.bindAttribLocation(program, 0, 'a');
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
			this.programs.set(id, null);
			return null;
		}
		const built: Program = {
			program,
			uniforms: Object.fromEntries(UNIFORMS.map((u) => [u, gl.getUniformLocation(program, u)]))
		};
		this.programs.set(id, built);
		return built;
	}

	/** 곧 쓸 셰이더를 준비해 둔다 */
	prepare(id: FxShaderId) {
		this.build(id);
	}

	play(request: FxRequest) {
		if (!this.build(request.shader)) return;
		this.resize();
		this.active.push({ request, start: performance.now() });
		if (!this.raf) {
			this.lastFrame = 0;
			this.raf = requestAnimationFrame(this.tick);
		}
	}

	private resize() {
		this.width = this.canvas.clientWidth;
		this.height = this.canvas.clientHeight;
		const area = Math.max(1, this.width * this.height);
		this.scale = Math.min(
			window.devicePixelRatio || 1,
			1.5,
			Math.sqrt(PIXEL_BUDGETS[qualityTier] / area)
		);
		const w = Math.max(1, Math.round(this.width * this.scale));
		const h = Math.max(1, Math.round(this.height * this.scale));
		if (this.canvas.width !== w || this.canvas.height !== h) {
			this.canvas.width = w;
			this.canvas.height = h;
		}
	}

	private tick = (now: number) => {
		this.watchSpeed(now);
		const gl = this.gl;
		gl.disable(gl.SCISSOR_TEST);
		gl.viewport(0, 0, this.canvas.width, this.canvas.height);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		this.active = this.active.filter((fx) => now - fx.start < fx.request.durationMs);
		for (const fx of this.active) this.draw(fx.request, Math.max(0, now - fx.start) / 1000);
		this.raf = this.active.length > 0 ? requestAnimationFrame(this.tick) : 0;
	};

	private watchSpeed(now: number) {
		if (this.lastFrame > 0) {
			this.slowFrames = now - this.lastFrame > SLOW_FRAME_MS ? this.slowFrames + 1 : 0;
			if (this.slowFrames >= 5 && qualityTier < PIXEL_BUDGETS.length - 1) {
				qualityTier += 1;
				this.slowFrames = 0;
				this.resize();
			}
		}
		this.lastFrame = now;
	}

	private draw(req: FxRequest, seconds: number) {
		const prog = this.programs.get(req.shader);
		if (!prog) return;
		const gl = this.gl;
		const s = this.scale;
		const unit = req.unit * s;
		const origin = req.origin ?? { x: 0, y: 0 };
		const cx = req.center.x * s - origin.x * unit;
		const cy = (this.height - req.center.y) * s - origin.y * unit;
		const from = req.from
			? {
					x: (req.from.x * s - cx) / unit,
					y: ((this.height - req.from.y) * s - cy) / unit
				}
			: { x: 0, y: -1 };

		// 이펙트가 닿는 범위만 그린다
		const reach = (req.reach ?? 1.5) * unit;
		const fx = from.x * unit + cx;
		const fy = from.y * unit + cy;
		const x0 = Math.max(0, Math.floor(Math.min(cx - reach, fx - unit)));
		const y0 = Math.max(0, Math.floor(Math.min(cy - reach, fy - unit)));
		const x1 = Math.min(this.canvas.width, Math.ceil(Math.max(cx + reach, fx + unit)));
		const y1 = Math.min(this.canvas.height, Math.ceil(Math.max(cy + reach, fy + unit)));
		if (x1 <= x0 || y1 <= y0) return;
		gl.enable(gl.SCISSOR_TEST);
		gl.scissor(x0, y0, x1 - x0, y1 - y0);

		gl.useProgram(prog.program);
		const u = prog.uniforms;
		gl.uniform2f(u.O, cx, cy);
		gl.uniform1f(u.U, unit);
		gl.uniform2f(u.A, from.x, from.y);
		gl.uniform1f(u.T, seconds);
		gl.uniform1f(u.HIT, (req.hitMs ?? 0) / 1000);
		gl.uniform1f(u.PW, req.power ?? 1);
		gl.uniform3f(u.K1, ...(req.color1 ?? [1, 0.5, 0.1]));
		gl.uniform3f(u.K2, ...(req.color2 ?? [1, 0.9, 0.6]));
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	destroy() {
		cancelAnimationFrame(this.raf);
		if (this.warmTimer) clearTimeout(this.warmTimer);
		this.active = [];
		this.gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}
