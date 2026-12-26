import atlasData from '#lib/assets/fx/atlas.json';
import atlasUrl from '#lib/assets/fx/atlas.webp';

/**
 * 미리 렌더링한 조각 그림(돌, 꽃잎, 물, 불, 연기, 빛)을 뿌리는 입자 엔진.
 * 좌표는 화면의 px이고 y는 아래로 커진다. 시간은 초다.
 */
export type SpriteName = keyof typeof atlasData.sprites;
type Rgb = [number, number, number];
export interface Vec {
	x: number;
	y: number;
}

export interface ParticleSpec {
	sprite: SpriteName;
	x: number;
	y: number;
	/** 그림의 가로 길이(px). 배열이면 처음에서 끝으로 바뀐다 */
	size: number | [number, number];
	life: number;
	delay?: number;
	vx?: number;
	vy?: number;
	gravity?: number;
	/** 1초마다 줄어드는 속도의 비율 */
	drag?: number;
	rot?: number;
	spin?: number;
	/** 세로를 가로보다 얼마나 늘일지 */
	stretch?: number;
	/** 움직이는 그림의 첫 장과 1초에 넘기는 장수. fps가 없으면 수명 동안 한 번 넘긴다 */
	frame?: number;
	fps?: number;
	/** 넘기지 않고 frame만 보여 준다 */
	still?: boolean;
	color?: Rgb;
	/** 1이면 빛을 더하고 0이면 뒤를 가린다 */
	add?: number;
	alpha?: number;
	/** 나타나고 사라지는 데 쓰는 수명의 비율 */
	fadeIn?: number;
	fadeOut?: number;
	/** 큰 값이 앞에 그려진다 */
	layer?: number;
	/** 정해진 길을 따라 움직인다. t는 0에서 1까지. 돌려준 scale과 alpha는 곱한다 */
	path?: (t: number) => Vec & { rot?: number; scale?: number; alpha?: number; layer?: number };
}

interface Live extends ParticleSpec {
	age: number;
	order: number;
}

const MAX = 900;
const FLOATS = 12;
const WHITE: Rgb = [1, 1, 1];

const VERTEX = `attribute vec2 p;attribute vec4 uv;attribute vec4 c;attribute vec2 m;uniform vec2 S;varying vec4 U;varying vec4 C;varying vec2 M;
void main(){U=uv;C=c;M=m;gl_Position=vec4(p.x/S.x*2.-1.,1.-p.y/S.y*2.,0.,1.);}`;
// 움직이는 그림은 앞뒤 두 장을 섞어 부드럽게 넘긴다
const FRAGMENT = `precision mediump float;uniform sampler2D T;varying vec4 U;varying vec4 C;varying vec2 M;
void main(){vec4 t=mix(texture2D(T,U.xy),texture2D(T,U.zw),M.x);gl_FragColor=vec4(t.rgb*C.rgb*C.a,t.a*C.a*(1.-M.y));}`;

let atlasImage: Promise<HTMLImageElement> | undefined;
/** 아레나에 들어올 때 미리 받아 둔다 */
export function loadAtlas(): Promise<HTMLImageElement> {
	atlasImage ??= (async () => {
		const image = new Image();
		image.src = atlasUrl;
		await image.decode();
		return image;
	})();
	atlasImage.catch(() => (atlasImage = undefined));
	return atlasImage;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));

export class ParticleStage {
	#gl: WebGLRenderingContext;
	#size: WebGLUniformLocation | null;
	#data = new Float32Array(MAX * 6 * FLOATS);
	#live: Live[] = [];
	#timeline: { at: number; run: () => void }[] = [];
	#clock = 0;
	#last = 0;
	#order = 0;
	#raf = 0;

	static create(canvas: HTMLCanvasElement, atlas: HTMLImageElement): ParticleStage | null {
		const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
		return gl && !gl.isContextLost() ? new ParticleStage(canvas, gl, atlas) : null;
	}

	private constructor(
		private canvas: HTMLCanvasElement,
		gl: WebGLRenderingContext,
		atlas: HTMLImageElement
	) {
		this.#gl = gl;
		const compile = (type: number, source: string) => {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			return shader;
		};
		const program = gl.createProgram()!;
		gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
		gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
		gl.linkProgram(program);
		gl.useProgram(program);
		this.#size = gl.getUniformLocation(program, 'S');

		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, this.#data.byteLength, gl.DYNAMIC_DRAW);
		let offset = 0;
		for (const [name, count] of [['p', 2], ['uv', 4], ['c', 4], ['m', 2]] as const) {
			const at = gl.getAttribLocation(program, name);
			gl.enableVertexAttribArray(at);
			gl.vertexAttribPointer(at, count, gl.FLOAT, false, FLOATS * 4, offset);
			offset += count * 4;
		}

		gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
		// WebGL 1은 한 변이 2의 거듭제곱이 아니면 되풀이와 밉맵을 쓸 수 없다
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		this.resize();
	}

	resize() {
		const ratio = Math.min(window.devicePixelRatio || 1, 2);
		this.canvas.width = Math.round(this.canvas.clientWidth * ratio);
		this.canvas.height = Math.round(this.canvas.clientHeight * ratio);
		this.#gl.viewport(0, 0, this.canvas.width, this.canvas.height);
		this.#gl.uniform2f(this.#size, this.canvas.clientWidth, this.canvas.clientHeight);
	}

	spawn(spec: ParticleSpec) {
		if (this.#live.length < MAX) this.#live.push({ ...spec, age: -(spec.delay ?? 0), order: this.#order++ });
		this.#wake();
	}

	/** 지금부터 at초 뒤에 한 번 */
	at(at: number, run: () => void) {
		this.#timeline.push({ at: this.#clock + at, run });
		this.#wake();
	}

	/** from초부터 to초까지 고르게 count번. t는 0에서 1까지 */
	stream(from: number, to: number, count: number, run: (t: number, i: number) => void) {
		for (let i = 0; i < count; i += 1) {
			const t = count > 1 ? i / (count - 1) : 0;
			this.at(from + (to - from) * t, () => run(t, i));
		}
	}

	#wake() {
		if (this.#raf) return;
		this.#last = 0;
		this.#raf = requestAnimationFrame(this.#tick);
	}

	#tick = (now: number) => {
		const step = this.#last ? Math.min(0.1, (now - this.#last) / 1000) : 0;
		this.#last = now;
		this.#clock += step;
		const due = this.#timeline.filter((e) => e.at <= this.#clock);
		this.#timeline = this.#timeline.filter((e) => e.at > this.#clock);
		for (const e of due) e.run();
		this.#live = this.#live.filter((p) => {
			p.age += step;
			if (p.age >= 0 && !p.path) {
				const slow = Math.exp(-(p.drag ?? 0) * step);
				p.vx = (p.vx ?? 0) * slow;
				p.vy = (p.vy ?? 0) * slow + (p.gravity ?? 0) * step;
				p.x += p.vx * step;
				p.y += p.vy * step;
				p.rot = (p.rot ?? 0) + (p.spin ?? 0) * step;
			}
			return p.age < p.life;
		});
		this.#draw();
		const busy = this.#live.length > 0 || this.#timeline.length > 0;
		this.#raf = busy ? requestAnimationFrame(this.#tick) : 0;
	};

	#draw() {
		const gl = this.#gl;
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		const quads = this.#live
			.filter((p) => p.age >= 0)
			.map((p) => {
				const at = p.path?.(p.age / p.life);
				return { p, at, layer: at?.layer ?? p.layer ?? 0 };
			})
			.sort((a, b) => a.layer - b.layer || a.p.order - b.p.order);
		if (quads.length === 0) return;
		const data = this.#data;
		let n = 0;
		for (const { p, at } of quads) {
			const t = p.age / p.life;
			const sprite = atlasData.sprites[p.sprite];
			const count = sprite.at.length;
			const running = p.still ? 0 : p.fps ? p.age * p.fps : t * (count - 1);
			const frame = (p.frame ?? 0) + running;
			const first = p.fps ? Math.floor(frame) % count : Math.min(count - 1, Math.floor(frame));
			const second = p.fps ? (first + 1) % count : Math.min(count - 1, first + 1);
			const [from, to] = Array.isArray(p.size) ? p.size : [p.size, p.size];
			const width = (from + (to - from) * (1 - (1 - t) ** 2)) * (at?.scale ?? 1);
			const height = width * (sprite.h / sprite.w) * (p.stretch ?? 1);
			const fade = clamp(t / (p.fadeIn ?? 0.12)) * clamp((1 - t) / (p.fadeOut ?? 0.35));
			const alpha = (p.alpha ?? 1) * fade * (at?.alpha ?? 1);
			const [r, g, b] = p.color ?? WHITE;
			const rot = at?.rot ?? p.rot ?? 0;
			const cos = Math.cos(rot);
			const sin = Math.sin(rot);
			const cx = at?.x ?? p.x;
			const cy = at?.y ?? p.y;
			const [ax, ay] = sprite.at[first];
			const [bx, by] = sprite.at[second];
			const blend = p.still ? 0 : frame - Math.floor(frame);
			for (const [u, v] of CORNERS) {
				const dx = (u - 0.5) * width;
				const dy = (v - 0.5) * height;
				data[n] = cx + dx * cos - dy * sin;
				data[n + 1] = cy + dx * sin + dy * cos;
				data[n + 2] = (ax + 0.5 + u * (sprite.w - 1)) / atlasData.width;
				data[n + 3] = (ay + 0.5 + v * (sprite.h - 1)) / atlasData.height;
				data[n + 4] = (bx + 0.5 + u * (sprite.w - 1)) / atlasData.width;
				data[n + 5] = (by + 0.5 + v * (sprite.h - 1)) / atlasData.height;
				data[n + 6] = r;
				data[n + 7] = g;
				data[n + 8] = b;
				data[n + 9] = alpha;
				data[n + 10] = blend;
				data[n + 11] = p.add ?? 0;
				n += FLOATS;
			}
		}
		gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.#data.subarray(0, n));
		gl.drawArrays(gl.TRIANGLES, 0, n / FLOATS);
	}

	destroy() {
		cancelAnimationFrame(this.#raf);
		this.#live = [];
		this.#timeline = [];
		this.#gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}

const CORNERS = [
	[0, 0],
	[1, 0],
	[0, 1],
	[0, 1],
	[1, 0],
	[1, 1]
] as const;
